const { initializeFirebase } = require('../firebase');
const { generateId, calculateTrustScore } = require('../utils/helpers');
const { isAdminTelegramId } = require('../utils/telegramAuth');

const COLLECTION = 'users';

async function findByTelegramId(telegramId) {
  const { db } = initializeFirebase();
  const snap = await db.collection(COLLECTION).where('telegramId', '==', String(telegramId)).limit(1).get();
  if (snap.empty) return null;
  const doc = snap.docs[0];
  return { id: doc.id, ...doc.data() };
}

async function findById(id) {
  const { db } = initializeFirebase();
  const doc = await db.collection(COLLECTION).doc(id).get();
  if (!doc.exists) return null;
  return { id: doc.id, ...doc.data() };
}

async function create(telegramUser) {
  const { db } = initializeFirebase();
  const now = new Date().toISOString();
  const superIds = (process.env.SUPER_ADMIN_TELEGRAM_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
  let role = 'user';
  if (superIds.includes(String(telegramUser.telegramId))) role = 'superadmin';
  else if (isAdminTelegramId(telegramUser.telegramId)) role = 'admin';

  const userData = {
    telegramId: String(telegramUser.telegramId),
    firstName: telegramUser.firstName || '',
    lastName: telegramUser.lastName || '',
    username: telegramUser.username || '',
    photoUrl: telegramUser.photoUrl || '',
    languageCode: telegramUser.languageCode || 'en',
    isPremium: !!telegramUser.isPremium,
    role,
    wallet: {
      balance: 0,
      currency: 'USD',
      totalEarned: 0,
      totalWithdrawn: 0
    },
    trustScore: 50,
    honorScore: 50,
    aiScore: 50,
    completedTasks: 0,
    verifiedProofs: 0,
    rejectedProofs: 0,
    referrals: 0,
    referralCode: generateId('REF'),
    referredBy: null,
    withdrawalsApproved: 0,
    fraudFlags: 0,
    accountAgeDays: 0,
    status: 'active',
    lastActiveAt: now,
    createdAt: now,
    updatedAt: now,
    settings: {
      theme: 'dark',
      notifications: true,
      language: telegramUser.languageCode || 'en'
    }
  };

  const ref = await db.collection(COLLECTION).add(userData);
  return { id: ref.id, ...userData };
}

async function update(id, data) {
  const { db } = initializeFirebase();
  const updateData = {
    ...data,
    updatedAt: new Date().toISOString()
  };
  await db.collection(COLLECTION).doc(id).update(updateData);
  return findById(id);
}

async function updateWallet(id, amount, type = 'earn') {
  const user = await findById(id);
  if (!user) throw new Error('User not found');

  const balance = (user.wallet?.balance || 0) + amount;
  if (balance < 0) throw new Error('Insufficient balance');

  const wallet = {
    ...user.wallet,
    balance,
    totalEarned: type === 'earn' ? (user.wallet?.totalEarned || 0) + Math.max(0, amount) : (user.wallet?.totalEarned || 0),
    totalWithdrawn: type === 'withdraw' ? (user.wallet?.totalWithdrawn || 0) + Math.abs(amount) : (user.wallet?.totalWithdrawn || 0)
  };

  return update(id, { wallet });
}

async function getAll(limit = 100) {
  const { db } = initializeFirebase();
  const snap = await db.collection(COLLECTION).limit(limit).get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function refreshTrustScore(id) {
  const user = await findById(id);
  if (!user) return null;
  const completed = user.completedTasks || 0;
  const rejected = user.rejectedProofs || 0;
  const verified = user.verifiedProofs || 0;
  const fraud = user.fraudFlags || 0;
  const total = completed + rejected || 1;
  const successRate = completed / total;
  let score = 40
    + Math.min(30, completed * 2)
    + Math.min(15, verified)
    + Math.round(successRate * 20)
    - Math.min(40, rejected * 4)
    - Math.min(30, fraud * 15);
  score = Math.max(0, Math.min(100, Math.round(score)));
  const honorScore = Math.max(0, Math.min(100, score + Math.min(10, (user.referrals || 0))));
  const aiScore = user.aiScore != null ? user.aiScore : score;
  return update(id, { trustScore: score, honorScore, aiScore });
}

module.exports = {
  findByTelegramId,
  findById,
  create,
  update,
  updateWallet,
  getAll,
  refreshTrustScore
};
