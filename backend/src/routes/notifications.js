const express = require('express');
const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const { requireAuth } = require('../middleware/auth');
const { sendError } = require('../utils/http');
const { notificationQuerySchema } = require('../validation/notificationSchemas');

const router = express.Router();

function publicNotification(item) {
  return {
    id: item._id,
    type: item.type,
    title: item.title,
    message: item.message,
    resourceType: item.resourceType,
    resourceId: item.resourceId,
    readAt: item.readAt,
    createdAt: item.createdAt,
  };
}


router.patch('/preferences', requireAuth, async (req, res, next) => {
  try {
    const { emailNotificationsEnabled, smsNotificationsEnabled } = req.body || {};
    if (typeof emailNotificationsEnabled !== 'boolean' || typeof smsNotificationsEnabled !== 'boolean') {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Both emailNotificationsEnabled and smsNotificationsEnabled must be boolean values.');
    }
    const User = require('../models/User');
    const user = await User.findByIdAndUpdate(req.user._id, {
      $set: { emailNotificationsEnabled, smsNotificationsEnabled },
    }, { new: true }).select('emailNotificationsEnabled smsNotificationsEnabled phone');
    return res.status(200).json({
      message: 'Notification preferences updated.',
      preferences: {
        emailNotificationsEnabled: user.emailNotificationsEnabled,
        smsNotificationsEnabled: user.smsNotificationsEnabled,
        smsAvailable: Boolean(user.phone),
      },
    });
  } catch (error) { return next(error); }
});

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const parsed = notificationQuerySchema.safeParse(req.query);
    if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid notification query.', parsed.error.issues.slice(0, 10));
    const { unreadOnly, page, limit } = parsed.data;
    const filter = { recipient: req.user._id };
    if (unreadOnly) filter.readAt = null;
    const [items, total, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Notification.countDocuments(filter),
      Notification.countDocuments({ recipient: req.user._id, readAt: null }),
    ]);
    return res.status(200).json({
      notifications: items.map(publicNotification),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      unreadCount,
    });
  } catch (error) { return next(error); }
});

router.patch('/read-all', requireAuth, async (req, res, next) => {
  try {
    const result = await Notification.updateMany(
      { recipient: req.user._id, readAt: null },
      { $set: { readAt: new Date() } }
    );
    return res.status(200).json({ message: 'Notifications marked as read.', updatedCount: result.modifiedCount });
  } catch (error) { return next(error); }
});

router.patch('/:id/read', requireAuth, async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendError(res, 400, 'INVALID_ID', 'Notification ID is invalid.');
    const item = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipient: req.user._id },
      { $set: { readAt: new Date() } },
      { new: true }
    );
    if (!item) return sendError(res, 404, 'NOTIFICATION_NOT_FOUND', 'Notification was not found.');
    return res.status(200).json({ notification: publicNotification(item) });
  } catch (error) { return next(error); }
});

module.exports = router;
