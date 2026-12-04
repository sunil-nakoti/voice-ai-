
const aiSuggestionService = require('../services/aiSuggestionService');
const GoldenScript = require('../models/GoldenScript');

const handleServiceCall = async (res, serviceFn, ...args) => {
    try {
        const result = await serviceFn(...args);
        res.status(200).json({ success: true, data: result });
    } catch (error) {
        console.error(`Error in ${serviceFn.name}:`, error);
        // Handle 429/Overload/Service Unavailable separately
        if (error.message && (error.message.includes('429') || error.message.includes('503') || error.message.includes('RESOURCE_EXHAUSTED'))) {
             return res.status(429).json({ success: false, msg: 'AI service is currently overloaded or busy. Please try again in a few moments.' });
        }
        const statusCode = error.message.includes('is required') ? 400 : 500;
        res.status(statusCode).json({ success: false, msg: error.message || 'Failed to process AI suggestion.' });
    }
};

exports.suggestObjection = (req, res) => {
    handleServiceCall(res, aiSuggestionService.suggestObjection, req.body.prompt, req.body.agentPersona, req.body.portfolioContext, req.user?.id);
};

exports.refineNegotiationModel = (req, res) => {
    handleServiceCall(res, aiSuggestionService.refineNegotiationModel, req.body.model, req.user?.id);
};

exports.suggestSmsTemplate = (req, res) => {
    handleServiceCall(res, aiSuggestionService.suggestSmsTemplate, req.body.prompt, req.body.agentPersona, req.body.portfolioContext, req.user?.id);
};

exports.analyzeGoldenScript = async (req, res) => {
    try {
        const script = await GoldenScript.findOne({ _id: req.params.id, user: req.user.id });
        if (!script) {
            return res.status(404).json({ success: false, msg: 'Golden Script not found.' });
        }
        await handleServiceCall(res, aiSuggestionService.analyzeGoldenScript, script, req.user?.id);
    } catch (error) {
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

exports.suggestGoldenScript = (req, res) => {
    handleServiceCall(res, aiSuggestionService.suggestGoldenScript, req.user.id);
};

exports.refineAgentConfiguration = (req, res) => {
    handleServiceCall(res, aiSuggestionService.refineAgentConfiguration, req.body.configuration, req.user?.id);
};

exports.suggestEmailSubject = (req, res) => {
    handleServiceCall(res, aiSuggestionService.suggestEmailSubject, req.body.body, req.body.goal, req.user?.id);
};

exports.generatePlaybookWorkflow = async (req, res) => {
    try {
        const result = await aiSuggestionService.generatePlaybookWorkflow(req.body.userPrompt, req.body.nodeSources, req.user?.id);
        
        // Post-process to parse settings string into an object
        if (result.nodes && Array.isArray(result.nodes)) {
            result.nodes.forEach(node => {
                if (typeof node.data.settings === 'string') {
                    try {
                        node.data.settings = JSON.parse(node.data.settings);
                    } catch (e) {
                        console.warn(`Could not parse settings for node ${node.id}:`, node.data.settings);
                        node.data.settings = {}; // Default to empty object on parse failure
                    }
                }
            });
        }
        
        const finalResult = {
            name: result.name,
            reasoning: result.reasoning,
            newNodes: result.nodes,
            newEdges: result.edges,
        };
        
        res.status(200).json({ success: true, data: finalResult });
    } catch (error) {
        console.error("Error in generatePlaybookWorkflow controller:", error);
         if (error.message && (error.message.includes('429') || error.message.includes('503') || error.message.includes('RESOURCE_EXHAUSTED'))) {
             return res.status(429).json({ success: false, msg: 'AI service is currently overloaded or busy. Please try again in a few moments.' });
        }
        res.status(500).json({ success: false, msg: 'Failed to get playbook suggestion.' });
    }
};

exports.suggestPlaybookImprovements = async (req, res) => {
    try {
        const result = await aiSuggestionService.suggestPlaybookImprovements(req.body.currentNodes, req.body.currentEdges, req.body.nodeSources, req.user?.id);
        
        // Post-process to parse settings string into an object for nodes
        if (result.nodes && Array.isArray(result.nodes)) {
            result.nodes.forEach(node => {
                if (node.data && typeof node.data.settings === 'string') {
                    try {
                        node.data.settings = JSON.parse(node.data.settings);
                    } catch (e) {
                        console.warn(`Could not parse settings for node ${node.id}:`, node.data.settings);
                        node.data.settings = {}; 
                    }
                }
            });
        }

        // Map 'nodes' to 'newNodes' to maintain frontend compatibility,
        // even though it contains the full set. The frontend will simply replace its state with this.
        const finalResult = {
            reasoning: result.reasoning,
            newNodes: result.nodes, 
            newEdges: result.edges 
        };

        res.status(200).json({ success: true, data: finalResult });
    } catch (error) {
        console.error("Error in suggestPlaybookImprovements controller:", error);
        if (error.message && (error.message.includes('429') || error.message.includes('503') || error.message.includes('RESOURCE_EXHAUSTED'))) {
             return res.status(429).json({ success: false, msg: 'AI service is currently overloaded or busy. Please try again in a few moments.' });
        }
        res.status(500).json({ success: false, msg: 'Failed to get improvement suggestion.' });
    }
};

exports.suggestCampaignStrategy = async (req, res) => {
    const { portfolio, agents, playbooks, brandingProfiles } = req.body;
    handleServiceCall(res, aiSuggestionService.suggestCampaignStrategy, portfolio, agents, playbooks, brandingProfiles, req.user?.id);
};
