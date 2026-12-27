/**
 * Optional Demo Seed Script
 * Run explicitly via: `node prisma/seed.js`
 * Creates a clearly marked demo account (demo@finledger.in / Demo@1234)
 * with realistic sample wallets, merchants, budgets, subscriptions, and transactions.
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { prisma, initDatabase } = require('../config/prisma');
const { setupDefaultUserData } = require('../services/defaultSetup');
const { rupeesToPaise } = require('../utils/money');

async function main() {
  await initDatabase();

  const demoEmail = 'demo@finledger.in';
  const existing = await prisma.user.findUnique({ where: { email: demoEmail } });
  if (existing) {
    console.log('Demo user already exists (demo@finledger.in / Demo@1234). Skipping seed.');
    return;
  }

  const passwordHash = await bcrypt.hash('Demo@1234', 12);
  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        name: 'Aarav Sharma (Demo)',
        email: demoEmail,
        passwordHash,
      },
    });
    await setupDefaultUserData(tx, created.id);
    return created;
  });

  const wallets = await prisma.wallet.findMany({ where: { userId: user.id } });
  const bankWallet = wallets.find((w) => w.type === 'BANK');
  const upiWallet = wallets.find((w) => w.type === 'UPI');
  const cashWallet = wallets.find((w) => w.type === 'CASH');

  await prisma.wallet.update({ where: { id: bankWallet.id }, data: { openingBalancePaise: rupeesToPaise(85000), currentBalancePaise: rupeesToPaise(142500) } });
  await prisma.wallet.update({ where: { id: upiWallet.id }, data: { openingBalancePaise: rupeesToPaise(12000), currentBalancePaise: rupeesToPaise(8450) } });
  await prisma.wallet.update({ where: { id: cashWallet.id }, data: { openingBalancePaise: rupeesToPaise(5000), currentBalancePaise: rupeesToPaise(3800) } });

  const categories = await prisma.category.findMany({ where: { userId: user.id } });
  const cat = (name, type) => categories.find((c) => c.name === name && c.type === type)?.id;

  const merchants = await Promise.all([
    prisma.merchant.create({ data: { userId: user.id, name: 'Swiggy Instamart', categoryHint: 'Food & Dining', notes: 'Food and quick grocery delivery' } }),
    prisma.merchant.create({ data: { userId: user.id, name: 'Airtel Payments', categoryHint: 'Bills & Utilities', notes: 'Broadband and mobile postpaid billing' } }),
    prisma.merchant.create({ data: { userId: user.id, name: 'DMart Retail', categoryHint: 'Groceries', notes: 'Monthly household supermarket' } }),
  ]);

  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();

  const sampleTxs = [
    { type: 'INCOME', amountPaise: rupeesToPaise(95000), categoryId: cat('Salary', 'INCOME'), description: 'Monthly Salary Credit', date: new Date(y, m, 1), paymentMethod: 'BANK_TRANSFER', walletId: bankWallet.id },
    { type: 'INCOME', amountPaise: rupeesToPaise(18500), categoryId: cat('Freelance', 'INCOME'), description: 'UI Consulting Retainer', date: new Date(y, m, 6), paymentMethod: 'BANK_TRANSFER', walletId: bankWallet.id },
    { type: 'EXPENSE', amountPaise: rupeesToPaise(22000), categoryId: cat('Housing', 'EXPENSE'), description: 'Apartment Monthly Rent', date: new Date(y, m, 3), paymentMethod: 'BANK_TRANSFER', walletId: bankWallet.id },
    { type: 'EXPENSE', amountPaise: rupeesToPaise(4250), categoryId: cat('Groceries', 'EXPENSE'), description: 'Monthly Household Groceries', date: new Date(y, m, 5), paymentMethod: 'UPI', walletId: upiWallet.id, merchantId: merchants[2].id },
    { type: 'EXPENSE', amountPaise: rupeesToPaise(1499), categoryId: cat('Bills & Utilities', 'EXPENSE'), description: 'Fiber Broadband & Mobile', date: new Date(y, m, 8), paymentMethod: 'UPI', walletId: upiWallet.id, merchantId: merchants[1].id },
    { type: 'EXPENSE', amountPaise: rupeesToPaise(1850), categoryId: cat('Food & Dining', 'EXPENSE'), description: 'Weekend Dinner & Takeout', date: new Date(y, m, 11), paymentMethod: 'UPI', walletId: upiWallet.id, merchantId: merchants[0].id },
    { type: 'EXPENSE', amountPaise: rupeesToPaise(3200), categoryId: cat('Transportation', 'EXPENSE'), description: 'Fuel & Metro Pass', date: new Date(y, m, 14), paymentMethod: 'DEBIT_CARD', walletId: bankWallet.id },
    { type: 'EXPENSE', amountPaise: rupeesToPaise(1200), categoryId: cat('Healthcare', 'EXPENSE'), description: 'Pharmacy Medicines', date: new Date(y, m, 16), paymentMethod: 'CASH', walletId: cashWallet.id },
    { type: 'EXPENSE', amountPaise: rupeesToPaise(10000), categoryId: cat('Investments', 'EXPENSE'), description: 'Index Fund Monthly SIP', date: new Date(y, m, 18), paymentMethod: 'BANK_TRANSFER', walletId: bankWallet.id },
  ];

  for (const t of sampleTxs) {
    await prisma.transaction.create({ data: { userId: user.id, paymentStatus: 'COMPLETED', ...t } });
  }

  // Budgets for current month
  await prisma.budget.createMany({
    data: [
      { userId: user.id, categoryId: null, period: 'MONTHLY', month: m + 1, year: y, amountPaise: rupeesToPaise(60000), warningThreshold: 80 },
      { userId: user.id, categoryId: cat('Food & Dining', 'EXPENSE'), period: 'MONTHLY', month: m + 1, year: y, amountPaise: rupeesToPaise(8000), warningThreshold: 75 },
      { userId: user.id, categoryId: cat('Groceries', 'EXPENSE'), period: 'MONTHLY', month: m + 1, year: y, amountPaise: rupeesToPaise(10000), warningThreshold: 80 },
    ],
  });

  // Subscriptions
  await prisma.subscription.createMany({
    data: [
      { userId: user.id, name: 'Netflix Standard', provider: 'Netflix', amountPaise: rupeesToPaise(649), billingCycle: 'MONTHLY', nextPaymentDate: new Date(y, m, Math.min(28, now.getDate() + 2)), reminderDays: 3, categoryId: cat('Subscriptions', 'EXPENSE'), walletId: upiWallet.id },
      { userId: user.id, name: 'Spotify Premium', provider: 'Spotify', amountPaise: rupeesToPaise(119), billingCycle: 'MONTHLY', nextPaymentDate: new Date(y, m + 1, 5), reminderDays: 3, categoryId: cat('Subscriptions', 'EXPENSE'), walletId: upiWallet.id },
    ],
  });

  // Savings goal
  await prisma.savingsGoal.create({
    data: {
      userId: user.id,
      name: 'Emergency Reserve Fund',
      targetAmountPaise: rupeesToPaise(200000),
      currentAmountPaise: rupeesToPaise(125000),
      targetDate: new Date(y + 1, 5, 1),
    },
  });

  console.log('Optional demo seed completed: demo@finledger.in / Demo@1234');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
