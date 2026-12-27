const express = require('express');
const reportController = require('../controllers/reportController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/summary', reportController.getDashboardSummary);
router.get('/detailed', reportController.getDetailedReports);
router.get('/insights', reportController.getFinancialInsights);

module.exports = router;
