const { prisma } = require('../config/prisma');
const { AppError } = require('../utils/errors');
const asyncHandler = require('../utils/asyncHandler');

const listMerchants = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { search } = req.query;

  const where = { userId };
  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { name: { contains: q } },
      { categoryHint: { contains: q } },
      { notes: { contains: q } },
    ];
  }

  const merchants = await prisma.merchant.findMany({
    where,
    include: {
      paymentAttempts: {
        orderBy: { createdAt: 'desc' },
        take: 10,
      },
      _count: {
        select: { transactions: true, paymentAttempts: true },
      },
    },
    orderBy: { name: 'asc' },
  });

  const totals = await prisma.transaction.groupBy({
    by: ['merchantId'],
    where: {
      userId,
      merchantId: { not: null },
      type: 'EXPENSE',
      paymentStatus: { notIn: ['FAILED', 'CANCELLED', 'PENDING'] },
    },
    _sum: { amountPaise: true },
  });

  const totalMap = {};
  for (const row of totals) {
    if (row.merchantId) totalMap[row.merchantId] = row._sum.amountPaise || 0;
  }

  const enriched = merchants.map((m) => ({
    ...m,
    totalPaidPaise: totalMap[m.id] || 0,
  }));

  res.json({ success: true, merchants: enriched });
});

const createMerchant = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { name, categoryHint, phone, notes } = req.body;

  const merchant = await prisma.merchant.create({
    data: {
      userId,
      name: name.trim(),
      categoryHint: categoryHint || null,
      phone: phone || null,
      notes: notes || null,
    },
  });

  res.status(201).json({ success: true, merchant });
});

const updateMerchant = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const existing = await prisma.merchant.findFirst({
    where: { id: req.params.id, userId },
  });
  if (!existing) throw new AppError('Merchant not found.', 404);

  const { name, categoryHint, phone, notes } = req.body;

  const updated = await prisma.merchant.update({
    where: { id: existing.id },
    data: {
      name: name !== undefined ? name.trim() : existing.name,
      categoryHint: categoryHint !== undefined ? categoryHint : existing.categoryHint,
      phone: phone !== undefined ? phone : existing.phone,
      notes: notes !== undefined ? notes : existing.notes,
    },
  });

  res.json({ success: true, merchant: updated });
});

const deleteMerchant = asyncHandler(async (req, res) => {
  const existing = await prisma.merchant.findFirst({
    where: { id: req.params.id, userId: req.user.id },
  });
  if (!existing) throw new AppError('Merchant not found.', 404);

  await prisma.merchant.delete({ where: { id: existing.id } });
  res.json({ success: true, message: 'Merchant deleted.' });
});

module.exports = {
  listMerchants,
  createMerchant,
  updateMerchant,
  deleteMerchant,
};
