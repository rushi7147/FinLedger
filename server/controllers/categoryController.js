const { prisma } = require('../config/prisma');
const { AppError } = require('../utils/errors');
const asyncHandler = require('../utils/asyncHandler');

const listCategories = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { type } = req.query;
  const where = { userId };
  if (type && ['INCOME', 'EXPENSE'].includes(type)) where.type = type;

  const categories = await prisma.category.findMany({
    where,
    orderBy: [{ type: 'asc' }, { isDefault: 'desc' }, { name: 'asc' }],
  });

  const spendingRows = await prisma.transaction.groupBy({
    by: ['categoryId'],
    where: { userId, paymentStatus: { notIn: ['FAILED', 'CANCELLED'] } },
    _sum: { amountPaise: true },
    _count: { id: true },
  });

  const statsMap = {};
  for (const row of spendingRows) {
    statsMap[row.categoryId] = {
      totalPaise: row._sum.amountPaise || 0,
      count: row._count.id || 0,
    };
  }

  const enriched = categories.map((c) => ({
    ...c,
    subcategories: JSON.parse(c.subcategories || '[]'),
    totalPaise: statsMap[c.id]?.totalPaise || 0,
    transactionCount: statsMap[c.id]?.count || 0,
  }));

  res.json({ success: true, categories: enriched });
});

const createCategory = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { name, type, icon, color, subcategories } = req.body;

  const created = await prisma.category.create({
    data: {
      userId,
      name: name.trim(),
      type,
      icon: icon || 'Tag',
      color: color || '#1E3A5F',
      subcategories: JSON.stringify(Array.isArray(subcategories) ? subcategories : []),
      isDefault: false,
    },
  });

  res.status(201).json({
    success: true,
    category: { ...created, subcategories: JSON.parse(created.subcategories) },
  });
});

const updateCategory = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const existing = await prisma.category.findFirst({
    where: { id: req.params.id, userId },
  });
  if (!existing) throw new AppError('Category not found.', 404);

  const { name, icon, color, subcategories } = req.body;
  const updated = await prisma.category.update({
    where: { id: existing.id },
    data: {
      name: name !== undefined ? name.trim() : existing.name,
      icon: icon || existing.icon,
      color: color || existing.color,
      subcategories:
        subcategories !== undefined ? JSON.stringify(subcategories) : existing.subcategories,
    },
  });

  res.json({
    success: true,
    category: { ...updated, subcategories: JSON.parse(updated.subcategories) },
  });
});

const deleteCategory = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const existing = await prisma.category.findFirst({
    where: { id: req.params.id, userId },
  });
  if (!existing) throw new AppError('Category not found.', 404);

  const usageCount = await prisma.transaction.count({
    where: { categoryId: existing.id, userId },
  });
  if (usageCount > 0) {
    throw new AppError('Cannot delete a category that is linked to existing transactions.', 400);
  }

  await prisma.category.delete({ where: { id: existing.id } });
  res.json({ success: true, message: 'Category deleted.' });
});

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};
