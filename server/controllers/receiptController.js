const fs = require('fs');
const { prisma } = require('../config/prisma');
const { AppError } = require('../utils/errors');
const asyncHandler = require('../utils/asyncHandler');
const { scanReceiptImage } = require('../services/ocrService');

const listReceipts = asyncHandler(async (req, res) => {
  const receipts = await prisma.receipt.findMany({
    where: { userId: req.user.id },
    orderBy: { createdAt: 'desc' },
    take: 30,
  });
  res.json({ success: true, receipts });
});

const uploadAndScanReceipt = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError('Please upload a receipt image (PNG, JPEG, or WEBP).', 400);
  }

  const ocrResult = await scanReceiptImage(req.file.path);

  // Never automatically create an expense transaction; store parsed receipt draft for user review.
  const receipt = await prisma.receipt.create({
    data: {
      userId: req.user.id,
      fileName: req.file.originalname,
      filePath: req.file.filename,
      mimeType: req.file.mimetype,
      fileSize: req.file.size,
      rawText: ocrResult.rawText,
      extractedMerchant: ocrResult.extractedMerchant,
      extractedAmountPaise: ocrResult.extractedAmountPaise,
      extractedTaxPaise: ocrResult.extractedTaxPaise,
      extractedDate: ocrResult.extractedDate,
      extractedDescription: ocrResult.extractedDescription,
      suggestedCategory: ocrResult.suggestedCategory,
      status: 'PARSED',
    },
  });

  res.status(201).json({ success: true, receipt });
});

const discardReceipt = asyncHandler(async (req, res) => {
  const existing = await prisma.receipt.findFirst({
    where: { id: req.params.id, userId: req.user.id },
  });
  if (!existing) throw new AppError('Receipt not found.', 404);

  const updated = await prisma.receipt.update({
    where: { id: existing.id },
    data: { status: 'DISCARDED' },
  });
  res.json({ success: true, receipt: updated });
});

module.exports = { listReceipts, uploadAndScanReceipt, discardReceipt };
