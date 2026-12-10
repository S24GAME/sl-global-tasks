const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/User');
const { errorResponse } = require('../utils/helpers');
const { isAdminTelegramId } = require('../utils/telegramAuth');

function generateToken(user) {
  if (!config.jwt.secret) {
    const error = new Error('JWT_SECRET is required in production');
    error.code = 'JWT_SECRET_MISSING';
    throw error;
  }
  return jwt.sign(
    { id: user.id, telegramId: user.telegramId, role: user.role || 'user' },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn }
  );
}

async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
    if (!token) return errorResponse(res, 'Authentication required', 401);
    if (!config.jwt.secret) return errorResponse(res, 'Server authentication is not configured', 503);

    const payload = jwt.verify(token, config.jwt.secret, { algorithms: ['HS256'] });
    if (!payload || typeof payload.id !== 'string' || !payload.id) {
      return errorResponse(res, 'Invalid token', 401);
    }

    const user = await User.findById(payload.id);
    if (!user) return errorResponse(res, 'User not found', 401);
    if (user.status && user.status !== 'active') return errorResponse(res, 'Account restricted', 403);
    req.user = user;
    return next();
  } catch (error) {
    return errorResponse(res, 'Invalid or expired token', 401);
  }
}

function requireAdmin(req, res, next) {
  if (!req.user) return errorResponse(res, 'Authentication required', 401);
  const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin' || isAdminTelegramId(req.user.telegramId);
  if (!isAdmin) return errorResponse(res, 'Admin access required', 403);
  return next();
}

function requireSuperAdmin(req, res, next) {
  if (!req.user) return errorResponse(res, 'Authentication required', 401);
  const isSuper = req.user.role === 'superadmin' || (process.env.SUPER_ADMIN_TELEGRAM_IDS || '').split(',').map(s => s.trim()).filter(Boolean).includes(String(req.user.telegramId));
  if (!isSuper) return errorResponse(res, 'Super admin access required', 403);
  req.user.role = 'superadmin';
  return next();
}

function optionalAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token || !config.jwt.secret) return next();
  jwt.verify(token, config.jwt.secret, { algorithms: ['HS256'] }, async (error, payload) => {
    if (!error && payload?.id) {
      try {
        const user = await User.findById(payload.id);
        if (user && (!user.status || user.status === 'active')) req.user = user;
      } catch (lookupError) {
        // Optional authentication must not fail the public request.
      }
    }
    return next();
  });
}

module.exports = { authenticate, requireAdmin, requireSuperAdmin, optionalAuth, generateToken };
