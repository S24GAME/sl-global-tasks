const { initializeFirebase } = require('../firebase');
const COLLECTION = 'files';
async function create(data) {
  const { db } = initializeFirebase();
  const now = new Date().toISOString();
  const row = { ...data, createdAt: now };
  const ref = await db.collection(COLLECTION).add(row);
  return { id: ref.id, ...row };
}
async function getByUser(userId, limit = 50) {
  const { db } = initializeFirebase();
  const snap = await db.collection(COLLECTION).where('userId', '==', userId).limit(limit).get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
async function getAll(limit = 100) {
  const { db } = initializeFirebase();
  const snap = await db.collection(COLLECTION).limit(limit).get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
async function findById(id) {
  const { db } = initializeFirebase();
  const doc = await db.collection(COLLECTION).doc(id).get();
  if (!doc.exists) return null;
  return { id: doc.id, ...doc.data() };
}
async function incrementDownloads(id) {
  const file = await findById(id);
  if (!file) return null;
  const { db } = initializeFirebase();
  await db.collection(COLLECTION).doc(id).update({ downloads: (file.downloads || 0) + 1 });
  return findById(id);
}
module.exports = { create, getByUser, getAll, findById, incrementDownloads };

