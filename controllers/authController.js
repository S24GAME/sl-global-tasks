const User = require('../models/User');
const { generateToken } = require('../middleware/auth');
const { verifyTelegramAuth, verifyTelegramWebApp, isAdminTelegramId } = require('../utils/telegramAuth');
const { successResponse, errorResponse } = require('../utils/helpers');
const { assessRequestRisk, fingerprintFromRequest } = require('../services/antiFraud');

async function loginWithTelegram(req, res) {
  const body = req.body || {};
  let verification;

  // If initData was supplied, validate only that value; never downgrade to
  // the Login Widget path or trust initDataUnsafe when validation fails.
  if (Object.prototype.hasOwnProperty.call(body, 'initData')) {
    verification = verifyTelegramWebApp(body.initData);
  } else {
    // Keep compatibility with both the app's { authData } payload and legacy
    // clients that posted the Telegram Login Widget fields at the top level.
    const authData = body.authData || body;
    verification = verifyTelegramAuth(authData);
  }

  if (!verification.valid || !verification.user?.telegramId) {
    const message = verification.error || 'Invalid Telegram authentication';
    const status = message.includes('not configured') ? 503 : 401;
    return errorResponse(res, message, status);
  }

  try {
    const telegramUser = verification.user;
    let user = await User.findByTelegramId(telegramUser.telegramId);
    if (!user) {
      user = await User.create(telegramUser);
    } else {
      user = await User.update(user.id, {
        firstName: telegramUser.firstName || user.firstName,
        lastName: telegramUser.lastName || user.lastName,
        username: telegramUser.username || user.username,
        languageCode: telegramUser.languageCode || user.languageCode,
        lastActiveAt: new Date().toISOString()
      });
    }

    if (!user) return errorResponse(res, 'Unable to load Telegram user account', 500);
    if (user.status && user.status !== 'active') return errorResponse(res, 'Account restricted', 403);

    const risk = assessRequestRisk(req, user);
    if (risk.shouldFreeze) return errorResponse(res, 'Account restricted. Contact support.', 403);
    try {
      await User.update(user.id, {
        lastFingerprint: fingerprintFromRequest(req),
        lastRisk: risk.risk
      });
    } catch (error) {
      // Risk telemetry is best-effort; it must not prevent a verified login.
    }

    const token = generateToken(user);
    return successResponse(res, { token, user: sanitizeUser(user), riskLevel: risk.level }, 'Login successful');
  } catch (error) {
    console.error('Telegram login failed:', error.message);
    if (error.code === 'JWT_SECRET_MISSING') {
      return errorResponse(res, 'Server authentication is not configured', 500);
    }
    return errorResponse(res, 'Unable to complete Telegram login', 500);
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
    if (!user) return errorResponse(res, 'User not found', 404);
    let role = user.role || 'user';
    if (isAdminTelegramId(user.telegramId)) role = role === 'superadmin' ? 'superadmin' : 'admin';
    user = await User.update(user.id, { role });
    const token = generateToken(user);
    return successResponse(res, { token, user: sanitizeUser(user) });
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

function effectiveRole(user) {
  const superIds = (process.env.SUPER_ADMIN_TELEGRAM_IDS || '').split(',').map(x => x.trim()).filter(Boolean);
  if (user.role === 'superadmin' || superIds.includes(String(user.telegramId))) return 'superadmin';
  if (user.role === 'admin' || isAdminTelegramId(user.telegramId)) return 'admin';
  return user.role || 'user';
}

function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id, telegramId: user.telegramId, firstName: user.firstName, lastName: user.lastName,
    username: user.username, role: effectiveRole(user), status: user.status,
    trustScore: user.trustScore, honorScore: user.honorScore, aiScore: user.aiScore,
    completedTasks: user.completedTasks, referrals: user.referrals, referralCode: user.referralCode,
    wallet: user.wallet, createdAt: user.createdAt
  };
}

module.exports = { loginWithTelegram, me, refreshRole };
