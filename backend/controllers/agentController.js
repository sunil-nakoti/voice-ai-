const agentService = require('../services/agentService');
const Setting = require('../models/Setting');

// @desc    Get all AI agents for a user
// @route   GET /api/agents
// @access  Private
exports.getAgents = async (req, res, next) => {
  try {
    // [Hydrogen 4] Original: const agents = await agentService.getAgentsForUser(req.user.id, req.user.role);
    const tenantId = req.tenant?._id;
    const agents = await agentService.getAgentsForUser(req.user.id, req.user.role, tenantId);
    res.status(200).json({ success: true, data: agents });
  } catch (err) {
    res.status(500).json({ success: false, msg: 'Server Error' });
  }
};

// @desc    Create a new AI agent
// @route   POST /api/agents
// @access  Private
exports.createAgent = async (req, res, next) => {
    try {
        const tenantId = req.tenant?._id;
        const newAgent = await agentService.createAgent(req.body, req.user.id, tenantId);

        // --- EMAIL NOTIFICATION LOGIC ---
        const userSettings = await Setting.findOne({ user: req.user.id });
        if (userSettings?.emailNotifications?.enabled && userSettings?.emailNotifications?.onAgentCreation && userSettings?.emailNotifications?.recipientEmail) {
            console.log(`
                *****************************************************
                *  EMAIL NOTIFICATION TRIGGERED (SIMULATED)
                *  ------------------------------------------
                *  Event: New AI Agent Created
                *  Recipient: ${userSettings.emailNotifications.recipientEmail}
                *  Agent Name: ${newAgent.name}
                *****************************************************
            `);
            // In a real app, an email service would be called here.
        }

        res.status(201).json({ success: true, data: newAgent });
    } catch (err) {
        console.error('Error creating agent:', err);
        res.status(500).json({ success: false, msg: err.message || 'Server Error' });
    }
};

// @desc    Update an AI agent
// @route   PUT /api/agents/:id
// @access  Private
exports.updateAgent = async (req, res, next) => {
    try {
        // [Hydrogen 4] Original: const updatedAgent = await agentService.updateAgent(req.params.id, req.body, req.user.id, req.user.role);
        const updatedAgent = await agentService.updateAgent(req.params.id, req.body, req.user.id, req.user.role, req.tenant?._id);
        res.status(200).json({ success: true, data: updatedAgent });
    } catch (err) {
        console.error('Error updating agent:', err);
        const statusCode = err.message.includes('not found') ? 404 : err.message.includes('Not authorized') ? 403 : 500;
        res.status(statusCode).json({ success: false, msg: err.message || 'Server Error' });
    }
};

// @desc    Delete an AI agent
// @route   DELETE /api/agents/:id
// @access  Private
exports.deleteAgent = async (req, res, next) => {
    try {
        // [Hydrogen 4] Original: await agentService.deleteAgent(req.params.id, req.user.id, req.user.role);
        await agentService.deleteAgent(req.params.id, req.user.id, req.user.role, req.tenant?._id);
        res.status(204).send();
    } catch (err) {
        console.error('Error deleting agent:', err);
        const statusCode = err.message.includes('not found') ? 404 : err.message.includes('Not authorized') ? 403 : err.message.includes('Cannot delete') ? 400 : 500;
        res.status(statusCode).json({ success: false, msg: err.message || 'Server Error' });
    }
};

// @desc    Get real live performance report for an agent (replaces simulated workday)
// @route   GET /api/agents/:id/performance-report (and POST /api/agents/:id/simulate-workday alias)
// @access  Private
exports.getAgentPerformanceReport = async (req, res, next) => {
    try {
        const result = await agentService.getAgentPerformanceReport(req.params.id, req.user.id, req.user.role, req.tenant?._id);
        res.status(200).json({ success: true, data: result });
    } catch (err) {
        console.error('Error loading agent performance report:', err);
        const statusCode = err.message.includes('not found') ? 404 : err.message.includes('Not authorized') ? 403 : 500;
        res.status(statusCode).json({ success: false, msg: err.message || 'Server Error' });
    }
};

exports.simulateAgentWorkday = exports.getAgentPerformanceReport;


// @desc    Get all missions for a user
// @route   GET /api/agents/missions
// @access  Private
exports.getMissions = async (req, res, next) => {
  try {
    const missions = await agentService.getMissionsForUser(req.user.id, req.user.role);
    res.status(200).json({ success: true, data: missions });
  } catch (err) {
    res.status(500).json({ success: false, msg: 'Server Error' });
  }
};

// @desc    Suggest a new mission
// @route   POST /api/agents/suggest-mission
// @access  Private
exports.suggestMission = async (req, res, next) => {
    const { agents, missions } = req.body;
    try {
        const suggestion = await agentService.suggestMission(agents, missions, req.user?.id);
        res.status(200).json({ success: true, data: suggestion });
    } catch (error) {
        console.error("Error in suggestMission:", error);
        const statusCode = error.message.includes('is required') ? 400 : 500;
        res.status(statusCode).json({ success: false, msg: error.message || 'Failed to generate mission suggestion.' });
    }
};

// @desc    Suggest a new AI agent profile
// @route   POST /api/agents/suggest-agent
// @access  Private
exports.suggestAgent = async (req, res, next) => {
    const { agents } = req.body;
    try {
        const suggestion = await agentService.suggestAgent(agents, req.user?.id);
        res.status(200).json({ success: true, data: suggestion });
    } catch (error) {
        console.error("Error in suggestAgent:", error);
        const statusCode = error.message.includes('is required') ? 400 : 500;
        res.status(statusCode).json({ success: false, msg: error.message || 'Failed to generate agent suggestion.' });
    }
};

// @desc    Create or update a mission
// @route   POST /api/agents/missions, PUT /api/agents/missions/:id
// @access  Private
exports.saveMission = async (req, res, next) => {
    try {
        const mission = await agentService.saveMission(req.body, req.params.id, req.user.id);
        res.status(200).json({ success: true, data: mission });
    } catch (err) {
        const statusCode = err.message.includes('not found') ? 404 : 500;
        res.status(statusCode).json({ success: false, msg: err.message || 'Server Error' });
    }
};

// @desc    Delete a mission
// @route   DELETE /api/agents/missions/:id
// @access  Private
exports.deleteMission = async (req, res, next) => {
    try {
        await agentService.deleteMission(req.params.id, req.user.id);
        res.status(204).send();
    } catch (err) {
        const statusCode = err.message.includes('not found') ? 404 : 500;
        res.status(statusCode).json({ success: false, msg: err.message || 'Server Error' });
    }
};