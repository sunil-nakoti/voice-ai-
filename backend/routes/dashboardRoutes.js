const express = require('express');
const { getDashboardData, simulateCampaignForecast } = require('../controllers/dashboardController');
const { protect, resolveTenant } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', protect, resolveTenant, getDashboardData);
router.post('/simulate-campaign', protect, resolveTenant, simulateCampaignForecast);

module.exports = router;
