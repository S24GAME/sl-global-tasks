const Task = require('../models/Task');
const User = require('../models/User');
const Appeal = require('../models/Appeal');
const AuditLog = require('../models/AuditLog');
const Notification = require('../models/Notification');
const { successResponse, errorResponse, sanitizeString } = require('../utils/helpers');

async function posterRejectProof(req, res) {
  try {
    const { userTaskId, reason } = req.body;
    if (!userTaskId) return errorResponse(res, 'userTaskId required', 400);
    const { db } = require('../firebase').initializeFirebase();
    const utDoc = await db.collection('user_tasks').doc(userTaskId).get();
    if (!utDoc.exists) return errorResponse(res, 'User task not found', 404);
    const ut = { id: utDoc.id, ...utDoc.data() };
    const task = await Task.findById(ut.taskId);
    if (!task) return errorResponse(res, 'Task not found', 404);
    const isPoster = task.createdBy && task.createdBy === req.user.id;
    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';
    if (!isPoster && !isAdmin) return errorResponse(res, 'Only poster or admin', 403);
    let clawed = 0;
    if (ut.status === 'completed') {
      const reward = ut.reward || task.reward || 0;
      if (reward > 0) { await User.updateWallet(ut.userId, -reward, 'penalty'); clawed = reward; }
    }
    await Task.reviewProof(userTaskId, 'reject', sanitizeString(reason || 'Rejected by poster', 500));
    await Appeal.create({ userId: ut.userId, taskId: ut.taskId, userTaskId, type: 'poster_reject', reason: sanitizeString(reason || '', 500), amount: clawed });
    try { await Notification.create({ userId: ut.userId, title: 'Proof rejected', message: reason || 'Rejected by task poster.', type: 'task' }); } catch (e) {}
    await AuditLog.create({ action: 'poster_reject_proof', actorId: req.user.id, actorRole: req.user.role || 'user', targetType: 'user_task', targetId: userTaskId, details: { reason, clawed }, ip: req.ip });
    return successResponse(res, { userTaskId, clawed }, 'Proof rejected');
  } catch (err) { return errorResponse(res, err.message, 400); }
}

async function appealRefund(req, res) {
  try {
    const { userTaskId, reason } = req.body;
    if (!userTaskId || !reason) return errorResponse(res, 'userTaskId and reason required', 400);
    const { db } = require('../firebase').initializeFirebase();
    const utDoc = await db.collection('user_tasks').doc(userTaskId).get();
    if (!utDoc.exists) return errorResponse(res, 'User task not found', 404);
    const ut = { id: utDoc.id, ...utDoc.data() };
    if (ut.userId !== req.user.id) return errorResponse(res, 'Not your task', 403);
    if (ut.status !== 'rejected') return errorResponse(res, 'Appeal only after rejection', 400);
    const task = await Task.findById(ut.taskId);
    const amount = ut.reward || task?.reward || 0;
    const appeal = await Appeal.create({ userId: req.user.id, taskId: ut.taskId, userTaskId, type: 'refund', reason: sanitizeString(reason, 1000), amount });
    try { await Notification.create({ userId: req.user.id, title: 'Appeal submitted', message: 'Under review.', type: 'system' }); } catch (e) {}
    return successResponse(res, appeal, 'Appeal submitted', 201);
  } catch (err) { return errorResponse(res, err.message, 400); }
}

async function resolveAppeal(req, res) {
  try {
    const { decision, notes } = req.body;
    if (!['approve', 'reject'].includes(decision)) return errorResponse(res, 'decision must be approve or reject', 400);
    const appeal = await Appeal.findById(req.params.id);
    if (!appeal) return errorResponse(res, 'Appeal not found', 404);
    if (appeal.status !== 'open') return errorResponse(res, 'Already resolved', 400);
    if (decision === 'approve' && appeal.amount > 0) {
      await User.updateWallet(appeal.userId, appeal.amount, 'earn');
      if (appeal.userTaskId) {
        try {
          const { db } = require('../firebase').initializeFirebase();
          await db.collection('user_tasks').doc(appeal.userTaskId).update({ status: 'completed', adminNotes: notes || 'Appeal approved', updatedAt: new Date().toISOString() });
        } catch (e) {}
      }
    }
    const resolved = await Appeal.resolve(req.params.id, decision === 'approve' ? 'approved' : 'rejected', sanitizeString(notes || '', 500));
    try { await Notification.create({ userId: appeal.userId, title: decision === 'approve' ? 'Appeal approved' : 'Appeal rejected', message: notes || '', type: 'system' }); } catch (e) {}
    await AuditLog.create({ action: `appeal_${decision}`, actorId: req.user.id, actorRole: 'admin', targetType: 'appeal', targetId: req.params.id, details: { amount: appeal.amount }, ip: req.ip });
    return successResponse(res, resolved, `Appeal ${decision}d`);
  } catch (err) { return errorResponse(res, err.message, 400); }
}

async function applyPenalty(req, res) {
  try {
    const { userId, amount, reason, trustPenalty } = req.body;
    if (!userId || !reason) return errorResponse(res, 'userId and reason required', 400);
    const deduct = Math.abs(parseFloat(amount) || 0);
    const user = await User.findById(userId);
    if (!user) return errorResponse(res, 'User not found', 404);
    if (deduct > 0) await User.updateWallet(userId, -deduct, 'penalty');
    const updates = { fraudFlags: (user.fraudFlags || 0) + 1, rejectedProofs: (user.rejectedProofs || 0) + 1 };
    if (trustPenalty) updates.trustScore = Math.max(0, (user.trustScore || 50) - Math.abs(Number(trustPenalty) || 10));
    await User.update(userId, updates);
    await User.refreshTrustScore(userId);
    await Appeal.create({ userId, type: 'penalty', reason: sanitizeString(reason, 500), amount: deduct, status: 'approved' });
    try { await Notification.create({ userId, title: 'Penalty applied', message: reason + (deduct ? ` (−$${deduct.toFixed(2)})` : ''), type: 'system' }); } catch (e) {}
    await AuditLog.create({ action: 'admin_penalty', actorId: req.user.id, actorRole: 'admin', targetType: 'user', targetId: userId, details: { amount: deduct, reason }, ip: req.ip });
    const updated = await User.findById(userId);
    return successResponse(res, { userId, deducted: deduct, balance: updated?.wallet?.balance, trustScore: updated?.trustScore }, 'Penalty applied');
  } catch (err) { return errorResponse(res, err.message, 400); }
}

async function listAppeals(req, res) {
  try { return successResponse(res, await Appeal.getOpen(100)); }
  catch (err) { return errorResponse(res, err.message, 500); }
}
async function myAppeals(req, res) {
  try { return successResponse(res, await Appeal.getByUser(req.user.id)); }
  catch (err) { return errorResponse(res, err.message, 500); }
}
module.exports = { posterRejectProof, appealRefund, resolveAppeal, applyPenalty, listAppeals, myAppeals };
