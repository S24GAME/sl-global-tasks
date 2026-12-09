const User = require('../models/User');
const Task = require('../models/Task');
const Withdraw = require('../models/Withdraw');
const AuditLog = require('../models/AuditLog');
const Notification = require('../models/Notification');
const { successResponse, errorResponse, sanitizeString } = require('../utils/helpers');
const { detectFraud } = require('../services/aiVerification');

async function getDashboard(req, res) {
  try {
    const users = await User.getAll(500);
    const proofs = await Task.getPendingProofs(50);
    const pendingW = await Withdraw.getPending(50);
    const now = Date.now();
    const online = users.filter(u => u.lastActiveAt && now - new Date(u.lastActiveAt).getTime() < 15 * 60 * 1000).length;
    const active = users.filter(u => u.lastActiveAt && now - new Date(u.lastActiveAt).getTime() < 7 * 24 * 3600 * 1000).length;
    const totalRevenue = users.reduce((s, u) => s + (u.wallet?.totalEarned || 0), 0);
    const platformBalance = users.reduce((s, u) => s + (u.wallet?.balance || 0), 0);
    return successResponse(res, {
      stats: {
        totalUsers: users.length, onlineUsers: online, activeUsers: active,
        superActiveUsers: users.filter(u => (u.completedTasks || 0) > 10).length,
        pendingProofs: proofs.length, pendingWithdrawals: pendingW.length,
        pendingWithdrawAmount: pendingW.reduce((s, w) => s + (w.amount || 0), 0),
        totalRevenue, platformBalance
      }
    });
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function getUsers(req, res) {
  try { return successResponse(res, await User.getAll(500)); }
  catch (err) { return errorResponse(res, err.message, 500); }
}

async function updateUser(req, res) {
  try {
    const user = await User.update(req.params.id, req.body);
    if (!user) return errorResponse(res, 'User not found', 404);
    await AuditLog.create({ action: 'update_user', actorId: req.user.id, actorRole: 'admin', targetType: 'user', targetId: req.params.id, details: req.body, ip: req.ip });
    return successResponse(res, user, 'User updated');
  } catch (err) { return errorResponse(res, err.message, 400); }
}

async function getAnalytics(req, res) {
  try {
    const users = await User.getAll(500);
    return successResponse(res, {
      totalUsers: users.length,
      totalEarned: users.reduce((s, u) => s + (u.wallet?.totalEarned || 0), 0),
      topEarners: [...users].sort((a, b) => (b.wallet?.totalEarned || 0) - (a.wallet?.totalEarned || 0)).slice(0, 10)
    });
  } catch (err) { return errorResponse(res, err.message, 500); }
}

async function getAuditLogs(req, res) {
  try { return successResponse(res, await AuditLog.getRecent(100)); }
  catch (err) { return errorResponse(res, err.message, 500); }
}

async function broadcastNotification(req, res) {
  try {
    const { title, message, type } = req.body;
    if (!title || !message) return errorResponse(res, 'title and message required', 400);
    const n = await Notification.broadcast(sanitizeString(title, 120), sanitizeString(message, 1000), type || 'info', req.user.id);
    return successResponse(res, n, 'Broadcast sent');
  } catch (err) { return errorResponse(res, err.message, 500); }
}

async function runFraudCheck(req, res) {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) return errorResponse(res, 'User not found', 404);
    const result = await detectFraud(user);
    return successResponse(res, result);
  } catch (err) { return errorResponse(res, err.message, 500); }
}

module.exports = { getDashboard, getUsers, updateUser, getAnalytics, getAuditLogs, broadcastNotification, runFraudCheck };
