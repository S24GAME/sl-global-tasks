const { initializeFirebase } = require('../firebase');
const { generateId } = require('../utils/helpers');

const COLLECTION = 'withdrawals';

async function create(userId, data) {
  const { db } = initializeFirebase();
  const now = new Date().toISOString();
  const withdrawal = {
    userId,
    amount: parseFloat(data.amount) || 0,
    currency: data.currency || 'USD',
    method: data.method || 'manual', // manual, binance, bkash, nagad, usdt
    accountDetails: data.accountDetails || {},
    status: 'pending',
    adminNotes: '',
    processedBy: null,
    processedAt: null,
    createdAt: now,
    updatedAt: now
  };
  const ref = await db.collection(COLLECTION).add(withdrawal);
  return { id: ref.id, ...withdrawal };
}

async function findById(id) {
  const { db } = initializeFirebase();
  const doc = await db.collection(COLLECTION).doc(id).get();
  if (!doc.exists) return null;
  return { id: doc.id, ...doc.data() };
}

async function getByUser(userId, limit = 50) {
  const { db } = initializeFirebase();
  const snap = await db.collection(COLLECTION)
    .where('userId', '==', userId)
    .limit(limit)
    .get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function getPending(limit = 50) {
  const { db } = initializeFirebase();
  const snap = await db.collection(COLLECTION)
    .where('status', '==', 'pending')
    .limit(limit)
    .get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function getAll(limit = 100) {
  const { db } = initializeFirebase();
  const snap = await db.collection(COLLECTION).limit(limit).get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function updateStatus(id, status, adminId, notes = '') {
  const { db } = initializeFirebase();
  const updateData = {
    status,
    adminNotes: notes,
    processedBy: adminId,
    processedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  await db.collection(COLLECTION).doc(id).update(updateData);
  return findById(id);
}

module.exports = {
  create,
  findById,
  getByUser,
  getPending,
  getAll,
  updateStatus
};
