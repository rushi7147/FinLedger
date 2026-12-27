const express = require('express');
const receiptController = require('../controllers/receiptController');
const { requireAuth } = require('../middleware/auth');
const { receiptUpload } = require('../middleware/upload');

const router = express.Router();
router.use(requireAuth);

router.get('/', receiptController.listReceipts);
router.post('/scan', receiptUpload.single('receipt'), receiptController.uploadAndScanReceipt);
router.put('/:id/discard', receiptController.discardReceipt);

module.exports = router;
