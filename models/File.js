const { initializeFirebase } = require('../firebase');
const { generateId } = require('../utils/helpers');

const COLLECTION = 'files';

async function create(data) {
  const { db } = initializeFirebase();
  const now = new Date().toISOString();
  const file = {
    userId: data.userId,
    originalName: data.originalName || '',
    filename: data.filename || '',
    path: data.path || '',
    url: data.url || '',
    thumbnailUrl: data.thumbnailUrl || '',
    mimeType: data.mimeType || '',
    size: data.size || 0,
    type: data.type || 'image', // image, video, document
    category: data.category || 'general', // proof, avatar, banner, general
    relatedId: data.relatedId || null, // taskId, etc.
    downloads: 0,
    status: 'active',
    createdAt: now,
    updatedAt: now
  };
  const ref = await db.collection(COLLECTION).add(file);
  return { id: ref.id, ...file };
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

async function getAll(limit = 100) {
  const { db } = initializeFirebase();
  const snap = await db.collection(COLLECTION).limit(limit).get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function incrementDownloads(id) {
  const file = await findById(id);
  if (!file) return null;
  const { db } = initializeFirebase();
  await db.collection(COLLECTION).doc(id).update({
    downloads: (file.downloads || 0) + 1,
    updatedAt: new Date().toISOString()
  });
  return findById(id);
}

async function remove(id) {
  const { db } = initializeFirebase();
  await db.collection(COLLECTION).doc(id).update({
    status: 'deleted',
    updatedAt: new Date().toISOString()
  });
  return true;
}

module.exports = {
  create,
  findById,
  getByUser,
  getAll,
  incrementDownloads,
  remove
};
