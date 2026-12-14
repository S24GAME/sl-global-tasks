const User = require('../models/User');
const Task = require('../models/Task');
const { successResponse, errorResponse, sanitizeString } = require('../utils/helpers');
const config = require('../config');
const scoreService = require('../services/scoreService');

async function getDashboard(req, res) {
  try {
    const user = await User.findById(req.user.id);
    const myTasks = await Task.getUserTasks(req.user.id);
    return successResponse(res, {
      user,
      stats: {
        balance: user.wallet?.balance || 0,
        earned: user.wallet?.totalEarned || 0,
        trustScore: user.trustScore ?? 50,
        honorScore: user.honorScore ?? 100,
        userLevel: user.userLevel || 'Gold',
        completedTasks: user.completedTasks || 0,
        activeTasks: myTasks.filter(t => t.status === 'active').length,
        pendingTasks: myTasks.filter(t => t.status === 'pending_review').length
      }
    });
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function getProfile(req, res) {
  try {
    const user = await User.findById(req.user.id);
    return successResponse(res, user);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function updateSettings(req, res) {
  try {
    const allowed = {};

    if (req.body.firstName !== undefined) {
      allowed.firstName = sanitizeString(req.body.firstName, 100);
    }
    if (req.body.lastName !== undefined) {
      allowed.lastName = sanitizeString(req.body.lastName, 100);
    }
    if (req.body.languageCode !== undefined) {
      allowed.languageCode = sanitizeString(req.body.languageCode, 10);
    }

    if (Object.keys(allowed).length === 0) {
      return errorResponse(res, 'No valid settings provided', 400);
    }

    const user = await User.update(req.user.id, allowed);
    if (!user) return errorResponse(res, 'User not found', 404);

    return successResponse(res, user, 'Settings updated');
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function getReferral(req, res) {
  try {
    const user = await User.findById(req.user.id);
    const bot = config.telegram.botUsername || 'YourBot';
    const code = user.referralCode || '';
    return successResponse(res, {
      referralCode: code,
      referralLink: code ? `https://t.me/${bot}?start=${code}` : '',
      referrals: user.referrals || 0
    });
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function applyReferral(req, res) {
  try {
    const code = sanitizeString(req.body.code || '', 40);
    const user = await User.findById(req.user.id);
    if (user.referredBy) return errorResponse(res, 'Already referred', 400);
    const all = await User.getAll(500);
    const referrer = all.find(u => u.referralCode === code && u.id !== user.id);
    if (!referrer) return errorResponse(res, 'Invalid code', 404);
    await User.update(user.id, { referredBy: referrer.id });
    await User.update(referrer.id, { referrals: (referrer.referrals || 0) + 1 });
    await scoreService.applyEvent(referrer.id, 'referral_success');
    return successResponse(res, null, 'Referral applied');
  } catch (err) {
    return errorResponse(res, err.message, 400);
  }
}

module.exports = { getDashboard, getProfile, updateSettings, getReferral, applyReferral };
