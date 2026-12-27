const { prisma } = require('../config/prisma');
const { AppError } = require('../utils/errors');
const asyncHandler = require('../utils/asyncHandler');
const { rupeesToPaise } = require('../utils/money');
const { syncUserNotifications } = require('../services/notificationService');

function shouldAffectBalance(status) {
  return status === 'COMPLETED' || status === 'UNVERIFIED';
}

const listTransactions = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const {
    search,
    type,
    entrySource,
    categoryId,
    walletId,
    merchantId,
    merchantName,
    paymentMethod,
    paymentStatus,
    startDate,
    endDate,
    month,
    year,
    sortBy = 'date',
    sortOrder = 'desc',
    page = '1',
    limit = '50',
  } = req.query;

  const where = { userId };
  if (type && ['INCOME', 'EXPENSE'].includes(type)) where.type = type;
  if (entrySource && ['MANUAL', 'UPI'].includes(entrySource)) where.entrySource = entrySource;
  if (categoryId) where.categoryId = categoryId;
  if (walletId) where.walletId = walletId;
  if (merchantId) where.merchantId = merchantId;
  if (merchantName && merchantName.trim()) {
    where.merchantName = { contains: merchantName.trim() };
  }
  if (paymentMethod) where.paymentMethod = paymentMethod;
  if (paymentStatus) where.paymentStatus = paymentStatus;

  if (month && year) {
    const m = parseInt(month, 10);
    const y = parseInt(year, 10);
    where.date = {
      gte: new Date(y, m - 1, 1),
      lte: new Date(y, m, 0, 23, 59, 59, 999),
    };
  } else if (startDate || endDate) {
    where.date = {};
    if (startDate) where.date.gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      where.date.lte = end;
    }
  }

  if (search && search.trim()) {
    const term = search.trim();
    where.OR = [
      { description: { contains: term } },
      { merchantName: { contains: term } },
      { notes: { contains: term } },
      { subcategory: { contains: term } },
    ];
  }

  const orderField = sortBy === 'amount' ? 'amountPaise' : 'date';
  const orderDir = sortOrder === 'asc' ? 'asc' : 'desc';

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));

  const [items, total] = await Promise.all([
    prisma.transaction.findMany({
      where,
      include: {
        category: true,
        wallet: true,
        merchant: true,
        paymentAttempts: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      orderBy: [{ [orderField]: orderDir }, { createdAt: 'desc' }],
      skip: (pageNum - 1) * limitNum,
      take: limitNum,
    }),
    prisma.transaction.count({ where }),
  ]);

  res.json({
    success: true,
    transactions: items,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
    },
  });
});

const getTransaction = asyncHandler(async (req, res) => {
  const tx = await prisma.transaction.findFirst({
    where: { id: req.params.id, userId: req.user.id },
    include: {
      category: true,
      wallet: true,
      merchant: true,
      paymentAttempts: { orderBy: { createdAt: 'desc' } },
      receipt: true,
    },
  });
  if (!tx) throw new AppError('Transaction not found.', 404);
  res.json({ success: true, transaction: tx });
});

const createTransaction = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const {
    type,
    amount,
    amountPaise: providedPaise,
    categoryId,
    subcategory,
    description,
    date,
    paymentMethod,
    walletId,
    merchantId,
    merchantName,
    entrySource = 'MANUAL',
    paymentStatus,
    notes,
    receiptId,
    idempotencyKey,
  } = req.body;

  // Prevent duplicate expense entries when an idempotencyKey is supplied
  const occurrenceKey = idempotencyKey ? `idem:${idempotencyKey.trim()}` : null;
  if (occurrenceKey) {
    const existingDup = await prisma.transaction.findUnique({
      where: { userId_occurrenceKey: { userId, occurrenceKey } },
      include: { category: true, wallet: true, merchant: true },
    });
    if (existingDup) {
      return res.status(200).json({
        success: true,
        duplicatePrevented: true,
        transaction: existingDup,
      });
    }
  }

  const amountPaise = providedPaise !== undefined ? parseInt(providedPaise, 10) : rupeesToPaise(amount);
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new AppError('Amount must be greater than zero.', 400);
  }

  // Verify ownership of category, wallet, and optional merchant
  const [category, wallet] = await Promise.all([
    prisma.category.findFirst({ where: { id: categoryId, userId } }),
    prisma.wallet.findFirst({ where: { id: walletId, userId } }),
  ]);

  if (!category) throw new AppError('Selected category does not belong to your account.', 400);
  if (!wallet) throw new AppError('Selected wallet does not belong to your account.', 400);

  let resolvedMerchantName = merchantName ? merchantName.trim() : null;
  if (merchantId) {
    const merchant = await prisma.merchant.findFirst({ where: { id: merchantId, userId } });
    if (!merchant) throw new AppError('Selected merchant does not belong to your account.', 400);
    if (!resolvedMerchantName) resolvedMerchantName = merchant.name;
  }

  const finalStatus = paymentStatus || 'COMPLETED';

  const created = await prisma.$transaction(async (tx) => {
    const record = await tx.transaction.create({
      data: {
        userId,
        type,
        amountPaise,
        categoryId,
        subcategory: subcategory || null,
        description: description.trim(),
        date: date ? new Date(date) : new Date(),
        paymentMethod,
        walletId,
        merchantId: merchantId || null,
        merchantName: resolvedMerchantName,
        entrySource: entrySource === 'UPI' ? 'UPI' : 'MANUAL',
        paymentStatus: finalStatus,
        notes: notes || null,
        receiptId: receiptId || null,
        occurrenceKey,
      },
      include: { category: true, wallet: true, merchant: true },
    });

    if (shouldAffectBalance(finalStatus)) {
      const delta = type === 'INCOME' ? amountPaise : -amountPaise;
      await tx.wallet.update({
        where: { id: walletId },
        data: { currentBalancePaise: { increment: delta } },
      });
    }

    if (receiptId) {
      await tx.receipt.updateMany({
        where: { id: receiptId, userId },
        data: { status: 'SAVED' },
      });
    }

    return record;
  });

  await syncUserNotifications(userId).catch(() => {});

  res.status(201).json({ success: true, transaction: created });
});

const updateTransaction = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const existing = await prisma.transaction.findFirst({
    where: { id: req.params.id, userId },
  });
  if (!existing) throw new AppError('Transaction not found.', 404);

  const {
    type,
    amount,
    amountPaise: providedPaise,
    categoryId,
    subcategory,
    description,
    date,
    paymentMethod,
    walletId,
    merchantId,
    merchantName,
    paymentStatus,
    notes,
  } = req.body;

  const newType = type || existing.type;
  const newAmountPaise =
    providedPaise !== undefined
      ? parseInt(providedPaise, 10)
      : amount !== undefined
      ? rupeesToPaise(amount)
      : existing.amountPaise;

  if (!Number.isInteger(newAmountPaise) || newAmountPaise <= 0) {
    throw new AppError('Amount must be greater than zero.', 400);
  }

  const newCategoryId = categoryId || existing.categoryId;
  const newWalletId = walletId || existing.walletId;
  const newStatus = paymentStatus || existing.paymentStatus;

  const [catOk, walletOk] = await Promise.all([
    prisma.category.findFirst({ where: { id: newCategoryId, userId } }),
    prisma.wallet.findFirst({ where: { id: newWalletId, userId } }),
  ]);
  if (!catOk) throw new AppError('Invalid category.', 400);
  if (!walletOk) throw new AppError('Invalid wallet.', 400);

  if (merchantId) {
    const mOk = await prisma.merchant.findFirst({ where: { id: merchantId, userId } });
    if (!mOk) throw new AppError('Invalid merchant.', 400);
  }

  const updated = await prisma.$transaction(async (tx) => {
    // Reverse old balance effect if applicable
    if (shouldAffectBalance(existing.paymentStatus)) {
      const reverseDelta = existing.type === 'INCOME' ? -existing.amountPaise : existing.amountPaise;
      await tx.wallet.update({
        where: { id: existing.walletId },
        data: { currentBalancePaise: { increment: reverseDelta } },
      });
    }

    const rec = await tx.transaction.update({
      where: { id: existing.id },
      data: {
        type: newType,
        amountPaise: newAmountPaise,
        categoryId: newCategoryId,
        subcategory: subcategory !== undefined ? subcategory : existing.subcategory,
        description: description !== undefined ? description.trim() : existing.description,
        date: date ? new Date(date) : existing.date,
        paymentMethod: paymentMethod || existing.paymentMethod,
        walletId: newWalletId,
        merchantId: merchantId !== undefined ? (merchantId || null) : existing.merchantId,
        merchantName: merchantName !== undefined ? (merchantName ? merchantName.trim() : null) : existing.merchantName,
        paymentStatus: newStatus,
        notes: notes !== undefined ? notes : existing.notes,
      },
      include: { category: true, wallet: true, merchant: true },
    });

    // Apply new balance effect if applicable
    if (shouldAffectBalance(newStatus)) {
      const applyDelta = newType === 'INCOME' ? newAmountPaise : -newAmountPaise;
      await tx.wallet.update({
        where: { id: newWalletId },
        data: { currentBalancePaise: { increment: applyDelta } },
      });
    }

    return rec;
  });

  await syncUserNotifications(userId).catch(() => {});

  res.json({ success: true, transaction: updated });
});

const deleteTransaction = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const existing = await prisma.transaction.findFirst({
    where: { id: req.params.id, userId },
  });
  if (!existing) throw new AppError('Transaction not found.', 404);

  await prisma.$transaction(async (tx) => {
    if (shouldAffectBalance(existing.paymentStatus)) {
      const reverseDelta = existing.type === 'INCOME' ? -existing.amountPaise : existing.amountPaise;
      await tx.wallet.update({
        where: { id: existing.walletId },
        data: { currentBalancePaise: { increment: reverseDelta } },
      });
    }
    await tx.transaction.delete({ where: { id: existing.id } });
  });

  res.json({ success: true, message: 'Transaction deleted.' });
});

module.exports = {
  listTransactions,
  getTransaction,
  createTransaction,
  updateTransaction,
  deleteTransaction,
};
