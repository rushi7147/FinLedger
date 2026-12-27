const { prisma } = require('../config/prisma');
const { AppError } = require('../utils/errors');
const asyncHandler = require('../utils/asyncHandler');
const { rupeesToPaise } = require('../utils/money');
const { syncUserNotifications } = require('../services/notificationService');

const listBudgets = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const now = new Date();
  const month = parseInt(req.query.month || String(now.getMonth() + 1), 10);
  const year = parseInt(req.query.year || String(now.getFullYear()), 10);

  const monthStart = new Date(year, month - 1, 1);
  const monthEnd = new Date(year, month, 0, 23, 59, 59, 999);

  // Weekly window for current week (Mon-Sun)
  const dayOfWeek = (now.getDay() + 6) % 7;
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek);
  const weekEnd = new Date(weekStart.getTime() + 7 * 24 * 60 * 60 * 1000 - 1);

  const [budgets, monthExpenses, weekExpenses] = await Promise.all([
    prisma.budget.findMany({
      where: {
        userId,
        OR: [
          { period: 'MONTHLY', month, year },
          { period: 'WEEKLY' },
        ],
      },
      include: { category: true },
      orderBy: [{ period: 'asc' }, { categoryId: 'asc' }],
    }),
    prisma.transaction.findMany({
      where: {
        userId,
        type: 'EXPENSE',
        paymentStatus: { notIn: ['FAILED', 'CANCELLED'] },
        date: { gte: monthStart, lte: monthEnd },
      },
      select: { categoryId: true, amountPaise: true },
    }),
    prisma.transaction.findMany({
      where: {
        userId,
        type: 'EXPENSE',
        paymentStatus: { notIn: ['FAILED', 'CANCELLED'] },
        date: { gte: weekStart, lte: weekEnd },
      },
      select: { categoryId: true, amountPaise: true },
    }),
  ]);

  const sumExpenses = (list, catId) =>
    list
      .filter((t) => (!catId ? true : t.categoryId === catId))
      .reduce((s, t) => s + t.amountPaise, 0);

  const enriched = budgets.map((b) => {
    const sourceList = b.period === 'WEEKLY' ? weekExpenses : monthExpenses;
    const spentPaise = sumExpenses(sourceList, b.categoryId);
    const remainingPaise = b.amountPaise - spentPaise;
    const percentage = b.amountPaise > 0 ? Math.round((spentPaise / b.amountPaise) * 100) : 0;
    const status =
      percentage >= 100
        ? 'EXCEEDED'
        : percentage >= b.warningThreshold
        ? 'WARNING'
        : 'ON_TRACK';

    return {
      ...b,
      spentPaise,
      remainingPaise,
      percentage,
      status,
    };
  });

  res.json({ success: true, budgets: enriched, month, year });
});

const createOrUpdateBudget = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const now = new Date();
  const {
    categoryId = null,
    period = 'MONTHLY',
    month = now.getMonth() + 1,
    year = now.getFullYear(),
    amount,
    warningThreshold = 80,
  } = req.body;

  const amountPaise = rupeesToPaise(amount);
  if (amountPaise <= 0) throw new AppError('Budget amount must be greater than zero.', 400);

  if (categoryId) {
    const cat = await prisma.category.findFirst({ where: { id: categoryId, userId } });
    if (!cat) throw new AppError('Category not found.', 404);
  }

  const existing = await prisma.budget.findFirst({
    where: {
      userId,
      categoryId: categoryId || null,
      period,
      ...(period === 'MONTHLY' ? { month, year } : {}),
    },
  });

  let budget;
  if (existing) {
    budget = await prisma.budget.update({
      where: { id: existing.id },
      data: { amountPaise, warningThreshold },
      include: { category: true },
    });
  } else {
    budget = await prisma.budget.create({
      data: {
        userId,
        categoryId: categoryId || null,
        period,
        month: period === 'MONTHLY' ? month : null,
        year: period === 'MONTHLY' ? year : null,
        weekStart: period === 'WEEKLY' ? new Date() : null,
        amountPaise,
        warningThreshold,
      },
      include: { category: true },
    });
  }

  await syncUserNotifications(userId).catch(() => {});

  res.status(existing ? 200 : 201).json({ success: true, budget });
});

const updateBudget = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const existing = await prisma.budget.findFirst({ where: { id: req.params.id, userId } });
  if (!existing) throw new AppError('Budget not found.', 404);

  const { amount, warningThreshold } = req.body;
  const updated = await prisma.budget.update({
    where: { id: existing.id },
    data: {
      ...(amount !== undefined ? { amountPaise: rupeesToPaise(amount) } : {}),
      ...(warningThreshold !== undefined ? { warningThreshold } : {}),
    },
    include: { category: true },
  });

  await syncUserNotifications(userId).catch(() => {});
  res.json({ success: true, budget: updated });
});

const deleteBudget = asyncHandler(async (req, res) => {
  const existing = await prisma.budget.findFirst({
    where: { id: req.params.id, userId: req.user.id },
  });
  if (!existing) throw new AppError('Budget not found.', 404);
  await prisma.budget.delete({ where: { id: existing.id } });
  res.json({ success: true, message: 'Budget deleted.' });
});

module.exports = {
  listBudgets,
  createOrUpdateBudget,
  updateBudget,
  deleteBudget,
};
