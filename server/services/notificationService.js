const { prisma } = require('../config/prisma');
const { formatINRPlain } = require('../utils/money');

function parsePrefs(raw) {
  try {
    return JSON.parse(raw || '{}');
  } catch {
    return {
      budgetThreshold: true,
      budgetExceeded: true,
      upcomingRecurring: true,
      upcomingSubscriptions: true,
      pendingUpi: true,
      savingsMilestones: true,
    };
  }
}

async function createNotificationIfNew(userId, payload) {
  if (payload.uniqueKey) {
    const existing = await prisma.notification.findUnique({
      where: { userId_uniqueKey: { userId, uniqueKey: payload.uniqueKey } },
    });
    if (existing) return existing;
  }
  return prisma.notification.create({
    data: {
      userId,
      ...payload,
    },
  });
}

/**
 * Evaluates live database state for a user and emits actionable notifications
 * respecting the user's notification preferences.
 */
async function syncUserNotifications(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { notificationPrefs: true },
  });
  if (!user) return;

  const prefs = parsePrefs(user.notificationPrefs);
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const monthStart = new Date(year, month - 1, 1);
  const monthEnd = new Date(year, month, 0, 23, 59, 59, 999);

  // 1. Budget threshold & exceeded alerts
  if (prefs.budgetThreshold || prefs.budgetExceeded) {
    const budgets = await prisma.budget.findMany({
      where: { userId, period: 'MONTHLY', month, year },
      include: { category: true },
    });

    const expenses = await prisma.transaction.findMany({
      where: {
        userId,
        type: 'EXPENSE',
        paymentStatus: { notIn: ['FAILED', 'CANCELLED'] },
        date: { gte: monthStart, lte: monthEnd },
      },
      select: { categoryId: true, amountPaise: true },
    });

    const totalSpent = expenses.reduce((s, e) => s + e.amountPaise, 0);
    const spentByCat = {};
    for (const e of expenses) {
      spentByCat[e.categoryId] = (spentByCat[e.categoryId] || 0) + e.amountPaise;
    }

    for (const b of budgets) {
      const spent = b.categoryId ? (spentByCat[b.categoryId] || 0) : totalSpent;
      const pct = b.amountPaise > 0 ? Math.round((spent / b.amountPaise) * 100) : 0;
      const label = b.category ? `${b.category.name} budget` : 'Monthly overall budget';

      if (pct >= 100 && prefs.budgetExceeded) {
        await createNotificationIfNew(userId, {
          type: 'BUDGET_EXCEEDED',
          title: `${label} exceeded`,
          message: `You have spent ${formatINRPlain(spent)} against your ${formatINRPlain(b.amountPaise)} limit (${pct}%).`,
          relatedEntityType: 'BUDGET',
          relatedEntityId: b.id,
          uniqueKey: `budget-exceeded-${b.id}-${year}-${month}`,
        });
      } else if (pct >= b.warningThreshold && pct < 100 && prefs.budgetThreshold) {
        await createNotificationIfNew(userId, {
          type: 'BUDGET_WARNING',
          title: `${label} nearing limit`,
          message: `You have reached ${pct}% (${formatINRPlain(spent)} of ${formatINRPlain(b.amountPaise)}) for ${label}.`,
          relatedEntityType: 'BUDGET',
          relatedEntityId: b.id,
          uniqueKey: `budget-warn-${b.id}-${year}-${month}-${b.warningThreshold}`,
        });
      }
    }
  }

  // 2. Upcoming recurring payments (next 3 days)
  if (prefs.upcomingRecurring) {
    const horizon = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    const dueSoon = await prisma.recurringTransaction.findMany({
      where: {
        userId,
        status: 'ACTIVE',
        nextRunDate: { gte: now, lte: horizon },
      },
    });
    for (const rec of dueSoon) {
      const dayKey = rec.nextRunDate.toISOString().slice(0, 10);
      await createNotificationIfNew(userId, {
        type: 'RECURRING_UPCOMING',
        title: `Upcoming recurring ${rec.type.toLowerCase()}: ${rec.title}`,
        message: `${formatINRPlain(rec.amountPaise)} scheduled for ${dayKey}.`,
        relatedEntityType: 'RECURRING',
        relatedEntityId: rec.id,
        uniqueKey: `rec-upcoming-${rec.id}-${dayKey}`,
      });
    }
  }

  // 3. Upcoming subscriptions
  if (prefs.upcomingSubscriptions) {
    const subs = await prisma.subscription.findMany({
      where: { userId, status: 'ACTIVE', autoNotify: true },
    });
    for (const sub of subs) {
      const diffDays = Math.ceil((sub.nextPaymentDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays >= 0 && diffDays <= sub.reminderDays) {
        const dayKey = sub.nextPaymentDate.toISOString().slice(0, 10);
        await createNotificationIfNew(userId, {
          type: 'SUBSCRIPTION_UPCOMING',
          title: `Subscription renewal: ${sub.name}`,
          message: `${formatINRPlain(sub.amountPaise)} due in ${diffDays === 0 ? 'today' : `${diffDays} day(s)`} (${dayKey}).`,
          relatedEntityType: 'SUBSCRIPTION',
          relatedEntityId: sub.id,
          uniqueKey: `sub-upcoming-${sub.id}-${dayKey}`,
        });
      }
    }
  }

  // 4. Pending UPI verification
  if (prefs.pendingUpi) {
    const pendingPayments = await prisma.paymentAttempt.findMany({
      where: {
        userId,
        status: { in: ['PENDING', 'VERIFICATION_REQUIRED'] },
      },
    });
    for (const p of pendingPayments) {
      await createNotificationIfNew(userId, {
        type: 'UPI_PENDING',
        title: `UPI payment ${p.status === 'VERIFICATION_REQUIRED' ? 'awaiting verification' : 'pending'}`,
        message: `Payment of ${formatINRPlain(p.amountPaise)} to ${p.merchantName} (${p.trRef}) needs confirmation.`,
        relatedEntityType: 'PAYMENT_ATTEMPT',
        relatedEntityId: p.id,
        uniqueKey: `upi-pending-${p.id}-${p.status}`,
      });
    }
  }

  // 5. Savings goal milestones (50%, 100%)
  if (prefs.savingsMilestones) {
    const goals = await prisma.savingsGoal.findMany({ where: { userId } });
    for (const g of goals) {
      if (g.targetAmountPaise <= 0) continue;
      const pct = Math.floor((g.currentAmountPaise / g.targetAmountPaise) * 100);
      if (pct >= 100) {
        await createNotificationIfNew(userId, {
          type: 'SAVINGS_MILESTONE',
          title: `Savings goal achieved: ${g.name}`,
          message: `Congratulations! You reached ${formatINRPlain(g.targetAmountPaise)} for ${g.name}.`,
          relatedEntityType: 'SAVINGS_GOAL',
          relatedEntityId: g.id,
          uniqueKey: `goal-100-${g.id}`,
        });
      } else if (pct >= 50) {
        await createNotificationIfNew(userId, {
          type: 'SAVINGS_MILESTONE',
          title: `Halfway to ${g.name}`,
          message: `You have saved ${pct}% (${formatINRPlain(g.currentAmountPaise)}) toward ${g.name}.`,
          relatedEntityType: 'SAVINGS_GOAL',
          relatedEntityId: g.id,
          uniqueKey: `goal-50-${g.id}`,
        });
      }
    }
  }
}

module.exports = { syncUserNotifications };
