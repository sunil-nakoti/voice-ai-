const express = require('express');
const { getSettings, updateSettings, updateApiKeys, getBillingData, getGeminiModels } = require('../controllers/settingsController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.route('/').get(protect, getSettings).put(protect, updateSettings);
router.route('/api-keys').put(protect, updateApiKeys);
router.route('/gemini-models').get(protect, getGeminiModels); // [Hydrogen 4] Admin UI Gemini model selector
router.route('/billing').get(protect, getBillingData);

module.exports = router;
