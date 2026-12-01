/**
 * Express Route for Agent Simulator Integration
 * File: server/routes/agentSimRoutes.js
 * 
 * Provides API endpoints for:
 * 1. Testing Agent Simulator connection
 * 2. Saving Agent Simulator credentials per tenant
 * 3. Fetching available AI agents for campaign / inbound setup
 */

const express = require('express');
const router = express.Router();
const { protect, getTenantDb } = require('../middleware/authMiddleware');
const { getAgents, testConnection, getAgentSimulatorConfig } = require('../services/agentSimulatorService');
const { getModels } = require('../models/tenantModels');

/**
 * @route   GET /api/agentsim/status
 * @desc    Get current Agent Simulator connection status for this tenant
 * @access  Private (Tenant Admin)
 */
router.get('/status', protect, async (req, res) => {
    try {
        const tenantDb = getTenantDb(req);
        const { Setting } = getModels(tenantDb);
        const setting = await Setting.findOne();

        const agentSim = setting?.agentSimulator || {};
        const isConfigured = !!(agentSim.baseUrl && agentSim.apiKey);

        res.json({
            isEnabled: agentSim.isEnabled || false,
            isConfigured,
            baseUrl: agentSim.baseUrl || '',
            agentLimit: agentSim.agentLimit || 5,
            maskedApiKey: agentSim.apiKey ? `••••••••${agentSim.apiKey.slice(-4)}` : ''
        });
    } catch (error) {
        console.error('[AgentSimRoutes] Status error:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * @route   GET /api/agentsim/agents
 * @desc    List available AI agents from Agent Simulator
 * @access  Private (Tenant Admin)
 */
router.get('/agents', protect, async (req, res) => {
    try {
        const tenantDb = getTenantDb(req);
        const agents = await getAgents(tenantDb);
        res.json(agents);
    } catch (error) {
        console.error('[AgentSimRoutes] Fetch agents error:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * @route   POST /api/agentsim/test
 * @desc    Test connection using provided credentials before saving
 * @access  Private (Tenant Admin)
 */
router.post('/test', protect, async (req, res) => {
    try {
        const { baseUrl, apiKey } = req.body;
        const result = await testConnection(baseUrl, apiKey);
        if (!result.success) {
            return res.status(400).json(result);
        }
        res.json(result);
    } catch (error) {
        console.error('[AgentSimRoutes] Test error:', error);
        res.status(400).json({ success: false, message: error.message, agentCount: 0 });
    }
});

/**
 * @route   POST /api/agentsim/settings
 * @desc    Save Agent Simulator settings for this tenant
 * @access  Private (Tenant Admin)
 */
router.post('/settings', protect, async (req, res) => {
    try {
        const tenantDb = getTenantDb(req);
        const { Setting } = getModels(tenantDb);
        const { baseUrl, apiKey, isEnabled, agentLimit } = req.body;

        const updateData = {
            'agentSimulator.baseUrl': (baseUrl || '').trim(),
            'agentSimulator.isEnabled': isEnabled !== undefined ? isEnabled : true,
            'agentSimulator.agentLimit': agentLimit || 5
        };

        // Only update API key if a new one was entered (not the masked placeholder)
        if (apiKey && !apiKey.startsWith('••••••••')) {
            updateData['agentSimulator.apiKey'] = apiKey.trim();
        }

        const setting = await Setting.findOneAndUpdate(
            {},
            { $set: updateData },
            { new: true, upsert: true }
        );

        res.json({
            success: true,
            message: 'Agent Simulator settings saved successfully!',
            settings: {
                isEnabled: setting.agentSimulator?.isEnabled,
                baseUrl: setting.agentSimulator?.baseUrl,
                agentLimit: setting.agentSimulator?.agentLimit
            }
        });
    } catch (error) {
        console.error('[AgentSimRoutes] Save settings error:', error);
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
