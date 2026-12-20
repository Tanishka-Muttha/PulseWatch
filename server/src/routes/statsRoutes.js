const express = require('express');
const statsController = require('../controllers/statsController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', protect, statsController.getDashboardStats);

module.exports = router;
