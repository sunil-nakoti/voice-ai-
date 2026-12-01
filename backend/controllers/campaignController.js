const campaignService = require('../services/campaignService');

/**
 * Generate campaign from client / portfolio data
 */
exports.generateCampaign = async (req, res) => {
    try {
        const { portfolioId, clientName, industry, goal, personaId, name } = req.body;
        const userId = req.user.id;
        const tenantId = req.tenant?._id;

        const result = await campaignService.generateCampaign({
            portfolioId,
            clientName,
            industry,
            goal,
            personaId,
            name,
            userId,
            tenantId
        });

        res.status(201).json({
            success: true,
            data: result.campaign,
            message: result.message
        });
    } catch (error) {
        console.error('[Campaign Controller] Generate error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Failed to generate campaign'
        });
    }
};

/**
 * Get all campaigns
 */
exports.getCampaigns = async (req, res) => {
    try {
        const userId = req.user.id;
        const campaigns = await campaignService.getCampaigns(userId);

        res.status(200).json({
            success: true,
            data: campaigns
        });
    } catch (error) {
        console.error('[Campaign Controller] Get campaigns error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Failed to fetch campaigns'
        });
    }
};

/**
 * Get campaign by ID
 */
exports.getCampaignById = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const campaign = await campaignService.getCampaignById(id, userId);

        if (!campaign) {
            return res.status(404).json({
                success: false,
                message: 'Campaign not found'
            });
        }

        res.status(200).json({
            success: true,
            data: campaign
        });
    } catch (error) {
        console.error('[Campaign Controller] Get campaign error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Failed to fetch campaign'
        });
    }
};

/**
 * Update campaign status
 */
exports.updateCampaignStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, playbookId, agentId, brandingProfileId, phoneNumberIds } = req.body;
        const userId = req.user.id;

        const campaign = await campaignService.updateCampaignStatus(id, userId, status, {
            playbookId, agentId, brandingProfileId, phoneNumberIds
        });

        res.status(200).json({
            success: true,
            data: campaign,
            message: `Campaign ${status.toLowerCase()}`
        });
    } catch (error) {
        console.error('[Campaign Controller] Update status error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Failed to update campaign status'
        });
    }
};

/**
 * Delete campaign
 */
exports.deleteCampaign = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        await campaignService.deleteCampaign(id, userId);

        res.status(200).json({
            success: true,
            message: 'Campaign deleted successfully'
        });
    } catch (error) {
        console.error('[Campaign Controller] Delete error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Failed to delete campaign'
        });
    }
};

/**
 * Get campaign analytics
 */
exports.getCampaignAnalytics = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const analytics = await campaignService.getCampaignAnalytics(id, userId);

        res.status(200).json({
            success: true,
            data: analytics
        });
    } catch (error) {
        console.error('[Campaign Controller] Analytics error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Failed to fetch analytics'
        });
    }
};
