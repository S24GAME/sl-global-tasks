const Notification = require('../models/Notification');
const { successResponse, errorResponse } = require('../utils/helpers');

async function list(req, res) {
  try { return successResponse(res, await Notification.getByUser(req.user.id)); }
  catch (err) { return errorResponse(res, err.message, 500); }
}
async function markRead(req, res) {
  try {
    const { db } = require('../firebase').initializeFirebase();
    await db.collection('notifications').doc(req.params.id).update({ read: true });
    return successResponse(res, null, 'Marked read');
  } catch (err) { return errorResponse(res, err.message, 400); }
}
async function markAllRead(req, res) {
  try {
    const list = await Notification.getByUser(req.user.id);
    const { db } = require('../firebase').initializeFirebase();
    for (const n of list) {
      if (!n.read) {
        try { await db.collection('notifications').doc(n.id).update({ read: true }); } catch (e) {}
      }
    }
    return successResponse(res, null, 'All read');
  } catch (err) { return errorResponse(res, err.message, 500); }
}
module.exports = { list, getMyNotifications: list, markRead, markAllRead };
