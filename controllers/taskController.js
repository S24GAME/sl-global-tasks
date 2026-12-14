const Task = require('../models/Task');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { verifyProof } = require('../services/aiVerification');
const { runAutoVerification, applyVerificationResult } = require('../services/autoVerification');
const { successResponse, errorResponse, sanitizeString } = require('../utils/helpers');
const scoreService = require('../services/scoreService');

async function listAvailable(req, res) {
  try {
    const tasks = await Task.getActive(50);
    const userTasks = await Task.getUserTasks(req.user.id);
    const taken = new Set(userTasks.map(ut => ut.taskId));
    return successResponse(res, tasks.filter(t => !taken.has(t.id)));
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function listUserTasks(req, res) {
  try {
    const { status } = req.query;
    return successResponse(res, await Task.getUserTasks(req.user.id, status || null));
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function startTask(req, res) {
  try {
    const userTask = await Task.assignToUser(req.params.taskId, req.user.id);
    return successResponse(res, userTask, 'Task started');
  } catch (err) {
    return errorResponse(res, err.message, 400);
  }
}

async function submitProof(req, res) {
  try {
    const { userTaskId } = req.params;
    const { proofUrl, proofType, proofText } = req.body;
    if (!proofUrl && !proofText) return errorResponse(res, 'Proof URL or text required', 400);
    const userTask = await Task.submitProof(userTaskId, {
      proofUrl: sanitizeString(proofUrl || '', 500),
      proofType: proofType || 'image',
      proofText: sanitizeString(proofText || '', 1000)
    });
    const task = userTask.task || await Task.findById(userTask.taskId);
    const user = await User.findById(req.user.id);
    let verification = null, finalState = userTask;
    try {
      verification = await runAutoVerification({ userTask, task, user, proofUrl, proofText, proofType: proofType || 'image' });
      finalState = await applyVerificationResult(userTaskId, verification);
    } catch (e) {
      verification = { status: 'needs_review', result: 'Needs Manual Review', notes: e.message };
    }
    return successResponse(res, { ...finalState, verification }, verification?.result || 'Proof submitted');
  } catch (err) {
    return errorResponse(res, err.message, 400);
  }
}

async function createTask(req, res) {
  try {
    const { title, reward } = req.body;
    if (!title || reward == null) return errorResponse(res, 'Title and reward required', 400);
    const poster = await User.findById(req.user.id);
    const posterScores = poster ? await scoreService.publicView(poster) : null;
    if (posterScores && !posterScores.restrictions.canPostJobs) {
      return errorResponse(res, 'Honor Score below 20 or account suspended: cannot post new jobs', 403);
    }
    const task = await Task.create({ ...req.body, createdBy: req.user.id });
    return successResponse(res, task, 'Task created', 201);
  } catch (err) {
    return errorResponse(res, err.message, 400);
  }
}

async function updateTask(req, res) {
  try {
    const task = await Task.update(req.params.id, req.body);
    if (!task) return errorResponse(res, 'Task not found', 404);
    return successResponse(res, task, 'Task updated');
  } catch (err) {
    return errorResponse(res, err.message, 400);
  }
}

async function listAllTasks(req, res) {
  try {
    return successResponse(res, await Task.getAll(100));
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function getPendingProofs(req, res) {
  try {
    return successResponse(res, await Task.getPendingProofs(50));
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function reviewProof(req, res) {
  try {
    const { userTaskId } = req.params;
    const { decision, notes } = req.body;
    if (!['approve', 'reject'].includes(decision)) return errorResponse(res, 'decision must be approve or reject', 400);
    const result = await Task.reviewProof(userTaskId, decision, sanitizeString(notes || '', 500));
    if (decision === 'approve') {
      let reward = result.reward || 0;
      if (!reward && result.taskId) {
        const parent = await Task.findById(result.taskId);
        reward = parent?.reward || 0;
      }
      if (reward > 0) {
        await User.updateWallet(result.userId, reward, 'earn');
        const user = await User.findById(result.userId);
        if (user) {
          await User.update(result.userId, { completedTasks: (user.completedTasks || 0) + 1, verifiedProofs: (user.verifiedProofs || 0) + 1 });
          await scoreService.applyEvent(result.userId, 'task_approved', { actorId: req.user.id, actorRole: 'admin' });
        }
      }
      result.rewardCredited = reward;
    } else {
      const user = await User.findById(result.userId);
      if (user) {
        await User.update(result.userId, { rejectedProofs: (user.rejectedProofs || 0) + 1 });
        await scoreService.applyEvent(result.userId, 'task_rejected', { actorId: req.user.id, actorRole: 'admin' });
      }
    }
    await AuditLog.create({ action: `proof_${decision}`, actorId: req.user.id, actorRole: 'admin', targetType: 'user_task', targetId: userTaskId, details: { notes }, ip: req.ip });
    return successResponse(res, result, `Proof ${decision}d`);
  } catch (err) {
    return errorResponse(res, err.message, 400);
  }
}

async function aiReviewProof(req, res) {
  try {
    const aiResult = await verifyProof(req.body || {});
    return successResponse(res, aiResult);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

module.exports = { listAvailable, listUserTasks, startTask, submitProof, createTask, updateTask, listAllTasks, getPendingProofs, reviewProof, aiReviewProof };
