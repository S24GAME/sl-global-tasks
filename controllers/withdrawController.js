const Withdraw = require('../models/Withdraw');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { successResponse, errorResponse, sanitizeString } = require('../utils/helpers');

const MIN_WITHDRAW = 1;
const MAX_WITHDRAW = 10000;

async function requestWithdraw(req, res) {
  try {
    const { amount, method, accountDetails } = req.body;
    const numAmount = parseFloat(amount);

    if (!numAmount || numAmount < MIN_WITHDRAW) {
      return errorResponse(res, `Minimum withdraw is $${MIN_WITHDRAW}`, 400);
    }
    if (numAmount > MAX_WITHDRAW) {
      return errorResponse(res, `Maximum withdraw is $${MAX_WITHDRAW}`, 400);
    }

    const user = await User.findById(req.user.id);
    if (!user) return errorResponse(res, 'User not found', 404);

    const balance = user.wallet?.balance || 0;
    if (numAmount > balance) {
      return errorResponse(res, 'Insufficient balance', 400);
    }

    if (user.trustScore < 30) {
      return errorResponse(res, 'Trust score too low for withdrawals', 403);
    }

    // Deduct balance immediately (hold)
    await User.updateWallet(req.user.id, -numAmount, 'withdraw');

    const withdrawal = await Withdraw.create(req.user.id, {
      amount: numAmount,
      method: sanitizeString(method || 'manual', 30),
      accountDetails: accountDetails || {}
    });

    await AuditLog.create({
      action: 'withdraw_request',
      actorId: req.user.id,
      actorRole: 'user',
      targetType: 'withdrawal',
      targetId: withdrawal.id,
      details: { amount: numAmount, method },
      ip: req.ip
    });

    return successResponse(res, withdrawal, 'Withdraw request submitted', 201);
  } catch (err) {
    return errorResponse(res, err.message, 400);
  }
}

async function getMyWithdrawals(req, res) {
  try {
    const list = await Withdraw.getByUser(req.user.id);
    return successResponse(res, list);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function getPending(req, res) {
  try {
    const list = await Withdraw.getPending(50);
    // Enrich with user info
    const enriched = [];
    for (const w of list) {
      const user = await User.findById(w.userId);
      enriched.push({
        ...w,
        user: user ? {
          id: user.id,
          username: user.username,
          firstName: user.firstName,
          trustScore: user.trustScore
        } : null
      });
    }
    return successResponse(res, enriched);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function getAll(req, res) {
  try {
    const list = await Withdraw.getAll(100);
    return successResponse(res, list);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function processWithdraw(req, res) {
  try {
    const { id } = req.params;
    const { decision, notes } = req.body;

    if (!['approve', 'reject'].includes(decision)) {
      return errorResponse(res, 'decision must be approve or reject', 400);
    }

    const withdrawal = await Withdraw.findById(id);
    if (!withdrawal) return errorResponse(res, 'Withdrawal not found', 404);
    if (withdrawal.status !== 'pending') {
      return errorResponse(res, 'Withdrawal already processed', 400);
    }

    const status = decision === 'approve' ? 'approved' : 'rejected';
    const updated = await Withdraw.updateStatus(id, status, req.user.id, sanitizeString(notes || '', 500));

    if (decision === 'reject') {
      // Refund balance
      await User.updateWallet(withdrawal.userId, withdrawal.amount, 'earn');
    } else {
      const user = await User.findById(withdrawal.userId);
      if (user) {
        await User.update(withdrawal.userId, {
          withdrawalsApproved: (user.withdrawalsApproved || 0) + 1
        });
      }
    }

    await AuditLog.create({
      action: `withdraw_${decision}`,
      actorId: req.user.id,
      actorRole: 'admin',
      targetType: 'withdrawal',
      targetId: id,
      details: { notes, amount: withdrawal.amount },
      ip: req.ip
    });

    return successResponse(res, updated, `Withdrawal ${decision}d`);
  } catch (err) {
    return errorResponse(res, err.message, 400);
  }
}

module.exports = {
  requestWithdraw,
  getMyWithdrawals,
  getPending,
  getAll,
  processWithdraw
};
