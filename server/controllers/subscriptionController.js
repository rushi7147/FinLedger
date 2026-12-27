const { prisma } = require('../config/prisma');
const { AppError } = require('../utils/errors');
const asyncHandler = require('../utils/asyncHandler');
const { rupeesToPaise } = require('../utils/money');
const { syncUserNotifications } = require('../services/notificationService');

const listSubscriptions = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const subscriptions = await prisma.subscription.findMany({
    where: { userId },
    include: { category: true, wallet: true },
    orderBy: [{ status: 'asc' }, { nextPaymentDate: 'asc' }],
  });

  const monthlyEquivalentPaise = subscriptions
    .filter((s) => s.status === 'ACTIVE')
    .reduce((sum, s) => {
      if (s.billingCycle === 'YEARLY') return sum + Math.round(s.amountPaise / 12);
      if (s.billingCycle === 'QUARTERLY') return sum + Math.round(s.amountPaise / 3);
      if (s.billingCycle === 'WEEKLY') return sum + s.amountPaise * 4;
      return sum + s.amountPaise;
    }, 0);

  res.json({ success: true, subscriptions, monthlyEquivalentPaise });
});

const createSubscription = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const {
    name,
    provider,
    amount,
    billingCycle = 'MONTHLY',
    nextPaymentDate,
    reminderDays = 3,
    categoryId,
    walletId,
    autoNotify = true,
    notes,
  } = req.body;

  const amountPaise = rupeesToPaise(amount);
  if (amountPaise <= 0) throw new AppError('Subscription amount must be greater than zero.', 400);

  const sub = await prisma.subscription.create({
    data: {
      userId,
      name: name.trim(),
      provider: provider || null,
      amountPaise,
      billingCycle,
      nextPaymentDate: new Date(nextPaymentDate),
      reminderDays: parseInt(reminderDays, 10) || 3,
      categoryId: categoryId || null,
      walletId: walletId || null,
      autoNotify: Boolean(autoNotify),
      notes: notes || null,
    },
    include: { category: true, wallet: true },
  });

  await syncUserNotifications(userId).catch(() => {});
  res.status(201).json({ success: true, subscription: sub });
});

const updateSubscription = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const existing = await prisma.subscription.findFirst({ where: { id: req.params.id, userId } });
  if (!existing) throw new AppError('Subscription not found.', 404);

  const {
    name,
    provider,
    amount,
    billingCycle,
    nextPaymentDate,
    reminderDays,
    status,
    autoNotify,
    notes,
  } = req.body;

  const updated = await prisma.subscription.update({
    where: { id: existing.id },
    data: {
      ...(name !== undefined ? { name: name.trim() } : {}),
      ...(provider !== undefined ? { provider } : {}),
      ...(amount !== undefined ? { amountPaise: rupeesToPaise(amount) } : {}),
      ...(billingCycle ? { billingCycle } : {}),
      ...(nextPaymentDate ? { nextPaymentDate: new Date(nextPaymentDate) } : {}),
      ...(reminderDays !== undefined ? { reminderDays: parseInt(reminderDays, 10) } : {}),
      ...(status ? { status } : {}),
      ...(autoNotify !== undefined ? { autoNotify: Boolean(autoNotify) } : {}),
      ...(notes !== undefined ? { notes } : {}),
    },
    include: { category: true, wallet: true },
  });

  res.json({ success: true, subscription: updated });
});

const deleteSubscription = asyncHandler(async (req, res) => {
  const existing = await prisma.subscription.findFirst({
    where: { id: req.params.id, userId: req.user.id },
  });
  if (!existing) throw new AppError('Subscription not found.', 404);

  await prisma.subscription.delete({ where: { id: existing.id } });
  res.json({ success: true, message: 'Subscription deleted.' });
});

module.exports = {
  listSubscriptions,
  createSubscription,
  updateSubscription,
  deleteSubscription,
};
