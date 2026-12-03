const express = require('express');
const fs = require('fs');
const { db, admin } = require('../firebase');
const verifyToken = require('../middleware/auth');
const upload = require('../middleware/upload');
const { verifyTask } = require('../services/gemini');

const router = express.Router();

// Keys of "userId:taskId" currently being verified, to block parallel double submits.
const inFlight = new Set();

function handleUpload(req, res, next) {
  upload.single('proofImage')(req, res, (err) => {
    if (!err) return next();
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'Image must be 5MB or smaller' : err.message;
    return res.status(400).json({ success: false, message });
  });
}

function removeFile(file) {
  if (file && fs.existsSync(file.path)) fs.unlink(file.path, () => {});
}

// GET /api/tasks — live task list with a per-user "completed" flag
router.get('/', verifyToken, async (req, res) => {
  try {
    const [userSnap, tasksSnap] = await Promise.all([
      db.collection('users').doc(req.user.telegramId).get(),
      db.collection('tasks').get()
    ]);
    if (!userSnap.exists) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const done = new Set((userSnap.data().completedTasks || []).map(String));
    const tasks = tasksSnap.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .filter((task) => task.active !== false)
      .map((task) => ({ ...task, completed: done.has(task.id) }));

    return res.json({ success: true, tasks });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Failed to load tasks' });
  }
});

// POST /api/tasks/complete — multipart: taskId, proofText, proofImage
router.post('/complete', verifyToken, handleUpload, async (req, res) => {
  const telegramId = req.user.telegramId;
  const taskId = String(req.body.taskId || '').trim();
  const proofText = String(req.body.proofText || '').trim().slice(0, 1000);
  const lockKey = `${telegramId}:${taskId}`;
  let locked = false;

  try {
    if (!taskId || taskId.includes('/')) {
      return res.status(400).json({ success: false, message: 'Valid taskId required' });
    }
    if (!proofText && !req.file) {
      return res.status(400).json({ success: false, message: 'Provide proof text or a screenshot' });
    }
    if (inFlight.has(lockKey)) {
      return res.status(409).json({ success: false, message: 'This task is already being verified' });
    }
    inFlight.add(lockKey);
    locked = true;

    const userRef = db.collection('users').doc(telegramId);
    const taskRef = db.collection('tasks').doc(taskId);
    const [userSnap, taskSnap] = await Promise.all([userRef.get(), taskRef.get()]);

    if (!userSnap.exists) return res.status(404).json({ success: false, message: 'User not found' });
    if (!taskSnap.exists || taskSnap.data().active === false) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }

    const task = taskSnap.data();
    if ((userSnap.data().completedTasks || []).map(String).includes(taskId)) {
      return res.status(400).json({ success: false, message: 'Task already completed' });
    }

    const ai = await verifyTask({
      taskTitle: task.title || '',
      taskDescription: task.description || '',
      proofText,
      imagePath: req.file ? req.file.path : null,
      mimeType: req.file ? req.file.mimetype : 'image/jpeg'
    });

    // The AI service being down is not the user's fault: no penalty, no reward.
    if (ai.error) {
      return res.status(503).json({
        success: false,
        message: 'Verification is temporarily unavailable, please try again'
      });
    }

    const now = new Date().toISOString();
    const reward = Number(task.reward) || 0;
    const historyRef = userRef.collection('history').doc();

    const outcome = await db.runTransaction(async (t) => {
      const snap = await t.get(userRef);
      const user = snap.data();

      if ((user.completedTasks || []).map(String).includes(taskId)) {
        return { duplicate: true };
      }

      const baseTrust = user.trustScore ?? 100;
      const entry = {
        taskId,
        taskTitle: task.title || '',
        score: ai.score,
        reason: ai.reason,
        createdAt: now
      };

      if (!ai.approved) {
        const trustScore = Math.max(0, baseTrust - 5);
        t.update(userRef, { trustScore, updatedAt: now });
        t.set(historyRef, { ...entry, status: 'rejected', reward: 0 });
        return { approved: false, trustScore };
      }

      const trustScore = Math.min(100, baseTrust + 1);
      const balance = (user.balance || 0) + reward;
      t.update(userRef, {
        balance,
        trustScore,
        completedTasks: [...(user.completedTasks || []), taskId],
        updatedAt: now
      });
      t.set(historyRef, { ...entry, status: 'approved', reward });
      t.update(taskRef, { completedCount: admin.firestore.FieldValue.increment(1) });
      return { approved: true, trustScore, balance };
    });

    if (outcome.duplicate) {
      return res.status(400).json({ success: false, message: 'Task already completed' });
    }

    const verdict = { approved: ai.approved, score: ai.score, reason: ai.reason };

    if (!outcome.approved) {
      return res.status(400).json({
        success: false,
        message: ai.reason || 'Proof was not accepted',
        trustScore: outcome.trustScore,
        ai: verdict
      });
    }

    return res.json({
      success: true,
      reward,
      balance: outcome.balance,
      trustScore: outcome.trustScore,
      ai: verdict
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Failed to complete task' });
  } finally {
    if (locked) inFlight.delete(lockKey);
    removeFile(req.file);
  }
});

module.exports = router;
