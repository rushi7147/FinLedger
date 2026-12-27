const { prisma } = require('../config/prisma');
const asyncHandler = require('../utils/asyncHandler');
const { syncUserNotifications } = require('../services/notificationService');

const listNotifications = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  await syncUserNotifications(userId);

  const notifications = await prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  res.json({ success: true, notifications, unreadCount });
});

const markAsRead = asyncHandler(async (req, res) => {
  await prisma.notification.updateMany({
    where: { id: req.params.id, userId: req.user.id },
    data: { isRead: true },
  });
  res.json({ success: true });
});

const markAllRead = asyncHandler(async (req, res) => {
  await prisma.notification.updateMany({
    where: { userId: req.user.id, isRead: false },
    data: { isRead: true },
  });
  res.json({ success: true });
});

module.exports = { listNotifications, markAsRead, markAllRead };
