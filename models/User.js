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
    honorScore: 100,
    userLevel: 'Gold',
    warningCount: 0,
    violationCount: 0,
    suspensionStatus: 'active',
    scoreHistory: [],
    lastScoreUpdate: now,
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
  // Scores are event-based now (services/scoreService.js). This legacy
  // helper only backfills spec defaults / level for older accounts and
  // must never overwrite Honor/Trust scores earned through events.
  const user = await findById(id);
  if (!user) return null;
  const trustScore = user.trustScore == null ? 50 : Math.max(0, Math.min(100, user.trustScore));
  const honorScore = user.honorScore == null ? 100 : Math.max(0, Math.min(100, user.honorScore));
  const userLevel = trustScore >= 90 ? 'Diamond' : trustScore >= 75 ? 'Platinum'
    : trustScore >= 50 ? 'Gold' : trustScore >= 25 ? 'Silver' : 'Bronze';
  return update(id, {
    trustScore, honorScore, userLevel,
    warningCount: user.warningCount || 0,
    violationCount: user.violationCount || 0,
    suspensionStatus: user.suspensionStatus || 'active',
    scoreHistory: Array.isArray(user.scoreHistory) ? user.scoreHistory : [],
    aiScore: user.aiScore != null ? user.aiScore : trustScore
  });
}

module.exports = { findByTelegramId, findById, create, update, updateWallet, getAll, refreshTrustScore };
