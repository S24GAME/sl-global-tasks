const User = require('../models/User');
const Task = require('../models/Task');
const Withdraw = require('../models/Withdraw');
const File = require('../models/File');
const Notification = require('../models/Notification');
const AuditLog = require('../models/AuditLog');
const { successResponse, errorResponse, sanitizeString } = require('../utils/helpers');
const { detectFraud } = require('../services/aiVerification');

async function getDashboard(req, res) {
  try {
    const users = await User.getAll(500);
    const tasks = await Task.getAll(200);
    const withdrawals = await Withdraw.getAll(200);
    const pendingProofs = await Task.getPendingProofs(50);
    const pendingWithdraws = await Withdraw.getPending(50);

    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    const totalUsers = users.length;
    const activeUsers = users.filter(u => {
      const last = new Date(u.lastActiveAt || u.createdAt).getTime();
      return now - last < 7 * dayMs;
    }).length;
    const onlineUsers = users.filter(u => {
      const last = new Date(u.lastActiveAt || 0).getTime();
      return now - last < 15 * 60 * 1000;
    }).length;
    const superActive = users.filter(u => (u.completedTasks || 0) >= 10).length;

    const totalRevenue = users.reduce((s, u) => s + (u.wallet?.totalEarned || 0), 0);
    const totalWithdrawn = users.reduce((s, u) => s + (u.wallet?.totalWithdrawn || 0), 0);
    const pendingWithdrawAmount = pendingWithdraws.reduce((s, w) => s + (w.amount || 0), 0);

    return successResponse(res, {
      stats: {
        totalUsers,
        onlineUsers,
        activeUsers,
        superActiveUsers: superActive,
        totalTasks: tasks.length,
        activeTasks: tasks.filter(t => t.status === 'active').length,
        pendingProofs: pendingProofs.length,
        pendingWithdrawals: pendingWithdraws.length,
        pendingWithdrawAmount,
        totalRevenue,
        totalWithdrawn,
        platformBalance: totalRevenue - totalWithdrawn
      },
      recentUsers: users.slice(0, 10).map(u => ({
        id: u.id,
        username: u.username,
        firstName: u.firstName,
        trustScore: u.trustScore,
        balance: u.wallet?.balance,
        createdAt: u.createdAt
      })),
      pendingProofs: pendingProofs.slice(0, 10),
      pendingWithdrawals: pendingWithdraws.slice(0, 10)
    });
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function getUsers(req, res) {
  try {
    const users = await User.getAll(200);
    return successResponse(res, users.map(u => ({
      id: u.id,
      telegramId: u.telegramId,
      firstName: u.firstName,
      username: u.username,
      role: u.role,
      trustScore: u.trustScore,
      wallet: u.wallet,
      completedTasks: u.completedTasks,
      status: u.status,
      createdAt: u.createdAt,
      lastActiveAt: u.lastActiveAt
    })));
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function updateUser(req, res) {
  try {
    const { id } = req.params;
    const { status, role, trustScore } = req.body;
    const user = await User.findById(id);
    if (!user) return errorResponse(res, 'User not found', 404);

    const updates = {};
    if (status) updates.status = sanitizeString(status, 20);
    if (role && ['user', 'admin'].includes(role)) updates.role = role;
    if (typeof trustScore === 'number') updates.trustScore = Math.max(0, Math.min(100, trustScore));

    const updated = await User.update(id, updates);
    await AuditLog.create({
      action: 'admin_update_user',
      actorId: req.user.id,
      actorRole: 'admin',
      targetType: 'user',
      targetId: id,
      details: updates,
      ip: req.ip
    });

    return successResponse(res, updated, 'User updated');
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function getAnalytics(req, res) {
  try {
    const users = await User.getAll(500);
    const withdrawals = await Withdraw.getAll(200);
    const tasks = await Task.getAll(200);

    const now = new Date();
    const day = (d) => d.toISOString().slice(0, 10);

    // Simple daily stats for last 7 days
    const daily = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const key = day(d);
      const newUsers = users.filter(u => (u.createdAt || '').startsWith(key)).length;
      const withdraws = withdrawals.filter(w => (w.createdAt || '').startsWith(key));
      daily.push({
        date: key,
        newUsers,
        withdrawals: withdraws.length,
        withdrawAmount: withdraws.reduce((s, w) => s + (w.amount || 0), 0)
      });
    }

    return successResponse(res, {
      daily,
      totals: {
        users: users.length,
        tasks: tasks.length,
        withdrawals: withdrawals.length,
        approvedWithdrawals: withdrawals.filter(w => w.status === 'approved').length,
        rejectedWithdrawals: withdrawals.filter(w => w.status === 'rejected').length
      }
    });
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function getAuditLogs(req, res) {
  try {
    const logs = await AuditLog.getRecent(100);
    return successResponse(res, logs);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function broadcastNotification(req, res) {
  try {
    const { title, message, type } = req.body;
    if (!title || !message) return errorResponse(res, 'Title and message required', 400);

    const n = await Notification.broadcast(
      sanitizeString(title, 100),
      sanitizeString(message, 500),
      type || 'info',
      req.user.id
    );

    await AuditLog.create({
      action: 'broadcast_notification',
      actorId: req.user.id,
      actorRole: 'admin',
      targetType: 'notification',
      targetId: n.id,
      details: { title },
      ip: req.ip
    });

    return successResponse(res, n, 'Broadcast sent');
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function runFraudCheck(req, res) {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId);
    if (!user) return errorResponse(res, 'User not found', 404);

    const result = await detectFraud({
      completedTasks: user.completedTasks,
      rejectedProofs: user.rejectedProofs,
      trustScore: user.trustScore,
      accountAgeDays: user.accountAgeDays,
      withdrawalsApproved: user.withdrawalsApproved,
      fraudFlags: user.fraudFlags
    });

    return successResponse(res, result);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

module.exports = {
  getDashboard,
  getUsers,
  updateUser,
  getAnalytics,
  getAuditLogs,
  broadcastNotification,
  runFraudCheck
};
