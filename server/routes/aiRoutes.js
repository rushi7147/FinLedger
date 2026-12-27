const express = require('express');
const aiController = require('../controllers/aiController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.post('/chat', aiController.chat);
router.post('/confirm-action', aiController.confirmAction);

module.exports = router;
