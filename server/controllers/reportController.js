const { prisma } = require('../config/prisma');
const asyncHandler = require('../utils/asyncHandler');
const { processDueRecurringTransactions } = require('../services/recurringService');
const { syncUserNotifications } = require('../services/notificationService');

/**
 * Main Dashboard Summary & Charts calculated strictly from real database records.
 */
const getDashboardSummary = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const now = new Date();
  const month = parseInt(req.query.month || String(now.getMonth() + 1), 10);
  const year = parseInt(req.query.year || String(now.getFullYear()), 10);

  await processDueRecurringTransactions(userId).catch(() => {});
  await syncUserNotifications(userId).catch(() => {});

  const monthStart = new Date(year, month - 1, 1);
  const monthEnd = new Date(year, month, 0, 23, 59, 59, 999);

  // 6-month trend window ending on selected month/year
  const trendStart = new Date(year, month - 6, 1);

  const [wallets, monthTxs, trendTxs, budgets, recentTransactions, pendingPaymentsCount] =
    await Promise.all([
      prisma.wallet.findMany({ where: { userId } }),
      prisma.transaction.findMany({
        where: {
          userId,
          paymentStatus: { notIn: ['FAILED', 'CANCELLED'] },
          date: { gte: monthStart, lte: monthEnd },
        },
        include: { category: true, merchant: true },
      }),
      prisma.transaction.findMany({
        where: {
          userId,
          paymentStatus: { notIn: ['FAILED', 'CANCELLED'] },
          date: { gte: trendStart, lte: monthEnd },
        },
        select: { type: true, amountPaise: true, date: true },
      }),
      prisma.budget.findMany({
        where: { userId, period: 'MONTHLY', month, year },
        include: { category: true },
      }),
      prisma.transaction.findMany({
        where: { userId },
        include: { category: true, wallet: true, merchant: true },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        take: 8,
      }),
      prisma.paymentAttempt.count({
        where: { userId, status: { in: ['PENDING', 'VERIFICATION_REQUIRED'] } },
      }),
    ]);

  const totalBalancePaise = wallets.reduce((s, w) => s + w.currentBalancePaise, 0);
  const monthlyIncomePaise = monthTxs
    .filter((t) => t.type === 'INCOME')
    .reduce((s, t) => s + t.amountPaise, 0);
  const monthlyExpensePaise = monthTxs
    .filter((t) => t.type === 'EXPENSE')
    .reduce((s, t) => s + t.amountPaise, 0);
  const monthlySavingsPaise = monthlyIncomePaise - monthlyExpensePaise;

  // Category-wise expense breakdown
  const catMap = {};
  const merchantMap = {};
  for (const t of monthTxs.filter((x) => x.type === 'EXPENSE')) {
    const cid = t.categoryId;
    if (!catMap[cid]) {
      catMap[cid] = {
        categoryId: cid,
        name: t.category?.name || 'Others',
        color: t.category?.color || '#1E3A5F',
        amountPaise: 0,
        count: 0,
      };
    }
    catMap[cid].amountPaise += t.amountPaise;
    catMap[cid].count += 1;

    if (t.merchant) {
      if (!merchantMap[t.merchant.id]) {
        merchantMap[t.merchant.id] = {
          merchantId: t.merchant.id,
          name: t.merchant.name,
          categoryHint: t.merchant.categoryHint,
          amountPaise: 0,
          count: 0,
        };
      }
      merchantMap[t.merchant.id].amountPaise += t.amountPaise;
      merchantMap[t.merchant.id].count += 1;
    }
  }

  const categoryBreakdown = Object.values(catMap).sort((a, b) => b.amountPaise - a.amountPaise);
  const topMerchants = Object.values(merchantMap).sort((a, b) => b.amountPaise - a.amountPaise).slice(0, 5);

  // Build 6-month trend series
  const trendMap = {};
  for (let i = 5; i >= 0; i--) {
    const d = new Date(year, month - 1 - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    trendMap[key] = {
      key,
      label: d.toLocaleString('en-IN', { month: 'short', year: '2-digit' }),
      incomePaise: 0,
      expensePaise: 0,
      savingsPaise: 0,
    };
  }
  for (const t of trendTxs) {
    const d = new Date(t.date);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (trendMap[key]) {
      if (t.type === 'INCOME') trendMap[key].incomePaise += t.amountPaise;
      else trendMap[key].expensePaise += t.amountPaise;
      trendMap[key].savingsPaise = trendMap[key].incomePaise - trendMap[key].expensePaise;
    }
  }

  // Budget progress
  const budgetOverview = budgets.map((b) => {
    const spentPaise = b.categoryId
      ? (catMap[b.categoryId]?.amountPaise || 0)
      : monthlyExpensePaise;
    const remainingPaise = b.amountPaise - spentPaise;
    const percentage = b.amountPaise > 0 ? Math.round((spentPaise / b.amountPaise) * 100) : 0;
    return {
      id: b.id,
      name: b.category ? b.category.name : 'Overall Monthly Budget',
      categoryId: b.categoryId,
      limitPaise: b.amountPaise,
      spentPaise,
      remainingPaise,
      percentage,
      warningThreshold: b.warningThreshold,
    };
  });

  res.json({
    success: true,
    period: { month, year },
    cards: {
      totalBalancePaise,
      monthlyIncomePaise,
      monthlyExpensePaise,
      monthlySavingsPaise,
      savingsRatePct:
        monthlyIncomePaise > 0 ? Math.round((monthlySavingsPaise / monthlyIncomePaise) * 100) : 0,
      pendingPaymentsCount,
    },
    monthlyTrend: Object.values(trendMap),
    categoryBreakdown,
    topMerchants,
    budgetOverview,
    recentTransactions,
  });
});

/**
 * Comprehensive Reports endpoint supporting:
 * daily, weekly, monthly, yearly, income, expense, category, wallet, merchant, savings, upi
 */
const getDetailedReports = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const now = new Date();
  const startDate = req.query.startDate
    ? new Date(req.query.startDate)
    : new Date(now.getFullYear(), now.getMonth(), 1);
  const endDate = req.query.endDate
    ? new Date(new Date(req.query.endDate).setHours(23, 59, 59, 999))
    : new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

  const year = parseInt(req.query.year || String(now.getFullYear()), 10);

  const [rangeTxs, yearTxs, prevYearTxs, paymentAttempts] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        userId,
        paymentStatus: { notIn: ['FAILED', 'CANCELLED'] },
        date: { gte: startDate, lte: endDate },
      },
      include: { category: true, wallet: true, merchant: true },
      orderBy: { date: 'asc' },
    }),
    prisma.transaction.findMany({
      where: {
        userId,
        paymentStatus: { notIn: ['FAILED', 'CANCELLED'] },
        date: { gte: new Date(year, 0, 1), lte: new Date(year, 11, 31, 23, 59, 59, 999) },
      },
      select: { type: true, amountPaise: true, date: true },
    }),
    prisma.transaction.findMany({
      where: {
        userId,
        paymentStatus: { notIn: ['FAILED', 'CANCELLED'] },
        date: { gte: new Date(year - 1, 0, 1), lte: new Date(year - 1, 11, 31, 23, 59, 59, 999) },
      },
      select: { type: true, amountPaise: true, date: true },
    }),
    prisma.paymentAttempt.findMany({
      where: {
        userId,
        createdAt: { gte: startDate, lte: endDate },
      },
      include: { merchant: true },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  let totalIncomePaise = 0;
  let totalExpensePaise = 0;
  const dailyMap = {};
  const categoryMap = {};
  const walletMap = {};
  const merchantMap = {};
  const methodMap = {};

  for (const t of rangeTxs) {
    const dayKey = new Date(t.date).toISOString().slice(0, 10);
    if (!dailyMap[dayKey]) {
      dailyMap[dayKey] = { date: dayKey, incomePaise: 0, expensePaise: 0 };
    }
    if (t.type === 'INCOME') {
      totalIncomePaise += t.amountPaise;
      dailyMap[dayKey].incomePaise += t.amountPaise;
    } else {
      totalExpensePaise += t.amountPaise;
      dailyMap[dayKey].expensePaise += t.amountPaise;

      const cName = t.category?.name || 'Others';
      if (!categoryMap[cName]) {
        categoryMap[cName] = { name: cName, color: t.category?.color || '#1E3A5F', amountPaise: 0, count: 0 };
      }
      categoryMap[cName].amountPaise += t.amountPaise;
      categoryMap[cName].count += 1;

      if (t.merchant) {
        if (!merchantMap[t.merchant.id]) {
          merchantMap[t.merchant.id] = { merchantId: t.merchant.id, name: t.merchant.name, categoryHint: t.merchant.categoryHint, amountPaise: 0, count: 0 };
        }
        merchantMap[t.merchant.id].amountPaise += t.amountPaise;
        merchantMap[t.merchant.id].count += 1;
      }
    }

    const wName = t.wallet?.name || 'Unknown';
    if (!walletMap[wName]) {
      walletMap[wName] = { name: wName, incomePaise: 0, expensePaise: 0, count: 0 };
    }
    if (t.type === 'INCOME') walletMap[wName].incomePaise += t.amountPaise;
    else walletMap[wName].expensePaise += t.amountPaise;
    walletMap[wName].count += 1;

    methodMap[t.paymentMethod] = (methodMap[t.paymentMethod] || 0) + t.amountPaise;
  }

  // Monthly comparison across selected year vs previous year
  const monthlyYearSeries = Array.from({ length: 12 }, (_, idx) => ({
    month: new Date(year, idx, 1).toLocaleString('en-IN', { month: 'short' }),
    incomePaise: 0,
    expensePaise: 0,
    prevExpensePaise: 0,
    savingsPaise: 0,
  }));

  for (const t of yearTxs) {
    const m = new Date(t.date).getMonth();
    if (t.type === 'INCOME') monthlyYearSeries[m].incomePaise += t.amountPaise;
    else monthlyYearSeries[m].expensePaise += t.amountPaise;
    monthlyYearSeries[m].savingsPaise =
      monthlyYearSeries[m].incomePaise - monthlyYearSeries[m].expensePaise;
  }

  for (const t of prevYearTxs) {
    const m = new Date(t.date).getMonth();
    if (t.type === 'EXPENSE') monthlyYearSeries[m].prevExpensePaise += t.amountPaise;
  }

  const highestExpenses = rangeTxs
    .filter((t) => t.type === 'EXPENSE')
    .sort((a, b) => b.amountPaise - a.amountPaise)
    .slice(0, 10);

  const upiStats = {
    totalAttempts: paymentAttempts.length,
    successCount: paymentAttempts.filter((p) => p.status === 'SUCCESS').length,
    pendingCount: paymentAttempts.filter((p) => p.status === 'PENDING').length,
    verificationRequiredCount: paymentAttempts.filter((p) => p.status === 'VERIFICATION_REQUIRED').length,
    failedOrCancelledCount: paymentAttempts.filter((p) => ['FAILED', 'CANCELLED'].includes(p.status)).length,
    totalSuccessPaise: paymentAttempts
      .filter((p) => p.status === 'SUCCESS')
      .reduce((s, p) => s + p.amountPaise, 0),
    attempts: paymentAttempts,
  };

  res.json({
    success: true,
    summary: {
      totalIncomePaise,
      totalExpensePaise,
      netSavingsPaise: totalIncomePaise - totalExpensePaise,
      savingsRatePct:
        totalIncomePaise > 0
          ? Math.round(((totalIncomePaise - totalExpensePaise) / totalIncomePaise) * 100)
          : 0,
      transactionCount: rangeTxs.length,
    },
    dailySeries: Object.values(dailyMap),
    monthlyYearSeries,
    categoryReport: Object.values(categoryMap).sort((a, b) => b.amountPaise - a.amountPaise),
    walletReport: Object.values(walletMap),
    merchantReport: Object.values(merchantMap).sort((a, b) => b.amountPaise - a.amountPaise),
    paymentMethodReport: Object.entries(methodMap).map(([method, amountPaise]) => ({ method, amountPaise })),
    highestExpenses,
    upiReport: upiStats,
  });
});

/**
 * Simple, clear Financial Insights computed from real DB history.
 */
const getFinancialInsights = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const now = new Date();
  const curStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const curEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);

  const [curTxs, prevTxs, budgets] = await Promise.all([
    prisma.transaction.findMany({
      where: { userId, paymentStatus: { notIn: ['FAILED', 'CANCELLED'] }, date: { gte: curStart, lte: curEnd } },
      include: { category: true },
    }),
    prisma.transaction.findMany({
      where: { userId, paymentStatus: { notIn: ['FAILED', 'CANCELLED'] }, date: { gte: prevStart, lte: prevEnd } },
      include: { category: true },
    }),
    prisma.budget.findMany({
      where: { userId, period: 'MONTHLY', month: now.getMonth() + 1, year: now.getFullYear() },
      include: { category: true },
    }),
  ]);

  const curIncome = curTxs.filter((t) => t.type === 'INCOME').reduce((s, t) => s + t.amountPaise, 0);
  const curExpense = curTxs.filter((t) => t.type === 'EXPENSE').reduce((s, t) => s + t.amountPaise, 0);
  const prevExpense = prevTxs.filter((t) => t.type === 'EXPENSE').reduce((s, t) => s + t.amountPaise, 0);

  const changePct = prevExpense > 0 ? Math.round(((curExpense - prevExpense) / prevExpense) * 100) : null;
  const savingsRatePct = curIncome > 0 ? Math.round(((curIncome - curExpense) / curIncome) * 100) : 0;

  // Highest category
  const catTotals = {};
  for (const t of curTxs.filter((x) => x.type === 'EXPENSE')) {
    const name = t.category?.name || 'Others';
    catTotals[name] = (catTotals[name] || 0) + t.amountPaise;
  }
  const topCategoryEntry = Object.entries(catTotals).sort((a, b) => b[1] - a[1])[0] || null;

  // Estimated end-of-month expenses based on daily burn rate
  const dayOfMonth = Math.max(1, now.getDate());
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const estimatedMonthlyExpensePaise = Math.round((curExpense / dayOfMonth) * daysInMonth);

  // Unusual spending alerts (>2x average expense or single expense >40% of monthly spend)
  const expenses = curTxs.filter((t) => t.type === 'EXPENSE');
  const avgExpense = expenses.length > 0 ? curExpense / expenses.length : 0;
  const unusualAlerts = expenses
    .filter((e) => expenses.length >= 3 && e.amountPaise > Math.max(avgExpense * 2.5, 100000))
    .slice(0, 3)
    .map((e) => ({
      id: e.id,
      description: e.description,
      amountPaise: e.amountPaise,
      category: e.category?.name || 'Others',
      date: e.date,
    }));

  // Budget performance summary
  const budgetPerformance = budgets.map((b) => {
    const spent = b.categoryId
      ? (catTotals[b.category?.name] || 0)
      : curExpense;
    return {
      name: b.category ? b.category.name : 'Overall Monthly Budget',
      limitPaise: b.amountPaise,
      spentPaise: spent,
      percentage: b.amountPaise > 0 ? Math.round((spent / b.amountPaise) * 100) : 0,
    };
  });

  res.json({
    success: true,
    insights: {
      curIncomePaise: curIncome,
      curExpensePaise: curExpense,
      prevExpensePaise: prevExpense,
      spendingChangePct: changePct,
      highestCategory: topCategoryEntry
        ? { name: topCategoryEntry[0], amountPaise: topCategoryEntry[1] }
        : null,
      savingsRatePct,
      estimatedMonthlyExpensePaise,
      unusualAlerts,
      budgetPerformance,
    },
  });
});

module.exports = {
  getDashboardSummary,
  getDetailedReports,
  getFinancialInsights,
};
