const rateLimit = require('express-rate-limit');
const config = require('../config');
const generalLimiter = rateLimit({ windowMs: config.rateLimit.windowMs, max: config.rateLimit.max, standardHeaders: true, legacyHeaders: false });
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, message: { success: false, message: 'Too many auth attempts' } });
const withdrawLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 20, message: { success: false, message: 'Too many withdraw requests' } });
const uploadLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 60 });
module.exports = { generalLimiter, authLimiter, withdrawLimiter, uploadLimiter };
