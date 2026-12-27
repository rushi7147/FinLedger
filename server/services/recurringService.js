const { prisma } = require('../config/prisma');

function advanceDate(date, frequency) {
  const next = new Date(date);
  switch (frequency) {
    case 'DAILY':
      next.setDate(next.getDate() + 1);
      break;
    case 'WEEKLY':
      next.setDate(next.getDate() + 7);
      break;
    case 'MONTHLY':
      next.setMonth(next.getMonth() + 1);
      break;
    case 'YEARLY':
      next.setFullYear(next.getFullYear() + 1);
      break;
    default:
      next.setMonth(next.getMonth() + 1);
  }
  return next;
}

/**
 * Generates any due occurrences for active recurring schedules up to today.
 * Uses unique `occurrenceKey` (`recId:YYYY-MM-DD`) so duplicate occurrences can never be inserted.
 */
async function processDueRecurringTransactions(userId) {
  const now = new Date();
  const schedules = await prisma.recurringTransaction.findMany({
    where: {
      userId,
      status: 'ACTIVE',
      nextRunDate: { lte: now },
    },
  });

  let createdCount = 0;

  for (const sched of schedules) {
    let cursor = new Date(sched.nextRunDate);
    let safety = 0;

    while (cursor <= now && safety < 24) {
      safety += 1;
      if (sched.endDate && cursor > sched.endDate) {
        await prisma.recurringTransaction.update({
          where: { id: sched.id },
          data: { status: 'CANCELLED' },
        });
        break;
      }

      const occurrenceKey = `${sched.id}:${cursor.toISOString().slice(0, 10)}`;

      await prisma.$transaction(async (tx) => {
        const existing = await tx.transaction.findUnique({
          where: { userId_occurrenceKey: { userId, occurrenceKey } },
        });

        if (!existing) {
          await tx.transaction.create({
            data: {
              userId,
              type: sched.type,
              amountPaise: sched.amountPaise,
              categoryId: sched.categoryId,
              description: sched.title,
              date: new Date(cursor),
              paymentMethod: sched.paymentMethod,
              walletId: sched.walletId,
              merchantId: sched.merchantId,
              paymentStatus: 'COMPLETED',
              notes: sched.notes || 'Auto-generated from recurring schedule',
              recurringId: sched.id,
              occurrenceKey,
            },
          });

          const balanceDelta = sched.type === 'INCOME' ? sched.amountPaise : -sched.amountPaise;
          await tx.wallet.update({
            where: { id: sched.walletId },
            data: { currentBalancePaise: { increment: balanceDelta } },
          });
          createdCount += 1;
        }

        const nextDate = advanceDate(cursor, sched.frequency);
        await tx.recurringTransaction.update({
          where: { id: sched.id },
          data: {
            lastGeneratedAt: new Date(cursor),
            nextRunDate: nextDate,
          },
        });
        cursor = nextDate;
      });
    }
  }

  return createdCount;
}

module.exports = { processDueRecurringTransactions, advanceDate };
