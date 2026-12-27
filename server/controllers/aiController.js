const { prisma } = require('../config/prisma');
const { AppError } = require('../utils/errors');
const asyncHandler = require('../utils/asyncHandler');
const { askFinancialAssistant } = require('../services/aiService');
const { rupeesToPaise } = require('../utils/money');

const chat = asyncHandler(async (req, res) => {
  const { message } = req.body;
  if (!message || !message.trim()) {
    throw new AppError('Please enter a question for the assistant.', 400);
  }

  const reply = await askFinancialAssistant(req.user.id, message.trim());
  res.json({ success: true, ...reply });
});

/**
 * Executes an AI-proposed action ONLY after explicit user confirmation.
 */
const confirmAction = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { confirmed, actionType, payload } = req.body;

  if (!confirmed) {
    throw new AppError('Explicit user confirmation is required before modifying financial records.', 400);
  }

  if (actionType !== 'CREATE_EXPENSE') {
    throw new AppError('Unsupported AI action type.', 400);
  }

  const amountPaise = rupeesToPaise(payload?.amountRupees);
  if (amountPaise <= 0) throw new AppError('Invalid expense amount.', 400);

  const [defaultWallet, fallbackCat] = await Promise.all([
    prisma.wallet.findFirst({ where: { userId }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] }),
    prisma.category.findFirst({ where: { userId, type: 'EXPENSE', name: 'Others' } }),
  ]);

  if (!defaultWallet || !fallbackCat) {
    throw new AppError('Default wallet or category missing for your account.', 400);
  }

  const created = await prisma.$transaction(async (tx) => {
    const rec = await tx.transaction.create({
      data: {
        userId,
        type: 'EXPENSE',
        amountPaise,
        categoryId: payload.categoryId || fallbackCat.id,
        walletId: payload.walletId || defaultWallet.id,
        description: String(payload.description || 'AI Assistant Expense').trim(),
        date: new Date(),
        paymentMethod: 'UPI',
        paymentStatus: 'COMPLETED',
        notes: 'Confirmed via AI Financial Assistant',
      },
      include: { category: true, wallet: true },
    });

    await tx.wallet.update({
      where: { id: rec.walletId },
      data: { currentBalancePaise: { decrement: amountPaise } },
    });

    return rec;
  });

  res.status(201).json({ success: true, transaction: created });
});

module.exports = { chat, confirmAction };
