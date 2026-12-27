const express = require('express');
const { z } = require('zod');
const merchantController = require('../controllers/merchantController');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const router = express.Router();
router.use(requireAuth);

const merchantSchema = z.object({
  name: z.string().min(1, 'Merchant name is required').max(80),
  categoryHint: z.string().max(60).optional().nullable(),
  phone: z.string().max(20).optional().nullable(),
  notes: z.string().max(300).optional().nullable(),
});

router.get('/', merchantController.listMerchants);
router.post('/', validate(merchantSchema), merchantController.createMerchant);
router.put('/:id', merchantController.updateMerchant);
router.delete('/:id', merchantController.deleteMerchant);

module.exports = router;
