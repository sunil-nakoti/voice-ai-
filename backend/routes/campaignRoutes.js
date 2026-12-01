const express = require('express');
const router = express.Router();
const campaignController = require('../controllers/campaignController');
const { protect } = require('../middleware/authMiddleware');

// All routes require authentication
router.use(protect);

// POST /api/campaigns/generate - Generate campaign from portfolio
router.post('/generate', campaignController.generateCampaign);

// GET /api/campaigns - Get all campaigns
router.get('/', campaignController.getCampaigns);

// GET /api/campaigns/:id - Get campaign by ID
router.get('/:id', campaignController.getCampaignById);

// PATCH /api/campaigns/:id/status - Update campaign status
const { logAudit } = require('../middleware/auditMiddleware');
router.patch('/:id/status', logAudit('Campaign', 'campaign.status_change'), campaignController.updateCampaignStatus);

// DELETE /api/campaigns/:id - Delete campaign
router.delete('/:id', campaignController.deleteCampaign);

// GET /api/campaigns/:id/analytics - Get campaign analytics
router.get('/:id/analytics', campaignController.getCampaignAnalytics);

module.exports = router;
