const express = require('express');
const savingsGoalController = require('../controllers/savingsGoalController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', savingsGoalController.listSavingsGoals);
router.post('/', savingsGoalController.createSavingsGoal);
router.put('/:id', savingsGoalController.updateSavingsGoal);
router.delete('/:id', savingsGoalController.deleteSavingsGoal);

module.exports = router;
