const { initializeFirebase } = require('../firebase');
const COLLECTION = 'notifications';
async function create(data) {
  const { db } = initializeFirebase();
  const now = new Date().toISOString();
  const n = { userId: data.userId || null, title: data.title || '', message: data.message || '', type: data.type || 'info', link: data.link || '', read: false, createdBy: data.createdBy || null, createdAt: now };
  const ref = await db.collection(COLLECTION).add(n);
  return { id: ref.id, ...n };
}
async function getByUser(userId, limit = 50) {
  const { db } = initializeFirebase();
  try {
    const snap = await db.collection(COLLECTION).where('userId', '==', userId).limit(limit).get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (e) {
    const all = await db.collection(COLLECTION).limit(limit).get();
    return all.docs.map(d => ({ id: d.id, ...d.data() })).filter(n => n.userId === userId || n.userId == null);
  }
}
async function broadcast(title, message, type = 'info', createdBy = null) {
  return create({ userId: null, title, message, type, createdBy });
}
module.exports = { create, getByUser, broadcast };
