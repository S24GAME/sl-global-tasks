const { initializeFirebase } = require('../firebase');

const COLLECTION = 'notifications';

async function create(data) {
  const { db } = initializeFirebase();
  const now = new Date().toISOString();
  const notification = {
    userId: data.userId || null, // null = broadcast
    title: data.title || '',
    message: data.message || '',
    type: data.type || 'info', // info, success, warning, error, system
    link: data.link || '',
    read: false,
    createdBy: data.createdBy || null,
    createdAt: now
  };
  const ref = await db.collection(COLLECTION).add(notification);
  return { id: ref.id, ...notification };
}

async function getByUser(userId, limit = 50) {
  const { db } = initializeFirebase();
  // Get user-specific + broadcasts
  const snap = await db.collection(COLLECTION)
    .where('userId', 'in', [userId, null])
    .limit(limit)
    .get()
    .catch(async () => {
      // Fallback if 'in' with null not supported in mock
      const all = await db.collection(COLLECTION).limit(limit).get();
      return {
        docs: all.docs.filter(d => {
          const u = d.data().userId;
          return u === userId || u === null;
        })
      };
    });
  return (snap.docs || []).map(d => ({ id: d.id, ...d.data() }));
}

async function markRead(id, userId) {
  const { db } = initializeFirebase();
  const doc = await db.collection(COLLECTION).doc(id).get();
  if (!doc.exists) return null;
  const data = doc.data();
  if (data.userId && data.userId !== userId) return null;
  await db.collection(COLLECTION).doc(id).update({ read: true });
  return { id, ...data, read: true };
}

async function markAllRead(userId) {
  const notifications = await getByUser(userId, 100);
  const { db } = initializeFirebase();
  for (const n of notifications) {
    if (!n.read && (n.userId === userId || n.userId === null)) {
      await db.collection(COLLECTION).doc(n.id).update({ read: true });
    }
  }
  return true;
}

async function broadcast(title, message, type = 'info', createdBy = null) {
  return create({
    userId: null,
    title,
    message,
    type,
    createdBy
  });
}

module.exports = {
  create,
  getByUser,
  markRead,
  markAllRead,
  broadcast
};
