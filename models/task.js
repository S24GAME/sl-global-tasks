const cache = require('../utils/cache');
const { initializeFirebase } = require('../firebase');
const { generateId } = require('../utils/helpers');

const COLLECTION = 'tasks';
const USER_TASKS = 'user_tasks';

async function create(taskData) {
  cache.clear();
  const { db } = initializeFirebase();
  const now = new Date().toISOString();
  const data = {
    title: taskData.title || '',
    description: taskData.description || '',
    reward: parseFloat(taskData.reward) || 0,
    currency: taskData.currency || 'USD',
    type: taskData.type || 'general',
    platform: taskData.platform || taskData.category || 'general',
    taskType: taskData.taskType || taskData.type || 'manual',
    requirements: taskData.requirements || [],
    proofRequired: taskData.proofRequired !== false,
    proofType: taskData.proofType || 'image', // image, video, text, link
    maxCompletions: taskData.maxCompletions || null,
    currentCompletions: 0,
    status: taskData.status || 'active',
    category: taskData.category || 'general',
    imageUrl: taskData.imageUrl || '',
    createdBy: taskData.createdBy || null,
    expiresAt: taskData.expiresAt || null,
    createdAt: now,
    updatedAt: now
  };
  const ref = await db.collection(COLLECTION).add(data);
  return { id: ref.id, ...data };
}

async function findById(id) {
  const { db } = initializeFirebase();
  const doc = await db.collection(COLLECTION).doc(id).get();
  if (!doc.exists) return null;
  return { id: doc.id, ...doc.data() };
}

async function getActive(limit = 50) {
  const key = `tasks_active_${limit}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const { db } = initializeFirebase();
  const snap = await db.collection(COLLECTION)
    .where('status', '==', 'active')
    .limit(limit)
    .get();
  const rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  cache.set(key, rows, 15000);
  return rows;
}

async function getAll(limit = 100) {
  const { db } = initializeFirebase();
  const snap = await db.collection(COLLECTION).limit(limit).get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function update(id, data) {
  cache.clear();
  const { db } = initializeFirebase();
  await db.collection(COLLECTION).doc(id).update({
    ...data,
    updatedAt: new Date().toISOString()
  });
  return findById(id);
}

async function assignToUser(taskId, userId) {
  const { db } = initializeFirebase();
  const task = await findById(taskId);
  if (!task || task.status !== 'active') throw new Error('Task not available');

  const now = new Date().toISOString();
  const userTask = {
    taskId,
    userId,
    status: 'active',
    proofUrl: null,
    proofType: null,
    aiScore: null,
    aiNotes: null,
    adminNotes: null,
    reward: task.reward,
    startedAt: now,
    completedAt: null,
    reviewedAt: null,
    createdAt: now,
    updatedAt: now
  };
  const ref = await db.collection(USER_TASKS).add(userTask);
  return { id: ref.id, ...userTask, task };
}

async function getUserTasks(userId, status = null) {
  const { db } = initializeFirebase();
  let query = db.collection(USER_TASKS).where('userId', '==', userId);
  if (status) query = query.where('status', '==', status);
  const snap = await query.limit(100).get();
  const tasks = [];
  for (const d of snap.docs) {
    const ut = { id: d.id, ...d.data() };
    const task = await findById(ut.taskId);
    tasks.push({ ...ut, task });
  }
  return tasks;
}

async function submitProof(userTaskId, proofData) {
  const { db } = initializeFirebase();
  const doc = await db.collection(USER_TASKS).doc(userTaskId).get();
  if (!doc.exists) throw new Error('User task not found');
  const data = doc.data();
  if (data.status !== 'active') throw new Error('Task not in active state');

  await db.collection(USER_TASKS).doc(userTaskId).update({
    status: 'pending_review',
    proofUrl: proofData.proofUrl,
    proofType: proofData.proofType || 'image',
    proofText: proofData.proofText || '',
    submittedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });
  return { id: userTaskId, ...data, status: 'pending_review' };
}

async function reviewProof(userTaskId, decision, notes = '', aiResult = null) {
  const { db } = initializeFirebase();
  const doc = await db.collection(USER_TASKS).doc(userTaskId).get();
  if (!doc.exists) throw new Error('User task not found');

  const status = decision === 'approve' ? 'completed' : 'rejected';
  const updateData = {
    status,
    adminNotes: notes,
    reviewedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  if (aiResult) {
    updateData.aiScore = aiResult.score;
    updateData.aiNotes = aiResult.notes;
  }
  if (status === 'completed') {
    updateData.completedAt = new Date().toISOString();
  }

  await db.collection(USER_TASKS).doc(userTaskId).update(updateData);
  return { id: userTaskId, ...doc.data(), ...updateData };
}

async function getPendingProofs(limit = 50) {
  const { db } = initializeFirebase();
  const snap = await db.collection(USER_TASKS)
    .where('status', '==', 'pending_review')
    .limit(limit)
    .get();
  const results = [];
  for (const d of snap.docs) {
    const ut = { id: d.id, ...d.data() };
    const task = await findById(ut.taskId);
    results.push({ ...ut, task });
  }
  return results;
}

module.exports = {
  create,
  findById,
  getActive,
  getAll,
  update,
  assignToUser,
  getUserTasks,
  submitProof,
  reviewProof,
  getPendingProofs
};
