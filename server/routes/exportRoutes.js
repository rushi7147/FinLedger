const express = require('express');
const exportController = require('../controllers/exportController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/excel', exportController.exportExcel);
router.get('/pdf', exportController.exportPdf);
router.get('/csv', exportController.exportCsv);

module.exports = router;
