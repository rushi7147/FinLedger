const express = require('express');
const { z } = require('zod');
const categoryController = require('../controllers/categoryController');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const router = express.Router();
router.use(requireAuth);

const createSchema = z.object({
  name: z.string().min(1, 'Category name is required').max(50),
  type: z.enum(['INCOME', 'EXPENSE']),
  icon: z.string().max(40).optional(),
  color: z.string().max(20).optional(),
  subcategories: z.array(z.string()).optional(),
});

router.get('/', categoryController.listCategories);
router.post('/', validate(createSchema), categoryController.createCategory);
router.put('/:id', categoryController.updateCategory);
router.delete('/:id', categoryController.deleteCategory);

module.exports = router;
