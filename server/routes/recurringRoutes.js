const express = require('express');
const recurringController = require('../controllers/recurringController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', recurringController.listRecurring);
router.post('/', recurringController.createRecurring);
router.put('/:id', recurringController.updateRecurring);
router.delete('/:id', recurringController.deleteRecurring);

module.exports = router;
