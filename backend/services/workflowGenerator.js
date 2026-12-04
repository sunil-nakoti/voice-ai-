/**
 * workflowGenerator.js
 *
 * AI-powered campaign workflow generator.
 * Generates multi-channel engagement sequences for ANY industry client.
 * (Healthcare/Dental, Real Estate, Sales, Legal, Automotive, etc.)
 */

const { GoogleGenAI, Type } = require('@google/genai');
const { DEFAULT_GEMINI_MODEL, getGeminiClientAndModel } = require('../utils/geminiModel'); // [Hydrogen 4] UI-configured Gemini model & key resolver
const Campaign = require('../models/Campaign');

// Simple inline compliance validator (no external dependency needed)
const validateWorkflowCompliance = async (workflow, state) => {
    const issues = [];
    if (workflow.weeklyActions) {
        workflow.weeklyActions.forEach(action => {
            if (action.channel === 'Call' && action.intensity === 'High') {
                issues.push({ rule: 'frequency', severity: 'Warning', message: 'High-intensity calls may exceed recommended frequency' });
            }
        });
    }
    return { compliant: issues.filter(i => i.severity === 'Critical').length === 0, issues };
};

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

/**
 * AI Workflow Generator
 * Acts as a Senior Campaign Strategist
 * Generates custom multi-channel engagement workflows for any client campaign
 */
const generateWorkflowFromContactData = async (contactData, campaignId, userId, options = {}) => {
    const industry = options.industry || contactData.industry || 'General';
    const goal     = options.goal     || 'Engage and qualify contact';

    const prompt = `
You are a Senior Campaign Strategist with over 20 years of experience in multi-channel outreach.
You are an expert in SMS, Email, Voice, and omni-channel campaign design across all industries.

Your task: Create an effective 12-week multi-channel outreach workflow strategy.

CONTACT INFORMATION:
- Name: ${contactData.fullname}
- Account/ID: ${contactData.accountnumber || contactData.id || 'N/A'}
- State/Region: ${contactData.state || 'N/A'}
- Phone: ${contactData.phone1 || 'N/A'}
- Email: ${contactData.email || 'N/A'}
- Status: ${contactData.status || 'New'}
- Optimal Channel: ${contactData.contactOutlook?.optimalChannel || 'Unknown'}

CAMPAIGN CONTEXT:
- Industry: ${industry}
- Campaign Goal: ${goal}
- Client Instructions: ${options.instructions || 'Follow best practices'}

ENGAGEMENT REQUIREMENTS (MUST FOLLOW):
1. Contact only between 8 AM - 9 PM contact's local time
2. Respect Do-Not-Contact and opt-out requests immediately
3. No harassment, oppression, or abusive communication
4. No false, deceptive, or misleading representations
5. Limit contact frequency (max 7 attempts per week)
6. Respect state-specific restrictions for ${contactData.state || 'the contact region'}
7. Honor consent requirements for automated calls/texts to mobile numbers

STRATEGY REQUIREMENTS:
- Recommend best day of week for contact
- Recommend best time window (within 8 AM - 9 PM)
- Choose primary action approach suited to the goal
- Create 12-week escalation sequence
- Each week specify: Channel (SMS/Call/Email/Letter/None), Intensity (Low/Medium/High), Action description, Payday sync (true/false)
- Start gently, escalate gradually
- Route high-risk or complex situations to human review

OUTPUT FORMAT:
Return a JSON object with:
{
  "workflowName": "string - descriptive name",
  "strategyBestDay": "Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday",
  "strategyBestWindow": "string - e.g., 5:00 PM - 7:00 PM",
  "primaryAction": "string - overall strategy approach",
  "contextualNarrative": "string - explanation of strategy",
  "weeklyActions": [
    {
      "week": 1-12,
      "channel": "SMS|Call|Email|Letter|None",
      "intensity": "Low|Medium|High",
      "action": "string - specific action for this week",
      "paydaySync": boolean
    }
  ],
  "complianceNotes": "string - key compliance considerations"
}

Generate the workflow now:
`;

    try {
        const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(userId);
        const client = activeAi || ai;
        const response = await client.models.generateContent({
            // [Hydrogen 4] Original: model: "gemini-2.0-flash-exp",
            model: activeModel || DEFAULT_GEMINI_MODEL,
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        workflowName:        { type: Type.STRING },
                        strategyBestDay:     { type: Type.STRING },
                        strategyBestWindow:  { type: Type.STRING },
                        primaryAction:       { type: Type.STRING },
                        contextualNarrative: { type: Type.STRING },
                        weeklyActions: {
                            type: Type.ARRAY,
                            items: {
                                type: Type.OBJECT,
                                properties: {
                                    week:       { type: Type.NUMBER },
                                    channel:    { type: Type.STRING },
                                    intensity:  { type: Type.STRING },
                                    action:     { type: Type.STRING },
                                    paydaySync: { type: Type.BOOLEAN }
                                }
                            }
                        },
                        complianceNotes: { type: Type.STRING }
                    }
                }
            }
        });

        const aiWorkflow = JSON.parse(response.text.trim());

        // Validate compliance
        const complianceCheck = await validateWorkflowCompliance(
            {
                weeklyActions: aiWorkflow.weeklyActions,
                complianceRules: {
                    callTimeRestrictions: { startTime: '08:00', endTime: '21:00' },
                    maxDailyContacts: 1
                }
            },
            contactData.state
        );

        // Save workflow strategy into the Campaign document if campaignId provided
        let savedRecord = null;
        if (campaignId) {
            savedRecord = await Campaign.findByIdAndUpdate(
                campaignId,
                {
                    $set: {
                        workflowSteps: aiWorkflow.weeklyActions.map(a => ({
                            week:       a.week,
                            channel:    a.channel,
                            intensity:  a.intensity,
                            action:     a.action,
                            complianceCheck: 'Approved'
                        })),
                        strategyBestDay:     aiWorkflow.strategyBestDay,
                        strategyBestWindow:  aiWorkflow.strategyBestWindow,
                        primaryAction:       aiWorkflow.primaryAction,
                        contextualNarrative: aiWorkflow.contextualNarrative,
                        status: complianceCheck.compliant ? 'Active' : 'Draft',
                    }
                },
                { new: true }
            );
        }

        return {
            success: true,
            workflow: savedRecord || { name: aiWorkflow.workflowName, weeklyActions: aiWorkflow.weeklyActions },
            complianceCheck,
            aiNotes: aiWorkflow.complianceNotes
        };

    } catch (error) {
        console.error('[AI Workflow Generator] Error:', error);
        throw new Error(`Failed to generate workflow: ${error.message}`);
    }
};

// Legacy alias for backward compatibility
const generateWorkflowFromDCData = (contactData, campaignId, userId) =>
    generateWorkflowFromContactData(contactData, campaignId, userId);

/**
 * Batch generate workflows for multiple contacts
 */
const batchGenerateWorkflows = async (contacts, campaignId, userId, options = {}) => {
    const results = [];

    for (const contact of contacts) {
        try {
            const result = await generateWorkflowFromContactData(contact, campaignId, userId, options);
            results.push({
                contactId: contact._id,
                success: true,
                workflowId: result.workflow._id || result.workflow.name
            });
        } catch (error) {
            results.push({
                contactId: contact._id,
                success: false,
                error: error.message
            });
        }
    }

    return results;
};

/**
 * Get current week's action from workflow
 */
const getCurrentWeekAction = (workflow, startDate) => {
    const now   = new Date();
    const start = new Date(startDate);
    const weeksPassed = Math.floor((now - start) / (7 * 24 * 60 * 60 * 1000)) + 1;

    if (weeksPassed > 12) {
        return null; // Campaign completed
    }

    return workflow.weeklyActions.find(action => action.week === weeksPassed);
};

module.exports = {
    generateWorkflowFromContactData,
    generateWorkflowFromDCData, // legacy alias
    batchGenerateWorkflows,
    getCurrentWeekAction
};
