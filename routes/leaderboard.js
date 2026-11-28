const express = require('express');
const { db } = require('../firebase');
const verifyToken = require('../middleware/auth');

const router = express.Router();

// GET /api/leaderboard — top earners plus the caller's own rank
router.get('/', verifyToken, async (req, res) => {
  try {
    const telegramId = req.user.telegramId;

    const [topSnap, meSnap] = await Promise.all([
      db.collection('users').orderBy('balance', 'desc').limit(20).get(),
      db.collection('users').doc(telegramId).get()
    ]);

    const leaders = topSnap.docs.map((doc, index) => {
      const data = doc.data();
      return {
        rank: index + 1,
        firstName: data.firstName || '',
        username: data.username || '',
        balance: data.balance || 0,
        isMe: doc.id === telegramId
      };
    });

    let me = null;
    if (meSnap.exists) {
      const balance = meSnap.data().balance || 0;
      const ahead = await db.collection('users').where('balance', '>', balance).count().get();
      me = { rank: ahead.data().count + 1, balance };
    }

    return res.json({ success: true, leaders, me });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Failed to load leaderboard' });
  }
});

module.exports = router;
