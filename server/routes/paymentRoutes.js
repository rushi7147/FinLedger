const express = require('express');
const { z } = require('zod');
const paymentController = require('../controllers/paymentController');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const router = express.Router();

// Gateway webhook is authenticated via HMAC-SHA256 signature header, not user JWT
router.post('/webhook', paymentController.handleGatewayWebhook);

router.use(requireAuth);

const initiateSchema = z.object({
  transactionId: z.string().optional().nullable(),
  merchantId: z.string().optional().nullable(),
  merchantName: z.string().min(1, 'Merchant name is required').max(80),
  amount: z.union([z.number().positive(), z.string().min(1)]),
  description: z.string().min(1, 'Payment description is required').max(120),
  note: z.string().max(120).optional().nullable(),
  upiApp: z.enum(['GPAY', 'PHONEPE', 'PAYTM', 'BHIM', 'OTHER']).default('OTHER'),
  trRef: z.string().max(40).optional().nullable(),
  idempotencyKey: z.string().max(80).optional(),
  createExpenseIfMissing: z.boolean().optional(),
  categoryId: z.string().optional().nullable(),
  walletId: z.string().optional().nullable(),
  date: z.string().optional().nullable(),
});

router.get('/resolve-target', paymentController.resolveUpiTarget);
router.get('/by-idempotency/:key', paymentController.getPaymentByIdempotencyKey);
router.get('/', paymentController.listPayments);
router.post('/initiate', validate(initiateSchema), paymentController.initiatePayment);
router.get('/:id', paymentController.getPaymentStatus);
router.post('/:id/utr', validate(z.object({ utrNumber: z.string().min(8).max(30) })), paymentController.submitManualUtr);
router.post('/:id/reconcile', paymentController.reconcileManualUtr);
router.post('/:id/status', paymentController.markPaymentCancelledOrFailed);

module.exports = router;
