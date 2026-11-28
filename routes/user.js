const express = require('express');
const { db } = require('../firebase');
const verifyToken = require('../middleware/auth');
const { publicUser } = require('../controllers/authController');

const router = express.Router();

async function loadUser(req, res) {
  const snap = await db.collection('users').doc(req.user.telegramId).get();
  if (!snap.exists) {
    res.status(404).json({ success: false, message: 'User not found' });
    return null;
  }
  return snap.data();
}

async function loadHistory(telegramId, limit) {
  const snap = await db
    .collection('users')
    .doc(telegramId)
    .collection('history')
    .orderBy('createdAt', 'desc')
    .limit(limit)
    .get();
  return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

function serverError(res, err) {
  console.error(err);
  return res.status(500).json({ success: false, message: 'Server Error' });
}

// GET /api/user/profile
router.get('/profile', verifyToken, async (req, res) => {
  try {
    const user = await loadUser(req, res);
    if (!user) return;
    return res.json({ success: true, user: publicUser(user) });
  } catch (err) {
    return serverError(res, err);
  }
});

// GET /api/user/wallet — balance plus recent earnings
router.get('/wallet', verifyToken, async (req, res) => {
  try {
    const user = await loadUser(req, res);
    if (!user) return;

    const history = await loadHistory(req.user.telegramId, 100);
    const earnings = history.filter((item) => item.status === 'approved');
    const totalEarned = earnings.reduce((sum, item) => sum + (item.reward || 0), 0);

    return res.json({
      success: true,
      balance: user.balance || 0,
      totalEarned,
      completedCount: (user.completedTasks || []).length,
      transactions: earnings.slice(0, 20)
    });
  } catch (err) {
    return serverError(res, err);
  }
});

// GET /api/user/referral
router.get('/referral', verifyToken, async (req, res) => {
  try {
    const user = await loadUser(req, res);
    if (!user) return;

    const telegramId = req.user.telegramId;
    const base = process.env.REFERRAL_LINK_BASE || '';
    const referredSnap = await db
      .collection('users')
      .where('referredBy', '==', telegramId)
      .limit(50)
      .get();

    return res.json({
      success: true,
      referralCode: telegramId,
      link: base ? `${base}${telegramId}` : null,
      referralCount: user.referralCount || 0,
      referrals: referredSnap.docs.map((doc) => ({
        firstName: doc.data().firstName || '',
        username: doc.data().username || '',
        joinedAt: doc.data().createdAt
      }))
    });
  } catch (err) {
    return serverError(res, err);
  }
});

// GET /api/user/history — every submission, approved or rejected
router.get('/history', verifyToken, async (req, res) => {
  try {
    const user = await loadUser(req, res);
    if (!user) return;
    const history = await loadHistory(req.user.telegramId, 50);
    return res.json({ success: true, history });
  } catch (err) {
    return serverError(res, err);
  }
});

module.exports = router;
