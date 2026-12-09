const { initializeFirebase } = require('../firebase');
const { generateId, calculateTrustScore } = require('../utils/helpers');
const { isAdminTelegramId } = require('../utils/telegramAuth');
const COLLECTION = 'users';

async function findByTelegramId(telegramId) {
  const { db } = initializeFirebase();
  const snap = await db.collection(COLLECTION).where('telegramId', '==', String(telegramId)).limit(1).get();
  if (snap.empty) return null;
  const d = snap.docs[0];
  return { id: d.id, ...d.data() };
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

  const user = {
    telegramId: String(telegramUser.telegramId),
    firstName: telegramUser.firstName || '',
    lastName: telegramUser.lastName || '',
    username: telegramUser.username || '',
    languageCode: telegramUser.languageCode || 'en',
    isPremium: !!telegramUser.isPremium,
    role,
    status: 'active',
    trustScore: 50,
    honorScore: 50,
    aiScore: 50,
    completedTasks: 0,
    verifiedProofs: 0,
    rejectedProofs: 0,
    fraudFlags: 0,
    referrals: 0,
    referredBy: null,
    referralCode: generateId('REF'),
    wallet: { balance: 0, totalEarned: 0, totalWithdrawn: 0, totalPenalties: 0 },
    createdAt: now,
    updatedAt: now,
    lastActiveAt: now
  };
  const ref = await db.collection(COLLECTION).add(user);
  return { id: ref.id, ...user };
}

async function update(id, data) {
  const { db } = initializeFirebase();
  await db.collection(COLLECTION).doc(id).update({ ...data, updatedAt: new Date().toISOString() });
  return findById(id);
}

async function updateWallet(id, amount, type = 'earn') {
  const user = await findById(id);
  if (!user) throw new Error('User not found');
  let next = (user.wallet?.balance || 0) + amount;
  if (type === 'penalty' && next < 0) next = 0;
  else if (next < 0) throw new Error('Insufficient balance');
  const wallet = {
    ...(user.wallet || {}),
    balance: next,
    totalEarned: type === 'earn' ? (user.wallet?.totalEarned || 0) + Math.max(0, amount) : (user.wallet?.totalEarned || 0),
    totalWithdrawn: type === 'withdraw' ? (user.wallet?.totalWithdrawn || 0) + Math.abs(amount) : (user.wallet?.totalWithdrawn || 0),
    totalPenalties: type === 'penalty' ? (user.wallet?.totalPenalties || 0) + Math.abs(amount) : (user.wallet?.totalPenalties || 0)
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
  let score = 40 + Math.min(30, completed * 2) + Math.min(15, verified) + Math.round(successRate * 20) - Math.min(40, rejected * 4) - Math.min(30, fraud * 15);
  score = Math.max(0, Math.min(100, Math.round(score)));
  const honorScore = Math.max(0, Math.min(100, score + Math.min(10, (user.referrals || 0))));
  return update(id, { trustScore: score, honorScore, aiScore: user.aiScore != null ? user.aiScore : score });
}

module.exports = { findByTelegramId, findById, create, update, updateWallet, getAll, refreshTrustScore };
