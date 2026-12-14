'use strict';

/**
 * Honor Score & Trust Score — backend-only reputation system.
 * Scores are calculated and validated here only; users can never edit
 * their own scores (settings/profile updates whitelist other fields).
 * Records live on the Firestore `users` document using the spec fields:
 * honorScore, trustScore, userLevel, warningCount, violationCount,
 * suspensionStatus, scoreHistory, lastScoreUpdate, createdAt, updatedAt.
 * Every change is appended to scoreHistory and written to Audit Logs.
 * Rules/thresholds are configurable by admins (Firestore settings/scoreRules).
 */

const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { initializeFirebase } = require('../firebase');

const LEVELS = [
  { min: 90, name: 'Diamond', badge: '👑 Diamond' },
  { min: 75, name: 'Platinum', badge: '💎 Platinum' },
  { min: 50, name: 'Gold', badge: '🥇 Gold' },
  { min: 25, name: 'Silver', badge: '🥈 Silver' },
  { min: 0, name: 'Bronze', badge: '🥉 Bronze' },
];

const DEFAULT_RULES = {
  start: { honorScore: 100, trustScore: 50 },
  events: {
    task_approved: { honor: 2, trust: 1 },
    task_rejected: { honor: -2, trust: -1 },
    referral_success: { honor: 5, trust: 2 },
    daily_login: { honor: 1, trust: 0 },
    clean_30_days: { honor: 10, trust: 0 },
    account_age_milestone: { honor: 0, trust: 5 },
    fake_proof: { honor: -10, trust: -10, violation: true },
    duplicate_submission: { honor: -10, trust: 0, violation: true },
    spam_activity: { honor: -15, trust: 0, violation: true },
    fraud_confirmed: { honor: -30, trust: -25, violation: true },
    account_warning: { honor: -20, trust: 0, warning: true },
    multiple_violations: { honor: 0, trust: -15, violation: true },
  },
  milestones: {
    honor: { every: 10, bonus: 5 },
    trust: { every: 50, bonus: 5 },
  },
  thresholds: {
    manualReviewBelow: 40,
    restrictedBelow: 20,
    suspendAt: 0,
    vipAtOrAbove: 90,
  },
};

const clamp = (value) => Math.max(0, Math.min(100, Math.round(Number(value) || 0)));

/** Level is derived from Trust Score; Honor drives restrictions/rewards. */
function levelFor(trustScore) {
  return LEVELS.find((level) => clamp(trustScore) >= level.min) || LEVELS[LEVELS.length - 1];
}

let rulesCache = null;
async function getRules() {
  if (rulesCache) return rulesCache;
  try {
    const { db } = initializeFirebase();
    const doc = await db.collection('settings').doc('scoreRules').get();
    if (doc.exists) {
      const saved = doc.data() || {};
      rulesCache = {
        start: { ...DEFAULT_RULES.start, ...(saved.start || {}) },
        events: { ...structuredClone(DEFAULT_RULES.events), ...(saved.events || {}) },
        milestones: { ...structuredClone(DEFAULT_RULES.milestones), ...(saved.milestones || {}) },
        thresholds: { ...DEFAULT_RULES.thresholds, ...(saved.thresholds || {}) },
      };
      return rulesCache;
    }
  } catch (e) { /* fall back to defaults */ }
  rulesCache = structuredClone(DEFAULT_RULES);
  return rulesCache;
}

async function updateRules(patch, actorId) {
  const current = await getRules();
  const next = structuredClone(current);
  for (const section of ['start', 'milestones', 'thresholds']) {
    if (patch && patch[section]) next[section] = { ...next[section], ...patch[section] };
  }
  if (patch && patch.events) {
    for (const [name, rule] of Object.entries(patch.events)) {
      if (next.events[name]) next.events[name] = { ...next.events[name], ...rule };
    }
  }
  const { db } = initializeFirebase();
  await db.collection('settings').doc('scoreRules').set(next);
  rulesCache = next;
  await AuditLog.create({
    action: 'score_rules_updated', actorId, actorRole: 'admin',
    targetType: 'settings', targetId: 'scoreRules', details: { patch },
  });
  return next;
}

/** Fill spec defaults for legacy users without overwriting real scores. */
function withDefaults(user, rules) {
  return {
    honorScore: user.honorScore == null ? rules.start.honorScore : clamp(user.honorScore),
    trustScore: user.trustScore == null ? rules.start.trustScore : clamp(user.trustScore),
    warningCount: user.warningCount || 0,
    violationCount: user.violationCount || 0,
    suspensionStatus: user.suspensionStatus || (user.status === 'suspended' ? 'suspended' : 'active'),
    scoreHistory: Array.isArray(user.scoreHistory) ? user.scoreHistory : [],
  };
}

function restrictionsFor(honorScore, suspensionStatus, rules) {
  const t = rules.thresholds;
  const active = suspensionStatus === 'active';
  return {
    manualReviewRequired: honorScore < t.manualReviewBelow,
    canWithdraw: active && honorScore >= t.restrictedBelow,
    canPostJobs: active && honorScore >= t.restrictedBelow,
    canJoinPremiumTasks: active && honorScore >= t.restrictedBelow,
    suspended: !active,
  };
}

function rewardsFor(honorScore, rules) {
  const vip = honorScore >= rules.thresholds.vipAtOrAbove;
  return {
    vip,
    fasterAiApproval: vip,
    premiumTaskAccess: vip,
    prioritySupport: vip,
    vipBadge: vip ? '⭐ VIP' : null,
    reducedManualReviews: vip,
  };
}

async function publicView(user) {
  const rules = await getRules();
  const base = withDefaults(user, rules);
  const level = levelFor(base.trustScore);
  return {
    userId: user.id,
    honorScore: base.honorScore,
    trustScore: base.trustScore,
    userLevel: level.name,
    levelBadge: level.badge,
    warningCount: base.warningCount,
    violationCount: base.violationCount,
    suspensionStatus: base.suspensionStatus,
    restrictions: restrictionsFor(base.honorScore, base.suspensionStatus, rules),
    rewards: rewardsFor(base.honorScore, rules),
    lastScoreUpdate: user.lastScoreUpdate || user.updatedAt || null,
    createdAt: user.createdAt || null,
    updatedAt: user.updatedAt || null,
  };
}

async function applyChange(userId, { honorDelta = 0, trustDelta = 0, event, reason, actorId, actorRole }) {
  const rules = await getRules();
  const user = await User.findById(userId);
  if (!user) throw new Error('User not found');
  const base = withDefaults(user, rules);
  const before = { honorScore: base.honorScore, trustScore: base.trustScore };
  const honorScore = clamp(base.honorScore + honorDelta);
  const trustScore = clamp(base.trustScore + trustDelta);
  const now = new Date().toISOString();
  const entry = {
    at: now, event, reason: reason || null,
    actorId: actorId || 'system', actorRole: actorRole || 'system',
    honorDelta, trustDelta, honorScore, trustScore,
  };
  const updates = {
    honorScore,
    trustScore,
    userLevel: levelFor(trustScore).name,
    warningCount: base.warningCount,
    violationCount: base.violationCount,
    suspensionStatus: base.suspensionStatus,
    scoreHistory: [...base.scoreHistory, entry].slice(-200),
    lastScoreUpdate: now,
  };
  // Honor 0 → auto-suspend + Admin Review Queue
  if (honorScore <= rules.thresholds.suspendAt && updates.suspensionStatus !== 'suspended') {
    updates.suspensionStatus = 'suspended';
    updates.status = 'suspended';
    updates.adminReviewQueue = true;
  }
  const updated = await User.update(userId, updates);
  await AuditLog.create({
    action: 'score_change', actorId: entry.actorId, actorRole: entry.actorRole,
    targetType: 'user', targetId: userId,
    details: { event, reason: entry.reason, honorDelta, trustDelta, before, after: { honorScore, trustScore } },
  });
  if (updates.adminReviewQueue) {
    await AuditLog.create({
      action: 'auto_suspended', actorId: 'system', actorRole: 'system',
      targetType: 'user', targetId: userId,
      details: { reason: 'Honor Score reached 0 — Admin Review Queue' },
    });
  }
  return publicView(updated);
}

/** Backend event from task/referral/fraud flows (never user-callable). */
async function applyEvent(userId, event, actor = {}) {
  const rules = await getRules();
  const rule = rules.events[event];
  if (!rule) throw new Error(`Unknown score event: ${event}`);
  const user = await User.findById(userId);
  if (!user) throw new Error('User not found');
  const counters = {};
  if (rule.violation) counters.violationCount = (user.violationCount || 0) + 1;
  if (rule.warning) counters.warningCount = (user.warningCount || 0) + 1;
  if (Object.keys(counters).length) await User.update(userId, counters);

  let honorDelta = rule.honor || 0;
  let trustDelta = rule.trust || 0;
  if (event === 'task_approved') {
    const approved = user.completedTasks || 0; // already incremented by caller
    if (approved > 0 && approved % rules.milestones.honor.every === 0) honorDelta += rules.milestones.honor.bonus;
    if (approved > 0 && approved % rules.milestones.trust.every === 0) trustDelta += rules.milestones.trust.bonus;
  }
  return applyChange(userId, { honorDelta, trustDelta, event, ...actor });
}

async function adminAdjust(userId, { field, delta, reason, actorId }) {
  if (!['honorScore', 'trustScore'].includes(field)) throw new Error('Invalid score field');
  if (!Number.isFinite(delta) || delta === 0) throw new Error('Delta must be a non-zero number');
  if (!reason || !String(reason).trim()) throw new Error('A reason is required');
  return applyChange(userId, {
    honorDelta: field === 'honorScore' ? delta : 0,
    trustDelta: field === 'trustScore' ? delta : 0,
    event: 'admin_adjustment',
    reason: String(reason).slice(0, 500),
    actorId, actorRole: 'admin',
  });
}

async function adminReset(userId, { actorId, reason } = {}) {
  const rules = await getRules();
  const user = await User.findById(userId);
  if (!user) throw new Error('User not found');
  const base = withDefaults(user, rules);
  await User.update(userId, {
    warningCount: 0, violationCount: 0,
    suspensionStatus: 'active', status: 'active', adminReviewQueue: false,
  });
  return applyChange(userId, {
    honorDelta: rules.start.honorScore - base.honorScore,
    trustDelta: rules.start.trustScore - base.trustScore,
    event: 'admin_reset',
    reason: reason || 'Scores reset by admin',
    actorId, actorRole: 'admin',
  });
}

async function adminSetSuspension(userId, suspended, { actorId, reason } = {}) {
  const updated = await User.update(userId, {
    suspensionStatus: suspended ? 'suspended' : 'active',
    status: suspended ? 'suspended' : 'active',
    adminReviewQueue: false,
  });
  await AuditLog.create({
    action: suspended ? 'admin_suspend' : 'admin_restore',
    actorId, actorRole: 'admin', targetType: 'user', targetId: userId,
    details: { reason: reason || null },
  });
  return publicView(updated);
}

async function getReviewQueue() {
  const users = await User.getAll(500);
  const queued = users.filter((u) => u.adminReviewQueue || (u.honorScore === 0 && u.suspensionStatus === 'suspended'));
  return Promise.all(queued.map(publicView));
}

module.exports = {
  DEFAULT_RULES, LEVELS, levelFor, clamp,
  getRules, updateRules, publicView, restrictionsFor, rewardsFor,
  applyEvent, adminAdjust, adminReset, adminSetSuspension, getReviewQueue,
};
