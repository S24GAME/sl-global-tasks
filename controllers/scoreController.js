'use strict';

/** Honor & Trust Score endpoints. Users read their own scores only;
 *  every change is admin/backend-only and audit-logged. */

const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const scoreService = require('../services/scoreService');
const { successResponse, errorResponse } = require('../utils/helpers');

async function getMyScores(req, res) {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return errorResponse(res, 'User not found', 404);
    return successResponse(res, await scoreService.publicView(user));
  } catch (err) { return errorResponse(res, err.message, 500); }
}

async function adminGetScores(req, res) {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return errorResponse(res, 'User not found', 404);
    return successResponse(res, await scoreService.publicView(user));
  } catch (err) { return errorResponse(res, err.message, 500); }
}

async function adminEvent(req, res) {
  try {
    const view = await scoreService.applyEvent(req.params.id, req.body.event, {
      actorId: req.user.id, actorRole: 'admin', reason: req.body.reason || null,
    });
    return successResponse(res, view, 'Score event applied');
  } catch (err) { return errorResponse(res, err.message, 400); }
}

async function adminAdjust(req, res) {
  try {
    const view = await scoreService.adminAdjust(req.params.id, { ...req.body, actorId: req.user.id });
    return successResponse(res, view, 'Score adjusted');
  } catch (err) { return errorResponse(res, err.message, 400); }
}

async function adminReset(req, res) {
  try {
    const view = await scoreService.adminReset(req.params.id, { actorId: req.user.id, reason: req.body.reason });
    return successResponse(res, view, 'Scores reset');
  } catch (err) { return errorResponse(res, err.message, 400); }
}

async function adminSuspend(req, res) {
  try {
    return successResponse(res, await scoreService.adminSetSuspension(req.params.id, true, { actorId: req.user.id, reason: req.body.reason }), 'Account suspended');
  } catch (err) { return errorResponse(res, err.message, 400); }
}

async function adminRestore(req, res) {
  try {
    return successResponse(res, await scoreService.adminSetSuspension(req.params.id, false, { actorId: req.user.id, reason: req.body.reason }), 'Account restored');
  } catch (err) { return errorResponse(res, err.message, 400); }
}

async function adminHistory(req, res) {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return errorResponse(res, 'User not found', 404);
    return successResponse(res, { history: user.scoreHistory || [] });
  } catch (err) { return errorResponse(res, err.message, 500); }
}

async function adminViolations(req, res) {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return errorResponse(res, 'User not found', 404);
    const rules = await scoreService.getRules();
    const violations = (user.scoreHistory || []).filter(
      (h) => rules.events[h.event]?.violation || rules.events[h.event]?.warning,
    );
    return successResponse(res, {
      warningCount: user.warningCount || 0,
      violationCount: user.violationCount || 0,
      violations,
    });
  } catch (err) { return errorResponse(res, err.message, 500); }
}

async function adminAudit(req, res) {
  try {
    const logs = await AuditLog.getRecent(500);
    return successResponse(res, { auditLogs: logs.filter((l) => l.targetId === req.params.id) });
  } catch (err) { return errorResponse(res, err.message, 500); }
}

async function adminReviewQueue(req, res) {
  try { return successResponse(res, { queue: await scoreService.getReviewQueue() }); }
  catch (err) { return errorResponse(res, err.message, 500); }
}

async function adminGetRules(req, res) {
  try { return successResponse(res, await scoreService.getRules()); }
  catch (err) { return errorResponse(res, err.message, 500); }
}

async function adminUpdateRules(req, res) {
  try { return successResponse(res, await scoreService.updateRules(req.body.rules || req.body, req.user.id), 'Score rules updated'); }
  catch (err) { return errorResponse(res, err.message, 400); }
}

module.exports = {
  getMyScores, adminGetScores, adminEvent, adminAdjust, adminReset,
  adminSuspend, adminRestore, adminHistory, adminViolations, adminAudit,
  adminReviewQueue, adminGetRules, adminUpdateRules,
};
