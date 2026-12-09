const express = require('express');
const router = express.Router();
const dispute = require('../controllers/disputeController');
const { authenticate, requireAdmin } = require('../middleware/auth');

// Worker: appeal after rejection
router.post('/appeal', authenticate, dispute.appealRefund);
router.get('/appeal/my', authenticate, dispute.myAppeals);

// Task poster (or admin): reject proof
router.post('/poster-reject', authenticate, dispute.posterRejectProof);

// Admin
router.get('/appeals', authenticate, requireAdmin, dispute.listAppeals);
router.post('/appeals/:id/resolve', authenticate, requireAdmin, dispute.resolveAppeal);
router.post('/penalty', authenticate, requireAdmin, dispute.applyPenalty);

module.exports = router;
