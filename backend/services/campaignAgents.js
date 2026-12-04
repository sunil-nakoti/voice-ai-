/**
 * campaignAgents.js
 *
 * Multi-agent AI pipeline for campaign execution.
 * Works for ANY industry (Healthcare, Real Estate, Sales, Legal, etc.)
 *
 * Agents:
 *   plannerAgent    — decides the best channel & action for the week
 *   channelAgent    — crafts the actual message for the chosen channel
 *   complianceAgent — validates the action against contact rules & consent
 *   qaAgent         — final quality check on message content
 *   learningAgent   — post-campaign analysis and optimization
 */

const { GoogleGenAI, Type } = require('@google/genai');
const { DEFAULT_GEMINI_MODEL, getGeminiClientAndModel } = require('../utils/geminiModel'); // [Hydrogen 4] UI-configured Gemini model & key resolver
const JurisdictionRule = require('../models/JurisdictionRule');

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

/**
 * PLANNER AGENT
 * Reads contact data and selects the best action for the current campaign week
 */
const plannerAgent = async (contactData, campaignWeek, options = {}) => {
    const industry = options.industry || contactData.industry || 'General';
    const goal     = options.goal     || 'Engage and qualify contact';

    const prompt = `You are a Planner Agent for multi-channel outreach campaigns.

Contact Data:
- Name: ${contactData.fullname}
- Industry Context: ${industry}
- Campaign Goal: ${goal}
- Region/State: ${contactData.state || 'N/A'}
- Status: ${contactData.status || 'New'}
- Week: ${campaignWeek}
- Quality Score: ${contactData.qualityScore || contactData.dqiScore || 'N/A'}
- Optimal Channel: ${contactData.contactOutlook?.optimalChannel || 'Unknown'}

Determine the best action for Week ${campaignWeek} of this campaign.

Return JSON:
{
  "channel": "SMS|Email|Call|Voicemail|Portal",
  "messageType": "Appointment Reminder|Follow-Up|Introduction|Information|Re-engagement",
  "intensity": "Low|Medium|High",
  "reasoning": "Why this action is appropriate for this contact and week"
}`;

    const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(options?.userId);
    const client = activeAi || ai;
    const response = await client.models.generateContent({
        model: activeModel || DEFAULT_GEMINI_MODEL, // [Hydrogen 4] Uses UI-selected Gemini model
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    channel:     { type: Type.STRING },
                    messageType: { type: Type.STRING },
                    intensity:   { type: Type.STRING },
                    reasoning:   { type: Type.STRING }
                }
            }
        }
    });

    return JSON.parse(response.text.trim());
};

/**
 * CHANNEL AGENT
 * Transforms a planned action into a specific, ready-to-send message
 */
const channelAgent = async (action, contactData, templates, options = {}) => {
    const industry = options.industry || contactData.industry || 'General';
    const goal     = options.goal     || 'assist the contact';

    const prompt = `You are a Channel Agent. Transform this campaign action into a specific, professional message.

Action: ${action.messageType}
Channel: ${action.channel}
Contact Name: ${contactData.fullname}
Industry: ${industry}
Campaign Goal: ${goal}
Intensity: ${action.intensity}

Available Templates: ${JSON.stringify(templates.slice(0, 3))}

Generate appropriate, professional message content for this contact. The message should be clear, concise, and aligned with the campaign goal.

Return JSON:
{
  "messageContent": "The actual message to send",
  "subject": "Email subject if applicable, otherwise empty string",
  "templateUsed": "Template ID or 'custom'",
  "estimatedDuration": "For calls, estimated minutes; otherwise empty string"
}`;

    const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(options?.userId);
    const client = activeAi || ai;
    const response = await client.models.generateContent({
        model: activeModel || DEFAULT_GEMINI_MODEL, // [Hydrogen 4] Uses UI-selected Gemini model
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    messageContent:    { type: Type.STRING },
                    subject:           { type: Type.STRING },
                    templateUsed:      { type: Type.STRING },
                    estimatedDuration: { type: Type.STRING }
                }
            }
        }
    });

    return JSON.parse(response.text.trim());
};

/**
 * COMPLIANCE AGENT
 * Validates an action against contact consent rules, time restrictions, and jurisdiction rules
 */
const complianceAgent = async (action, contactData, currentTime, options = {}) => {
    const state = contactData.state;
    const jurisdictionRule = await JurisdictionRule.findOne({ state, isActive: true });

    const checks = {
        contactAllowed:    true,
        timeOfDay:         true,
        frequency:         true,
        consent:           true,
        ceaseAndDesist:    false,
        doNotContact:      false,
        blocked:           false,
        reasons:           []
    };

    // Check cease and desist / do-not-contact status
    if (contactData.status === 'Cease and Desist' || contactData.status === 'DNC') {
        checks.ceaseAndDesist = true;
        checks.blocked = true;
        checks.reasons.push('Contact has requested to stop communications');
    }

    // Check other blocked statuses
    if (contactData.status === 'Bankruptcy' || contactData.status === 'Deceased') {
        checks.blocked = true;
        checks.reasons.push(`Contact status is ${contactData.status} — no outreach permitted`);
    }

    // Check time of day (8 AM - 9 PM local time)
    const hour = currentTime.getHours();
    if (hour < 8 || hour >= 21) {
        checks.timeOfDay = false;
        checks.blocked = true;
        checks.reasons.push('Outside permitted contact hours (8 AM - 9 PM)');
    }

    // Check daily contact frequency
    const today = new Date().toISOString().split('T')[0];
    if (contactData.complianceStats?.lastContactDate === today) {
        if (contactData.complianceStats.dailyContactCount >= (jurisdictionRule?.callFrequencyLimit || 1)) {
            checks.frequency = false;
            checks.blocked = true;
            checks.reasons.push('Daily contact limit reached for this contact');
        }
    }

    // Check phone availability for voice/SMS actions
    if ((action.channel === 'Call' || action.channel === 'SMS') && !contactData.phone1) {
        checks.consent = false;
        checks.blocked = true;
        checks.reasons.push('No valid phone number available for this contact');
    }

    // State-specific rules
    if (jurisdictionRule && !jurisdictionRule.isActive) {
        checks.contactAllowed = false;
        checks.blocked = true;
        checks.reasons.push(`State ${state} has additional contact restrictions`);
    }

    const prompt = `You are a Senior Compliance Manager reviewing outreach actions for a multi-channel campaign platform.

Review this action for compliance and risk:
- Channel: ${action.channel}
- Message Type: ${action.messageType}
- Contact Region/State: ${state || 'Unknown'}
- Contact Status: ${contactData.status || 'Active'}

Automated Pre-Checks:
${JSON.stringify(checks, null, 2)}

Provide final compliance decision based on best practices for respectful, lawful outreach.

Return JSON:
{
  "approved": true or false,
  "complianceScore": 0-100,
  "riskLevel": "Low|Medium|High|Critical",
  "recommendation": "Approve|Block|Human Review",
  "reasoning": "Detailed explanation"
}`;

    const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(options?.userId);
    const client = activeAi || ai;
    const response = await client.models.generateContent({
        model: activeModel || DEFAULT_GEMINI_MODEL, // [Hydrogen 4] Uses UI-selected Gemini model
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    approved:        { type: Type.BOOLEAN },
                    complianceScore: { type: Type.NUMBER },
                    riskLevel:       { type: Type.STRING },
                    recommendation:  { type: Type.STRING },
                    reasoning:       { type: Type.STRING }
                }
            }
        }
    });

    const aiDecision = JSON.parse(response.text.trim());

    return {
        ...aiDecision,
        automatedChecks: checks,
        blocked: checks.blocked || !aiDecision.approved
    };
};

/**
 * QA AGENT
 * Reviews generated message content against quality and policy standards
 */
const qaAgent = async (messageContent, templates, complianceRules, options = {}) => {
    const prompt = `You are a QA Agent reviewing outreach message content for quality and policy compliance.

Message: "${messageContent}"

Approved Templates: ${JSON.stringify(templates.slice(0, 3))}

Check for:
1. No harassment, threats, or abusive language
2. No false or misleading statements
3. No disclosure of sensitive information to third parties
4. Proper, professional identification
5. Clear and actionable communication
6. Professional, respectful tone

Return JSON:
{
  "passed": true or false,
  "qualityScore": 0-100,
  "issues": ["list of issues found"],
  "suggestions": ["improvement suggestions"],
  "approved": true or false
}`;

    const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(options?.userId);
    const client = activeAi || ai;
    const response = await client.models.generateContent({
        model: activeModel || DEFAULT_GEMINI_MODEL, // [Hydrogen 4] Uses UI-selected Gemini model
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    passed:        { type: Type.BOOLEAN },
                    qualityScore:  { type: Type.NUMBER },
                    issues:        { type: Type.ARRAY, items: { type: Type.STRING } },
                    suggestions:   { type: Type.ARRAY, items: { type: Type.STRING } },
                    approved:      { type: Type.BOOLEAN }
                }
            }
        }
    });

    return JSON.parse(response.text.trim());
};

/**
 * LEARNING AGENT
 * Analyzes campaign results and improves future scheduling decisions
 */
const learningAgent = async (campaignResults, contactData, options = {}) => {
    const industry = options.industry || contactData.industry || 'General';

    const prompt = `You are a Learning Agent analyzing outreach campaign performance.

Campaign Results:
${JSON.stringify(campaignResults)}

Contact Profile:
- Industry: ${industry}
- Region/State: ${contactData.state || 'N/A'}
- Optimal Channel: ${contactData.contactOutlook?.optimalChannel || 'Unknown'}

Analyze what worked and what didn't. Provide actionable recommendations for improving future campaigns targeting similar contacts.

Return JSON:
{
  "insights": ["key learnings"],
  "recommendations": ["specific improvements"],
  "optimalChannel": "SMS|Email|Call",
  "optimalTiming": "Best day and time window",
  "predictedSuccessRate": 0-100
}`;

    const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(options?.userId);
    const client = activeAi || ai;
    const response = await client.models.generateContent({
        model: activeModel || DEFAULT_GEMINI_MODEL, // [Hydrogen 4] Uses UI-selected Gemini model
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    insights:             { type: Type.ARRAY, items: { type: Type.STRING } },
                    recommendations:      { type: Type.ARRAY, items: { type: Type.STRING } },
                    optimalChannel:       { type: Type.STRING },
                    optimalTiming:        { type: Type.STRING },
                    predictedSuccessRate: { type: Type.NUMBER }
                }
            }
        }
    });

    return JSON.parse(response.text.trim());
};

module.exports = {
    plannerAgent,
    channelAgent,
    complianceAgent,
    qaAgent,
    learningAgent
};
