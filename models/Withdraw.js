const { initializeFirebase } = require('../firebase');
const COLLECTION = 'withdrawals';

async function create(data) {
  const { db } = initializeFirebase();
  const now = new Date().toISOString();
  const row = { userId: data.userId, amount: Number(data.amount) || 0, method: data.method || 'manual', details: data.details || {}, status: 'pending', createdAt: now, updatedAt: now };
  const ref = await db.collection(COLLECTION).add(row);
  return { id: ref.id, ...row };
}
async function findById(id) {
  const { db } = initializeFirebase();
  const doc = await db.collection(COLLECTION).doc(id).get();
  if (!doc.exists) return null;
  return { id: doc.id, ...doc.data() };
}
async function getByUser(userId, limit = 50) {
  const { db } = initializeFirebase();
  const snap = await db.collection(COLLECTION).where('userId', '==', userId).limit(limit).get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
async function getPending(limit = 50) {
  const { db } = initializeFirebase();
  const snap = await db.collection(COLLECTION).where('status', '==', 'pending').limit(limit).get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
async function getAll(limit = 100) {
  const { db } = initializeFirebase();
  const snap = await db.collection(COLLECTION).limit(limit).get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
async function update(id, data) {
  const { db } = initializeFirebase();
  await db.collection(COLLECTION).doc(id).update({ ...data, updatedAt: new Date().toISOString() });
  return findById(id);
}
module.exports = { create, findById, getByUser, getPending, getAll, update };
