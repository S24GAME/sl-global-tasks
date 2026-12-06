const Task = require('../models/Task');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { verifyProof } = require('../services/aiVerification');
const { runAutoVerification, applyVerificationResult } = require('../services/autoVerification');
const { successResponse, errorResponse, sanitizeString } = require('../utils/helpers');

async function listAvailable(req, res) {
  try {
    const tasks = await Task.getActive(50);
    const userTasks = await Task.getUserTasks(req.user.id);
    const takenIds = new Set(userTasks.map(ut => ut.taskId));

    const available = tasks.filter(t => !takenIds.has(t.id));
    return successResponse(res, available);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function listUserTasks(req, res) {
  try {
    const { status } = req.query;
    const tasks = await Task.getUserTasks(req.user.id, status || null);
    return successResponse(res, tasks);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function startTask(req, res) {
  try {
    const { taskId } = req.params;
    const userTask = await Task.assignToUser(taskId, req.user.id);
    return successResponse(res, userTask, 'Task started');
  } catch (err) {
    return errorResponse(res, err.message, 400);
  }
}

async function submitProof(req, res) {
  try {
    const { userTaskId } = req.params;
    const { proofUrl, proofType, proofText } = req.body;

    if (!proofUrl && !proofText) {
      return errorResponse(res, 'Proof URL or text required', 400);
    }

    const userTask = await Task.submitProof(userTaskId, {
      proofUrl: sanitizeString(proofUrl || '', 500),
      proofType: proofType || 'image',
      proofText: sanitizeString(proofText || '', 1000)
    });

    const task = userTask.task || await Task.findById(userTask.taskId);
    const user = await User.findById(req.user.id);

    let verification = null;
    let finalState = userTask;
    try {
      verification = await runAutoVerification({
        userTask,
        task,
        user,
        proofUrl,
        proofText,
        proofType: proofType || 'image'
      });
      finalState = await applyVerificationResult(userTaskId, verification);
    } catch (e) {
      console.warn('Auto verification error:', e.message);
      verification = { status: 'needs_review', result: 'Needs Manual Review', notes: e.message };
    }

    return successResponse(res, {
      ...finalState,
      verification
    }, verification?.result || 'Proof submitted');
  } catch (err) {
    return errorResponse(res, err.message, 400);
  }
}

// Admin: create task
async function createTask(req, res) {
  try {
    const { title, description, reward, type, proofRequired, proofType, category, maxCompletions, imageUrl } = req.body;
    if (!title || reward == null) {
      return errorResponse(res, 'Title and reward required', 400);
    }

    const task = await Task.create({
      title: sanitizeString(title, 200),
      description: sanitizeString(description || '', 2000),
      reward: parseFloat(reward),
      type: type || 'general',
      proofRequired: proofRequired !== false,
      proofType: proofType || 'image',
      category: category || 'general',
      maxCompletions: maxCompletions || null,
      imageUrl: imageUrl || '',
      createdBy: req.user.id
    });

    await AuditLog.create({
      action: 'create_task',
      actorId: req.user.id,
      actorRole: 'admin',
      targetType: 'task',
      targetId: task.id,
      details: { title: task.title, reward: task.reward },
      ip: req.ip
    });

    return successResponse(res, task, 'Task created', 201);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function updateTask(req, res) {
  try {
    const { id } = req.params;
    const updates = {};
    const allowed = ['title', 'description', 'reward', 'status', 'type', 'category', 'proofRequired', 'proofType', 'maxCompletions', 'imageUrl'];
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    if (updates.title) updates.title = sanitizeString(updates.title, 200);
    if (updates.description) updates.description = sanitizeString(updates.description, 2000);

    const task = await Task.update(id, updates);
    if (!task) return errorResponse(res, 'Task not found', 404);

    await AuditLog.create({
      action: 'update_task',
      actorId: req.user.id,
      actorRole: 'admin',
      targetType: 'task',
      targetId: id,
      details: updates,
      ip: req.ip
    });

    return successResponse(res, task, 'Task updated');
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function listAllTasks(req, res) {
  try {
    const tasks = await Task.getAll(100);
    return successResponse(res, tasks);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function getPendingProofs(req, res) {
  try {
    const proofs = await Task.getPendingProofs(50);
    return successResponse(res, proofs);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function reviewProof(req, res) {
  try {
    const { userTaskId } = req.params;
    const { decision, notes } = req.body;
    if (!['approve', 'reject'].includes(decision)) {
      return errorResponse(res, 'decision must be approve or reject', 400);
    }

    const result = await Task.reviewProof(userTaskId, decision, sanitizeString(notes || '', 500));

    // If approved, credit reward from parent task
    if (decision === 'approve') {
      let reward = result.reward || 0;
      if (!reward && result.taskId) {
        const parent = await Task.findById(result.taskId);
        reward = parent?.reward || 0;
      }
      if (reward > 0) {
        await User.updateWallet(result.userId, reward, 'earn');
        const user = await User.findById(result.userId);
        if (user) {
          await User.update(result.userId, {
            completedTasks: (user.completedTasks || 0) + 1,
            verifiedProofs: (user.verifiedProofs || 0) + 1
          });
          await User.refreshTrustScore(result.userId);
        }
      }
      result.rewardCredited = reward;
    } else {
      const user = await User.findById(result.userId);
      if (user) {
        await User.update(result.userId, {
          rejectedProofs: (user.rejectedProofs || 0) + 1
        });
        await User.refreshTrustScore(result.userId);
      }
    }

    await AuditLog.create({
      action: `proof_${decision}`,
      actorId: req.user.id,
      actorRole: 'admin',
      targetType: 'user_task',
      targetId: userTaskId,
      details: { notes },
      ip: req.ip
    });

    return successResponse(res, result, `Proof ${decision}d`);
  } catch (err) {
    return errorResponse(res, err.message, 400);
  }
}

async function aiReviewProof(req, res) {
  try {
    const { taskTitle, taskDescription, proofText, proofType } = req.body;

    const aiResult = await verifyProof({
      taskTitle: taskTitle || '',
      taskDescription: taskDescription || '',
      proofText: proofText || '',
      proofType: proofType || 'image'
    });

    return successResponse(res, aiResult);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

module.exports = {
  listAvailable,
  listUserTasks,
  startTask,
  submitProof,
  createTask,
  updateTask,
  listAllTasks,
  getPendingProofs,
  reviewProof,
  aiReviewProof
};
