const express = require('express');
const router = express.Router();
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { authenticate, requireSuperAdmin } = require('../middleware/auth');
const { successResponse, errorResponse, sanitizeString } = require('../utils/helpers');

router.use(authenticate, requireSuperAdmin);

router.get('/admins', async (req, res) => {
  try {
    const users = await User.getAll(500);
    const admins = users.filter(u => u.role === 'admin' || u.role === 'superadmin');
    return successResponse(res, admins.map(u => ({
      id: u.id,
      telegramId: u.telegramId,
      username: u.username,
      role: u.role,
      status: u.status
    })));
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
});

router.post('/admins/:id/role', async (req, res) => {
  try {
    const { role } = req.body;
    if (!['user', 'admin', 'superadmin'].includes(role)) {
      return errorResponse(res, 'Invalid role', 400);
    }
    const user = await User.findById(req.params.id);
    if (!user) return errorResponse(res, 'User not found', 404);

    const updated = await User.update(user.id, { role });
    await AuditLog.create({
      action: 'set_role',
      actorId: req.user.id,
      actorRole: 'superadmin',
      targetType: 'user',
      targetId: user.id,
      details: { role },
      ip: req.ip
    });
    return successResponse(res, { id: updated.id, role: updated.role }, 'Role updated');
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
});

router.delete('/admins/:id', async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return errorResponse(res, 'User not found', 404);
    if (user.role === 'superadmin' && user.telegramId === req.user.telegramId) {
      return errorResponse(res, 'Cannot demote yourself this way', 400);
    }
    await User.update(user.id, { role: 'user' });
    await AuditLog.create({
      action: 'remove_admin',
      actorId: req.user.id,
      actorRole: 'superadmin',
      targetType: 'user',
      targetId: user.id,
      ip: req.ip
    });
    return successResponse(res, null, 'Admin removed');
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
});

module.exports = router;
