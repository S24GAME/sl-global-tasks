const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { verifyTelegramAuth, verifyTelegramWebApp, isAdminTelegramId } = require('../utils/telegramAuth');
const { generateToken } = require('../middleware/auth');
const { successResponse, errorResponse } = require('../utils/helpers');
const { assessRequestRisk, fingerprintFromRequest } = require('../services/antiFraud');

async function loginWithTelegram(req, res) {
  try {
    const { authData, initData } = req.body;

    let verification;
    if (initData) {
      verification = verifyTelegramWebApp(initData);
    } else if (authData) {
      verification = verifyTelegramAuth(authData);
    } else {
      return errorResponse(res, 'authData or initData required', 400);
    }

    if (!verification.valid) {
      return errorResponse(res, verification.error || 'Telegram verification failed', 401);
    }

    const tgUser = verification.user;
    let user = await User.findByTelegramId(tgUser.telegramId);

    if (!user) {
      user = await User.create(tgUser);
      await AuditLog.create({
        action: 'user_registered',
        actorId: user.id,
        actorRole: user.role,
        targetType: 'user',
        targetId: user.id,
        details: { telegramId: tgUser.telegramId },
        ip: req.ip,
        userAgent: req.get('user-agent')
      });
    } else {
      // Update profile info and last active
      const updates = {
        firstName: tgUser.firstName || user.firstName,
        lastName: tgUser.lastName || user.lastName,
        username: tgUser.username || user.username,
        photoUrl: tgUser.photoUrl || user.photoUrl,
        lastActiveAt: new Date().toISOString()
      };
      // Re-check admin status
      if (isAdminTelegramId(tgUser.telegramId) && user.role !== 'admin') {
        updates.role = 'admin';
      }
      user = await User.update(user.id, updates);
    }

    const token = generateToken({
      id: user.id,
      telegramId: user.telegramId,
      role: user.role,
      username: user.username
    });

    const risk = assessRequestRisk(req, user);
    if (risk.shouldFreeze || user.status === 'banned') {
      return errorResponse(res, 'Account restricted. Contact support.', 403);
    }
    try {
      await User.update(user.id, { lastFingerprint: fingerprintFromRequest(req), lastRisk: risk.risk });
    } catch (e) {}

    return successResponse(res, {
      token,
      user: sanitizeUser(user),
      riskLevel: risk.level
    }, 'Login successful');
  } catch (err) {
    console.error('Login error:', err);
    return errorResponse(res, err.message || 'Login failed', 500);
  }
}

async function me(req, res) {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return errorResponse(res, 'User not found', 404);
    return successResponse(res, sanitizeUser(user));
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function refreshRole(req, res) {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return errorResponse(res, 'User not found', 404);

    // Backend always determines role from trusted source
    let role = user.role;
    if (isAdminTelegramId(user.telegramId)) {
      role = 'admin';
      if (user.role !== 'admin') {
        await User.update(user.id, { role: 'admin' });
      }
    }

    const token = generateToken({
      id: user.id,
      telegramId: user.telegramId,
      role,
      username: user.username
    });

    return successResponse(res, {
      token,
      role,
      user: sanitizeUser({ ...user, role })
    });
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

function sanitizeUser(user) {
  return {
    id: user.id,
    telegramId: user.telegramId,
    firstName: user.firstName,
    lastName: user.lastName,
    username: user.username,
    photoUrl: user.photoUrl,
    role: user.role,
    wallet: user.wallet,
    trustScore: user.trustScore,
    completedTasks: user.completedTasks,
    referrals: user.referrals,
    referralCode: user.referralCode,
    status: user.status,
    settings: user.settings,
    createdAt: user.createdAt,
    lastActiveAt: user.lastActiveAt
  };
}

module.exports = {
  loginWithTelegram,
  me,
  refreshRole
};
