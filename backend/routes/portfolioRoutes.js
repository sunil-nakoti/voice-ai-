const express = require('express');
// [Hydrogen 4] Original: const { getPortfolios, updatePortfolio, deletePortfolio, getPortfolioDebtors, getLaunchConfig, mapHeaders, importPortfolio, enrichData, syncFromCatalyst, getCatalystUnsyncedPortfolios, verifyDebtors } = require('../controllers/portfolioController');
const { getPortfolios, updatePortfolio, deletePortfolio, getPortfolioDebtors, getLaunchConfig, mapHeaders, importPortfolio, enrichData, verifyDebtors, updateContactStatus } = require('../controllers/portfolioController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// Static routes FIRST - before /:id
router.route('/launch-config').get(protect, getLaunchConfig);
router.route('/map-headers').post(protect, mapHeaders);
router.route('/import').post(protect, importPortfolio);
router.route('/enrich').post(protect, enrichData);
// [Hydrogen 4] External Debt Catalyst sync routes removed:
// router.route('/sync-from-catalyst').post(protect, syncFromCatalyst);
// router.route('/catalyst-unsynced').get(protect, getCatalystUnsyncedPortfolios);

// [Hydrogen 4] Authenticated contact status update (replaces legacy /api/debtors/:id/status)
router.route('/contacts/:id/status').patch(protect, updateContactStatus);

// Dynamic routes AFTER
router.route('/').get(protect, getPortfolios);
router.route('/:id').put(protect, updatePortfolio).delete(protect, deletePortfolio);
router.route('/:id/debtors').get(protect, getPortfolioDebtors);
router.route('/:id/contacts').get(protect, getPortfolioDebtors);
router.route('/:id/verify-debtors').post(protect, verifyDebtors);

module.exports = router;