
const express = require('express');
const { 
    suggestObjection,
    refineNegotiationModel,
    suggestSmsTemplate,
    analyzeGoldenScript,
    suggestGoldenScript,
    refineAgentConfiguration,
    suggestEmailSubject,
    generatePlaybookWorkflow,
    suggestPlaybookImprovements,
    suggestCampaignStrategy
} = require('../controllers/aiSuggestionController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/objection', protect, suggestObjection);
router.post('/refine-negotiation-model', protect, refineNegotiationModel);
router.post('/sms-template', protect, suggestSmsTemplate);
router.get('/analyze-golden-script/:id', protect, analyzeGoldenScript);
router.get('/golden-script', protect, suggestGoldenScript);
router.post('/refine-agent-config', protect, refineAgentConfiguration);
router.post('/email-subject', protect, suggestEmailSubject);
router.post('/generate-playbook', protect, generatePlaybookWorkflow);
router.post('/playbook-improvements', protect, suggestPlaybookImprovements);
router.post('/campaign-strategy', protect, suggestCampaignStrategy);

module.exports = router;
