const { GoogleGenAI, Type } = require('@google/genai');
const { DEFAULT_GEMINI_MODEL, getGeminiClientAndModel, getAiClientForKey } = require('../utils/geminiModel'); // [Hydrogen 4] UI-configured Gemini model & key resolver
const Campaign = require('../models/Campaign');
const Debtor = require('../models/Debtor');
const Portfolio = require('../models/Portfolio');
const { complianceAgent } = require('./campaignAgents');
const { startCampaign } = require('./campaignRunner');

/**
 * Generate Campaign Workflow for a Client (Tenant / Industry)
 * Supports all industries: Dental, Real Estate, Healthcare, Sales, Legal, etc.
 */
const generateCampaign = async ({ portfolioId, clientName, industry = 'real_estate', goal = 'lead_qualification', personaId, name, userId, tenantId }) => {
    try {
        let businessName = clientName || 'Client Outreach';
        let targetIndustry = industry || 'sales';
        let campaignGoal = goal || 'lead_qualification';

        // Check if tenant exists
        if (tenantId) {
            const Tenant = require('../models/Tenant');
            const tenant = await Tenant.findById(tenantId);
            if (tenant) {
                businessName = tenant.brand?.companyName || businessName;
                targetIndustry = tenant.industry || targetIndustry;
            }
        }

        // If legacy portfolioId is provided
        let portfolio = null;
        if (portfolioId) {
            portfolio = await Portfolio.findById(portfolioId);
            if (portfolio && !clientName) {
                businessName = portfolio.name;
            }
        }

        const prompt = `You are an elite AI Campaign Strategist and Growth Director with 15+ years of experience in multi-channel customer outreach.
Generate a high-converting, compliant 6-week outreach campaign workflow for:
BUSINESS NAME: ${businessName}
INDUSTRY: ${targetIndustry}
GOAL: ${campaignGoal}

CAMPAIGN OBJECTIVES:
1. Contact clients via smart SMS, Email, and AI Voice calls.
2. Maximize appointment bookings, lead qualifications, or customer inquiries.
3. Be respectful, helpful, and TCPA compliant (contact only 8 AM - 9 PM local time, honor opt-outs immediately).

OUTPUT FORMAT (JSON):
{
  "campaignName": "${name || `${businessName} - ${targetIndustry.toUpperCase()} Outreach`}",
  "strategy": "High-level summary of the outreach strategy",
  "channelStrategy": {
    "primaryChannel": "Call",
    "fallbackChannel": "SMS",
    "bestDay": "Tuesday-Thursday",
    "bestWindow": "10:00 AM - 4:00 PM"
  },
  "workflowSteps": [
    {
      "week": 1,
      "channel": "SMS",
      "messageType": "Initial Introduction & Value Offer",
      "intensity": "Low",
      "action": "Send personalized text introducing agent and offering immediate consultation",
      "complianceCheck": "Approved",
      "automationStatus": "Automated"
    },
    {
      "week": 1,
      "channel": "Call",
      "messageType": "AI Voice Discovery Call",
      "intensity": "Medium",
      "action": "AI Agent calls to qualify interest, answer questions, and book meeting",
      "complianceCheck": "Approved",
      "automationStatus": "Automated"
    },
    {
      "week": 2,
      "channel": "Email",
      "messageType": "Case Study & Service Overview",
      "intensity": "Low",
      "action": "Send helpful guide and link to book on calendar",
      "complianceCheck": "Approved",
      "automationStatus": "Automated"
    },
    {
      "week": 3,
      "channel": "Call",
      "messageType": "Follow-Up Call",
      "intensity": "Medium",
      "action": "Check in on previous offer and discuss availability",
      "complianceCheck": "Approved",
      "automationStatus": "Automated"
    }
  ],
  "complianceRules": {
    "tcpaCompliant": true,
    "consentRequired": true,
    "honorOptOut": true,
    "callFrequencyCap": 3,
    "timeRestrictions": {
      "startTime": "08:00",
      "endTime": "21:00"
    }
  },
  "aiReasoning": "Why this multi-touch sequence achieves the highest conversion for this specific industry"
}`;

        const buildFallbackCampaignDraft = (reasonNote) => ({
            campaignName: name || `${businessName} - ${targetIndustry.toUpperCase()} Outreach`,
            strategy: `Compliant multi-channel outreach combining AI Voice calls, SMS reminders, and follow-up emails for ${businessName}.`,
            channelStrategy: { primaryChannel: 'Call', fallbackChannel: 'SMS', bestDay: 'Tuesday-Thursday', bestWindow: '10:00 AM - 4:00 PM' },
            workflowSteps: [
                { week: 1, channel: 'SMS', messageType: 'Introduction & Value Offer', intensity: 'Low', action: 'Introduce team and offer convenient consultation booking', complianceCheck: 'Approved', automationStatus: 'Automated' },
                { week: 1, channel: 'Call', messageType: 'AI Voice Discovery Call', intensity: 'Medium', action: 'Engage contact politely and confirm appointment details', complianceCheck: 'Approved', automationStatus: 'Automated' },
                { week: 2, channel: 'Email', messageType: 'Service Overview', intensity: 'Low', action: 'Send helpful guide and callback options', complianceCheck: 'Approved', automationStatus: 'Automated' },
                { week: 3, channel: 'Call', messageType: 'Follow-Up Call', intensity: 'Medium', action: 'Check in politely on availability and questions', complianceCheck: 'Approved', automationStatus: 'Automated' },
            ],
            complianceRules: { tcpaCompliant: true, consentRequired: true, honorOptOut: true, callFrequencyCap: 3, timeRestrictions: { startTime: '08:00', endTime: '21:00' } },
            aiReasoning: reasonNote || 'Resilient multi-touch compliance outreach template.',
        });

        const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(userId);
        const client = activeAi || getAiClientForKey(process.env.API_KEY);
        let aiCampaign;
        if (!client) {
            aiCampaign = buildFallbackCampaignDraft('Generated with built-in compliance template (add a Gemini API Key in Settings for bespoke AI generation).');
        } else {
            try {
                const response = await client.models.generateContent({
                    model: activeModel || DEFAULT_GEMINI_MODEL,
                    contents: prompt,
                    config: { responseMimeType: 'application/json' },
                });
                const rawText = response.text.trim().replace(/^```json\n?/, '').replace(/\n?```$/, '');
                aiCampaign = JSON.parse(rawText);
            } catch (geminiErr) {
                console.warn('[Campaign Service] Gemini fallback template used:', geminiErr.message);
                aiCampaign = buildFallbackCampaignDraft('Generated with resilient compliance template while AI capacity recovers — you can edit every step anytime.');
            }
        }

        const rawCompliance = aiCampaign.complianceRules || {};
        const normalizedStateLaws = Array.isArray(rawCompliance.stateLaws) && rawCompliance.stateLaws.length > 0
            ? rawCompliance.stateLaws
            : (Array.isArray(rawCompliance.industryRegulations) && rawCompliance.industryRegulations.length > 0
                ? rawCompliance.industryRegulations
                : ['TCPA Federal', 'All Applicable Regions']);

        const normalizedCompliance = {
            tcpaCompliant: rawCompliance.tcpaCompliant !== false,
            consentRequired: rawCompliance.consentRequired !== false,
            honorOptOut: rawCompliance.honorOptOut !== false,
            fdcpaCompliant: Boolean(rawCompliance.fdcpaCompliant),
            regulationFCompliant: Boolean(rawCompliance.regulationFCompliant),
            pecrCompliant: Boolean(rawCompliance.pecrCompliant),
            gdprCompliant: Boolean(rawCompliance.gdprCompliant),
            industryRegulations: Array.isArray(rawCompliance.industryRegulations) ? rawCompliance.industryRegulations : [],
            stateLaws: normalizedStateLaws,
            callFrequencyCap: Number(rawCompliance.callFrequencyCap) || 3,
            timeRestrictions: {
                startTime: rawCompliance.timeRestrictions?.startTime || '08:00',
                endTime: rawCompliance.timeRestrictions?.endTime || '21:00',
            },
        };

        const normalizedStrategy = {
            primaryChannel: aiCampaign.channelStrategy?.primaryChannel || 'Call',
            fallbackChannel: aiCampaign.channelStrategy?.fallbackChannel || 'SMS',
            bestDay: aiCampaign.channelStrategy?.bestDay || 'Tuesday-Thursday',
            bestWindow: aiCampaign.channelStrategy?.bestWindow || '10:00 AM - 4:00 PM',
        };

        const normalizedSteps = Array.isArray(aiCampaign.workflowSteps) && aiCampaign.workflowSteps.length > 0
            ? aiCampaign.workflowSteps
            : [
                { week: 1, channel: 'Call', messageType: 'Discovery', intensity: 'Medium', action: 'AI Call', complianceCheck: 'Approved', automationStatus: 'Automated' },
                { week: 1, channel: 'SMS', messageType: 'Follow-up', intensity: 'Low', action: 'Text message', complianceCheck: 'Approved', automationStatus: 'Automated' },
            ];

        const campaign = await Campaign.create({
            user: userId,
            tenant: tenantId || null,
            portfolio: portfolio?._id || null,
            activePersonaId: personaId || null,
            name: aiCampaign.campaignName || `${businessName} Campaign`,
            strategy: aiCampaign.strategy || `Multi-channel outreach for ${businessName}`,
            status: 'Draft',
            workflowSteps: normalizedSteps,
            complianceRules: normalizedCompliance,
            channelStrategy: normalizedStrategy,
            generatedBy: 'AI',
            aiReasoning: aiCampaign.aiReasoning,
            contactCount: portfolio ? portfolio.numberOfAccounts : 0,
            activeContactCount: 0
        });

        return {
            success: true,
            campaign,
            message: 'Campaign workflow generated successfully for ' + businessName
        };

    } catch (error) {
        console.error('[Campaign Service] Error:', error);
        throw error;
    }
};

const generateCampaignFromDebtorData = (portfolioId, userId) => {
    return generateCampaign({ portfolioId, userId });
};

/**
 * Get all campaigns for a user
 */
const getCampaigns = async (userId) => {
    const campaigns = await Campaign.find({ user: userId })
        .populate('portfolio', 'name numberOfAccounts')
        .sort({ createdAt: -1 });

    // Attach real-time active debtor count from DB
    const withCounts = await Promise.all(campaigns.map(async (c) => {
        const obj = c.toObject();
        obj.id = c._id.toString();
        if (c.portfolio?._id) {
            obj.activeDebtorCount = await Debtor.countDocuments({
                portfolio: c.portfolio._id,
                'workflowState.status': 'In Progress'
            });
        }
        return obj;
    }));

    return withCounts;
};

/**
 * Get campaign by ID
 */
const getCampaignById = async (campaignId, userId) => {
    return await Campaign.findOne({ _id: campaignId, user: userId })
        .populate('portfolio', 'name numberOfAccounts averageBalance');
};

/**
 * Update campaign status
 */
const updateCampaignStatus = async (campaignId, userId, status, config = {}) => {
    const campaign = await Campaign.findOneAndUpdate(
        { _id: campaignId, user: userId },
        { status },
        { new: true }
    ).populate('portfolio');

    if (!campaign) throw new Error('Campaign not found');

    if (status === 'Active') {
        const { playbookId, agentId, brandingProfileId, phoneNumberIds } = config;

        if (!playbookId || !agentId || !brandingProfileId || !phoneNumberIds?.length) {
            throw new Error('Playbook, Agent, Branding Profile, and at least one Phone Number are required to activate a campaign.');
        }

        campaign.activePlaybookId = playbookId;
        campaign.activePhoneNumberIds = phoneNumberIds;
        campaign.brandingProfileId = brandingProfileId;
        await campaign.save();

        if (campaign.portfolio?._id) {
            await Portfolio.findByIdAndUpdate(campaign.portfolio._id, {
                status: 'Active',
                activePlaybookId: playbookId,
                activeAgentId: agentId,
                brandingProfileId: brandingProfileId,
                activePhoneNumberIds: phoneNumberIds,
            });

            const Playbook = require('../models/Playbook');
            const playbook = await Playbook.findById(playbookId);
            const startNode = playbook?.nodes?.find(n =>
                n.type === 'start-call' || n.type === 'start-text' || n.type === 'missed-payment'
            );

            await Debtor.updateMany(
                { portfolio: campaign.portfolio._id, status: { $nin: ['Cease and Desist', 'Paid', 'Bankruptcy'] } },
                { $set: {
                    'workflowState.status': 'In Progress',
                    'workflowState.currentNodeId': startNode?.id || null,
                    'workflowState.error': null,
                    nextExecutionTime: new Date()
                }}
            );

            const activeCount = await Debtor.countDocuments({
                portfolio: campaign.portfolio._id,
                'workflowState.status': 'In Progress'
            });
            campaign.activeDebtorCount = activeCount;
            await campaign.save();

            console.log(`[Campaign Service] ✅ Campaign activated. ${activeCount} contacts queued. StartNode: ${startNode?.id}`);
            startCampaign(campaign.portfolio._id);
        }
    }

    if (status === 'Paused' && campaign.portfolio?._id) {
        await Portfolio.findByIdAndUpdate(campaign.portfolio._id, { status: 'Paused' });
        await Debtor.updateMany(
            { portfolio: campaign.portfolio._id, 'workflowState.status': 'In Progress' },
            { $set: { 'workflowState.status': 'Waiting', nextExecutionTime: null } }
        );
    }

    return campaign;
};

/**
 * Delete campaign
 */
const deleteCampaign = async (campaignId, userId) => {
    const campaign = await Campaign.findOneAndDelete({ _id: campaignId, user: userId });
    if (!campaign) throw new Error('Campaign not found');
    return { success: true, message: 'Campaign deleted' };
};

/**
 * Get campaign analytics
 */
const getCampaignAnalytics = async (campaignId, userId) => {
    const campaign = await Campaign.findOne({ _id: campaignId, user: userId });
    if (!campaign) throw new Error('Campaign not found');

    const debtors = await Debtor.find({ portfolio: campaign.portfolio });

    const analytics = {
        totalDebtors: debtors.length,
        activeDebtors: debtors.filter(d => d.workflowState?.status === 'In Progress').length,
        completedDebtors: debtors.filter(d => d.workflowState?.status === 'Completed').length,
        pausedDebtors: debtors.filter(d => d.workflowState?.status === 'Waiting').length,
        errorDebtors: debtors.filter(d => d.workflowState?.status === 'Error').length,
        weekDistribution: {}
    };

    // Calculate week distribution
    for (let i = 1; i <= 12; i++) {
        analytics.weekDistribution[`Week ${i}`] = 0;
    }

    return analytics;
};

module.exports = {
    generateCampaign,
    generateCampaignFromDebtorData,
    getCampaigns,
    getCampaignById,
    updateCampaignStatus,
    deleteCampaign,
    getCampaignAnalytics
};
