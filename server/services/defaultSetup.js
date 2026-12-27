const { DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES } = require('../config/constants');

/**
 * Seeds default categories and starter wallets for a newly registered user.
 * Accepts either `prisma` or a Prisma transaction client `tx`.
 */
async function setupDefaultUserData(tx, userId) {
  const categoryData = [
    ...DEFAULT_EXPENSE_CATEGORIES.map((c) => ({
      userId,
      name: c.name,
      type: 'EXPENSE',
      icon: c.icon,
      color: c.color,
      subcategories: JSON.stringify(c.subcategories),
      isDefault: true,
    })),
    ...DEFAULT_INCOME_CATEGORIES.map((c) => ({
      userId,
      name: c.name,
      type: 'INCOME',
      icon: c.icon,
      color: c.color,
      subcategories: JSON.stringify(c.subcategories),
      isDefault: true,
    })),
  ];

  for (const cat of categoryData) {
    await tx.category.create({ data: cat });
  }

  await tx.wallet.createMany({
    data: [
      {
        userId,
        name: 'Primary Bank Account',
        type: 'BANK',
        openingBalancePaise: 0,
        currentBalancePaise: 0,
        color: '#1E3A5F',
        isDefault: true,
      },
      {
        userId,
        name: 'UPI Wallet',
        type: 'UPI',
        openingBalancePaise: 0,
        currentBalancePaise: 0,
        color: '#0D9488',
        isDefault: false,
      },
      {
        userId,
        name: 'Cash in Hand',
        type: 'CASH',
        openingBalancePaise: 0,
        currentBalancePaise: 0,
        color: '#15803D',
        isDefault: false,
      },
    ],
  });
}

module.exports = { setupDefaultUserData };
