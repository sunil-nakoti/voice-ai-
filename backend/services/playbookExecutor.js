
const twilio = require('twilio');
const { GoogleGenAI, Type } = require('@google/genai');
const { DEFAULT_GEMINI_MODEL, getGeminiClientAndModel } = require('../utils/geminiModel'); // [Hydrogen 4] UI-configured Gemini model & key resolver
const elevenLabsService = require('./elevenLabsService');
const vapiService = require('./vapiService');
// crmBridgeService — CRM-agnostic outbound webhook bridge
const { postOutcomeTocrm, Outcomes } = require('./crmBridgeService');
const Portfolio = require('../models/Portfolio');
const BrandingProfile = require('../models/BrandingProfile');
const LiveCall = require('../models/LiveCall');
const LiveSms = require('../models/LiveSms');
const Notification = require('../models/Notification');
const AIAgent = require('../models/AIAgent');
const Debtor = require('../models/Debtor');
const NegotiationModel = require('../models/NegotiationModel');
const Objection = require('../models/Objection');
const JurisdictionRule = require('../models/JurisdictionRule');
const CallReport = require('../models/CallReport');
const Tenant = require('../models/Tenant');
const escalationService = require('./escalationService');
const appointmentService = require('./appointmentService');

let ai;
try {
    ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

    console.log('[AI] Google GenAI initialized successfully');
} catch (error) {
    console.error('[AI] Failed to initialize Google GenAI:', error);
    ai = null;
}

// --- Compliance Enforcer ---

const getTimezoneOffset = (state) => {
    const timezones = {
        // US States
        'WA': -8, 'OR': -8, 'CA': -8, 'NV': -8,
        'MT': -7, 'ID': -7, 'WY': -7, 'UT': -7, 'CO': -7, 'AZ': -7, 'NM': -7,
        'ND': -6, 'SD': -6, 'NE': -6, 'KS': -6, 'OK': -6, 'TX': -6, 'MN': -6, 'IA': -6, 'MO': -6, 'AR': -6, 'LA': -6, 'WI': -6, 'IL': -6, 'TN': -6, 'MS': -6, 'AL': -6,
        'MI': -5, 'IN': -5, 'KY': -5, 'OH': -5, 'GA': -5, 'FL': -5, 'SC': -5, 'NC': -5, 'VA': -5, 'WV': -5, 'PA': -5, 'NY': -5, 'VT': -5, 'ME': -5, 'NH': -5, 'MA': -5, 'RI': -5, 'CT': -5, 'NJ': -5, 'DE': -5, 'MD': -5, 'DC': -5,
        'AK': -9, 'HI': -10,
        
        // Indian States (IST = UTC+5:30)
        'GJ': 5.5, 'MH': 5.5, 'DL': 5.5, 'KA': 5.5, 'TN': 5.5, 'UP': 5.5, 'WB': 5.5, 'RJ': 5.5,
        'AP': 5.5, 'TS': 5.5, 'KL': 5.5, 'OR': 5.5, 'JH': 5.5, 'AS': 5.5, 'PB': 5.5, 'CT': 5.5,
        'HR': 5.5, 'BR': 5.5, 'HP': 5.5, 'TR': 5.5, 'MN': 5.5, 'MZ': 5.5, 'NL': 5.5, 'GA': 5.5,
        'AR': 5.5, 'ML': 5.5, 'SK': 5.5, 'UT': 5.5, 'MP': 5.5, 'JK': 5.5, 'LA': 5.5, 'CH': 5.5,
        'DN': 5.5, 'LD': 5.5, 'PY': 5.5, 'AN': 5.5
    };
    return timezones[state] !== undefined ? timezones[state] : 5.5; // Default to IST for Indian context
};

const checkCompliance = (debtor, rules) => {
    const debtorState = debtor.state;
    if (!debtorState) return { allowed: true }; 

    const rule = rules.find(r => r.state === debtorState && r.isActive);
    if (!rule) return { allowed: true }; 

    // 1. Check Call Frequency
    const todayStr = new Date().toISOString().split('T')[0];
    if (debtor.complianceStats.lastContactDate !== todayStr) {
        debtor.complianceStats.dailyContactCount = 0;
        debtor.complianceStats.lastContactDate = todayStr;
    }

    if (debtor.complianceStats.dailyContactCount >= rule.callFrequencyLimit) {
        return { 
            allowed: false, 
            reason: 'frequency_limit', 
            delayMs: 24 * 60 * 60 * 1000 // Try again tomorrow
        };
    }

    // 2. Check Time of Day with Timezone Awareness
    const now = new Date();
    const offset = getTimezoneOffset(debtorState);
    const currentHourUtc = now.getUTCHours() + (now.getUTCMinutes() / 60);
    // Rough calculation for local time (handling wrap around)
    let currentLocalTime = currentHourUtc + offset;
    if (currentLocalTime < 0) currentLocalTime += 24;
    if (currentLocalTime >= 24) currentLocalTime -= 24;

    const [startHour, startMinute] = rule.timeOfDayStart.split(':').map(Number);
    const [endHour, endMinute] = rule.timeOfDayEnd.split(':').map(Number);
    
    const ruleStart = startHour + (startMinute / 60);
    const ruleEnd = endHour + (endMinute / 60);

    if (currentLocalTime < ruleStart || currentLocalTime >= ruleEnd) {
        // Calculate delay until next allowed time
        let delayHours;
        if (currentLocalTime < ruleStart) {
            // Before allowed hours - wait until start time
            delayHours = ruleStart - currentLocalTime;
        } else {
            // After allowed hours - wait until next day's start time
            delayHours = (24 - currentLocalTime) + ruleStart;
        }
        
        return { 
            allowed: false, 
            reason: 'outside_hours', 
            delayMs: Math.ceil(delayHours * 60 * 60 * 1000) // Convert to milliseconds
        };
    }

    return { allowed: true };
};

// --- Helper: AI Content Generation ---

const generateAiContent = async (type, nodeSettings, debtor, agent, brand, context) => {
    const { smsTemplates } = context;

    const debtorContext = `
        Debtor: ${debtor.fullname}
        Balance: $${debtor.currentbalance}
        Creditor: ${debtor.creditorName}
        State: ${debtor.state}
    `;

    let prompt = "";
    
    if (type === 'sms_body') {
        let templateGuidance = "";
        if (smsTemplates && smsTemplates.length > 0) {
            const matchedTemplate = smsTemplates.find(t => 
                (nodeSettings.label && t.purpose.toLowerCase().includes(nodeSettings.label.toLowerCase())) || 
                t.category.toLowerCase().includes('initial')
            );
            if (matchedTemplate) {
                templateGuidance = `Use this high-performing template as a base: "${matchedTemplate.message}". Adapt it to the debtor context.`;
            }
        }

        prompt = `
            You are an AI Agent. Write an SMS.
            Goal: "${nodeSettings.label || 'Contact debtor'}"
            Instructions: "${nodeSettings.message || 'Please contact us.'}"
            
            ${debtorContext}
            ${templateGuidance}
            Branding: ${brand.companyName}
            Phone: ${brand.phoneNumber}

            Output ONLY the message body. Include compliance disclosures.
        `;
    } else {
        return "";
    }

    try {
        const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(agent?.user || debtor?.user);
        const client = activeAi || ai;
        const response = await client.models.generateContent({
            model: activeModel || DEFAULT_GEMINI_MODEL, // [Hydrogen 4] Original: 'gemini-2.5-flash'
            contents: prompt,
        });
        return response.text.trim();
    } catch (e) {
        console.error("AI Generation Failed:", e);
        // Fallback to simple message
        return `Hello ${debtor.fullname ? debtor.fullname.split(' ')[0] : 'Customer'}, this is ${brand.companyName || 'us'} regarding your account. Please contact us at ${brand.phoneNumber || 'our office'}. Reply STOP to opt out.`;
    }
};

const replacePlaceholders = (text = '', debtor, brand) => {
    return text
        .replace(/{debtor.fullname}/g, debtor.fullname || 'Customer')
        .replace(/{debtor.firstName}/g, debtor.fullname ? debtor.fullname.split(' ')[0] : 'Customer')
        .replace(/{debtor.accountnumber}/g, debtor.accountnumber || '')
        .replace(/{debtor.creditorName}/g, debtor.creditorName || 'your creditor')
        .replace(/{debtor.currentbalance}/g, debtor.currentbalance ? `$${debtor.currentbalance.toFixed(2)}` : '$0.00')
        .replace(/{branding.companyName}/g, brand.companyName || 'us')
        .replace(/{branding.phoneNumber}/g, brand.phoneNumber || '')
        .replace(/{branding.websiteUrl}/g, brand.websiteUrl || '');
};

const findNextNodeId = (currentNode, edges, evaluationResult = null) => {
    console.log(`[Find Next Node] ===== EDGE MATCHING DEBUG =====`);
    console.log(`[Find Next Node] Current node ID: ${currentNode.id}`);
    console.log(`[Find Next Node] Current node type: ${currentNode.type}`);
    console.log(`[Find Next Node] Evaluation result: ${evaluationResult}`);
    console.log(`[Find Next Node] Total edges: ${edges.length}`);
    
    edges.forEach((edge, idx) => {
        console.log(`[Find Next Node] Edge ${idx + 1}: ${edge.source} → ${edge.target} (handle: ${edge.sourceHandle || 'default'})`);
    });
    
    const outgoingEdges = edges.filter(e => e.source === currentNode.id);
    console.log(`[Find Next Node] Found ${outgoingEdges.length} outgoing edges from ${currentNode.id}`);
    
    outgoingEdges.forEach((edge, idx) => {
        console.log(`[Find Next Node] Outgoing edge ${idx + 1}: ${edge.source} → ${edge.target} (handle: ${edge.sourceHandle || 'default'})`);
    });
    
    if (outgoingEdges.length === 0) {
        console.log(`[Find Next Node] ❌ NO OUTGOING EDGES FOUND`);
        return null;
    }
    
    let targetHandle = 'default';
    if (evaluationResult === true) targetHandle = 'yes';
    else if (evaluationResult === false) targetHandle = 'no';
    else if (typeof evaluationResult === 'string') targetHandle = evaluationResult;
    else if (evaluationResult === null) targetHandle = null; // For nodes without handles

    console.log(`[Find Next Node] Looking for target handle: ${targetHandle}`);
    
    // First try to find exact handle match
    let edge = outgoingEdges.find(e => e.sourceHandle === targetHandle);
    
    // If no exact match and targetHandle is 'default' or null, try null handle
    if (!edge && (targetHandle === 'default' || targetHandle === null)) {
        edge = outgoingEdges.find(e => e.sourceHandle === null || e.sourceHandle === undefined);
        console.log(`[Find Next Node] Trying null/undefined handle: ${edge ? 'FOUND' : 'NOT FOUND'}`);
    }
    
    // If still no match, use first available edge
    if (!edge) {
        edge = outgoingEdges[0];
        console.log(`[Find Next Node] Using first available edge as fallback`);
    }
    
    const nextNodeId = edge ? edge.target : null;
    console.log(`[Find Next Node] Selected edge: ${edge?.source} → ${edge?.target} (handle: ${edge?.sourceHandle || 'default'})`);
    console.log(`[Find Next Node] Next node ID: ${nextNodeId}`);
    console.log(`[Find Next Node] ===============================`);
    
    return nextNodeId;
};

// --- Phone Number Lookup Helper ---

exports.lookupPhoneNumber = async (phoneNumber) => {
    try {
        // Search for debtor by phone number
        const debtor = await Debtor.findOne({
            $or: [
                { phone: phoneNumber },
                { alternatePhone: phoneNumber },
                { workPhone: phoneNumber }
            ]
        });
        
        if (debtor) {
            // Phone number found - return debtor details
            return {
                found: true,
                message: `This number is in our system. Name: ${debtor.fullname}, Balance: $${debtor.currentbalance}, Creditor: ${debtor.creditorName}, State: ${debtor.state}`,
                debtor: debtor
            };
        } else {
            // Phone number not found - return system info
            return {
                found: false,
                message: `This number is not in our system.`,
                debtor: null
            };
        }
    } catch (error) {
        console.error('[Phone Lookup Error]:', error);
        return {
            found: false,
            message: 'System error. Please try again later.',
            debtor: null
        };
    }
};

// --- Test Call Interaction Handler ---

exports.processTestCallInteraction = async (callSid, speechResult, testDebtorId, agentId, brandingProfileId) => {
    console.log(`[🚀 VAPI TEST] Using VAPI AI for test call interaction`);
    
    const [agent, brand] = await Promise.all([
        AIAgent.findById(agentId),
        BrandingProfile.findById(brandingProfileId)
    ]);

    if (!agent || !brand) {
        const response = new twilio.twiml.VoiceResponse();
        response.say("System error. Ending test call.");
        response.hangup();
        return response.toString();
    }

    // Phone number lookup logic with detailed logging
    const phoneNumberLookup = async (phoneNumber) => {
        console.log(`[📞 PHONE LOOKUP] Starting lookup for: ${phoneNumber}`);
        try {
            // Search for debtor by phone number
            const debtor = await Debtor.findOne({
                $or: [
                    { phone: phoneNumber },
                    { alternatePhone: phoneNumber },
                    { workPhone: phoneNumber }
                ]
            });
            
            if (debtor) {
                // Phone number found - return contact details
                console.log(`[✅ PHONE LOOKUP] FOUND CONTACT:`);
                console.log(`[✅ PHONE LOOKUP] - Name: ${debtor.fullname}`);
                console.log(`[✅ PHONE LOOKUP] - Account: ${debtor.accountnumber || 'N/A'}`);
                console.log(`[✅ PHONE LOOKUP] - Phone: ${debtor.phone}`);
                
                return {
                    found: true,
                    message: `Contact found: ${debtor.fullname}`,
                    debtor: debtor
                };
            } else {
                // Phone number not found - return system info
                console.log(`[❌ PHONE LOOKUP] NUMBER NOT FOUND: ${phoneNumber}`);
                console.log(`[❌ PHONE LOOKUP] Returning system information`);
                
                return {
                    found: false,
                    message: `This number is not in our system.`,
                    debtor: null
                };
            }
        } catch (error) {
            console.error(`[❌ PHONE LOOKUP ERROR] Database error:`, error);
            return {
                found: false,
                message: 'System error. Please try again later.',
                debtor: null
            };
        }
    };

    // Create test debtor object for VAPI - completely dynamic
    console.log(`[🧪 TEST DEBTOR] Creating dynamic test debtor object`);
    console.log(`[🧪 TEST DEBTOR] NO hardcoded data - only lookup function`);
    
    // For VAPI, we need actual debtor-like object, so create a dynamic one
    const testDebtor = {
        fullname: 'Test User (Dynamic Lookup)',
        currentbalance: 0, // Will be replaced by real data if number found
        creditorName: 'Agent Simulator',
        state: 'Unknown',
        
        // Add the lookup function
        phoneNumberLookup: phoneNumberLookup,
        
        // Add logging to track when this is used
        logUsage: (action) => {
            console.log(`[🧪 TEST DEBTOR] ${action} - Using dynamic lookup`);
        }
    };
    
    console.log(`[🧪 TEST DEBTOR] Test debtor created:`);
    console.log(`[🧪 TEST DEBTOR] - Name: ${testDebtor.fullname}`);
    console.log(`[🧪 TEST DEBTOR] - Balance: $${testDebtor.currentbalance} (will be dynamic)`);
    console.log(`[🧪 TEST DEBTOR] - Creditor: ${testDebtor.creditorName}`);
    console.log(`[🧪 TEST DEBTOR] - Has phoneNumberLookup: ${typeof testDebtor.phoneNumberLookup === 'function'}`);
    
    // Create VAPI Assistant for test interaction
    const assistant = await vapiService.createAssistant(agent, testDebtor, brand);
    
    if (assistant && assistant.id) {
        console.log(`[✅ VAPI TEST] Assistant created: ${assistant.id}`);
        
        const twiml = new twilio.twiml.VoiceResponse();
        twiml.say("VAPI is handling this test call. Please continue speaking.");
        
        const apiUrl = process.env.API_URL || '/api';
        twiml.gather({
            input: 'speech',
            action: `${apiUrl}/twilio/voice/interaction?debtorId=${testDebtorId}&agentId=${agentId}&brandingProfileId=${brandingProfileId}&testMode=true`,
            timeout: 5
        });
        
        // Schedule cleanup
        setTimeout(async () => {
            try {
                await vapiService.deleteAssistant(assistant.id);
                console.log(`[🧹 VAPI TEST] Assistant cleaned up: ${assistant.id}`);
            } catch (error) {
                console.error(`[VAPI TEST] Cleanup error:`, error.message);
            }
        }, 300000);
        
        return twiml.toString();
    }
    
    // If VAPI fails, just end the call
    const twiml = new twilio.twiml.VoiceResponse();
    twiml.say("Test call failed. Please try again later.");
    twiml.hangup();
    return twiml.toString();
};


// --- Conversational Logic Core ---

exports.processCallInteraction = async (callSid, speechResult, debtorId, agentId, brandingProfileId) => {
    const interactionStartTime = Date.now();
    console.log(`[⏱️ TIMING] Campaign call interaction started at ${new Date().toISOString()}`);
    
    // 1. Fetch Context
    const [debtor, agent, brand, allObjections, allNegotiationModels, allRules, callReport] = await Promise.all([
        Debtor.findById(debtorId),
        AIAgent.findById(agentId),
        BrandingProfile.findById(brandingProfileId),
        Objection.find({}).lean(),
        NegotiationModel.find({}).lean(),
        JurisdictionRule.find({ isActive: true }).lean(),
        CallReport.findOne({ callSid: callSid })
    ]);

    if (!debtor || !agent || !brand) {
        const response = new twilio.twiml.VoiceResponse();
        response.say("System error. Ending call.");
        response.hangup();
        return response.toString();
    }

    // 2. Runtime Compliance Check - DISABLED FOR TESTING
    // const compliance = checkCompliance(debtor, allRules);
    // if (!compliance.allowed) {
    //     console.log(`[Interaction] Call ending due to compliance restrictions (Time/Freq).`);
    //     const response = new twilio.twiml.VoiceResponse();
    //     response.say("I apologize, but I realize I am calling outside of the allowed hours for your area. I will call back at a better time. Goodbye.");
    //     response.hangup();
    //     return response.toString();
    // }

    const negotiationModel = agent.configuration?.negotiationModelId 
        ? allNegotiationModels.find(m => m._id.toString() === agent.configuration.negotiationModelId.toString())
        : allNegotiationModels[0];

    // Check if there's a specific negotiation model from current workflow node
    // This would be passed via query params or session data in a real implementation
    // For now, we use the agent's default model

    // 3. Build Detailed Negotiation Prompt
    let negotiationContext = 'Standard collection protocol.';
    if (negotiationModel) {
        let pacingInstruction = "Use standard pacing.";
        if (negotiationModel.offerPacing === 'gradual') {
            pacingInstruction = "Start with the highest possible settlement amount (lowest discount). Do NOT offer the best deal immediately. Concede slowly only if the debtor resists.";
        } else if (negotiationModel.offerPacing === 'immediate') {
            pacingInstruction = "Offer the best possible settlement deal immediately to incentivize quick resolution.";
        }

        let hardshipInstruction = "Handle hardship with empathy.";
        if (negotiationModel.hardshipProtocol === 'verify_income') {
            hardshipInstruction = "If the debtor claims hardship, you MUST ask to verify their income or employment status before offering a hardship plan.";
        } else if (negotiationModel.hardshipProtocol === 'offer_pause') {
            hardshipInstruction = "If the debtor claims hardship, offer a 30-day payment pause as a first step.";
        }

        negotiationContext = `
            Negotiation Model Name: ${negotiationModel.name}
            Description: ${negotiationModel.description}
            Settlement Authority: ${JSON.stringify(negotiationModel.settlementTiers)}
            Pacing Strategy: ${pacingInstruction}
            Allowed Tactics: ${negotiationModel.allowedTactics ? negotiationModel.allowedTactics.join(', ') : 'None'}
            Hardship Protocol: ${hardshipInstruction}
            Payment Plan Flexibility: ${JSON.stringify(negotiationModel.paymentPlanOptions)}
            
            Note: If 'expiring_offer' is an allowed tactic, you may mention that the current settlement offer is valid for today only to create urgency.
        `;
    }
    
    // 4. Construct Conversation History for Context
    const conversationHistory = callReport ? callReport.transcript.map(t => `${t.speaker}: ${t.text}`).join('\n') : '';

    const userReplyTime = Date.now();
    const timeSinceStart = userReplyTime - interactionStartTime;
    console.log(`[⏱️ USER REPLY] User replied after ${timeSinceStart}ms`);
    console.log(`[📝 USER MESSAGE] "${speechResult}"`);
    
    // Check if user is requesting a callback
    const callbackRequest = speechResult.toLowerCase();
    let callbackScheduled = false;
    let callbackMinutes = 0;
    
    if (callbackRequest.includes('call') && (callbackRequest.includes('minute') || callbackRequest.includes('hour') || callbackRequest.includes('later'))) {
        console.log(`[🔔 CALLBACK REQUEST] User requested callback: "${speechResult}"`);
        
        // Extract time from user's message
        const timeMatch = speechResult.match(/(\d+)\s*(minute|minutes|hour|hours)/i);
        if (timeMatch) {
            const duration = parseInt(timeMatch[1], 10);
            const unit = timeMatch[2].toLowerCase();
            
            if (unit.startsWith('minute')) {
                callbackMinutes = duration;
            } else if (unit.startsWith('hour')) {
                callbackMinutes = duration * 60;
            }
            
            console.log(`[⏰ CALLBACK SCHEDULE] Parsed: ${duration} ${unit} = ${callbackMinutes} minutes`);
            console.log(`[📞 CALLBACK INFO] Will call back ${debtor.fullname} at ${debtor.phone1}`);
            console.log(`[🕐 CALLBACK TIME] Scheduled for: ${new Date(Date.now() + callbackMinutes * 60 * 1000).toLocaleString()}`);
            
            // Schedule the callback
            const callbackDelayMs = callbackMinutes * 60 * 1000;
            setTimeout(async () => {
                console.log(`[⚡ CALLBACK EXECUTING] Starting scheduled callback NOW!`);
                console.log(`[📞 CALLBACK TO] ${debtor.fullname} at ${debtor.phone1}`);
                console.log(`[⏱️ CALLBACK TIMING] Scheduled ${callbackMinutes} minutes ago`);
                
                try {
                    // Fetch fresh data
                    const freshDebtor = await Debtor.findById(debtorId);
                    const freshAgent = await AIAgent.findById(agentId);
                    const freshBrand = await BrandingProfile.findById(brandingProfileId);
                    
                    if (!freshDebtor || !freshAgent || !freshBrand) {
                        console.error(`[❌ CALLBACK FAILED] Missing data - Debtor: ${!!freshDebtor}, Agent: ${!!freshAgent}, Brand: ${!!freshBrand}`);
                        return;
                    }
                    
                    console.log(`[✅ CALLBACK DATA] All data fetched successfully`);
                    console.log(`[📞 CALLBACK INITIATING] Making call to ${freshDebtor.fullname}...`);
                    
                    // Make the callback using VAPI
                    const vapiPhoneNumberId = process.env.VAPI_PHONE_NUMBER_ID;
                    const assistant = await vapiService.createAssistant(freshAgent, freshDebtor, freshBrand);
                    
                    if (assistant && assistant.id) {
                        console.log(`[🤖 CALLBACK ASSISTANT] Created: ${assistant.id}`);
                        
                        const vapiCall = await vapiService.makeCall(assistant.id, freshDebtor.phone1, vapiPhoneNumberId);
                        
                        if (vapiCall && vapiCall.id) {
                            console.log(`[✅ CALLBACK SUCCESS] Call initiated: ${vapiCall.id}`);
                            console.log(`[📞 CALLBACK DETAILS] To: ${freshDebtor.phone1}, From: VAPI`);
                            console.log(`[⏰ CALLBACK COMPLETED] Callback executed successfully after ${callbackMinutes} minutes`);
                            
                            // Log in debtor history
                            freshDebtor.interactionHistory.push({
                                type: 'Call',
                                direction: 'Outbound',
                                status: 'Completed',
                                content: `Scheduled callback executed after ${callbackMinutes} minutes`,
                                metadata: {
                                    vapiCallId: vapiCall.id,
                                    assistantId: assistant.id,
                                    scheduledMinutes: callbackMinutes,
                                    provider: 'Vapi'
                                }
                            });
                            await freshDebtor.save();
                            
                            // Create CallReport
                            await CallReport.create({
                                user: freshDebtor.user,
                                callSid: vapiCall.id,
                                debtorName: freshDebtor.fullname,
                                agentName: freshAgent.name,
                                timestamp: new Date().toISOString(),
                                outcome: 'Scheduled Callback',
                                duration: 0,
                                transcript: [{ 
                                    speaker: 'AI', 
                                    text: `This is your scheduled callback. ${assistant.firstMessage || 'How can I help you?'}`, 
                                    timestamp: 0 
                                }],
                                metadata: {
                                    provider: 'Vapi',
                                    assistantId: assistant.id,
                                    scheduledMinutes: callbackMinutes
                                }
                            });
                        } else {
                            console.error(`[❌ CALLBACK FAILED] VAPI call initiation failed`);
                        }
                    } else {
                        console.error(`[❌ CALLBACK FAILED] Assistant creation failed`);
                    }
                } catch (error) {
                    console.error(`[❌ CALLBACK ERROR] ${error.message}`);
                    console.error(`[❌ CALLBACK STACK] ${error.stack}`);
                }
            }, callbackDelayMs);
            
            callbackScheduled = true;
            console.log(`[✅ CALLBACK SCHEDULED] Will execute in ${callbackMinutes} minutes (${callbackDelayMs}ms)`);
        }
    }
    
    const agentOwnerId = agent?.user || debtor?.user || null;
    const [tenantDoc, escalationCfg, sheetContext] = await Promise.all([
        agentOwnerId ? Tenant.findOne({ ownerUser: agentOwnerId }).lean().catch(() => null) : Promise.resolve(null),
        escalationService.resolveEscalationConfig({ agent, userId: agentOwnerId }),
        escalationService.getSheetPromptContext(agentOwnerId),
    ]);
    const opsPrompt = escalationService.buildAgentOperationalPrompt({ agent, escalationCfg, sheetContext });

    // [Hydrogen 4] Original: You are ${agent.name}, an AI debt collector for ${brand.companyName}. / Debtor: ... Creditor: ...
    const prompt = `
        You are ${agent.name}, an AI voice representative for ${brand.companyName}.
        Persona: ${agent.configuration.basePersona} (${agent.configuration.systemPrompt}).
        Contact: ${debtor.fullname}, Reference Value: $${debtor.currentbalance || 0}, Organization: ${debtor.creditorName || brand.companyName}.
        
        Strategic Context (Negotiation Model):
        ${negotiationContext}
        
        Known Objections Library (Reference only):
        ${allObjections.map(o => `- ${o.name} (Strategy: ${o.responseStrategy})`).join('\n')}
        
        ${opsPrompt}
        
        Conversation History:
        ${conversationHistory}

        Current Interaction:
        - The user said: "${speechResult}"
        ${callbackScheduled ? `- IMPORTANT: A callback has been scheduled for ${callbackMinutes} minutes from now. Acknowledge this in your response.` : ''}

        Instructions:
        1. Analyze the user's input. Identify Intent: (Objection, Offer, Question, Hardship, Stall, Callback Request, Appointment Booking, Argument/Escalation).
        2. IF Callback Request or Appointment Booking: Confirm date/time and set action='book_appointment' (or 'continue'/'hangup').
        3. IF Objection or Argument/Hostility: De-escalate calmly & legally. If a human is needed, set action='transfer'.
        4. IF Payment Offer: Compare against Balance and Settlement Tiers.
        5. Keep responses short (under 2 sentences), respectful, and aligned with your Persona.
        6. Determine next action: 'continue' (listen), 'hangup' (done), 'transfer' (human transfer / legal fallback), 'book_appointment', or 'opt_out'.

        Return a JSON object:
        {
            "response_text": "Your spoken response here.",
            "action": "continue" | "hangup" | "transfer" | "book_appointment" | "opt_out",
            "escalation_reason": "Optional short reason if transferring",
            "appointment": {
                "customerName": "string",
                "dateStr": "YYYY-MM-DD",
                "timeStr": "HH:MM",
                "purpose": "string"
            }
        }
    `;

    try {
        const aiRequestStartTime = Date.now();
        console.log(`[⏱️ AI REQUEST] Sending request to AI at ${new Date().toISOString()}`);
        
        const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(agent?.user || debtor?.user);
        const client = activeAi || ai;
        const result = await client.models.generateContent({
            model: activeModel || DEFAULT_GEMINI_MODEL, // [Hydrogen 4] Original: "gemini-2.5-flash"
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        response_text: { type: Type.STRING },
                        action: { type: Type.STRING, enum: ['continue', 'hangup', 'transfer', 'book_appointment', 'opt_out'] },
                        escalation_reason: { type: Type.STRING },
                        appointment: {
                            type: Type.OBJECT,
                            properties: {
                                customerName: { type: Type.STRING },
                                dateStr: { type: Type.STRING },
                                timeStr: { type: Type.STRING },
                                purpose: { type: Type.STRING },
                            },
                        },
                    },
                    required: ["response_text", "action"]
                }
            }
        });
        
        const aiResponseTime = Date.now();
        const aiProcessingTime = aiResponseTime - aiRequestStartTime;
        console.log(`[⏱️ AI RESPONSE] AI responded in ${aiProcessingTime}ms (${(aiProcessingTime/1000).toFixed(2)}s)`);

        const aiOutput = JSON.parse(result.text.trim());
        const responseText = aiOutput.response_text;
        const nextAction = aiOutput.action;
        const escalationReason = aiOutput.escalation_reason || speechResult.slice(0, 120);
        const appointmentInfo = aiOutput.appointment || null;
        
        console.log(`[🤖 AI RESPONSE] "${responseText}"`);
        console.log(`[🎯 AI ACTION] Next action: ${nextAction}`);

        // 5. Update Call Report (Store Conversation with timing)
        if (callReport) {
             // Add User Turn
             callReport.transcript.push({
                 speaker: 'Debtor',
                 text: speechResult,
                 timestamp: (Date.now() - new Date(callReport.timestamp).getTime()) / 1000,
                 processingTime: timeSinceStart
             });
             // Add AI Turn
             callReport.transcript.push({
                 speaker: 'AI',
                 text: responseText,
                 timestamp: (Date.now() - new Date(callReport.timestamp).getTime()) / 1000,
                 aiProcessingTime: aiProcessingTime
             });
             await callReport.save();
        }
        
        const totalInteractionTime = Date.now() - interactionStartTime;
        console.log(`[⏱️ TOTAL TIME] Complete interaction took ${totalInteractionTime}ms (${(totalInteractionTime/1000).toFixed(2)}s)`);
        console.log(`[📊 TIMING BREAKDOWN] User reply: ${timeSinceStart}ms | AI processing: ${aiProcessingTime}ms | Total: ${totalInteractionTime}ms`);

        // 6. Get Voice Configuration (same as in handleCallNode)
        let voiceConfig = { voice: 'alice', language: 'en-US' };
        
        console.log(`[Voice Interaction] ===== VOICE LIBRARY DEBUG =====`);
        if (agent.configuration.voiceLibraryId) {
            console.log(`[Voice Interaction] Agent has voiceLibraryId: ${agent.configuration.voiceLibraryId}`);
            try {
                const VoiceLibrary = require('../models/VoiceLibrary');
                const voiceEntry = await VoiceLibrary.findById(agent.configuration.voiceLibraryId);
                if (voiceEntry) {
                    console.log(`[Voice Interaction] ✅ Voice library entry found:`);
                    console.log(`[Voice Interaction] - Voice Name: ${voiceEntry.voiceName}`);
                    console.log(`[Voice Interaction] - Voice Provider: ${voiceEntry.voiceProvider}`);
                    console.log(`[Voice Interaction] - Voice ID: ${voiceEntry.voiceId}`);
                    console.log(`[Voice Interaction] - Language Tag: ${voiceEntry.languageTag}`);
                    
                    if (voiceEntry.voiceProvider === 'ElevenLabs' && voiceEntry.voiceId) {
                        voiceConfig.voice = voiceEntry.voiceId;
                        voiceConfig.language = voiceEntry.languageTag;
                        console.log(`[Voice Interaction] ✅ Applied ElevenLabs voice: ${voiceEntry.voiceId}`);
                    } else if (voiceEntry.voiceProvider === 'Twilio' && voiceEntry.voiceId) {
                        voiceConfig.voice = voiceEntry.voiceId;
                        voiceConfig.language = voiceEntry.languageTag;
                        console.log(`[Voice Interaction] ✅ Applied Twilio voice: ${voiceEntry.voiceId}`);
                    } else {
                        // Use Twilio built-in voices
                        // [Hydrogen 4] Original: require('./voiceLanguageService') (does not exist in backend/services/)
                        const { getVoiceConfig } = require('../../services/voiceLanguageService');
                        const twilioVoiceConfig = getVoiceConfig(agent, debtor);
                        voiceConfig.voice = twilioVoiceConfig.voice;
                        voiceConfig.language = twilioVoiceConfig.language;
                        console.log(`[Voice Interaction] ✅ Applied default Twilio voice: ${twilioVoiceConfig.voice} for language: ${twilioVoiceConfig.language}`);
                    }
                } else {
                    console.log(`[Voice Interaction] ❌ Voice entry not found in database`);
                }
            } catch (error) {
                console.error(`[Voice Interaction] ❌ Error fetching voice:`, error);
            }
        } else {
            console.log(`[Voice Interaction] ⚠️ Agent has no voiceLibraryId configured`);
        }
        console.log(`[Voice Interaction] ===============================`);
        
        console.log(`[Voice Interaction] ===== FINAL VOICE CONFIGURATION =====`);
        console.log(`[Voice Interaction] Agent: ${agent.name}`);
        console.log(`[Voice Interaction] Debtor: ${debtor.fullname}`);
        console.log(`[Voice Interaction] Final Voice: ${voiceConfig.voice}`);
        console.log(`[Voice Interaction] Final Language: ${voiceConfig.language}`);
        console.log(`[Voice Interaction] AI Response: ${responseText}`);
        console.log(`[Voice Interaction] TwiML will use: voice="${voiceConfig.voice}" language="${voiceConfig.language}"`);
        console.log(`[Voice Interaction] ===============================`);
        
        // 7. Generate TwiML with proper voice settings
        const twiml = new twilio.twiml.VoiceResponse();
        
        console.log(`[TwiML Generation] ===== FINAL VOICE SELECTION =====`);
        console.log(`[TwiML Generation] Creating Say element with:`);
        console.log(`[TwiML Generation] - voice: ${voiceConfig.voice}`);
        console.log(`[TwiML Generation] - language: ${voiceConfig.language}`);
        console.log(`[TwiML Generation] - text: ${responseText}`);
        console.log(`[TwiML Generation] - voiceLibraryId: ${agent.configuration?.voiceLibraryId || 'NOT SET'}`);
        console.log(`[TwiML Generation] ===============================`);
        
        // Check if we should use ElevenLabs voice
        if (agent.configuration?.voiceLibraryId) {
            try {
                const VoiceLibrary = require('../models/VoiceLibrary');
                const voiceEntry = await VoiceLibrary.findById(agent.configuration.voiceLibraryId);
                
                if (voiceEntry && voiceEntry.voiceProvider === 'ElevenLabs' && voiceEntry.voiceId) {
                    const apiUrl = process.env.API_URL || '/api';
                    const audioUrl = `${apiUrl}/twilio/elevenlabs-audio/${voiceEntry.voiceId}?text=${encodeURIComponent(responseText)}`;
                    twiml.play(audioUrl);
                    console.log(`[TwiML Generation] ✅ Using ElevenLabs Play: ${audioUrl}`);
                } else {
                    twiml.say({ voice: voiceConfig.voice, language: voiceConfig.language }, responseText);
                    console.log(`[TwiML Generation] ✅ Using Twilio Say`);
                }
            } catch (error) {
                console.error(`[TwiML Generation] ElevenLabs voice failed, using Twilio:`, error);
                twiml.say({ voice: voiceConfig.voice, language: voiceConfig.language }, responseText);
            }
        } else {
            twiml.say({ voice: voiceConfig.voice, language: voiceConfig.language }, responseText);
        }

        const apiUrl = process.env.API_URL || (process.env.PUBLIC_APP_URL ? `${process.env.PUBLIC_APP_URL.replace(/\/$/, '')}/api` : 'https://voiceagent.nksny.com/api');

        if (nextAction === 'opt_out') {
            debtor.smsOptOut = true;
            debtor.smsOptOutDate = new Date();
            debtor.status = 'Cease and Desist';
            await debtor.save().catch(() => {});
            twiml.hangup();
        } else if (nextAction === 'book_appointment') {
            if (appointmentInfo && agentOwnerId) {
                await appointmentService.createAndSyncAppointment({
                    userId: agentOwnerId,
                    tenantId: tenantDoc?._id || null,
                    agentId: agent._id?.toString(),
                    agentName: agent.name,
                    contactId: debtor._id,
                    callSid,
                    customerName: appointmentInfo.customerName || debtor.fullname || 'Contact',
                    customerPhone: debtor.phone1 || 'Unknown',
                    customerEmail: debtor.email || '',
                    scheduledDateStr: appointmentInfo.dateStr,
                    scheduledTimeStr: appointmentInfo.timeStr,
                    purpose: appointmentInfo.purpose || 'Scheduled Consultation',
                    notes: speechResult,
                    source: 'ai_voice',
                }).catch((e) => console.warn('[PlaybookExecutor] Appointment error:', e.message));
            }
            const gather = twiml.gather({
                input: 'speech',
                action: `${apiUrl}/twilio/voice/interaction?debtorId=${debtorId}&agentId=${agentId}&brandingProfileId=${brandingProfileId}`,
                timeout: 4,
                speechTimeout: 'auto',
                language: voiceConfig.language
            });
            void gather;
        } else if (nextAction === 'continue') {
            const gather = twiml.gather({
                input: 'speech',
                action: `${apiUrl}/twilio/voice/interaction?debtorId=${debtorId}&agentId=${agentId}&brandingProfileId=${brandingProfileId}`,
                timeout: 3,
                speechTimeout: 'auto',
                language: voiceConfig.language
            });
            void gather;
        } else if (nextAction === 'transfer') {
            await escalationService.handleVoiceTransferOrFallback({
                twiml,
                apiUrl,
                authParams: { agentId, debtorId, brandingProfileId },
                pollyVoice: voiceConfig.voice || 'Polly.Joanna-Neural',
                escalationCfg,
                callerId: brand.phoneNumber || '',
                customerNumber: debtor.phone1 || '',
                callSid,
                reason: escalationReason,
                agent,
                userId: agentOwnerId,
                tenant: tenantDoc,
                callerDisplay: debtor.fullname || debtor.phone1 || 'Contact',
            });
        } else {
            twiml.say("Thank you. Goodbye.");
            twiml.hangup();
        }

        // Log the interaction locally (status updates handled by webhook mostly, but this captures the 'turn')
        // We use 'Connected' here to keep the live feed active.
        await LiveCall.create({
            user: debtor.user,
            debtorName: debtor.fullname,
            agent: agent.name,
            status: 'Connected',
            sentiment: 'Neutral', 
            duration: 0,
            timestamp: Date.now()
        });

        return twiml.toString();

    } catch (error) {
        console.error("AI Error in Voice Interaction:", error);
        const twiml = new twilio.twiml.VoiceResponse();
        // [Hydrogen 4] Original: const apiUrl = process.env.API_URL || 'http://157.245.237.73:5002/api';
        const apiUrl = process.env.API_URL || (process.env.PUBLIC_APP_URL ? `${process.env.PUBLIC_APP_URL}/api` : 'https://voiceagent.nksny.com/api');
        twiml.say("I didn't quite catch that. Could you repeat?");
        twiml.gather({
            input: 'speech',
            action: `${apiUrl}/twilio/voice/interaction?debtorId=${debtorId}&agentId=${agentId}&brandingProfileId=${brandingProfileId}`,
        });
        return twiml.toString();
    }
};

// --- Node Handlers ---

const handleCallNode = async (node, debtor, context) => {
    const callStartTime = Date.now();
    console.log(`[⏱️ CALL START] Campaign call initiated at ${new Date().toISOString()} for ${debtor.fullname}`);
    
    const { fromNumbers, brand, agent, playbook, rules } = context;
    
    // State-wise time compliance check for calls
    if (process.env.NODE_ENV !== 'test') {
        const compliance = checkCompliance(debtor, rules);
        if (!compliance.allowed) {
            console.log(`[Call Node] ❌ CALL BLOCKED BY COMPLIANCE: ${compliance.reason}`);
            return { nextNodeId: node.id, delayMs: compliance.delayMs };
        }
    }
    
    // Select Phone Number
    const fromNumber = fromNumbers[Math.floor(Math.random() * fromNumbers.length)]?.number;
    const toNumber = debtor.phone1; 

    if (!fromNumber || !toNumber) {
        debtor.interactionHistory.push({ type: 'Call', direction: 'Outbound', status: 'Failed', content: 'Missing phone number' });
        return { nextNodeId: findNextNodeId(node, playbook.edges), delayMs: 0 };
    }

    console.log(`[Vapi Call] 🚀 USING VAPI AI FOR CAMPAIGN CALL`);
    console.log(`[Vapi Call] Agent: ${agent.name}`);
    console.log(`[Vapi Call] Debtor: ${debtor.fullname}`);
    console.log(`[Vapi Call] From: ${fromNumber} To: ${toNumber}`);
    
    let status = 'Failed';
    let callSid = null;
    let vapiCallId = null;
    
    try {
        // Create Vapi Assistant for this specific call
        console.log(`[Vapi Call] 🤖 Creating Vapi assistant...`);
        const assistant = await vapiService.createAssistant(agent, debtor, brand);
        
        if (assistant && assistant.id) {
            console.log(`[Vapi Call] ✅ Assistant created: ${assistant.id}`);
            
            console.log(`[Vapi Call] 📞 Initiating Vapi call...`);
            const vapiPhoneNumberId = process.env.VAPI_PHONE_NUMBER_ID;
            console.log(`[Vapi Call] 📱 Using phone number ID: ${vapiPhoneNumberId}`);
            const vapiCall = await vapiService.makeCall(assistant.id, toNumber, vapiPhoneNumberId);
            if (vapiCall && vapiCall.id) {
                vapiCallId = vapiCall.id;
                status = 'Completed';
                
                console.log(`[Vapi Call] ✅ VAPI CALL INITIATED SUCCESSFULLY!`);
                console.log(`[Vapi Call] 📞 Call ID: ${vapiCallId}`);
                console.log(`[Vapi Call] 🤖 Assistant ID: ${assistant.id}`);
                
                // Update compliance stats
                debtor.complianceStats.dailyContactCount += 1;
                debtor.complianceStats.lastContactTime = new Date();
                
                // Create CallReport for Vapi call tracking
                await CallReport.create({
                    user: debtor.user,
                    callSid: vapiCallId, // Using Vapi call ID
                    debtorName: debtor.fullname,
                    agentName: agent.name,
                    timestamp: new Date().toISOString(),
                    outcome: 'Initiated',
                    duration: 0,
                    transcript: [{ 
                        speaker: 'AI', 
                        text: assistant.firstMessage || `Hello ${debtor.fullname}, this is ${agent.name} calling regarding your account.`, 
                        timestamp: 0 
                    }],
                    aiSupervisorScore: 0,
                    metadata: {
                        provider: 'Vapi',
                        assistantId: assistant.id,
                        vapiCallId: vapiCallId
                    }
                });
                
                // Schedule call status check after 2 minutes (enough time for call to complete)
                setTimeout(async () => {
                    try {
                        const callStatus = await vapiService.getCall(vapiCallId);
                        console.log(`[Vapi Call] 📊 Call status update: ${callStatus.status}, Duration: ${callStatus.duration}s`);
                        
                        // Update CallReport with final status and transcript
                        const callReport = await CallReport.findOne({ callSid: vapiCallId });
                        if (callReport) {
                            callReport.outcome = callStatus.endedReason || callStatus.status || 'Completed';
                            callReport.duration = callStatus.duration || 0;
                            
                            // Try all possible transcript locations
                            const rawTranscript = callStatus.transcript || 
                                                  callStatus.artifact?.transcript || 
                                                  callStatus.artifact?.messages ||
                                                  callStatus.messages;
                            
                            if (rawTranscript) {
                                if (Array.isArray(rawTranscript)) {
                                    const mapped = rawTranscript.map(msg => ({
                                        speaker: (msg.role === 'assistant' || msg.role === 'bot') ? 'AI' : 'Debtor',
                                        text: msg.message || msg.content || msg.text || '',
                                        timestamp: msg.time || msg.timestamp || msg.secondsFromStart || 0
                                    })).filter(t => t.text);
                                    if (mapped.length > 0) {
                                        callReport.transcript = mapped;
                                        console.log(`[Vapi Poll] ✅ Transcript saved: ${mapped.length} messages`);
                                    } else {
                                        console.log(`[Vapi Poll] ⚠️ Array transcript had no text content`);
                                    }
                                } else if (typeof rawTranscript === 'string' && rawTranscript.trim()) {
                                    // Parse "AI: ... User: ..." string format into array
                                    const parts = [];
                                    const regex = /(AI|User|assistant|user|bot):\s*(.*?)(?=(?:AI|User|assistant|user|bot):|$)/gis;
                                    let match;
                                    let i = 0;
                                    while ((match = regex.exec(rawTranscript)) !== null) {
                                        const text = match[2].trim();
                                        const role = match[1].toLowerCase();
                                        if (text) parts.push({
                                            speaker: (role === 'ai' || role === 'assistant' || role === 'bot') ? 'AI' : 'Debtor',
                                            text,
                                            timestamp: i++
                                        });
                                    }
                                    if (parts.length > 0) {
                                        callReport.transcript = parts;
                                        console.log(`[Vapi Poll] ✅ Parsed string transcript: ${parts.length} messages`);
                                    } else {
                                        callReport.transcript = [{ speaker: 'AI', text: rawTranscript, timestamp: 0 }];
                                        console.log(`[Vapi Poll] ✅ Saved raw string transcript`);
                                    }
                                }
                            } else {
                                console.log(`[Vapi Poll] ⚠️ No transcript found. Available keys: ${Object.keys(callStatus).join(', ')}`);
                            }
                            
                            const recordingUrl = callStatus.artifact?.recordingUrl || callStatus.artifact?.stereoRecordingUrl || callStatus.recordingUrl;
                            if (recordingUrl) {
                                callReport.audioUrl = recordingUrl;
                                console.log(`[Vapi Poll] ✅ Recording URL saved`);
                            }
                            
                            await callReport.save();
                            console.log(`[Vapi Poll] ✅ CallReport updated - Duration: ${callReport.duration}s, Transcript: ${callReport.transcript.length} entries`);
                        }
                        
                        // Update LiveCall status
                        await LiveCall.updateOne(
                            { 'metadata.vapiCallId': vapiCallId },
                            { status: 'Completed', duration: callStatus.duration || 0 }
                        );
                        
                        // Clean up assistant after call
                        await vapiService.deleteAssistant(assistant.id);
                        console.log(`[Vapi Call] 🧹 Assistant cleaned up: ${assistant.id}`);
                        
                    } catch (error) {
                        console.error(`[Vapi Call] Error checking call status:`, error.message);
                    }
                }, 120000); // 2 minutes
                
            } else {
                console.error(`[Vapi Call] ❌ Failed to initiate Vapi call`);
                throw new Error('Vapi call initiation failed');
            }
        } else {
            console.error(`[Vapi Call] ❌ Failed to create Vapi assistant`);
            throw new Error('Vapi assistant creation failed');
        }
        
    } catch (error) {
        console.error(`[Vapi Call] ❌ VAPI CALL FAILED, FALLING BACK TO TWILIO`);
        console.error(`[Vapi Call] Error: ${error.message}`);
        
        // Fallback to original Twilio implementation
        try {
            // Generate Initial Message - Use node-specific opening message
            let openingScript;
            if (node.data.settings.openingMessage) {
                openingScript = replacePlaceholders(node.data.settings.openingMessage, debtor, brand);
            } else if (node.data.settings.script) {
                openingScript = replacePlaceholders(node.data.settings.script, debtor, brand);
            } else {
                openingScript = "Hello, this is a call from your creditor.";
            }
            
            // Construct Webhook URLs
            // [Hydrogen 4] Original: const apiUrl = process.env.API_URL || 'http://157.245.237.73:5002/api';
            const apiUrl = process.env.API_URL || (process.env.PUBLIC_APP_URL ? `${process.env.PUBLIC_APP_URL}/api` : 'https://voiceagent.nksny.com/api');
            const callbackUrl = `${apiUrl}/twilio/voice/interaction?debtorId=${debtor._id}&agentId=${agent._id}&brandingProfileId=${brand._id}`;
            const statusCallbackUrl = `${apiUrl}/twilio/call-status?debtorName=${encodeURIComponent(debtor.fullname)}&agentName=${encodeURIComponent(agent.name)}&debtorId=${debtor._id}`;
            const recordingCallbackUrl = `${apiUrl}/twilio/recording-status`;

            // Get Voice Configuration from Agent
            let voiceConfig = { voice: 'alice', language: 'en-US' };
            
            if (agent.configuration.voiceLibraryId) {
                try {
                    const VoiceLibrary = require('../models/VoiceLibrary');
                    const voiceEntry = await VoiceLibrary.findById(agent.configuration.voiceLibraryId);
                    if (voiceEntry) {
                        if (voiceEntry.voiceProvider === 'ElevenLabs' && voiceEntry.voiceId) {
                            voiceConfig.voice = voiceEntry.voiceId;
                            voiceConfig.language = voiceEntry.languageTag;
                        } else if (voiceEntry.voiceProvider === 'Twilio' && voiceEntry.voiceId) {
                            voiceConfig.voice = voiceEntry.voiceId;
                            voiceConfig.language = voiceEntry.languageTag;
                        } else {
                            // [Hydrogen 4] Original: require('./voiceLanguageService')
                            const { getVoiceConfig } = require('../../services/voiceLanguageService');
                            const twilioVoiceConfig = getVoiceConfig(agent, debtor);
                            voiceConfig.voice = twilioVoiceConfig.voice;
                            voiceConfig.language = twilioVoiceConfig.language;
                        }
                    }
                } catch (error) {
                    console.log(`[Fallback] Using default voice`);
                }
            }
            
            // Build Initial TwiML
            const twiml = new twilio.twiml.VoiceResponse();
            twiml.say({ language: voiceConfig.language }, "This call is being recorded for quality assurance.");
            twiml.say({ voice: voiceConfig.voice, language: voiceConfig.language }, openingScript);
            
            const gather = twiml.gather({
                input: 'speech',
                action: callbackUrl,
                timeout: 4,
                speechTimeout: 'auto',
                language: voiceConfig.language
            });
            
            if (!brand.twilioSid || !brand.twilioAuthToken) {
                throw new Error('Twilio credentials missing in branding profile');
            }
            
            const client = twilio(brand.twilioSid, brand.twilioAuthToken);
            
            const call = await client.calls.create({
                twiml: twiml.toString(),
                to: toNumber,
                from: fromNumber,
                record: true,
                recordingStatusCallback: recordingCallbackUrl,
                recordingStatusCallbackEvent: ['completed'],
                recordingStatusCallbackMethod: 'POST',
                statusCallback: statusCallbackUrl,
                statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed', 'busy', 'failed', 'no-answer'],
                statusCallbackMethod: 'POST'
            });
            
            callSid = call.sid;
            status = 'Completed';
            
            console.log(`[Fallback] Twilio call created: ${call.sid}`);
            
            // Create CallReport for Twilio fallback
            await CallReport.create({
                user: debtor.user,
                callSid: call.sid,
                debtorName: debtor.fullname,
                agentName: agent.name,
                timestamp: new Date().toISOString(),
                outcome: 'Initiated',
                duration: 0,
                transcript: [{ speaker: 'AI', text: openingScript, timestamp: 0 }],
                aiSupervisorScore: 0,
                metadata: {
                    provider: 'Twilio',
                    fallbackReason: 'Vapi failed'
                }
            });
            
        } catch (twilioError) {
            console.error(`[Fallback] Twilio call also failed:`, twilioError.message);
            status = 'Failed';
        }
    }

    // Create LiveCall entry for UI feedback
    await LiveCall.create({
        user: debtor.user,
        debtorName: debtor.fullname,
        agent: agent.name,
        status: status === 'Completed' ? 'Ringing' : 'Failed',
        sentiment: 'Neutral',
        duration: 0,
        timestamp: Date.now(),
        metadata: {
            provider: vapiCallId ? 'Vapi' : 'Twilio',
            vapiCallId: vapiCallId,
            callSid: callSid
        }
    });

    const callSetupTime = Date.now() - callStartTime;
    console.log(`[Call Node] ✅ Call setup completed in ${callSetupTime}ms`);
    console.log(`[Call Node] 📊 Status: ${status}`);
    console.log(`[Call Node] 🆔 Call ID: ${vapiCallId || callSid}`);
    console.log(`[Call Node] 🤖 Provider: ${vapiCallId ? 'Vapi AI' : 'Twilio'}`);

    debtor.interactionHistory.push({ 
        type: 'Call', 
        direction: 'Outbound', 
        status, 
        content: vapiCallId ? `Vapi AI Call initiated` : `Twilio call initiated`, 
        metadata: { 
            callSid: callSid,
            vapiCallId: vapiCallId,
            provider: vapiCallId ? 'Vapi' : 'Twilio',
            agentName: agent.name 
        } 
    });
    
    await Portfolio.findByIdAndUpdate(debtor.portfolio, { $inc: { contactAttempts: 1 } });

    return { nextNodeId: findNextNodeId(node, playbook.edges), delayMs: 0 };
};

const handleSmsNode = async (node, debtor, context) => {
    const { fromNumbers, brand, agent, playbook, rules } = context;
    
    console.log(`[SMS Node] Processing SMS for ${debtor.fullname}`);
    console.log(`[SMS Node] Debtor state: ${debtor.state}`);
    
    // State-wise time compliance check for SMS
    if (process.env.NODE_ENV !== 'test') {
        const compliance = checkCompliance(debtor, rules);
        if (!compliance.allowed) {
            console.log(`[SMS Node] ❌ SMS BLOCKED BY COMPLIANCE: ${compliance.reason}`);
            console.log(`[SMS Node] Will retry after delay: ${compliance.delayMs}ms`);
            console.log(`[SMS Node] Debtor state: ${debtor.state}`);
            console.log(`[SMS Node] Current time: ${new Date()}`);
            return { nextNodeId: node.id, delayMs: compliance.delayMs };
        }
        
        // --- SMS OPT-OUT COMPLIANCE (TCPA) ---
        if (debtor.smsOptOut) {
            console.log(`[SMS Node] ❌ SMS BLOCKED BY OPT-OUT: Contact previously opted out.`);
            debtor.interactionHistory.push({ type: 'SMS', direction: 'Outbound', status: 'Failed', content: 'Blocked due to SMS opt-out' });
            return { nextNodeId: findNextNodeId(node, playbook.edges), delayMs: 0 };
        }
    }
    
    console.log(`[SMS Node] From numbers available: ${fromNumbers.length}`);
    console.log(`[SMS Node] Brand credentials: SID=${!!brand.twilioSid}, Token=${!!brand.twilioAuthToken}`);
    
    const fromNumber = fromNumbers[Math.floor(Math.random() * fromNumbers.length)]?.number;
    const toNumber = debtor.phone1;

    if (!fromNumber || !toNumber) {
        console.error(`[SMS Node] Missing phone numbers - From: ${fromNumber}, To: ${toNumber}`);
        debtor.interactionHistory.push({ type: 'SMS', direction: 'Outbound', status: 'Failed', content: 'Missing phone number' });
        return { nextNodeId: findNextNodeId(node, playbook.edges), delayMs: 0 };
    }

    const body = await generateAiContent('sms_body', node.data.settings, debtor, agent, brand, context);
    console.log(`[SMS Node] Generated message: ${body}`);

    let status = 'Failed';
    let sid = null;
    try {
        if (!brand.twilioSid || !brand.twilioAuthToken) {
            throw new Error('Twilio credentials missing in brand profile');
        }
        
        const client = twilio(brand.twilioSid, brand.twilioAuthToken);
        console.log(`[SMS Node] Sending SMS from ${fromNumber} to ${toNumber}`);
        
        const message = await client.messages.create({ body, from: fromNumber, to: toNumber });
        sid = message.sid;
        status = 'Sent';
        
        console.log(`[SMS Node] SMS sent successfully: ${sid}`);
        
        debtor.complianceStats.dailyContactCount += 1;
        debtor.complianceStats.lastContactTime = new Date();
        
        // Deliver event to client CRM bridge if configured
        if (debtor.tenant) {
            postOutcomeTocrm(debtor.tenant, Outcomes.contactStatusChanged(debtor, 'SMS_SENT', { messageId: message.sid }))
                .catch(() => {});
        }
    } catch (err) {
        console.error(`[SMS Node] SMS Error Details:`);
        console.error(`[SMS Node] - Error: ${err.message}`);
        console.error(`[SMS Node] - Code: ${err.code || 'N/A'}`);
        console.error(`[SMS Node] - Status: ${err.status || 'N/A'}`);
    }

    await LiveSms.create({
        user: debtor.user,
        debtorName: debtor.fullname,
        direction: 'outbound',
        message: body,
        timestamp: Date.now(),
        status: status,
    });

    debtor.interactionHistory.push({ type: 'SMS', direction: 'Outbound', status, content: body, metadata: { sid, agentName: agent.name } });

    return { nextNodeId: findNextNodeId(node, playbook.edges), delayMs: 0 };
};

const handlePaymentNegotiationNode = async (node, debtor, context) => {
    const { brand, agent, playbook, fromNumbers, allNegotiationModels } = context;
    const settings = node.data.settings || {};
    
    console.log(`[Payment Negotiation] Processing for ${debtor.fullname}`);
    console.log(`[Payment Negotiation] Node settings:`, settings);
    
    // Get negotiation model - either from node settings or agent default
    let negotiationModel = null;
    if (settings.negotiationModelId) {
        negotiationModel = allNegotiationModels?.find(m => m._id.toString() === settings.negotiationModelId.toString());
        console.log(`[Payment Negotiation] Using node-specific model: ${negotiationModel?.name}`);
    } else if (agent.configuration?.negotiationModelId) {
        negotiationModel = allNegotiationModels?.find(m => m._id.toString() === agent.configuration.negotiationModelId.toString());
        console.log(`[Payment Negotiation] Using agent default model: ${negotiationModel?.name}`);
    } else {
        negotiationModel = allNegotiationModels?.[0];
        console.log(`[Payment Negotiation] Using first available model: ${negotiationModel?.name}`);
    }
    
    if (!negotiationModel) {
        console.log(`[Payment Negotiation] No negotiation model available, using basic strategy`);
        debtor.interactionHistory.push({
            type: 'System',
            direction: 'Outbound',
            status: 'Processed',
            content: 'Payment negotiation initiated - No specific model configured',
            metadata: { nodeId: node.id, agentName: agent.name }
        });
        return { nextNodeId: findNextNodeId(node, playbook.edges), delayMs: 0 };
    }
    
    // Generate negotiation strategy based on model
    let negotiationStrategy = '';
    let offerAmount = 0;
    let negotiationMessage = '';
    
    if (negotiationModel.settlementTiers && negotiationModel.settlementTiers.length > 0) {
        // Calculate offer based on pacing strategy
        const balance = debtor.currentbalance || 0;
        const tiers = negotiationModel.settlementTiers.sort((a, b) => a.discountPercentage - b.discountPercentage);
        
        if (negotiationModel.offerPacing === 'gradual') {
            // Start with lowest discount (highest amount)
            const tier = tiers[0];
            offerAmount = balance * (1 - tier.discountPercentage / 100);
            negotiationStrategy = `Gradual negotiation: Starting with ${tier.discountPercentage}% discount ($${offerAmount.toFixed(2)})`;
            negotiationMessage = `Hello ${debtor.fullname ? debtor.fullname.split(' ')[0] : 'Customer'}, we can offer you a ${tier.discountPercentage}% discount on your balance of $${balance.toFixed(2)}. You can settle for $${offerAmount.toFixed(2)}. Call us at ${brand.phoneNumber} to discuss.`;
        } else if (negotiationModel.offerPacing === 'immediate') {
            // Offer best deal immediately (highest discount)
            const tier = tiers[tiers.length - 1];
            offerAmount = balance * (1 - tier.discountPercentage / 100);
            negotiationStrategy = `Immediate best offer: ${tier.discountPercentage}% discount ($${offerAmount.toFixed(2)})`;
            negotiationMessage = `Hello ${debtor.fullname ? debtor.fullname.split(' ')[0] : 'Customer'}, we're offering our best settlement deal - ${tier.discountPercentage}% discount! Pay only $${offerAmount.toFixed(2)} instead of $${balance.toFixed(2)}. Limited time offer. Call ${brand.phoneNumber} now.`;
        } else {
            // Standard approach - middle tier
            const tier = tiers[Math.floor(tiers.length / 2)];
            offerAmount = balance * (1 - tier.discountPercentage / 100);
            negotiationStrategy = `Standard offer: ${tier.discountPercentage}% discount ($${offerAmount.toFixed(2)})`;
            negotiationMessage = `Hello ${debtor.fullname ? debtor.fullname.split(' ')[0] : 'Customer'}, we can offer you a ${tier.discountPercentage}% settlement discount. Pay $${offerAmount.toFixed(2)} to resolve your $${balance.toFixed(2)} balance. Contact us at ${brand.phoneNumber}.`;
        }
    }
    
    console.log(`[Payment Negotiation] Strategy: ${negotiationStrategy}`);
    console.log(`[Payment Negotiation] Model: ${negotiationModel.name}`);
    console.log(`[Payment Negotiation] Offer Amount: $${offerAmount.toFixed(2)}`);
    
    // Execute negotiation action - SMS or Call based on model preference
    const fromNumber = fromNumbers[Math.floor(Math.random() * fromNumbers.length)]?.number;
    const toNumber = debtor.phone1;
    
    let actionTaken = 'logged';
    let actionStatus = 'Processed';
    
    if (fromNumber && toNumber && negotiationMessage) {
        try {
            // Default to SMS for negotiation offers (more effective for settlement offers)
            if (brand.twilioSid && brand.twilioAuthToken) {
                const client = twilio(brand.twilioSid, brand.twilioAuthToken);
                
                console.log(`[Payment Negotiation] 📱 Sending negotiation SMS to ${debtor.fullname}`);
                console.log(`[Payment Negotiation] 💰 Message: ${negotiationMessage}`);
                
                const message = await client.messages.create({
                    body: negotiationMessage,
                    from: fromNumber,
                    to: toNumber
                });
                
                actionTaken = 'sms_sent';
                actionStatus = 'Sent';
                
                console.log(`[Payment Negotiation] ✅ Negotiation SMS sent successfully: ${message.sid}`);
                
                // Update compliance stats
                debtor.complianceStats.dailyContactCount += 1;
                debtor.complianceStats.lastContactTime = new Date();
                
            } else {
                console.log(`[Payment Negotiation] ⚠️ No Twilio credentials, logging only`);
            }
        } catch (error) {
            console.error(`[Payment Negotiation] ❌ SMS failed:`, error.message);
            actionTaken = 'sms_failed';
            actionStatus = 'Failed';
        }
    }
    
    // Log the negotiation setup and action
    debtor.interactionHistory.push({
        type: actionTaken === 'sms_sent' ? 'SMS' : 'System',
        direction: 'Outbound',
        status: actionStatus,
        content: actionTaken === 'sms_sent' ? negotiationMessage : `Payment negotiation initiated using ${negotiationModel.name}. ${negotiationStrategy}. Balance: $${debtor.currentbalance}, Offer: $${offerAmount.toFixed(2)}`,
        metadata: {
            nodeId: node.id,
            negotiationModelId: negotiationModel._id.toString(),
            negotiationModelName: negotiationModel.name,
            offerAmount: offerAmount,
            strategy: negotiationStrategy,
            actionTaken: actionTaken,
            agentName: agent.name
        }
    });
    
    console.log(`[Payment Negotiation] ✅ Negotiation ${actionTaken} completed`);
    
    return { nextNodeId: findNextNodeId(node, playbook.edges), delayMs: 0 };
};

const handleObjectionNode = async (node, debtor, context) => {
    const { brand, agent, playbook, fromNumbers } = context;
    
    console.log(`[Handle Objection] Processing objection handling for ${debtor.fullname}`);
    
    // Get recent interactions to analyze for objections
    const recentInteractions = debtor.interactionHistory.slice(-5);
    let objectionContext = '';
    let objectionType = 'general';
    
    // Build context from recent interactions
    if (recentInteractions.length > 0) {
        objectionContext = recentInteractions.map(i => `${i.type}: ${i.content}`).join('\n');
        
        // Get all content for analysis
        const allContent = recentInteractions.map(i => i.content?.toLowerCase() || '').join(' ');
        
        // Use AI to analyze and categorize objections dynamically
        if (ai && allContent.trim()) {
            try {
                const objectionAnalysisPrompt = `
                    Analyze this customer interaction content for objection types:
                    
                    Content: "${allContent}"
                    
                    Categorize the main objection type from these options:
                    - hardship: Financial difficulties, can't afford, unemployment, etc.
                    - dispute: Wrong person, not my debt, account disputes, etc.
                    - refusal: Won't pay, refuses to cooperate, direct rejection
                    - emotional: Angry, frustrated, harassment claims, stress
                    - general: No clear objection or other concerns
                    
                    Return only the category name (hardship/dispute/refusal/emotional/general).
                `;
                
                const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(agent?.user || debtor?.user);
                const client = activeAi || ai;
                const objectionResult = await client.models.generateContent({
                    model: activeModel || DEFAULT_GEMINI_MODEL, // [Hydrogen 4] Original: 'gemini-2.5-flash'
                    contents: objectionAnalysisPrompt
                });
                
                const detectedType = objectionResult.text.trim().toLowerCase();
                if (['hardship', 'dispute', 'refusal', 'emotional'].includes(detectedType)) {
                    objectionType = detectedType;
                    console.log(`[Handle Objection] AI detected objection: ${objectionType}`);
                }
            } catch (error) {
                console.log(`[Handle Objection] AI objection analysis failed, using fallback detection`);
                // Fallback to keyword detection
                if (allContent.includes("can't pay") || allContent.includes("no money") || allContent.includes("broke")) {
                    objectionType = 'hardship';
                } else if (allContent.includes("not my debt") || allContent.includes("dispute") || allContent.includes("wrong person")) {
                    objectionType = 'dispute';
                } else if (allContent.includes("won't pay") || allContent.includes("refuse") || allContent.includes("no way")) {
                    objectionType = 'refusal';
                } else if (allContent.includes("stop calling") || allContent.includes("harassment") || allContent.includes("angry")) {
                    objectionType = 'emotional';
                }
            }
        } else {
            // Fallback keyword detection when AI is not available
            if (allContent.includes("can't pay") || allContent.includes("no money") || allContent.includes("broke")) {
                objectionType = 'hardship';
            } else if (allContent.includes("not my debt") || allContent.includes("dispute") || allContent.includes("wrong person")) {
                objectionType = 'dispute';
            } else if (allContent.includes("won't pay") || allContent.includes("refuse") || allContent.includes("no way")) {
                objectionType = 'refusal';
            } else if (allContent.includes("stop calling") || allContent.includes("harassment") || allContent.includes("angry")) {
                objectionType = 'emotional';
            }
        }
    }
    
    console.log(`[Handle Objection] Detected objection type: ${objectionType}`);
    
    // Generate AI-powered response strategy
    let actionPlan = '';
    let responseMessage = '';
    
    if (ai) {
        try {
            // [Hydrogen 4] Original: You are ${agent.name}, an AI debt collector for ${brand.companyName}.
            const prompt = `
                You are ${agent.name}, an AI voice representative for ${brand.companyName}.
                
                Contact: ${debtor.fullname}
                Account Reference Value: $${debtor.currentbalance || 0}
                Organization: ${debtor.creditorName || brand.companyName}
                
                Recent Interaction History:
                ${objectionContext || 'No recent interactions'}
                
                Detected Objection Type: ${objectionType}
                
                Based on this context, create a strategic action plan to handle this objection.
                
                Return a JSON response with:
                {
                    "action": "call" | "sms" | "email" | "wait",
                    "message": "The message to send/speak",
                    "strategy": "Brief explanation of the strategy",
                    "next_steps": "What to do after this interaction"
                }
                
                Guidelines:
                - For hardship: Offer payment plans, be empathetic
                - For disputes: Request documentation, be professional
                - For refusals: Use persuasion, highlight consequences
                - For emotional: De-escalate, show understanding
                - For general: Make proactive contact to understand concerns
            `;
            
            const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(agent?.user || debtor?.user);
            const client = activeAi || ai;
            const result = await client.models.generateContent({
                model: activeModel || DEFAULT_GEMINI_MODEL, // [Hydrogen 4] Original: 'gemini-2.5-flash'
                contents: prompt,
                config: {
                    responseMimeType: "application/json"
                }
            });
            
            const aiResponse = JSON.parse(result.text.trim());
            actionPlan = aiResponse.strategy || 'Standard objection handling';
            responseMessage = aiResponse.message || 'Let\'s discuss your account concerns.';
            
            console.log(`[Handle Objection] AI Strategy: ${actionPlan}`);
            console.log(`[Handle Objection] AI Action: ${aiResponse.action}`);
            
            // Execute the AI-recommended action
            const fromNumber = fromNumbers[Math.floor(Math.random() * fromNumbers.length)]?.number;
            const toNumber = debtor.phone1;
            
            if (fromNumber && toNumber) {
                if (aiResponse.action === 'call') {
                    // Make AI-guided call
                    try {
                        const client = twilio(brand.twilioSid, brand.twilioAuthToken);
                        // [Hydrogen 4] Original: const apiUrl = process.env.API_URL || 'http://157.245.237.73:5002/api';
                        const apiUrl = process.env.API_URL || (process.env.PUBLIC_APP_URL ? `${process.env.PUBLIC_APP_URL}/api` : 'https://voiceagent.nksny.com/api');
                        
                        const finalMessage = replacePlaceholders(responseMessage, debtor, brand);
                        
                        // Get voice configuration for objection handling
                        let objectionVoiceConfig = { voice: 'alice', language: 'en-US' };
                        if (agent.configuration?.voiceLibraryId) {
                            try {
                                const VoiceLibrary = require('../models/VoiceLibrary');
                                const voiceEntry = await VoiceLibrary.findById(agent.configuration.voiceLibraryId);
                                if (voiceEntry && voiceEntry.voiceProvider === 'ElevenLabs' && voiceEntry.voiceId) {
                                    objectionVoiceConfig.voice = voiceEntry.voiceId;
                                    objectionVoiceConfig.language = voiceEntry.languageTag;
                                } else if (voiceEntry && voiceEntry.voiceProvider === 'Twilio' && voiceEntry.voiceId) {
                                    objectionVoiceConfig.voice = voiceEntry.voiceId;
                                    objectionVoiceConfig.language = voiceEntry.languageTag;
                                } else if (voiceEntry) {
                                    // Use Twilio built-in voices
                                    const { getVoiceConfig } = require('../../services/voiceLanguageService');
                                    const twilioVoiceConfig = getVoiceConfig(agent, debtor);
                                    objectionVoiceConfig.voice = twilioVoiceConfig.voice;
                                    objectionVoiceConfig.language = twilioVoiceConfig.language;
                                }
                            } catch (error) {
                                // Use default voice
                            }
                        }
                        
                        const twiml = new twilio.twiml.VoiceResponse();
                        twiml.say({ voice: objectionVoiceConfig.voice, language: objectionVoiceConfig.language }, finalMessage);
                        twiml.gather({
                            input: 'speech',
                            action: `${apiUrl}/twilio/voice/interaction?debtorId=${debtor._id}&agentId=${agent._id}&brandingProfileId=${brand._id}`,
                            timeout: 4,
                            speechTimeout: 'auto',
                            language: objectionVoiceConfig.language
                        });
                        
                        const call = await client.calls.create({
                            twiml: twiml.toString(),
                            to: toNumber,
                            from: fromNumber
                        });
                        
                        console.log(`[Handle Objection] ✅ AI-guided call initiated: ${call.sid}`);
                        
                        debtor.interactionHistory.push({
                            type: 'Call',
                            direction: 'Outbound',
                            status: 'Completed',
                            content: `AI Objection Handling: ${finalMessage}`,
                            metadata: {
                                callSid: call.sid,
                                objectionType,
                                aiStrategy: actionPlan,
                                agentName: agent.name
                            }
                        });
                        
                    } catch (error) {
                        console.log(`[Handle Objection] Call failed, trying SMS`);
                        // Fallback to SMS
                        aiResponse.action = 'sms';
                    }
                }
                
                if (aiResponse.action === 'sms') {
                    // Send AI-guided SMS
                    try {
                        const client = twilio(brand.twilioSid, brand.twilioAuthToken);
                        const finalMessage = replacePlaceholders(responseMessage, debtor, brand);
                        
                        const message = await client.messages.create({
                            body: finalMessage,
                            from: fromNumber,
                            to: toNumber
                        });
                        
                        console.log(`[Handle Objection] ✅ AI-guided SMS sent: ${message.sid}`);
                        
                        debtor.interactionHistory.push({
                            type: 'SMS',
                            direction: 'Outbound',
                            status: 'Sent',
                            content: finalMessage,
                            metadata: {
                                sid: message.sid,
                                objectionType,
                                aiStrategy: actionPlan,
                                agentName: agent.name
                            }
                        });
                        
                    } catch (error) {
                        console.error(`[Handle Objection] SMS failed:`, error.message);
                    }
                }
            }
            
        } catch (error) {
            console.error(`[Handle Objection] AI processing failed:`, error.message);
            // Fallback to simple logging
            actionPlan = 'Standard objection handling - AI unavailable';
        }
    }
    
    // Log the objection handling attempt
    debtor.interactionHistory.push({
        type: 'System',
        direction: 'Outbound',
        status: 'Processed',
        content: `Objection Handling: ${objectionType} - ${actionPlan}`,
        metadata: {
            nodeId: node.id,
            objectionType,
            strategy: actionPlan,
            agentName: agent.name
        }
    });
    
    // Smart routing based on objection type
    const edges = playbook.edges.filter(e => e.source === node.id);
    let nextNodeId = null;
    
    for (const edge of edges) {
        if (objectionType === 'hardship' && edge.sourceHandle === 'hardship') {
            nextNodeId = edge.target;
            break;
        } else if (objectionType === 'dispute' && edge.sourceHandle === 'dispute') {
            nextNodeId = edge.target;
            break;
        } else if (objectionType === 'refusal' && edge.sourceHandle === 'refusal') {
            nextNodeId = edge.target;
            break;
        } else if (objectionType === 'emotional' && edge.sourceHandle === 'emotional') {
            nextNodeId = edge.target;
            break;
        } else if (edge.sourceHandle === 'default' || !edge.sourceHandle) {
            nextNodeId = edge.target;
        }
    }
    
    if (!nextNodeId) {
        nextNodeId = findNextNodeId(node, playbook.edges, objectionType);
    }
    
    console.log(`[Handle Objection] ✅ Objection handling completed, routing to: ${nextNodeId}`);
    
    return { nextNodeId, delayMs: 0 };
};

const handleScheduleNode = async (node, debtor, context) => {
    const { playbook } = context;
    const settings = node.data.settings || {};
    const scheduleTime = settings.scheduleTime || 'in 5 seconds';
    const action = settings.action || 'call';
    
    console.log(`[Schedule Node] Processing schedule for ${debtor.fullname}`);
    console.log(`[Schedule Node] 📅 Schedule Time: ${scheduleTime}`);
    console.log(`[Schedule Node] 🎯 Action: ${action}`);
    
    // Parse schedule time
    let delayMs = 0;
    const timeMatch = scheduleTime.match(/(\d+)\s*(seconds?|minutes?|hours?|days?)/i);
    
    if (timeMatch) {
        const duration = parseInt(timeMatch[1], 10);
        const unit = timeMatch[2].toLowerCase();
        
        if (unit.startsWith('second')) delayMs = duration * 1000;
        else if (unit.startsWith('minute')) delayMs = duration * 60 * 1000;
        else if (unit.startsWith('hour')) delayMs = duration * 60 * 60 * 1000;
        else if (unit.startsWith('day')) delayMs = duration * 24 * 60 * 60 * 1000;
        
        console.log(`[Schedule Node] ⏰ Parsed delay: ${duration} ${unit} = ${delayMs}ms`);
    } else {
        console.warn(`[Schedule Node] ⚠️ Could not parse schedule time: ${scheduleTime}`);
        delayMs = 5000; // Default 5 seconds
    }
    
    // Calculate execution time
    const executionTime = new Date(Date.now() + delayMs);
    console.log(`[Schedule Node] 📅 Will execute ${action} at: ${executionTime.toISOString()}`);
    
    // Execute the scheduled action after delay
    setTimeout(async () => {
        console.log(`[Schedule Node] ⚡ EXECUTING SCHEDULED ACTION: ${action}`);
        
        try {
            if (action === 'sent sms' || action === 'sms') {
                console.log(`[Schedule Node] 📱 Executing SMS...`);
                const smsResult = await handleSmsNode(node, debtor, context);
                console.log(`[Schedule Node] 📱 SMS Result:`, smsResult);
            } else if (action === 'make call' || action === 'call') {
                console.log(`[Schedule Node] 📞 Executing Call...`);
                const callResult = await handleCallNode(node, debtor, context);
                console.log(`[Schedule Node] 📞 Call Result:`, callResult);
            }
            
            console.log(`[Schedule Node] ✅ Scheduled ${action} executed successfully!`);
        } catch (error) {
            console.error(`[Schedule Node] ❌ Error executing scheduled ${action}:`, error);
            
            // Log the error in debtor history
            debtor.interactionHistory.push({ 
                type: 'System', 
                direction: 'Outbound', 
                status: 'Failed', 
                content: `Scheduled ${action} failed: ${error.message}`, 
                metadata: { 
                    scheduledAction: action,
                    error: error.message,
                    nodeId: node.id 
                } 
            });
        }
    }, delayMs);
    
    console.log(`[Schedule Node] ✅ SCHEDULED SUCCESSFULLY!`);
    console.log(`[Schedule Node] 📅 Action: ${action}`);
    console.log(`[Schedule Node] 🕰️ Execution Time: ${executionTime.toLocaleString()}`);
    console.log(`[Schedule Node] ⏱️ Delay: ${(delayMs/1000).toFixed(1)} seconds`);
    
    // Log the scheduling
    debtor.interactionHistory.push({ 
        type: 'System', 
        direction: 'Outbound', 
        status: 'Scheduled', 
        content: `Scheduled ${action} in ${scheduleTime}`, 
        metadata: { 
            scheduledAction: action,
            scheduledTime: executionTime.toISOString(),
            delayMs: delayMs,
            nodeId: node.id 
        } 
    });
    
    return { nextNodeId: findNextNodeId(node, playbook.edges), delayMs: delayMs };
};

const handleWaitNode = async (node, debtor, context) => {
    const duration = parseInt(node.data.settings.duration || '1', 10);
    const unit = node.data.settings.unit || 'days';
    
    let delayMs = 0;
    if (unit === 'minutes') delayMs = duration * 60 * 1000;
    else if (unit === 'hours') delayMs = duration * 60 * 60 * 1000;
    else if (unit === 'days') delayMs = duration * 24 * 60 * 60 * 1000;
    else if (unit === 'seconds') delayMs = duration * 1000;

    return { nextNodeId: findNextNodeId(node, context.playbook.edges), delayMs: delayMs };
};

const handleDecisionNode = async (node, debtor, context) => {
    const condition = node.data.settings.condition || '';
    let result = false;
    let evaluationDetails = '';
    
    console.log(`[Decision Node] Processing decision for ${debtor.fullname}`);
    console.log(`[Decision Node] Condition: ${condition}`);
    
    try {
        if (condition.includes('balance')) {
            // Balance-based conditions: "balance > 1000", "balance < 500"
            const val = parseFloat(condition.match(/\d+/)[0]);
            if (condition.includes('>')) {
                result = debtor.currentbalance > val;
                evaluationDetails = `Balance $${debtor.currentbalance} > $${val} = ${result}`;
            } else if (condition.includes('<')) {
                result = debtor.currentbalance < val;
                evaluationDetails = `Balance $${debtor.currentbalance} < $${val} = ${result}`;
            } else if (condition.includes('>=')) {
                result = debtor.currentbalance >= val;
                evaluationDetails = `Balance $${debtor.currentbalance} >= $${val} = ${result}`;
            } else if (condition.includes('<=')) {
                result = debtor.currentbalance <= val;
                evaluationDetails = `Balance $${debtor.currentbalance} <= $${val} = ${result}`;
            } else if (condition.includes('==') || condition.includes('=')) {
                result = debtor.currentbalance === val;
                evaluationDetails = `Balance $${debtor.currentbalance} == $${val} = ${result}`;
            }
        } else if (condition.includes('replied') || condition.includes('response')) {
            // Check recent interactions for replies
            const recentSms = debtor.interactionHistory.filter(i => 
                i.type === 'SMS' && i.direction === 'Inbound' && 
                new Date(i.timestamp || Date.now()) > new Date(Date.now() - 24*60*60*1000) // Last 24 hours
            );
            result = recentSms.length > 0;
            evaluationDetails = `Recent SMS replies: ${recentSms.length} = ${result}`;
        } else if (condition.includes('contacted')) {
            // Check if debtor was contacted recently
            const recentContact = debtor.interactionHistory.filter(i => 
                (i.type === 'Call' || i.type === 'SMS') && i.direction === 'Outbound' &&
                new Date(i.timestamp || Date.now()) > new Date(Date.now() - 24*60*60*1000) // Last 24 hours
            );
            result = recentContact.length > 0;
            evaluationDetails = `Recent contacts: ${recentContact.length} = ${result}`;
        } else if (condition.includes('state')) {
            // State-based conditions: "state == GJ", "state != CA"
            const stateMatch = condition.match(/state\s*[!=]=\s*["']?([A-Z]{2})["']?/i);
            if (stateMatch) {
                const targetState = stateMatch[1].toUpperCase();
                if (condition.includes('!=')) {
                    result = debtor.state !== targetState;
                    evaluationDetails = `State ${debtor.state} != ${targetState} = ${result}`;
                } else {
                    result = debtor.state === targetState;
                    evaluationDetails = `State ${debtor.state} == ${targetState} = ${result}`;
                }
            }
        } else if (condition.includes('payment')) {
            // Check for recent payments
            const paymentHistory = debtor.interactionHistory.filter(i => 
                i.content && i.content.toLowerCase().includes('payment')
            );
            result = paymentHistory.length > 0;
            evaluationDetails = `Payment history entries: ${paymentHistory.length} = ${result}`;
        } else if (condition.includes('random')) {
            // Random decision for A/B testing
            result = Math.random() > 0.5;
            evaluationDetails = `Random decision = ${result}`;
        } else {
            // Default: try to evaluate as simple boolean expression
            if (condition.toLowerCase() === 'true') {
                result = true;
                evaluationDetails = 'Hardcoded true';
            } else if (condition.toLowerCase() === 'false') {
                result = false;
                evaluationDetails = 'Hardcoded false';
            } else {
                // Fallback to random for unknown conditions
                result = Math.random() > 0.5;
                evaluationDetails = `Unknown condition, random result = ${result}`;
            }
        }
    } catch (e) {
        console.warn(`[Decision Node] Condition evaluation failed: ${e.message}`);
        result = false;
        evaluationDetails = `Evaluation error: ${e.message}`;
    }
    
    console.log(`[Decision Node] Evaluation: ${evaluationDetails}`);
    console.log(`[Decision Node] Result: ${result} (will take '${result ? 'yes' : 'no'}' path)`);
    
    // Log the decision
    debtor.interactionHistory.push({
        type: 'System',
        direction: 'Outbound',
        status: 'Processed',
        content: `Decision: ${condition} → ${result}`,
        metadata: {
            nodeId: node.id,
            condition: condition,
            result: result,
            evaluationDetails: evaluationDetails
        }
    });

    return { nextNodeId: findNextNodeId(node, context.playbook.edges, result), delayMs: 0 };
};

const handleEmailNode = async (node, debtor, context) => {
    const { brand, agent, playbook } = context;
    
    console.log(`[Email Node] Processing email for ${debtor.fullname}`);
    console.log(`[Email Node] Email address: ${debtor.email}`);
    
    if (!debtor.email) {
        console.error(`[Email Node] No email address for ${debtor.fullname}`);
        debtor.interactionHistory.push({ type: 'Email', direction: 'Outbound', status: 'Failed', content: 'No email address' });
        return { nextNodeId: findNextNodeId(node, playbook.edges), delayMs: 0 };
    }
    
    // Get email settings from node
    const settings = node.data.settings || {};
    const subject = replacePlaceholders(settings.subject || 'Payment Reminder', debtor, brand);
    const body = replacePlaceholders(settings.body || 'Dear {debtor.fullname}, Please contact us regarding your account.', debtor, brand);
    
    console.log(`[Email Node] 📧 EMAIL SENDING TO: ${debtor.email}`);
    console.log(`[Email Node] 📧 SUBJECT: ${subject}`);
    console.log(`[Email Node] 📧 BODY: ${body}`);
    console.log(`[Email Node] 📧 CAMPAIGN GOAL: ${settings.campaignGoal || 'General'}`);
    console.log(`[Email Node] 📧 PRIORITY: ${settings.priority || 'normal'}`);
    
    let emailResult;
    let status = 'Failed';
    
    try {
        const emailService = require('./emailService');
        
        emailResult = await emailService.sendEmail({
            to: debtor.email,
            from: `"${brand.companyName || 'Collections Department'}" <${process.env.EMAIL_USER || 'collections@yourbrand.com'}>`,
            subject: subject,
            text: body,
            html: `<div style="font-family: Arial, sans-serif; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #ddd; border-radius: 8px;">
                     <div style="background-color: #f8f9fa; padding: 15px; border-radius: 5px; margin-bottom: 20px;">
                         <h2 style="color: #dc3545; margin: 0;">${subject}</h2>
                     </div>
                     <div style="line-height: 1.8; color: #333;">
                         ${body.replace(/\n/g, '<br>')}
                     </div>
                     <hr style="margin: 30px 0; border: none; border-top: 1px solid #eee;">
                     <div style="font-size: 12px; color: #666; text-align: center;">
                         <p>This is an automated message from ${brand.companyName || 'Collections Department'}</p>
                         <p>Please do not reply to this email. Contact us at the phone number provided above.</p>
                     </div>
                   </div>`,
            accountId: debtor.accountnumber
        });
        
        status = 'Sent';
        
        console.log(`[Email Node] ✅ ESP EMAIL QUEUED SUCCESSFULLY!`);
        console.log(`[Email Node] 📧 Message ID: ${emailResult.messageId}`);
        
    } catch (error) {
        console.error(`[Email Node] ❌ EMAIL SENDING FAILED:`);
        console.error(`[Email Node] Error: ${error.message}`);
        console.error(`[Email Node] Stack: ${error.stack}`);
        emailResult = { success: false, messageId: `failed_${Date.now()}`, error: error.message };
        status = 'Failed';
    }
    
    // Deliver event to client CRM bridge if configured
    if (status === 'Sent' && debtor.tenant) {
        postOutcomeTocrm(debtor.tenant, Outcomes.contactStatusChanged(debtor, 'EMAIL_SENT', { messageId: emailResult.messageId }))
            .catch(() => {});
    }
    
    debtor.interactionHistory.push({ 
        type: 'Email', 
        direction: 'Outbound', 
        status: status, 
        content: `Subject: ${subject}\nBody: ${body}`, 
        metadata: { 
            messageId: emailResult.messageId,
            campaignGoal: settings.campaignGoal,
            agentName: agent.name,
            emailProvider: 'Gmail SMTP'
        } 
    });
    
    return { nextNodeId: findNextNodeId(node, playbook.edges), delayMs: 0 };
};

const handleTagCrmNode = async (node, debtor, context) => {
    const { agent } = context;
    const { crmField, crmValue } = node.data.settings || {};
    
    if (!crmField || !crmValue) {
        console.log(`[Tag CRM] Missing field or value - Field: ${crmField}, Value: ${crmValue}`);
        debtor.interactionHistory.push({ 
            type: 'System', 
            direction: 'Outbound', 
            status: 'Failed', 
            content: 'CRM Update failed: Missing field or value',
            metadata: { nodeId: node.id, agentName: agent.name }
        });
        return { nextNodeId: findNextNodeId(node, context.playbook.edges), delayMs: 0 };
    }
    
    console.log(`[Tag CRM] Updating ${debtor.fullname} - Field: ${crmField}, Value: ${crmValue}`);
    
    const oldValue = debtor[crmField];
    
    try {
        // Update the debtor field
        debtor[crmField] = crmValue;
        
        // Save to database
        await debtor.save();
        
        console.log(`[Tag CRM] ✅ Successfully updated ${crmField} from '${oldValue}' to '${crmValue}'`);
        
        // Log the CRM update in interaction history
        debtor.interactionHistory.push({ 
            type: 'System', 
            direction: 'Outbound', 
            status: 'Completed', 
            content: `CRM Updated: ${crmField} changed from '${oldValue}' to '${crmValue}'`,
            metadata: { 
                nodeId: node.id, 
                crmField: crmField,
                oldValue: oldValue,
                newValue: crmValue,
                agentName: agent.name
            }
        });
        
    } catch (error) {
        console.error(`[Tag CRM] ❌ Database update failed:`, error.message);
        
        debtor.interactionHistory.push({ 
            type: 'System', 
            direction: 'Outbound', 
            status: 'Failed', 
            content: `CRM Update failed: ${error.message}`,
            metadata: { 
                nodeId: node.id, 
                crmField: crmField,
                attemptedValue: crmValue,
                error: error.message,
                agentName: agent.name
            }
        });
    }
    
    return { nextNodeId: findNextNodeId(node, context.playbook.edges), delayMs: 0 };
};

const handleMiniMirandaNode = async (node, debtor, context) => {
    const { brand } = context;
    // [Hydrogen 4] Original default: 'This is an attempt to collect a debt. Any information obtained will be used for that purpose. This communication is from a debt collector.'
    const message = replacePlaceholders(
        node.data.settings.message || 
        'This call or message may be recorded for quality assurance and compliance purposes. Reply STOP to opt out.',
        debtor, 
        brand
    );
    
    console.log(`[Disclosure Node] Processing disclosure for ${debtor.fullname}`);
    console.log(`[Disclosure Node] 📋 Disclosure Message: ${message}`);
    
    // Log the disclosure delivery
    debtor.interactionHistory.push({ 
        type: 'System', 
        direction: 'Outbound', 
        status: 'Delivered', 
        content: message,
        metadata: { nodeId: node.id, type: 'mini-miranda' }
    });
    
    console.log(`[Disclosure Node] ✅ Compliance disclosure delivered successfully`);
    
    return { nextNodeId: findNextNodeId(node, context.playbook.edges), delayMs: 0 };
};

const handleVoicemailDropNode = async (node, debtor, context) => {
    const { fromNumbers, brand, agent, playbook } = context;
    
    const fromNumber = fromNumbers[Math.floor(Math.random() * fromNumbers.length)]?.number;
    const toNumber = debtor.phone1;
    
    if (!fromNumber || !toNumber) {
        debtor.interactionHistory.push({ type: 'Call', direction: 'Outbound', status: 'Failed', content: 'Missing phone number' });
        return { nextNodeId: findNextNodeId(node, playbook.edges), delayMs: 0 };
    }
    
    const voicemailMessage = replacePlaceholders(
        node.data.settings.message || 'Please return our call at your earliest convenience.',
        debtor,
        brand
    );
    
    let voiceLanguage = 'en-US';
    let voiceLibraryData = null;
    
    try {
        if (agent.configuration?.voiceLibraryId) {
            const VoiceLibrary = require('../models/VoiceLibrary');
            const voiceLibrary = await VoiceLibrary.findById(agent.configuration.voiceLibraryId);
            
            if (voiceLibrary) {
                voiceLibraryData = {
                    voiceId: voiceLibrary.voiceId,
                    voiceProvider: voiceLibrary.voiceProvider
                };
                
                if (voiceLibrary.languageTag) {
                    voiceLanguage = voiceLibrary.languageTag;
                }
            }
        }
    } catch (err) {
        // Silent fallback
    }
    
    const twiml = new twilio.twiml.VoiceResponse();
    
    let voiceSettings = { language: voiceLanguage };
    if (voiceLibraryData && voiceLibraryData.voiceProvider === 'ElevenLabs' && voiceLibraryData.voiceId) {
        voiceSettings.voice = voiceLibraryData.voiceId;
    } else if (voiceLibraryData && voiceLibraryData.voiceProvider === 'Twilio' && voiceLibraryData.voiceId) {
        voiceSettings.voice = voiceLibraryData.voiceId;
    } else {
        // Use Twilio built-in voices
        // [Hydrogen 4] Original: require('./voiceLanguageService')
        const { getVoiceConfig } = require('../../services/voiceLanguageService');
        const twilioVoiceConfig = getVoiceConfig(agent, debtor);
        voiceSettings.voice = twilioVoiceConfig.voice;
    }
    
    twiml.say(voiceSettings, voicemailMessage);
    twiml.hangup();
    
    let status = 'Failed';
    let callSid = null;
    
    try {
        if (!brand.twilioSid || !brand.twilioAuthToken) {
            throw new Error('Twilio credentials missing in brand profile');
        }
        
        const client = twilio(brand.twilioSid, brand.twilioAuthToken);
        
        const call = await client.calls.create({
            twiml: twiml.toString(),
            to: toNumber,
            from: fromNumber
        });
        
        callSid = call.sid;
        status = 'Completed';
        
    } catch (err) {
        // Silent error handling
    }
    
    debtor.interactionHistory.push({ 
        type: 'Call', 
        direction: 'Outbound', 
        status, 
        content: `Voicemail Drop: ${voicemailMessage}`, 
        metadata: { 
            callSid, 
            agentName: agent.name, 
            type: 'voicemail-drop', 
            voiceLanguage
        }
    });
    
    return { nextNodeId: findNextNodeId(node, playbook.edges), delayMs: 0 };
};

const handleMissedPaymentNode = async (node, debtor, context) => {
    const { agent, playbook } = context;
    
    console.log(`[Missed Payment] Trigger activated for ${debtor.fullname}`);
    console.log(`[Missed Payment] Current balance: $${debtor.currentbalance}`);
    
    // Log the missed payment trigger
    debtor.interactionHistory.push({
        type: 'System',
        direction: 'Outbound',
        status: 'Triggered',
        content: `Missed payment trigger activated - Balance: $${debtor.currentbalance}`,
        metadata: {
            nodeId: node.id,
            triggerType: 'missed_payment',
            balance: debtor.currentbalance,
            agentName: agent.name,
            campaignName: playbook.name
        }
    });
    
    console.log(`[Missed Payment] ✅ Campaign triggered for ${debtor.fullname}`);
    
    return { nextNodeId: findNextNodeId(node, context.playbook.edges), delayMs: 0 };
};

const handleEndNode = async (node, debtor, context) => {
    const { agent, playbook } = context;
    
    console.log(`[End Node] Campaign completed for ${debtor.fullname}`);
    
    debtor.interactionHistory.push({
        type: 'System',
        direction: 'Outbound',
        status: 'Completed',
        content: 'Campaign completed successfully',
        metadata: {
            nodeId: node.id,
            campaignName: playbook.name || 'Unknown Campaign',
            agentName: agent.name
        }
    });
    
    return { nextNodeId: null, delayMs: 0 };
};

const handleWebhookNode = async (node, debtor, context) => {
    const { brand, agent, playbook } = context;
    const settings = node.data.settings || {};
    const webhookUrl = settings.url;
    
    console.log(`[Webhook Node] Processing webhook for ${debtor.fullname}`);
    
    if (!webhookUrl) {
        debtor.interactionHistory.push({
            type: 'Webhook',
            direction: 'Outbound',
            status: 'Failed',
            content: 'Webhook failed: No URL configured'
        });
        return { nextNodeId: findNextNodeId(node, playbook.edges), delayMs: 0 };
    }
    
    const payload = {
        event: 'playbook_webhook',
        timestamp: new Date().toISOString(),
        debtor: {
            id: debtor._id,
            fullname: debtor.fullname,
            phone: debtor.phone1,
            currentbalance: debtor.currentbalance,
            state: debtor.state
        },
        agent: { name: agent.name },
        brand: { companyName: brand.companyName }
    };
    
    let status = 'Failed';
    
    try {
        const fetch = require('node-fetch');
        const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            timeout: 10000
        });
        
        if (response.ok) {
            status = 'Success';
            console.log(`[Webhook Node] ✅ Webhook successful`);
        }
        
    } catch (error) {
        console.error(`[Webhook Node] ❌ Webhook error:`, error.message);
    }
    
    debtor.interactionHistory.push({
        type: 'Webhook',
        direction: 'Outbound',
        status: status,
        content: `Webhook ${status}: ${webhookUrl}`
    });
    
    return { nextNodeId: findNextNodeId(node, playbook.edges), delayMs: 0 };
};

exports.executeNode = async (node, debtor, context) => {
    switch (node.type) {
        case 'start-call':
        case 'call':
        case 'follow-up-call':
            return handleCallNode(node, debtor, context);
        case 'start-text':
        case 'sms':
        case 'follow-up-sms':
            return handleSmsNode(node, debtor, context);
        case 'email':
            return handleEmailNode(node, debtor, context);
        case 'schedule':
            return handleScheduleNode(node, debtor, context);
        case 'mini-miranda':
            return handleMiniMirandaNode(node, debtor, context);
        case 'voicemail-drop':
            return handleVoicemailDropNode(node, debtor, context);
        case 'payment-negotiation':
            return handlePaymentNegotiationNode(node, debtor, context);
        case 'handle-objection':
            return handleObjectionNode(node, debtor, context);
        case 'delay':
        case 'wait':
            return handleWaitNode(node, debtor, context);
        case 'decision':
            return handleDecisionNode(node, debtor, context);
        case 'tag-crm':
            return handleTagCrmNode(node, debtor, context);
        case 'webhook':
            return handleWebhookNode(node, debtor, context);
        case 'missed-payment':
            return handleMissedPaymentNode(node, debtor, context);
        case 'end':
            return handleEndNode(node, debtor, context);
        default:
            return { nextNodeId: findNextNodeId(node, context.playbook.edges), delayMs: 0 };
    }
};