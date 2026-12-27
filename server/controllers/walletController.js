const { prisma } = require('../config/prisma');
const { AppError } = require('../utils/errors');
const asyncHandler = require('../utils/asyncHandler');
const { rupeesToPaise } = require('../utils/money');

const listWallets = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const wallets = await prisma.wallet.findMany({
    where: { userId },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
  });

  const transfers = await prisma.walletTransfer.findMany({
    where: { userId },
    include: {
      fromWallet: { select: { id: true, name: true } },
      toWallet: { select: { id: true, name: true } },
    },
    orderBy: { date: 'desc' },
    take: 50,
  });

  const totalBalancePaise = wallets.reduce((sum, w) => sum + w.currentBalancePaise, 0);

  res.json({ success: true, wallets, transfers, totalBalancePaise });
});

const createWallet = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { name, type, openingBalance, institution, accountLast4, color, isDefault } = req.body;
  const openingBalancePaise = rupeesToPaise(openingBalance || 0);

  const wallet = await prisma.$transaction(async (tx) => {
    if (isDefault) {
      await tx.wallet.updateMany({ where: { userId }, data: { isDefault: false } });
    }
    return tx.wallet.create({
      data: {
        userId,
        name: name.trim(),
        type,
        openingBalancePaise,
        currentBalancePaise: openingBalancePaise,
        institution: institution || null,
        accountLast4: accountLast4 || null,
        color: color || '#1E3A5F',
        isDefault: Boolean(isDefault),
      },
    });
  });

  res.status(201).json({ success: true, wallet });
});

const updateWallet = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const existing = await prisma.wallet.findFirst({
    where: { id: req.params.id, userId },
  });
  if (!existing) throw new AppError('Wallet not found.', 404);

  const { name, type, openingBalance, institution, accountLast4, color, isDefault } = req.body;

  const updated = await prisma.$transaction(async (tx) => {
    if (isDefault) {
      await tx.wallet.updateMany({ where: { userId }, data: { isDefault: false } });
    }

    let newCurrentBalance = existing.currentBalancePaise;
    let newOpeningBalance = existing.openingBalancePaise;

    if (openingBalance !== undefined) {
      newOpeningBalance = rupeesToPaise(openingBalance);
      const diff = newOpeningBalance - existing.openingBalancePaise;
      newCurrentBalance += diff;
    }

    return tx.wallet.update({
      where: { id: existing.id },
      data: {
        name: name !== undefined ? name.trim() : existing.name,
        type: type || existing.type,
        openingBalancePaise: newOpeningBalance,
        currentBalancePaise: newCurrentBalance,
        institution: institution !== undefined ? institution : existing.institution,
        accountLast4: accountLast4 !== undefined ? accountLast4 : existing.accountLast4,
        color: color || existing.color,
        isDefault: isDefault !== undefined ? Boolean(isDefault) : existing.isDefault,
      },
    });
  });

  res.json({ success: true, wallet: updated });
});

const deleteWallet = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const existing = await prisma.wallet.findFirst({
    where: { id: req.params.id, userId },
  });
  if (!existing) throw new AppError('Wallet not found.', 404);

  const txCount = await prisma.transaction.count({ where: { walletId: existing.id, userId } });
  if (txCount > 0) {
    throw new AppError('Cannot delete a wallet that has existing transactions.', 400);
  }

  await prisma.wallet.delete({ where: { id: existing.id } });
  res.json({ success: true, message: 'Wallet deleted.' });
});

const transferBetweenWallets = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { fromWalletId, toWalletId, amount, date, note } = req.body;

  if (fromWalletId === toWalletId) {
    throw new AppError('Source and destination wallets must be different.', 400);
  }

  const amountPaise = rupeesToPaise(amount);
  if (amountPaise <= 0) {
    throw new AppError('Transfer amount must be greater than zero.', 400);
  }

  const [fromWallet, toWallet] = await Promise.all([
    prisma.wallet.findFirst({ where: { id: fromWalletId, userId } }),
    prisma.wallet.findFirst({ where: { id: toWalletId, userId } }),
  ]);

  if (!fromWallet || !toWallet) {
    throw new AppError('Invalid source or destination wallet.', 404);
  }

  const transfer = await prisma.$transaction(async (tx) => {
    await tx.wallet.update({
      where: { id: fromWalletId },
      data: { currentBalancePaise: { decrement: amountPaise } },
    });
    await tx.wallet.update({
      where: { id: toWalletId },
      data: { currentBalancePaise: { increment: amountPaise } },
    });

    return tx.walletTransfer.create({
      data: {
        userId,
        fromWalletId,
        toWalletId,
        amountPaise,
        date: date ? new Date(date) : new Date(),
        note: note || null,
      },
      include: {
        fromWallet: { select: { id: true, name: true } },
        toWallet: { select: { id: true, name: true } },
      },
    });
  });

  res.status(201).json({ success: true, transfer });
});

const getWalletReport = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const wallets = await prisma.wallet.findMany({ where: { userId } });

  const txs = await prisma.transaction.findMany({
    where: { userId, paymentStatus: { notIn: ['FAILED', 'CANCELLED'] } },
    select: { walletId: true, type: true, amountPaise: true },
  });

  const report = wallets.map((w) => {
    const wTx = txs.filter((t) => t.walletId === w.id);
    const totalIncomePaise = wTx.filter((t) => t.type === 'INCOME').reduce((s, t) => s + t.amountPaise, 0);
    const totalExpensePaise = wTx.filter((t) => t.type === 'EXPENSE').reduce((s, t) => s + t.amountPaise, 0);
    return {
      ...w,
      totalIncomePaise,
      totalExpensePaise,
      transactionCount: wTx.length,
    };
  });

  res.json({ success: true, report });
});

module.exports = {
  listWallets,
  createWallet,
  updateWallet,
  deleteWallet,
  transferBetweenWallets,
  getWalletReport,
};
