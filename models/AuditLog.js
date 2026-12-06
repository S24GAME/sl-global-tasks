const { initializeFirebase } = require('../firebase');

const COLLECTION = 'audit_logs';

async function create(data) {
  const { db } = initializeFirebase();
  const log = {
    action: data.action || '',
    actorId: data.actorId || null,
    actorRole: data.actorRole || 'system',
    targetType: data.targetType || '',
    targetId: data.targetId || null,
    details: data.details || {},
    ip: data.ip || '',
    userAgent: data.userAgent || '',
    createdAt: new Date().toISOString()
  };
  const ref = await db.collection(COLLECTION).add(log);
  return { id: ref.id, ...log };
}

async function getRecent(limit = 100) {
  const { db } = initializeFirebase();
  const snap = await db.collection(COLLECTION).limit(limit).get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

module.exports = { create, getRecent };
