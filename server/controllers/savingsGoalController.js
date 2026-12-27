const { prisma } = require('../config/prisma');
const { AppError } = require('../utils/errors');
const asyncHandler = require('../utils/asyncHandler');
const { rupeesToPaise } = require('../utils/money');
const { syncUserNotifications } = require('../services/notificationService');

const listSavingsGoals = asyncHandler(async (req, res) => {
  const goals = await prisma.savingsGoal.findMany({
    where: { userId: req.user.id },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ success: true, goals });
});

const createSavingsGoal = asyncHandler(async (req, res) => {
  const { name, targetAmount, currentAmount = 0, targetDate } = req.body;
  const targetAmountPaise = rupeesToPaise(targetAmount);
  const currentAmountPaise = rupeesToPaise(currentAmount);
  if (targetAmountPaise <= 0) throw new AppError('Target amount must be positive.', 400);

  const goal = await prisma.savingsGoal.create({
    data: {
      userId: req.user.id,
      name: name.trim(),
      targetAmountPaise,
      currentAmountPaise,
      targetDate: targetDate ? new Date(targetDate) : null,
      status: currentAmountPaise >= targetAmountPaise ? 'COMPLETED' : 'IN_PROGRESS',
    },
  });

  await syncUserNotifications(req.user.id).catch(() => {});
  res.status(201).json({ success: true, goal });
});

const updateSavingsGoal = asyncHandler(async (req, res) => {
  const existing = await prisma.savingsGoal.findFirst({
    where: { id: req.params.id, userId: req.user.id },
  });
  if (!existing) throw new AppError('Savings goal not found.', 404);

  const { name, targetAmount, currentAmount, addAmount, targetDate } = req.body;
  const nextTarget = targetAmount !== undefined ? rupeesToPaise(targetAmount) : existing.targetAmountPaise;
  let nextCurrent = currentAmount !== undefined ? rupeesToPaise(currentAmount) : existing.currentAmountPaise;
  if (addAmount !== undefined) {
    nextCurrent += rupeesToPaise(addAmount);
  }

  const updated = await prisma.savingsGoal.update({
    where: { id: existing.id },
    data: {
      ...(name !== undefined ? { name: name.trim() } : {}),
      targetAmountPaise: nextTarget,
      currentAmountPaise: Math.max(0, nextCurrent),
      ...(targetDate !== undefined ? { targetDate: targetDate ? new Date(targetDate) : null } : {}),
      status: nextCurrent >= nextTarget ? 'COMPLETED' : 'IN_PROGRESS',
    },
  });

  await syncUserNotifications(req.user.id).catch(() => {});
  res.json({ success: true, goal: updated });
});

const deleteSavingsGoal = asyncHandler(async (req, res) => {
  const existing = await prisma.savingsGoal.findFirst({
    where: { id: req.params.id, userId: req.user.id },
  });
  if (!existing) throw new AppError('Savings goal not found.', 404);
  await prisma.savingsGoal.delete({ where: { id: existing.id } });
  res.json({ success: true, message: 'Savings goal deleted.' });
});

module.exports = {
  listSavingsGoals,
  createSavingsGoal,
  updateSavingsGoal,
  deleteSavingsGoal,
};
