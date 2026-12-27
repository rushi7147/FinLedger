const express = require('express');
const { z } = require('zod');
const walletController = require('../controllers/walletController');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const router = express.Router();
router.use(requireAuth);

const walletSchema = z.object({
  name: z.string().min(1, 'Wallet name is required').max(60),
  type: z.enum(['CASH', 'BANK', 'UPI', 'CREDIT_CARD', 'DEBIT_CARD', 'OTHER']),
  openingBalance: z.union([z.number(), z.string()]).optional(),
  institution: z.string().max(80).optional().nullable(),
  accountLast4: z.string().max(4).optional().nullable(),
  color: z.string().max(20).optional(),
  isDefault: z.boolean().optional(),
});

const transferSchema = z.object({
  fromWalletId: z.string().min(1),
  toWalletId: z.string().min(1),
  amount: z.union([z.number().positive(), z.string().min(1)]),
  date: z.string().optional(),
  note: z.string().max(250).optional().nullable(),
});

router.get('/', walletController.listWallets);
router.get('/report', walletController.getWalletReport);
router.post('/', validate(walletSchema), walletController.createWallet);
router.post('/transfer', validate(transferSchema), walletController.transferBetweenWallets);
router.put('/:id', walletController.updateWallet);
router.delete('/:id', walletController.deleteWallet);

module.exports = router;
