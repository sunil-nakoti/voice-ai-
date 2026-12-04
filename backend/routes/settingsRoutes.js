const express = require('express');
const { getSettings, updateSettings, updateApiKeys, getBillingData, getGeminiModels, testWebhook, testConnector } = require('../controllers/settingsController');
const { protect, resolveTenant } = require('../middleware/authMiddleware');

const router = express.Router();

router.route('/').get(protect, resolveTenant, getSettings).put(protect, resolveTenant, updateSettings);
router.route('/api-keys').put(protect, resolveTenant, updateApiKeys);
router.route('/gemini-models').get(protect, getGeminiModels); // [Hydrogen 4] Admin UI Gemini model selector
router.route('/billing').get(protect, resolveTenant, getBillingData);
router.route('/test-webhook').post(protect, testWebhook);
router.route('/test-connector').post(protect, resolveTenant, testConnector);

module.exports = router;
