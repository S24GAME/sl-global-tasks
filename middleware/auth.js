const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/User');
const { errorResponse } = require('../utils/helpers');
const { isAdminTelegramId } = require('../utils/telegramAuth');

function generateToken(user) {
  return jwt.sign(
    { id: user.id, telegramId: user.telegramId, role: user.role || 'user' },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn }
  );
}

async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return errorResponse(res, 'Authentication required', 401);
    const payload = jwt.verify(token, config.jwt.secret);
    const user = await User.findById(payload.id);
    if (!user) return errorResponse(res, 'User not found', 401);
    if (user.status === 'banned') return errorResponse(res, 'Account banned', 403);
    req.user = user;
    next();
  } catch (e) {
    return errorResponse(res, 'Invalid token', 401);
  }
}

function requireAdmin(req, res, next) {
  if (!req.user) return errorResponse(res, 'Authentication required', 401);
  const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin' || isAdminTelegramId(req.user.telegramId);
  if (!isAdmin) return errorResponse(res, 'Admin access required', 403);
  next();
}

function requireSuperAdmin(req, res, next) {
  if (!req.user) return errorResponse(res, 'Authentication required', 401);
  const isSuper = req.user.role === 'superadmin' || (process.env.SUPER_ADMIN_TELEGRAM_IDS || '').split(',').map(s => s.trim()).filter(Boolean).includes(String(req.user.telegramId));
  if (!isSuper) return errorResponse(res, 'Super admin access required', 403);
  req.user.role = 'superadmin';
  next();
}

function optionalAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next();
  jwt.verify(token, config.jwt.secret, async (err, payload) => {
    if (!err && payload) {
      try { req.user = await User.findById(payload.id); } catch (e) {}
    }
    next();
  });
}

module.exports = { authenticate, requireAdmin, requireSuperAdmin, optionalAuth, generateToken };
