const env = require('../config/env');
const { prisma } = require('../config/prisma');
const { AppError } = require('../utils/errors');
const asyncHandler = require('../utils/asyncHandler');
const { rupeesToPaise } = require('../utils/money');
const {
  GENERIC_UPI_SCHEME_URI,
  generateTransactionRef,
  resolveConfiguredRecipientVpa,
  buildAndroidUpiUri,
  buildAndroidIntentUri,
  verifyWebhookSignature,
} = require('../utils/upi');
const { syncUserNotifications } = require('../services/notificationService');

const resolveUpiTarget = asyncHandler(async (req, res) => {
  const merchantName = String(req.query.merchantName || '').trim();
  const recipientVpa = resolveConfiguredRecipientVpa(merchantName);
  res.json({
    success: true,
    hasConfiguredRecipient: Boolean(recipientVpa),
    recipientVpa: recipientVpa || null,
  });
});

const listPayments = asyncHandler(async (req, res) => {
  const payments = await prisma.paymentAttempt.findMany({
    where: { userId: req.user.id },
    include: {
      merchant: true,
      transaction: { include: { category: true, wallet: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  res.json({ success: true, payments });
});

/**
 * Initiates a payment tracking attempt (and optional PENDING expense).
 * Does NOT store or invent recipient UPI IDs and does NOT generate invalid UPI links
 * when no valid recipient details are available from an integrated payment gateway.
 */
const initiatePayment = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const {
    transactionId,
    merchantId,
    merchantName,
    amount,
    description,
    note,
    upiApp = 'OTHER',
    trRef: clientTrRef,
    idempotencyKey,
    createExpenseIfMissing,
    categoryId,
    walletId,
    date,
  } = req.body;

  const amountPaise = rupeesToPaise(amount);
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new AppError('Payment amount must be greater than zero.', 400);
  }

  let resolvedMerchantId = merchantId || null;
  let resolvedMerchantName = merchantName.trim();

  if (resolvedMerchantId) {
    const savedMerchant = await prisma.merchant.findFirst({ where: { id: resolvedMerchantId, userId } });
    if (!savedMerchant) throw new AppError('Merchant not found.', 404);
    resolvedMerchantName = resolvedMerchantName || savedMerchant.name;
  }

  const cleanIdempotencyKey = idempotencyKey ? String(idempotencyKey).trim() || null : null;

  // Prevent duplicate payment attempts via idempotencyKey
  if (cleanIdempotencyKey) {
    const existingAttempt = await prisma.paymentAttempt.findUnique({
      where: { userId_idempotencyKey: { userId, idempotencyKey: cleanIdempotencyKey } },
      include: { merchant: true, transaction: true },
    });
    if (existingAttempt) {
      return res.json({
        success: true,
        duplicatePrevented: true,
        requiresRecipientDetails: !existingAttempt.upiUri,
        launchMode: existingAttempt.upiUri ? 'MERCHANT_ADDRESSED' : 'GENERIC_CHOOSER',
        androidIntentUri: buildAndroidIntentUri(existingAttempt.upiUri),
        fallbackSchemeUri: existingAttempt.upiUri || GENERIC_UPI_SCHEME_URI,
        message: existingAttempt.upiUri
          ? undefined
          : 'No merchant UPI ID is configured; opening Android UPI app chooser without a pre-filled payee.',
        paymentAttempt: existingAttempt,
      });
    }
  }

  // Prevent duplicate active pending payment attempt for the same linked transaction
  if (transactionId) {
    const linkedTx = await prisma.transaction.findFirst({
      where: { id: transactionId, userId },
    });
    if (!linkedTx) throw new AppError('Linked expense transaction not found.', 404);

    const activeAttempt = await prisma.paymentAttempt.findFirst({
      where: {
        userId,
        transactionId,
        status: { in: ['PENDING', 'VERIFICATION_REQUIRED', 'SUCCESS'] },
      },
      include: { merchant: true, transaction: true },
    });
    if (activeAttempt) {
      if (activeAttempt.status === 'SUCCESS') {
        throw new AppError('This transaction has already been paid and verified.', 409);
      }
      return res.json({
        success: true,
        reusedPendingAttempt: true,
        requiresRecipientDetails: !activeAttempt.upiUri,
        launchMode: activeAttempt.upiUri ? 'MERCHANT_ADDRESSED' : 'GENERIC_CHOOSER',
        androidIntentUri: buildAndroidIntentUri(activeAttempt.upiUri),
        fallbackSchemeUri: activeAttempt.upiUri || GENERIC_UPI_SCHEME_URI,
        message: activeAttempt.upiUri
          ? undefined
          : 'No merchant UPI ID is configured; opening Android UPI app chooser without a pre-filled payee.',
        paymentAttempt: activeAttempt,
      });
    }
  }

  const safeClientTrRef =
    clientTrRef && /^ET[A-Z0-9]{6,32}$/.test(String(clientTrRef).trim())
      ? String(clientTrRef).trim()
      : null;
  const trRef = safeClientTrRef || generateTransactionRef();
  const configuredVpa = resolveConfiguredRecipientVpa(resolvedMerchantName);
  const generatedUpiUri = buildAndroidUpiUri({
    recipientVpa: configuredVpa,
    merchantName: resolvedMerchantName,
    amountPaise,
    trRef,
    note: note || description,
  });

  const paymentAttempt = await prisma.$transaction(async (tx) => {
    let linkedTransactionId = transactionId || null;

    if (!linkedTransactionId && createExpenseIfMissing && categoryId && walletId) {
      const [cat, wal] = await Promise.all([
        tx.category.findFirst({ where: { id: categoryId, userId } }),
        tx.wallet.findFirst({ where: { id: walletId, userId } }),
      ]);
      if (!cat || !wal) throw new AppError('Invalid category or wallet for expense creation.', 400);

      const txOccurrenceKey = cleanIdempotencyKey ? `idem:${cleanIdempotencyKey}` : null;
      let existingTx = null;
      if (txOccurrenceKey) {
        existingTx = await tx.transaction.findUnique({
          where: { userId_occurrenceKey: { userId, occurrenceKey: txOccurrenceKey } },
        });
      }

      if (existingTx) {
        linkedTransactionId = existingTx.id;
      } else {
        const newExp = await tx.transaction.create({
          data: {
            userId,
            type: 'EXPENSE',
            amountPaise,
            categoryId,
            description: description.trim(),
            date: date ? new Date(date) : new Date(),
            paymentMethod: 'UPI',
            walletId,
            merchantId: resolvedMerchantId,
            merchantName: resolvedMerchantName,
            entrySource: 'UPI',
            paymentStatus: 'PENDING',
            notes: note ? note.trim() : null,
            occurrenceKey: txOccurrenceKey,
          },
        });
        linkedTransactionId = newExp.id;
      }
    }

    return tx.paymentAttempt.create({
      data: {
        userId,
        transactionId: linkedTransactionId,
        merchantId: resolvedMerchantId,
        merchantName: resolvedMerchantName,
        amountPaise,
        currency: 'INR',
        trRef,
        idempotencyKey: cleanIdempotencyKey,
        description: description.trim(),
        note: note || null,
        upiApp,
        upiUri: generatedUpiUri,
        status: 'PENDING',
        verificationSource: 'NONE',
      },
      include: {
        merchant: true,
        transaction: true,
      },
    });
  });

  await syncUserNotifications(userId).catch(() => {});

  res.status(201).json({
    success: true,
    requiresRecipientDetails: !generatedUpiUri,
    launchMode: generatedUpiUri ? 'MERCHANT_ADDRESSED' : 'GENERIC_CHOOSER',
    androidIntentUri: buildAndroidIntentUri(generatedUpiUri),
    fallbackSchemeUri: generatedUpiUri || GENERIC_UPI_SCHEME_URI,
    message: generatedUpiUri
      ? undefined
      : 'No merchant UPI ID is configured; opened Android UPI app chooser without a pre-filled merchant payee.',
    paymentAttempt,
  });
});

const getPaymentStatus = asyncHandler(async (req, res) => {
  const paymentAttempt = await prisma.paymentAttempt.findFirst({
    where: { id: req.params.id, userId: req.user.id },
    include: {
      merchant: true,
      transaction: { include: { category: true, wallet: true } },
    },
  });
  if (!paymentAttempt) throw new AppError('Payment attempt not found.', 404);

  res.json({
    success: true,
    requiresRecipientDetails: !paymentAttempt.upiUri,
    launchMode: paymentAttempt.upiUri ? 'MERCHANT_ADDRESSED' : 'GENERIC_CHOOSER',
    androidIntentUri: buildAndroidIntentUri(paymentAttempt.upiUri),
    fallbackSchemeUri: paymentAttempt.upiUri || GENERIC_UPI_SCHEME_URI,
    paymentAttempt,
  });
});

const getPaymentByIdempotencyKey = asyncHandler(async (req, res) => {
  const cleanKey = String(req.params.key || '').trim();
  if (!cleanKey) throw new AppError('Idempotency key is required.', 400);

  const paymentAttempt = await prisma.paymentAttempt.findUnique({
    where: { userId_idempotencyKey: { userId: req.user.id, idempotencyKey: cleanKey } },
    include: {
      merchant: true,
      transaction: { include: { category: true, wallet: true } },
    },
  });
  if (!paymentAttempt) throw new AppError('Payment attempt not found.', 404);

  res.json({
    success: true,
    requiresRecipientDetails: !paymentAttempt.upiUri,
    launchMode: paymentAttempt.upiUri ? 'MERCHANT_ADDRESSED' : 'GENERIC_CHOOSER',
    androidIntentUri: buildAndroidIntentUri(paymentAttempt.upiUri),
    fallbackSchemeUri: paymentAttempt.upiUri || GENERIC_UPI_SCHEME_URI,
    paymentAttempt,
  });
});

/**
 * Manual UTR submission for reconciliation.
 * Transitions status to VERIFICATION_REQUIRED, never directly to SUCCESS.
 */
const submitManualUtr = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { utrNumber } = req.body;
  const cleanUtr = String(utrNumber || '').trim().toUpperCase();

  if (!/^[A-Z0-9]{8,30}$/.test(cleanUtr)) {
    throw new AppError('Enter a valid 8-30 character alphanumeric UTR / Reference number.', 400);
  }

  const existing = await prisma.paymentAttempt.findFirst({
    where: { id: req.params.id, userId },
  });
  if (!existing) throw new AppError('Payment attempt not found.', 404);

  if (existing.status === 'SUCCESS') {
    throw new AppError('This payment is already verified.', 400);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const attempt = await tx.paymentAttempt.update({
      where: { id: existing.id },
      data: {
        utrNumber: cleanUtr,
        utrSubmittedAt: new Date(),
        status: 'VERIFICATION_REQUIRED',
        verificationSource: 'MANUAL_UTR',
      },
    });

    if (existing.transactionId) {
      await tx.transaction.updateMany({
        where: { id: existing.transactionId, userId },
        data: { paymentStatus: 'VERIFICATION_REQUIRED' },
      });
    }

    return attempt;
  });

  res.json({
    success: true,
    message: 'UTR recorded. Payment is marked as Verification Required until reconciled by a trusted source.',
    paymentAttempt: updated,
  });
});

/**
 * Allows user to record personal payment outcome after returning from UPI app:
 * - COMPLETED (user explicitly confirmed payment succeeded; stored as SUCCESS on PaymentAttempt)
 * - UNVERIFIED (user marked paid without automated verification)
 * - FAILED
 * - CANCELLED
 * Never auto-triggered on redirect/return; requires explicit user choice.
 */
const markPaymentCancelledOrFailed = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { status, reason } = req.body;

  if (!['COMPLETED', 'UNVERIFIED', 'FAILED', 'CANCELLED'].includes(status)) {
    throw new AppError('Status must be COMPLETED, UNVERIFIED, FAILED, or CANCELLED.', 400);
  }

  const existing = await prisma.paymentAttempt.findFirst({
    where: { id: req.params.id, userId },
  });
  if (!existing) throw new AppError('Payment attempt not found.', 404);

  const attemptStatus = status === 'COMPLETED' ? 'SUCCESS' : status;
  const verificationSource =
    status === 'COMPLETED'
      ? 'USER_CONFIRMED'
      : status === 'UNVERIFIED'
      ? 'USER_UNVERIFIED'
      : existing.verificationSource;

  const updated = await prisma.$transaction(async (tx) => {
    await tx.paymentAttempt.update({
      where: { id: existing.id },
      data: {
        status: attemptStatus,
        verificationSource,
        verifiedAt: status === 'COMPLETED' ? new Date() : null,
        failureReason: ['COMPLETED', 'UNVERIFIED'].includes(status) ? null : (reason || null),
      },
    });

    if (existing.transactionId) {
      const linkedTx = await tx.transaction.findFirst({
        where: { id: existing.transactionId, userId },
      });
      if (linkedTx) {
        const wasDeducted = ['COMPLETED', 'UNVERIFIED'].includes(linkedTx.paymentStatus);
        const shouldDeduct = ['COMPLETED', 'UNVERIFIED'].includes(status);

        await tx.transaction.update({
          where: { id: linkedTx.id },
          data: { paymentStatus: status },
        });

        if (shouldDeduct && !wasDeducted) {
          const delta = linkedTx.type === 'INCOME' ? linkedTx.amountPaise : -linkedTx.amountPaise;
          await tx.wallet.update({
            where: { id: linkedTx.walletId },
            data: { currentBalancePaise: { increment: delta } },
          });
        } else if (!shouldDeduct && wasDeducted) {
          const reverse = linkedTx.type === 'INCOME' ? -linkedTx.amountPaise : linkedTx.amountPaise;
          await tx.wallet.update({
            where: { id: linkedTx.walletId },
            data: { currentBalancePaise: { increment: reverse } },
          });
        }
      }
    }

    return tx.paymentAttempt.findUnique({
      where: { id: existing.id },
      include: { merchant: true, transaction: true },
    });
  });

  res.json({ success: true, paymentAttempt: updated });
});

/**
 * Authenticated, HMAC-SHA256 signed server-side webhook endpoint for supported UPI Payment Gateways.
 */
const handleGatewayWebhook = asyncHandler(async (req, res) => {
  const signature = req.headers['x-upi-signature'];
  const rawBody = req.rawBody || JSON.stringify(req.body);

  if (!verifyWebhookSignature(rawBody, signature, env.upiWebhookSecret)) {
    throw new AppError('Invalid webhook signature.', 401);
  }

  const { trRef, gatewayOrderId, gatewayPaymentId, status, utrNumber, failureReason } = req.body;
  if (!trRef || !['SUCCESS', 'FAILED'].includes(status)) {
    throw new AppError('Invalid webhook payload.', 400);
  }

  const attempt = await prisma.paymentAttempt.findUnique({ where: { trRef } });
  if (!attempt) {
    throw new AppError('PaymentAttempt not found for trRef.', 404);
  }

  if (attempt.status === 'SUCCESS') {
    return res.json({ success: true, message: 'Already verified', paymentAttempt: attempt });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const rec = await tx.paymentAttempt.update({
      where: { id: attempt.id },
      data: {
        status,
        gatewayOrderId: gatewayOrderId || attempt.gatewayOrderId,
        gatewayPaymentId: gatewayPaymentId || attempt.gatewayPaymentId,
        utrNumber: utrNumber || attempt.utrNumber,
        verificationSource: 'GATEWAY_WEBHOOK',
        verifiedAt: status === 'SUCCESS' ? new Date() : null,
        failureReason: status === 'FAILED' ? (failureReason || 'Gateway reported failure') : null,
      },
    });

    if (attempt.transactionId) {
      const linkedTx = await tx.transaction.findUnique({ where: { id: attempt.transactionId } });
      if (linkedTx) {
        const nextTxStatus = status === 'SUCCESS' ? 'COMPLETED' : 'FAILED';
        const wasDeducted = ['COMPLETED', 'UNVERIFIED'].includes(linkedTx.paymentStatus);
        await tx.transaction.update({
          where: { id: linkedTx.id },
          data: { paymentStatus: nextTxStatus },
        });
        if (nextTxStatus === 'COMPLETED' && !wasDeducted) {
          const delta = linkedTx.type === 'INCOME' ? linkedTx.amountPaise : -linkedTx.amountPaise;
          await tx.wallet.update({
            where: { id: linkedTx.walletId },
            data: { currentBalancePaise: { increment: delta } },
          });
        }
      }
    }

    return rec;
  });

  res.json({ success: true, paymentAttempt: updated });
});

const reconcileManualUtr = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { confirmedByStatement } = req.body;
  if (!confirmedByStatement) {
    throw new AppError('Statement reconciliation confirmation flag is required.', 400);
  }

  const attempt = await prisma.paymentAttempt.findFirst({
    where: { id: req.params.id, userId },
  });
  if (!attempt) throw new AppError('Payment attempt not found.', 404);
  if (!attempt.utrNumber) {
    throw new AppError('Cannot reconcile without a submitted UTR reference.', 400);
  }
  if (attempt.status === 'SUCCESS') {
    return res.json({ success: true, paymentAttempt: attempt });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const rec = await tx.paymentAttempt.update({
      where: { id: attempt.id },
      data: {
        status: 'SUCCESS',
        verifiedAt: new Date(),
      },
    });

    if (attempt.transactionId) {
      const linkedTx = await tx.transaction.findUnique({ where: { id: attempt.transactionId } });
      if (linkedTx && linkedTx.paymentStatus !== 'COMPLETED') {
        await tx.transaction.update({
          where: { id: linkedTx.id },
          data: { paymentStatus: 'COMPLETED' },
        });
        const delta = linkedTx.type === 'INCOME' ? linkedTx.amountPaise : -linkedTx.amountPaise;
        await tx.wallet.update({
          where: { id: linkedTx.walletId },
          data: { currentBalancePaise: { increment: delta } },
        });
      }
    }

    return rec;
  });

  res.json({ success: true, paymentAttempt: updated });
});

module.exports = {
  resolveUpiTarget,
  listPayments,
  initiatePayment,
  getPaymentStatus,
  getPaymentByIdempotencyKey,
  submitManualUtr,
  markPaymentCancelledOrFailed,
  handleGatewayWebhook,
  reconcileManualUtr,
};
