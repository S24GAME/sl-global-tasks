/**
 * Auto Verification Engine
 * Screenshot OCR signals, duplicate/fraud checks, confidence routing
 * Results: auto_approved | needs_review | rejected | duplicate | fraud | invalid
 */

const { verifyProof, detectSpam, detectFraud } = require('./aiVerification');
const { callGemini } = require('./gemini');
const User = require('../models/User');
const Task = require('../models/Task');
const scoreService = require('./scoreService');

const AUTO_APPROVE_THRESHOLD = 78;
const REJECT_THRESHOLD = 35;

/**
 * Run full verification pipeline on a submitted proof
 */
async function runAutoVerification({ userTask, task, user, proofUrl, proofText, proofType }) {
  const platform = (task?.platform || task?.category || task?.type || 'general').toLowerCase();
  const taskType = (task?.taskType || task?.type || 'manual').toLowerCase();

  // Base AI proof analysis
  const ai = await verifyProof({
    taskTitle: task?.title || '',
    taskDescription: task?.description || '',
    proofText: proofText || '',
    proofType: proofType || 'image',
    imageBase64: null,
    mimeType: null
  });

  // Platform-specific heuristics prompt
  const platformHints = await analyzePlatformProof({
    platform,
    taskType,
    proofText,
    title: task?.title
  });

  // Spam on text
  let spam = { isSpam: false, score: 0 };
  if (proofText) {
    spam = await detectSpam(proofText);
  }

  // Fraud risk from user context
  const fraud = await detectFraud({
    completedTasks: user?.completedTasks,
    rejectedProofs: user?.rejectedProofs,
    trustScore: user?.trustScore,
    accountAgeDays: user?.accountAgeDays,
    withdrawalsApproved: user?.withdrawalsApproved,
    fraudFlags: user?.fraudFlags
  });

  // Composite score
  let score = Number(ai.score) || 50;
  score = score * 0.55 + (platformHints.score || 50) * 0.35;
  if (spam.isSpam) score -= 25;
  if (fraud.risk > 0.6) score -= 20;
  if (fraud.risk > 0.8) score -= 15;
  score = Math.max(0, Math.min(100, Math.round(score)));

  const flags = [
    ...(ai.flags || []),
    ...(platformHints.flags || []),
    ...(spam.isSpam ? ['spam'] : []),
    ...(fraud.level === 'high' ? ['fraud_risk'] : [])
  ];

  let status = 'needs_review';
  let result = 'Needs Manual Review';

  if (flags.includes('duplicate') || (ai.duplicateRisk || 0) > 0.85) {
    status = 'duplicate';
    result = 'Duplicate Detected';
  } else if (flags.includes('fraud') || fraud.risk > 0.85 || (ai.fraudRisk || 0) > 0.85) {
    status = 'fraud';
    result = 'Fraud Detected';
  } else if (score < REJECT_THRESHOLD || flags.includes('invalid')) {
    status = 'rejected';
    result = 'Rejected';
  } else if ((user?.honorScore ?? 100) < 40) {
    status = 'needs_review';
    result = 'Needs Manual Review';
    flags.push('honor_below_40');
  } else if (score >= ((user?.honorScore ?? 0) >= 90 ? AUTO_APPROVE_THRESHOLD - 8 : AUTO_APPROVE_THRESHOLD) && fraud.risk < 0.45 && !spam.isSpam) {
    status = 'auto_approved';
    result = 'Auto Approved';
  } else {
    status = 'needs_review';
    result = 'Needs Manual Review';
  }

  return {
    status,
    result,
    score,
    confidence: ai.confidence ?? score / 100,
    notes: [ai.notes, platformHints.notes].filter(Boolean).join(' | '),
    flags,
    ai,
    platformHints,
    spam,
    fraud,
    autoReward: status === 'auto_approved'
  };
}

async function analyzePlatformProof({ platform, taskType, proofText, title }) {
  const prompt = `You verify social microtask proofs.
Platform: ${platform}
Action type: ${taskType}
Task: ${title || 'n/a'}
User notes / URL / text: ${proofText || 'n/a'}

Decide if this looks like a valid completion proof (screenshot description, profile URL, join confirmation, etc.).
Respond ONLY JSON:
{"score":0-100,"valid":true|false,"flags":[],"notes":"short"}`;

  const res = await callGemini(prompt, { temperature: 0.2 });
  if (!res.success || res.mock) {
    return { score: 55, flags: ['ai_unavailable'], notes: 'Platform check deferred' };
  }
  try {
    const m = res.text.match(/\{[\s\S]*\}/);
    if (m) {
      const p = JSON.parse(m[0]);
      return {
        score: Math.max(0, Math.min(100, Number(p.score) || 50)),
        flags: Array.isArray(p.flags) ? p.flags : [],
        notes: String(p.notes || '')
      };
    }
  } catch (e) {}
  return { score: 50, flags: ['parse_error'], notes: 'Could not parse platform analysis' };
}

/**
 * Apply verification result: auto-reward or queue for admin
 */
async function applyVerificationResult(userTaskId, verification) {
  const { status, score, notes, autoReward } = verification;

  if (autoReward || status === 'auto_approved') {
    const reviewed = await Task.reviewProof(userTaskId, 'approve', notes || 'AI auto-approved', {
      score,
      notes: verification.notes
    });
    let reward = reviewed.reward || 0;
    if (!reward && reviewed.taskId) {
      const parent = await Task.findById(reviewed.taskId);
      reward = parent?.reward || 0;
    }
    if (reward > 0) {
      await User.updateWallet(reviewed.userId, reward, 'earn');
      const user = await User.findById(reviewed.userId);
      if (user) {
        await User.update(reviewed.userId, {
          completedTasks: (user.completedTasks || 0) + 1,
          verifiedProofs: (user.verifiedProofs || 0) + 1,
          aiScore: score
        });
        await scoreService.applyEvent(reviewed.userId, 'task_approved');
      }
    }
    return { ...reviewed, rewardCredited: reward, verification };
  }

  if (status === 'rejected' || status === 'fraud' || status === 'duplicate') {
    const reviewed = await Task.reviewProof(userTaskId, 'reject', notes || status, {
      score,
      notes: verification.notes
    });
    const user = await User.findById(reviewed.userId);
    if (user) {
      const updates = {
        rejectedProofs: (user.rejectedProofs || 0) + 1
      };
      if (status === 'fraud') updates.fraudFlags = (user.fraudFlags || 0) + 1;
      await User.update(reviewed.userId, updates);
      const event = status === 'fraud' ? 'fraud_confirmed'
        : status === 'duplicate' ? 'duplicate_submission' : 'task_rejected';
      await scoreService.applyEvent(reviewed.userId, event);
    }
    return { ...reviewed, verification };
  }

  // needs_review — leave pending, store AI score on task via submit path already
  return {
    id: userTaskId,
    status: 'pending_review',
    verification
  };
}

module.exports = {
  runAutoVerification,
  applyVerificationResult,
  AUTO_APPROVE_THRESHOLD,
  REJECT_THRESHOLD
};
