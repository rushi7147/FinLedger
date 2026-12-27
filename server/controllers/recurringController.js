const { prisma } = require('../config/prisma');
const { AppError } = require('../utils/errors');
const asyncHandler = require('../utils/asyncHandler');
const { rupeesToPaise } = require('../utils/money');
const { processDueRecurringTransactions } = require('../services/recurringService');

const listRecurring = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  // Automatically materialize any due occurrences safely via unique occurrenceKey
  await processDueRecurringTransactions(userId);

  const schedules = await prisma.recurringTransaction.findMany({
    where: { userId },
    include: { category: true, wallet: true, merchant: true },
    orderBy: [{ status: 'asc' }, { nextRunDate: 'asc' }],
  });

  res.json({ success: true, schedules });
});

const createRecurring = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const {
    title,
    type,
    amount,
    categoryId,
    walletId,
    merchantId,
    paymentMethod,
    frequency,
    startDate,
    endDate,
    notes,
  } = req.body;

  const amountPaise = rupeesToPaise(amount);
  if (amountPaise <= 0) throw new AppError('Amount must be greater than zero.', 400);

  const [cat, wal] = await Promise.all([
    prisma.category.findFirst({ where: { id: categoryId, userId } }),
    prisma.wallet.findFirst({ where: { id: walletId, userId } }),
  ]);
  if (!cat || !wal) throw new AppError('Invalid category or wallet.', 400);

  const start = new Date(startDate);
  const created = await prisma.recurringTransaction.create({
    data: {
      userId,
      title: title.trim(),
      type,
      amountPaise,
      categoryId,
      walletId,
      merchantId: merchantId || null,
      paymentMethod: paymentMethod || 'BANK_TRANSFER',
      frequency,
      startDate: start,
      nextRunDate: start,
      endDate: endDate ? new Date(endDate) : null,
      status: 'ACTIVE',
      notes: notes || null,
    },
    include: { category: true, wallet: true, merchant: true },
  });

  await processDueRecurringTransactions(userId);

  const refreshed = await prisma.recurringTransaction.findUnique({
    where: { id: created.id },
    include: { category: true, wallet: true, merchant: true },
  });

  res.status(201).json({ success: true, schedule: refreshed });
});

const updateRecurring = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const existing = await prisma.recurringTransaction.findFirst({
    where: { id: req.params.id, userId },
  });
  if (!existing) throw new AppError('Recurring schedule not found.', 404);

  const { title, amount, categoryId, walletId, frequency, nextRunDate, endDate, status, notes } = req.body;

  const updated = await prisma.recurringTransaction.update({
    where: { id: existing.id },
    data: {
      ...(title !== undefined ? { title: title.trim() } : {}),
      ...(amount !== undefined ? { amountPaise: rupeesToPaise(amount) } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(walletId ? { walletId } : {}),
      ...(frequency ? { frequency } : {}),
      ...(nextRunDate ? { nextRunDate: new Date(nextRunDate) } : {}),
      ...(endDate !== undefined ? { endDate: endDate ? new Date(endDate) : null } : {}),
      ...(status ? { status } : {}),
      ...(notes !== undefined ? { notes } : {}),
    },
    include: { category: true, wallet: true, merchant: true },
  });

  res.json({ success: true, schedule: updated });
});

const deleteRecurring = asyncHandler(async (req, res) => {
  const existing = await prisma.recurringTransaction.findFirst({
    where: { id: req.params.id, userId: req.user.id },
  });
  if (!existing) throw new AppError('Recurring schedule not found.', 404);

  await prisma.recurringTransaction.delete({ where: { id: existing.id } });
  res.json({ success: true, message: 'Recurring schedule deleted.' });
});

module.exports = {
  listRecurring,
  createRecurring,
  updateRecurring,
  deleteRecurring,
};
