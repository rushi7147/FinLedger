const express = require('express');
const budgetController = require('../controllers/budgetController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', budgetController.listBudgets);
router.post('/', budgetController.createOrUpdateBudget);
router.put('/:id', budgetController.updateBudget);
router.delete('/:id', budgetController.deleteBudget);

module.exports = router;
