const express = require('express');
const demoController = require('../controllers/demoController');
const { protect, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/flaky', demoController.getFlakyDemo);
router.post('/flaky/toggle', protect, requireAdmin, demoController.toggleFlakyDemo);

module.exports = router;
