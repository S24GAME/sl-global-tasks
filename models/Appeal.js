const { initializeFirebase } = require('../firebase');
const COLLECTION = 'appeals';
async function create(data) {
  const { db } = initializeFirebase();
  const now = new Date().toISOString();
  const doc = { userId: data.userId, taskId: data.taskId || null, userTaskId: data.userTaskId || null, type: data.type || 'refund', reason: data.reason || '', amount: Number(data.amount) || 0, status: data.status || 'open', adminNotes: '', createdAt: now, updatedAt: now };
  const ref = await db.collection(COLLECTION).add(doc);
  return { id: ref.id, ...doc };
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
async function getOpen(limit = 50) {
  const { db } = initializeFirebase();
  const snap = await db.collection(COLLECTION).where('status', '==', 'open').limit(limit).get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
async function resolve(id, status, adminNotes = '') {
  const { db } = initializeFirebase();
  await db.collection(COLLECTION).doc(id).update({ status, adminNotes, resolvedAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  return findById(id);
}
module.exports = { create, findById, getByUser, getOpen, resolve };
