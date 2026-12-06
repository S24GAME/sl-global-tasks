const { initializeFirebase } = require('../firebase');

const COLLECTION = 'support_tickets';

async function create(data) {
  const { db } = initializeFirebase();
  const now = new Date().toISOString();
  const ticket = {
    userId: data.userId,
    subject: data.subject || '',
    message: data.message || '',
    status: 'open',
    priority: data.priority || 'normal',
    adminReply: '',
    createdAt: now,
    updatedAt: now
  };
  const ref = await db.collection(COLLECTION).add(ticket);
  return { id: ref.id, ...ticket };
}

async function getByUser(userId, limit = 50) {
  const { db } = initializeFirebase();
  const snap = await db.collection(COLLECTION).where('userId', '==', userId).limit(limit).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

async function getOpen(limit = 50) {
  const { db } = initializeFirebase();
  const snap = await db.collection(COLLECTION).where('status', '==', 'open').limit(limit).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

async function reply(id, adminReply, status = 'answered') {
  const { db } = initializeFirebase();
  await db.collection(COLLECTION).doc(id).update({
    adminReply,
    status,
    updatedAt: new Date().toISOString()
  });
  const doc = await db.collection(COLLECTION).doc(id).get();
  return { id: doc.id, ...doc.data() };
}

module.exports = { create, getByUser, getOpen, reply };
