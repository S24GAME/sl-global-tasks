const User = require('../models/User');
const Task = require('../models/Task');
const Notification = require('../models/Notification');
const { successResponse, errorResponse, sanitizeString } = require('../utils/helpers');

async function getDashboard(req, res) {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return errorResponse(res, 'User not found', 404);

    const activeTasks = await Task.getUserTasks(req.user.id, 'active');
    const completedTasks = await Task.getUserTasks(req.user.id, 'completed');
    const notifications = await Notification.getByUser(req.user.id, 10);

    return successResponse(res, {
      user: {
        id: user.id,
        firstName: user.firstName,
        username: user.username,
        photoUrl: user.photoUrl,
        role: user.role,
        wallet: user.wallet,
        trustScore: user.trustScore,
        completedTasks: user.completedTasks,
        referrals: user.referrals,
        referralCode: user.referralCode
      },
      stats: {
        activeTasks: activeTasks.length,
        completedTasks: completedTasks.length,
        balance: user.wallet?.balance || 0,
        trustScore: user.trustScore || 50
      },
      notifications: notifications.filter(n => !n.read).slice(0, 5)
    });
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function getProfile(req, res) {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return errorResponse(res, 'User not found', 404);
    return successResponse(res, {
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
      verifiedProofs: user.verifiedProofs,
      referrals: user.referrals,
      referralCode: user.referralCode,
      settings: user.settings,
      createdAt: user.createdAt
    });
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function updateSettings(req, res) {
  try {
    const { theme, notifications, language } = req.body;
    const user = await User.findById(req.user.id);
    if (!user) return errorResponse(res, 'User not found', 404);

    const settings = {
      ...user.settings,
      ...(theme && { theme: sanitizeString(theme, 20) }),
      ...(typeof notifications === 'boolean' && { notifications }),
      ...(language && { language: sanitizeString(language, 10) })
    };

    const updated = await User.update(req.user.id, { settings });
    return successResponse(res, { settings: updated.settings }, 'Settings updated');
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function getReferralInfo(req, res) {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return errorResponse(res, 'User not found', 404);
    return successResponse(res, {
      referralCode: user.referralCode,
      referrals: user.referrals || 0,
      referralLink: `https://t.me/${process.env.TELEGRAM_BOT_USERNAME || 'YourBot'}?start=${user.referralCode}`
    });
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function applyReferral(req, res) {
  try {
    const { code } = req.body;
    if (!code) return errorResponse(res, 'Referral code required', 400);

    const user = await User.findById(req.user.id);
    if (!user) return errorResponse(res, 'User not found', 404);
    if (user.referredBy) return errorResponse(res, 'Already referred', 400);

    // Find referrer by code - simplified search
    const allUsers = await User.getAll(500);
    const referrer = allUsers.find(u => u.referralCode === code && u.id !== user.id);
    if (!referrer) return errorResponse(res, 'Invalid referral code', 400);

    await User.update(user.id, { referredBy: referrer.id });
    await User.update(referrer.id, { referrals: (referrer.referrals || 0) + 1 });

    // Optional: small bonus
    try {
      await User.updateWallet(referrer.id, 0.1, 'earn');
    } catch (e) {}

    return successResponse(res, null, 'Referral applied successfully');
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

module.exports = {
  getDashboard,
  getProfile,
  updateSettings,
  getReferralInfo,
  applyReferral
};
