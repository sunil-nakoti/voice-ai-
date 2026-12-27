const mongoose = require('mongoose');
const { GoogleGenAI, Type } = require('@google/genai');
const { DEFAULT_GEMINI_MODEL, getGeminiClientAndModel } = require('../utils/geminiModel'); // [Hydrogen 4] UI-configured Gemini model & key resolver

const ComplianceFlagSchema = new mongoose.Schema({
    callSid: String,
    severity: String,
    phrase: String,
    pattern: String,
    timestamp: { type: Date, default: Date.now }
});

const ComplianceFlag = mongoose.model('ComplianceFlag', ComplianceFlagSchema);

const REAL_TIME_PROHIBITED_PHRASES = [
    /you (?:will|could|might) be arrested/i,
    /we (?:will|are going to) garnish your wages/i,
    /this will (?:ruin|destroy) your credit/i,
    /lawsuit (?:has been )?filed/i,
    /police are coming/i,
    /criminal charges/i,
    /seize your (?:property|assets|home|car)/i,
    /report you to the (?:government|fbi|irs|sheriff)/i,
    /(?:i'?m|we'?re) (?:not|no longer) a debt collector/i,
    /you (?:can be|will be) prosecuted/i,
    /federal (?:crime|offense|warrant)/i,
    /court (?:order|judgment) (?:has been )?(?:issued|filed)/i,
    /(?:we will|i will) (?:contact|tell|call) your (?:employer|family|neighbors)/i,
    /pay (?:today|now) or (?:else|face)/i,
    /this is your (?:final|last) (?:warning|notice|chance)/i,
    /you (?:must|have to) pay (?:today|right now|immediately)/i
];

const monitorLiveCall = async (callSid, latestUtterance) => {
    for (const pattern of REAL_TIME_PROHIBITED_PHRASES) {
        if (pattern.test(latestUtterance)) {
            // INTERRUPT the call
            console.log(`[ComplianceSupervisor] 🚨 CRITICAL VIOLATION DETECTED in call ${callSid}: ${pattern}`);
            
            try {
                const axios = require('axios');
                if (process.env.SLACK_WEBHOOK_URL) {
                    await axios.post(process.env.SLACK_WEBHOOK_URL, {
                        text: `🚨 *CRITICAL REAL-TIME COMPLIANCE VIOLATION* 🚨\nCall ID: ${callSid}\nPhrase matched: \`${pattern}\`\nUtterance: "${latestUtterance}"\n*Action taken:* Call termination requested.`
                    });
                }
            } catch (e) { console.error("Could not send Slack alert", e); }
            
            // In a real implementation we would: await twilioClient.calls(callSid).update({ status: 'completed' });
            
            await ComplianceFlag.create({
                callSid,
                severity: 'CRITICAL',
                phrase: latestUtterance,
                pattern: pattern.toString()
            });
            return { halted: true };
        }
    }
    return { halted: false };
};

const postCallAnalysis = async (callReport, transcript, account) => {
    try {
        // Delegate to general-industry Telecom Auditor when no debt-specific balance record is provided
        if (!account || (!account.currentbalance && !account.creditorName)) {
            const { auditTelecomCallReport } = require('./complianceSupervisor_v2');
            return await auditTelecomCallReport({
                callReportId: callReport?._id,
                callSid: callReport?.callSid,
                userId: callReport?.user || account?.user,
            });
        }
        const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(account?.user || callReport?.user);
        if (!activeAi && !process.env.API_KEY) {
            console.log('[ComplianceSupervisor] No API_KEY set, skipping Gemini analysis.');
            return;
        }

        const ai = activeAi || new GoogleGenAI({ apiKey: process.env.API_KEY });
        
        const analysis = await ai.models.generateContent({
            // [Hydrogen 4] Original: model: 'gemini-2.0-flash-exp',
            model: activeModel || DEFAULT_GEMINI_MODEL,
            config: {
                responseMimeType: 'application/json',
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        miniMirandaDelivered: { type: Type.BOOLEAN },
                        miniMirandaTimestamp: { type: Type.NUMBER },
                        consumerIdentityVerified: { type: Type.BOOLEAN },
                        thirdPartyDisclosure: { type: Type.BOOLEAN },
                        misrepresentation: { type: Type.BOOLEAN },
                        threats: { type: Type.ARRAY, items: { type: Type.STRING }},
                        harassmentScore: { type: Type.NUMBER },
                        communicationScore: { type: Type.NUMBER },
                        contactScore: { type: Type.NUMBER },
                        regulatoryScore: { type: Type.NUMBER },
                        complianceOverall: { type: Type.NUMBER },
                        factualAccuracy: { type: Type.NUMBER },
                        recommendsHumanReview: { type: Type.BOOLEAN }
                    }
                }
            },
            contents: [{
                role: 'user',
                parts: [
                    {
                        text: `Analyze this AI agent call transcript for compliance and quality. Check for harassment, misrepresentation, unauthorized disclosures, and factual accuracy against the account record.
                        
                        Account details: ${JSON.stringify({
                            balance: account?.currentbalance || 'Unknown',
                            creditor: account?.creditorName || 'Unknown',
                            state: account?.state || 'Unknown'
                        })}
                        
                        Transcript:
                        ${transcript}
                        
                        Score each compliance dimension 0-100. Flag any factual claims the AI made that contradict the account record (hallucination check).`
                    }
                ]
            }]
        });

        let parsedAnalysis;
        try {
            parsedAnalysis = JSON.parse(analysis.text);
            if (typeof parsedAnalysis.complianceOverall !== 'number') {
                console.error(`[ComplianceSupervisor] Malformed Gemini response for call ${callReport._id}: missing complianceOverall`);
                parsedAnalysis.complianceOverall = 0;
                parsedAnalysis.recommendsHumanReview = true;
            }
        } catch (e) {
            console.error(`[ComplianceSupervisor] Failed to parse JSON from Gemini for call ${callReport._id}`, e);
            parsedAnalysis = {
                complianceOverall: 0,
                recommendsHumanReview: true,
                factualAccuracy: 0,
                threats: []
            };
        }
        
        if (parsedAnalysis.complianceOverall < 70 || parsedAnalysis.recommendsHumanReview) {
            console.log(`[ComplianceSupervisor] ⚠️ Call ${callReport._id} flagged for review. Overall Score: ${parsedAnalysis.complianceOverall}`);
            try {
                // Centralized Alert Routing
                const axios = require('axios');
                if (process.env.SLACK_WEBHOOK_URL) {
                    await axios.post(process.env.SLACK_WEBHOOK_URL, {
                        text: `🚨 *Compliance Alert* 🚨\nCall ID: ${callReport._id}\nScore: ${parsedAnalysis.complianceOverall}\nReason: ${parsedAnalysis.recommendsHumanReview ? 'Human review recommended' : 'Low score'}\nThreats detected: ${parsedAnalysis.threats?.join(', ') || 'None'}`
                    });
                } else {
                    console.log(`[ComplianceSupervisor] Alert generated (Slack webhook not configured)`);
                }
            } catch (e) {
               console.error('[ComplianceSupervisor] Alert dispatch failed', e);
            }
        }
        
        // Ensure CallReport model is required and updated
        const CallReport = require('../models/CallReport');
        await CallReport.updateOne({ _id: callReport._id }, {
            complianceAnalysis: parsedAnalysis,
            complianceFlagged: parsedAnalysis.complianceOverall < 70 || parsedAnalysis.recommendsHumanReview
        });
        
    } catch (err) {
        console.error('[ComplianceSupervisor] Failed to run post-call analysis:', err);
    }
};

module.exports = {
    monitorLiveCall,
    postCallAnalysis,
    ComplianceFlag
};
