const User = require('../models/User');
const { generateToken } = require('../middleware/auth');
const { verifyTelegramAuth, verifyTelegramWebApp, isAdminTelegramId } = require('../utils/telegramAuth');
const { successResponse, errorResponse } = require('../utils/helpers');
const { assessRequestRisk, fingerprintFromRequest } = require('../services/antiFraud');

async function loginWithTelegram(req, res) {
  try {
    let telegramUser = null;
    if (req.body.initData) {
      telegramUser = verifyTelegramWebApp(req.body.initData);
    } else {
      telegramUser = verifyTelegramAuth(req.body);
    }
    if (!telegramUser || !telegramUser.telegramId) {
      return errorResponse(res, 'Invalid Telegram authentication', 401);
    }
    let user = await User.findByTelegramId(telegramUser.telegramId);
    if (!user) user = await User.create(telegramUser);
    else {
      user = await User.update(user.id, {
        firstName: telegramUser.firstName || user.firstName,
        username: telegramUser.username || user.username,
        lastActiveAt: new Date().toISOString()
      });
    }
    if (user.status === 'banned') return errorResponse(res, 'Account restricted', 403);
    const risk = assessRequestRisk(req, user);
    if (risk.shouldFreeze) return errorResponse(res, 'Account restricted. Contact support.', 403);
    try { await User.update(user.id, { lastFingerprint: fingerprintFromRequest(req), lastRisk: risk.risk }); } catch (e) {}
    const token = generateToken(user);
    return successResponse(res, { token, user: sanitizeUser(user), riskLevel: risk.level }, 'Login successful');
  } catch (err) {
    return errorResponse(res, err.message, 401);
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
    let user = await User.findById(req.user.id);
    let role = user.role || 'user';
    if (isAdminTelegramId(user.telegramId)) role = role === 'superadmin' ? 'superadmin' : 'admin';
    user = await User.update(user.id, { role });
    const token = generateToken(user);
    return successResponse(res, { token, user: sanitizeUser(user) });
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id, telegramId: user.telegramId, firstName: user.firstName, lastName: user.lastName,
    username: user.username, role: user.role, status: user.status,
    trustScore: user.trustScore, honorScore: user.honorScore, aiScore: user.aiScore,
    completedTasks: user.completedTasks, referrals: user.referrals, referralCode: user.referralCode,
    wallet: user.wallet, createdAt: user.createdAt
  };
}

module.exports = { loginWithTelegram, me, refreshRole };
