const express = require('express');
const { z } = require('zod');
const txController = require('../controllers/transactionController');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const router = express.Router();
router.use(requireAuth);

const createSchema = z.object({
  type: z.enum(['INCOME', 'EXPENSE']),
  amount: z.union([z.number().positive(), z.string().min(1)]).optional(),
  amountPaise: z.number().int().positive().optional(),
  categoryId: z.string().min(1, 'Category is required'),
  subcategory: z.string().optional().nullable(),
  description: z.string().min(1, 'Description is required').max(200),
  date: z.string().optional(),
  paymentMethod: z.enum(['UPI', 'CASH', 'CREDIT_CARD', 'DEBIT_CARD', 'BANK_TRANSFER', 'OTHER']).default('UPI'),
  walletId: z.string().min(1, 'Wallet is required'),
  merchantId: z.string().optional().nullable(),
  merchantName: z.string().max(100).optional().nullable(),
  entrySource: z.enum(['MANUAL', 'UPI']).default('MANUAL'),
  paymentStatus: z.enum(['COMPLETED', 'UNVERIFIED', 'PENDING', 'FAILED', 'CANCELLED', 'VERIFICATION_REQUIRED']).optional(),
  notes: z.string().max(500).optional().nullable(),
  receiptId: z.string().optional().nullable(),
  idempotencyKey: z.string().max(120).optional().nullable(),
});

router.get('/', txController.listTransactions);
router.get('/:id', txController.getTransaction);
router.post('/', validate(createSchema), txController.createTransaction);
router.put('/:id', txController.updateTransaction);
router.delete('/:id', txController.deleteTransaction);

module.exports = router;
