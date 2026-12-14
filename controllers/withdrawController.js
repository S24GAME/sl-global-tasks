const Withdraw = require('../models/Withdraw');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { successResponse, errorResponse, sanitizeString } = require('../utils/helpers');
const scoreService = require('../services/scoreService');

async function requestWithdraw(req, res) {
  try {
    const amount = parseFloat(req.body.amount);
    if (!amount || amount < 1) return errorResponse(res, 'Minimum withdraw is $1', 400);
    const user = await User.findById(req.user.id);
    const scores = await scoreService.publicView(user);
    if (!scores.restrictions.canWithdraw) return errorResponse(res, 'Honor Score below 20 or account suspended: withdrawals are locked', 403);
    if ((user.wallet?.balance || 0) < amount) return errorResponse(res, 'Insufficient balance', 400);
    await User.updateWallet(req.user.id, -amount, 'withdraw');
    const w = await Withdraw.create({ userId: req.user.id, amount, method: req.body.method || 'manual', details: req.body.details || {} });
    return successResponse(res, w, 'Withdraw requested', 201);
  } catch (err) { return errorResponse(res, err.message, 400); }
}

async function getMy(req, res) {
  try { return successResponse(res, await Withdraw.getByUser(req.user.id)); }
  catch (err) { return errorResponse(res, err.message, 500); }
}

async function getAll(req, res) {
  try { return successResponse(res, await Withdraw.getAll(100)); }
  catch (err) { return errorResponse(res, err.message, 500); }
}

async function getPending(req, res) {
  try { return successResponse(res, await Withdraw.getPending(50)); }
  catch (err) { return errorResponse(res, err.message, 500); }
}

async function processWithdraw(req, res) {
  try {
    const { decision, notes } = req.body;
    const w = await Withdraw.findById(req.params.id);
    if (!w) return errorResponse(res, 'Not found', 404);
    if (w.status !== 'pending') return errorResponse(res, 'Already processed', 400);
    if (decision === 'reject') {
      await User.updateWallet(w.userId, w.amount, 'earn');
      await Withdraw.update(w.id, { status: 'rejected', adminNotes: sanitizeString(notes || '', 500) });
    } else {
      await Withdraw.update(w.id, { status: 'approved', adminNotes: sanitizeString(notes || '', 500) });
    }
    await AuditLog.create({ action: `withdraw_${decision || 'approve'}`, actorId: req.user.id, actorRole: 'admin', targetType: 'withdraw', targetId: w.id, ip: req.ip });
    return successResponse(res, await Withdraw.findById(w.id), 'Processed');
  } catch (err) { return errorResponse(res, err.message, 400); }
}

module.exports = { requestWithdraw, getMy, getMyWithdrawals: getMy, getAll, getPending, processWithdraw };
