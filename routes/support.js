const express = require('express');
const router = express.Router();
const SupportTicket = require('../models/SupportTicket');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { successResponse, errorResponse, sanitizeString } = require('../utils/helpers');

router.post('/', authenticate, async (req, res) => {
  try {
    const { subject, message } = req.body;
    if (!subject || !message) return errorResponse(res, 'Subject and message required', 400);
    const ticket = await SupportTicket.create({
      userId: req.user.id,
      subject: sanitizeString(subject, 120),
      message: sanitizeString(message, 2000)
    });
    return successResponse(res, ticket, 'Ticket created', 201);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
});

router.get('/my', authenticate, async (req, res) => {
  try {
    const list = await SupportTicket.getByUser(req.user.id);
    return successResponse(res, list);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
});

router.get('/open', authenticate, requireAdmin, async (req, res) => {
  try {
    const list = await SupportTicket.getOpen(50);
    return successResponse(res, list);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
});

router.post('/:id/reply', authenticate, requireAdmin, async (req, res) => {
  try {
    const { reply, status } = req.body;
    const ticket = await SupportTicket.reply(req.params.id, sanitizeString(reply || '', 2000), status || 'answered');
    return successResponse(res, ticket, 'Reply sent');
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
});

module.exports = router;
