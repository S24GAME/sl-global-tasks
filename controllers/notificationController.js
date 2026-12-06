const Notification = require('../models/Notification');
const { successResponse, errorResponse } = require('../utils/helpers');

async function getMyNotifications(req, res) {
  try {
    const notifications = await Notification.getByUser(req.user.id, 50);
    return successResponse(res, notifications);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function markRead(req, res) {
  try {
    const { id } = req.params;
    const result = await Notification.markRead(id, req.user.id);
    if (!result) return errorResponse(res, 'Notification not found', 404);
    return successResponse(res, result, 'Marked as read');
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

async function markAllRead(req, res) {
  try {
    await Notification.markAllRead(req.user.id);
    return successResponse(res, null, 'All marked as read');
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

module.exports = {
  getMyNotifications,
  markRead,
  markAllRead
};
