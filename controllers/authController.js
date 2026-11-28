const jwt = require('jsonwebtoken');
const { db, admin } = require('../firebase');
const { parseTelegramWebAppData } = require('../utils/telegramAuth');

const TOKEN_TTL = '30d';

function publicUser(data) {
  return {
    telegramId: data.telegramId,
    firstName: data.firstName || '',
    username: data.username || '',
    balance: data.balance || 0,
    trustScore: data.trustScore ?? 100,
    referralCount: data.referralCount || 0,
    completedTasks: data.completedTasks || [],
    createdAt: data.createdAt
  };
}

exports.publicUser = publicUser;

exports.login = async (req, res) => {
  try {
    const parsed = parseTelegramWebAppData(req.body.initData, process.env.BOT_TOKEN);
    if (!parsed) {
      return res.status(401).json({ success: false, message: 'Invalid Telegram authentication' });
    }

    // Identity comes only from the signed initData, never from the request body.
    const { id, first_name: firstName, username } = parsed.user;
    const telegramId = String(id);
    const now = new Date().toISOString();

    const referrerId = parsed.startParam.replace(/\D/g, '');
    const userRef = db.collection('users').doc(telegramId);
    const referrerRef =
      referrerId && referrerId !== telegramId ? db.collection('users').doc(referrerId) : null;

    const user = await db.runTransaction(async (t) => {
      const userSnap = await t.get(userRef);
      const referrerSnap = referrerRef && !userSnap.exists ? await t.get(referrerRef) : null;

      if (userSnap.exists) {
        const updates = { firstName: firstName || '', username: username || '', updatedAt: now };
        t.update(userRef, updates);
        return { ...userSnap.data(), ...updates };
      }

      const hasReferrer = Boolean(referrerSnap && referrerSnap.exists);
      const created = {
        telegramId: Number(id),
        firstName: firstName || '',
        username: username || '',
        balance: 0,
        trustScore: 100,
        referralCount: 0,
        completedTasks: [],
        referredBy: hasReferrer ? referrerId : null,
        createdAt: now,
        updatedAt: now
      };
      t.set(userRef, created);
      if (hasReferrer) {
        t.update(referrerRef, {
          referralCount: admin.firestore.FieldValue.increment(1),
          updatedAt: now
        });
      }
      return created;
    });

    const token = jwt.sign({ telegramId }, process.env.JWT_SECRET, { expiresIn: TOKEN_TTL });

    return res.json({ success: true, message: 'Login successful', token, user: publicUser(user) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Internal Server Error' });
  }
};
