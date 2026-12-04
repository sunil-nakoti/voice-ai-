
const twilio = require('twilio');
const { GoogleGenAI, Type } = require('@google/genai');
const { DEFAULT_GEMINI_MODEL, getGeminiClientAndModel } = require('../backend/utils/geminiModel'); // [Hydrogen 4] UI-configured Gemini model & key resolver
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

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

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
                t.purpose.toLowerCase().includes(nodeSettings.label.toLowerCase()) || 
                t.category.toLowerCase().includes('initial')
            );
            if (matchedTemplate) {
                templateGuidance = `Use this high-performing template as a base: "${matchedTemplate.message}". Adapt it to the debtor context.`;
            }
        }

        prompt = `
            You are an AI Agent. Write an SMS.
            Goal: "${nodeSettings.label}"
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
        return replacePlaceholders(nodeSettings.message || "Please contact us.", debtor, brand);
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
    const outgoingEdges = edges.filter(e => e.source === currentNode.id);
    if (outgoingEdges.length === 0) return null;
    
    let targetHandle = 'default';
    if (evaluationResult === true) targetHandle = 'yes';
    else if (evaluationResult === false) targetHandle = 'no';
    else if (typeof evaluationResult === 'string') targetHandle = evaluationResult;

    const edge = outgoingEdges.find(e => e.sourceHandle === targetHandle);
    return edge ? edge.target : outgoingEdges[0].target;
};

// --- Conversational Logic Core ---

exports.processCallInteraction = async (callSid, speechResult, debtorId, agentId, brandingProfileId) => {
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

    // 2. Runtime Compliance Check
    const compliance = checkCompliance(debtor, allRules);
    if (!compliance.allowed) {
        console.log(`[Interaction] Call ending due to compliance restrictions (Time/Freq).`);
        const response = new twilio.twiml.VoiceResponse();
        response.say("I apologize, but I realize I am calling outside of the allowed hours for your area. I will call back at a better time. Goodbye.");
        response.hangup();
        return response.toString();
    }

    const negotiationModel = agent.configuration?.negotiationModelId 
        ? allNegotiationModels.find(m => m._id.toString() === agent.configuration.negotiationModelId.toString())
        : allNegotiationModels[0];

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

    // [Hydrogen 4] Original: You are ${agent.name}, an AI debt collector for ${brand.companyName}.
    const prompt = `
        You are ${agent.name}, an AI voice representative for ${brand.companyName}.
        Persona: ${agent.configuration.basePersona} (${agent.configuration.systemPrompt}).
        Contact: ${debtor.fullname}, Reference Value: $${debtor.currentbalance || 0}, Organization: ${debtor.creditorName || brand.companyName}.
        
        Strategic Context (Negotiation Model):
        ${negotiationContext}
        
        Known Objections Library (Reference only):
        ${allObjections.map(o => `- ${o.name} (Strategy: ${o.responseStrategy})`).join('\n')}
        
        Conversation History:
        ${conversationHistory}

        Current Interaction:
        - The user said: "${speechResult}"

        Instructions:
        1. Analyze the user's input. Identify Intent: (Objection, Offer, Question, Hardship, Stall).
        2. IF Objection: Use the "Known Objections Library" strategy. If it matches a 'Hardship', check 'Hardship Protocol' in the Strategic Context.
        3. IF Payment Offer: Compare against Balance and Settlement Tiers.
           - If offer >= lowest settlement tier, ACCEPT.
           - If offer < lowest tier, COUNTER based on 'Pacing Strategy'.
           - Use 'Allowed Tactics' like 'expiring_offer' if applicable to close the deal.
        4. IF Question: Answer based on Debtor details.
        5. Keep responses short (under 2 sentences), professional, and aligned with your Persona.
        6. Determine next action: 'continue' (listen), 'hangup' (done), 'transfer' (human needed).

        Return a JSON object:
        {
            "response_text": "Your spoken response here.",
            "action": "continue" | "hangup" | "transfer"
        }
    `;

    try {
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
                        action: { type: Type.STRING, enum: ['continue', 'hangup', 'transfer'] }
                    },
                    required: ["response_text", "action"]
                }
            }
        });

        const aiOutput = JSON.parse(result.text.trim());
        const responseText = aiOutput.response_text;
        const nextAction = aiOutput.action;

        // 5. Update Call Report (Store Conversation)
        if (callReport) {
             // Add User Turn
             callReport.transcript.push({
                 speaker: 'Debtor',
                 text: speechResult,
                 timestamp: (Date.now() - new Date(callReport.timestamp).getTime()) / 1000
             });
             // Add AI Turn
             callReport.transcript.push({
                 speaker: 'AI',
                 text: responseText,
                 timestamp: (Date.now() - new Date(callReport.timestamp).getTime()) / 1000
             });
             await callReport.save();
        }

        // 6. Get Voice Configuration (same as in handleCallNode)
        let voiceConfig = { voice: 'alice', language: 'en-US' };
        
        if (agent.configuration.voiceLibraryId) {
            try {
                const VoiceLibrary = require('../models/VoiceLibrary');
                const voiceEntry = await VoiceLibrary.findById(agent.configuration.voiceLibraryId);
                if (voiceEntry) {
                    console.log(`[Voice Interaction] Agent ${agent.name} using voice:`, {
                        voiceName: voiceEntry.voiceName,
                        languageTag: voiceEntry.languageTag,
                        voiceId: voiceEntry.voiceId
                    });
                    
                    if (voiceEntry.voiceProvider === 'Google TTS' && voiceEntry.voiceId) {
                        voiceConfig.voice = voiceEntry.voiceId;
                        voiceConfig.language = voiceEntry.languageTag;
                    } else {
                        voiceConfig.language = voiceEntry.languageTag;
                    }
                }
            } catch (error) {
                console.error(`[Voice Interaction] Error fetching voice:`, error);
            }
        }
        
        console.log(`[Voice Interaction] ===== LANGUAGE CONFIGURATION =====`);
        console.log(`[Voice Interaction] Agent: ${agent.name}`);
        console.log(`[Voice Interaction] Debtor: ${debtor.fullname}`);
        console.log(`[Voice Interaction] Selected Language: ${voiceConfig.language}`);
        console.log(`[Voice Interaction] Selected Voice: ${voiceConfig.voice}`);
        console.log(`[Voice Interaction] AI Response: ${responseText}`);
        console.log(`[Voice Interaction] TwiML will use: voice="${voiceConfig.voice}" language="${voiceConfig.language}"`);
        console.log(`[Voice Interaction] ===============================`);
        
        // 7. Generate TwiML with proper voice settings
        const twiml = new twilio.twiml.VoiceResponse();
        
        console.log(`[TwiML Generation] Creating Say element with:`);
        console.log(`[TwiML Generation] - voice: ${voiceConfig.voice}`);
        console.log(`[TwiML Generation] - language: ${voiceConfig.language}`);
        console.log(`[TwiML Generation] - text: ${responseText}`);
        
        twiml.say({ voice: voiceConfig.voice, language: voiceConfig.language }, responseText);

        // [Hydrogen 4] Original: const apiUrl = process.env.API_URL || 'http://157.245.237.73:5002/api';
        const apiUrl = process.env.API_URL || (process.env.PUBLIC_APP_URL ? `${process.env.PUBLIC_APP_URL}/api` : 'https://voiceagent.nksny.com/api');

        if (nextAction === 'continue') {
            console.log(`[TwiML Generation] Creating Gather element with:`);
            console.log(`[TwiML Generation] - speech recognition language: ${voiceConfig.language}`);
            console.log(`[TwiML Generation] - timeout: 3 seconds`);
            
            const gather = twiml.gather({
                input: 'speech',
                action: `${apiUrl}/twilio/voice/interaction?debtorId=${debtorId}&agentId=${agentId}&brandingProfileId=${brandingProfileId}`,
                timeout: 3,
                speechTimeout: 'auto',
                language: voiceConfig.language
            });
        } else if (nextAction === 'transfer') {
            twiml.say("Transferring you to a specialist.");
            // In real app, dial a real number here. For now, hangup.
            twiml.hangup();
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
    const { fromNumbers, brand, agent, playbook, rules } = context;
    
    // 1. Compliance Check (Pre-dial)
    const compliance = checkCompliance(debtor, rules);
    if (!compliance.allowed) {
        console.log(`[Executor] Call blocked by compliance: ${compliance.reason}`);
        return { nextNodeId: node.id, delayMs: compliance.delayMs };
    }

    // 2. Select Phone Number
    const fromNumber = fromNumbers[Math.floor(Math.random() * fromNumbers.length)]?.number;
    const toNumber = debtor.phone1; 

    if (!fromNumber || !toNumber) {
        debtor.interactionHistory.push({ type: 'Call', direction: 'Outbound', status: 'Failed', content: 'Missing phone number' });
        return { nextNodeId: findNextNodeId(node, playbook.edges), delayMs: 0 };
    }

    // 3. Generate Initial Message
    const openingScript = replacePlaceholders(node.data.settings.openingMessage || "Hello, this is a call from your creditor.", debtor, brand);
    
    // 4. Construct Webhook URLs (ABSOLUTE URLs required for Twilio)
    // [Hydrogen 4] Original: const apiUrl = process.env.API_URL || 'http://157.245.237.73:5002/api';
    const apiUrl = process.env.API_URL || (process.env.PUBLIC_APP_URL ? `${process.env.PUBLIC_APP_URL}/api` : 'https://voiceagent.nksny.com/api');
    const callbackUrl = `${apiUrl}/twilio/voice/interaction?debtorId=${debtor._id}&agentId=${agent._id}&brandingProfileId=${brand._id}`;
    const statusCallbackUrl = `${apiUrl}/twilio/call-status?debtorName=${encodeURIComponent(debtor.fullname)}&agentName=${encodeURIComponent(agent.name)}&debtorId=${debtor._id}`;
    const recordingCallbackUrl = `${apiUrl}/twilio/recording-status`;

    // 5. Get Voice Configuration from Agent
    let voiceConfig = { voice: 'alice', language: 'en-US' };
    
    if (agent.configuration.voiceLibraryId) {
        try {
            const VoiceLibrary = require('../models/VoiceLibrary');
            const voiceEntry = await VoiceLibrary.findById(agent.configuration.voiceLibraryId);
            if (voiceEntry) {
                console.log(`[Voice Config] Agent ${agent.name} using voice:`, {
                    voiceName: voiceEntry.voiceName,
                    languageTag: voiceEntry.languageTag,
                    voiceId: voiceEntry.voiceId,
                    voiceProvider: voiceEntry.voiceProvider
                });
                
                if (voiceEntry.voiceProvider === 'Google TTS' && voiceEntry.voiceId) {
                    voiceConfig.voice = voiceEntry.voiceId;
                    voiceConfig.language = voiceEntry.languageTag;
                } else {
                    voiceConfig.language = voiceEntry.languageTag;
                }
            }
        } catch (error) {
            console.error(`[Voice Config] Error fetching voice library:`, error);
        }
    }
    
    console.log(`[Voice Config] ===== CALL INITIATION LANGUAGE SETUP =====`);
    console.log(`[Voice Config] Agent: ${agent.name}`);
    console.log(`[Voice Config] Debtor: ${debtor.fullname}`);
    console.log(`[Voice Config] Selected Language: ${voiceConfig.language}`);
    console.log(`[Voice Config] Selected Voice: ${voiceConfig.voice}`);
    console.log(`[Voice Config] Opening Script: ${openingScript}`);
    console.log(`[Voice Config] TwiML will use: voice="${voiceConfig.voice}" language="${voiceConfig.language}"`);
    console.log(`[Voice Config] =======================================`);
    
    // 6. Build Initial TwiML with proper voice settings
    const twiml = new twilio.twiml.VoiceResponse();
    
    console.log(`[TwiML Generation] Creating initial call TwiML:`);
    console.log(`[TwiML Generation] - Recording message language: ${voiceConfig.language}`);
    console.log(`[TwiML Generation] - Opening script voice: ${voiceConfig.voice}`);
    console.log(`[TwiML Generation] - Opening script language: ${voiceConfig.language}`);
    console.log(`[TwiML Generation] - Opening script text: ${openingScript}`);
    
    twiml.say({ language: voiceConfig.language }, "This call is being recorded for quality assurance.");
    twiml.say({ voice: voiceConfig.voice, language: voiceConfig.language }, openingScript);
    
    console.log(`[TwiML Generation] Creating initial Gather element with:`);
    console.log(`[TwiML Generation] - speech recognition language: ${voiceConfig.language}`);
    console.log(`[TwiML Generation] - timeout: 4 seconds`);
    
    const gather = twiml.gather({
        input: 'speech',
        action: callbackUrl,
        timeout: 4,
        speechTimeout: 'auto',
        language: voiceConfig.language
    });
    
    let status = 'Failed';
    let callSid = null;
    
    console.log(`[Twilio Auth] Checking credentials:`);
    console.log(`[Twilio Auth] - SID: ${brand.twilioSid ? brand.twilioSid.substring(0, 10) + '...' : 'MISSING'}`);
    console.log(`[Twilio Auth] - Token: ${brand.twilioAuthToken ? 'SET' : 'MISSING'}`);
    console.log(`[Twilio Auth] - From: ${fromNumber}`);
    console.log(`[Twilio Auth] - To: ${toNumber}`);
    
    try {
        if (!brand.twilioSid || !brand.twilioAuthToken) {
            throw new Error('Twilio credentials missing in branding profile');
        }
        
        const client = twilio(brand.twilioSid, brand.twilioAuthToken);
        
        console.log(`[Twilio Call] Creating call with TwiML:`);
        console.log(twiml.toString());
        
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
        
        console.log(`[Twilio Call] Call created successfully: ${call.sid}`);
        
        debtor.complianceStats.dailyContactCount += 1;
        debtor.complianceStats.lastContactTime = new Date();

        // Create initial CallReport to start tracking transcript
        await CallReport.create({
            user: debtor.user,
            callSid: call.sid,
            debtorName: debtor.fullname,
            agentName: agent.name,
            timestamp: new Date().toISOString(),
            outcome: 'Initiated',
            duration: 0,
            transcript: [{ speaker: 'AI', text: openingScript, timestamp: 0 }], // Log initial opening
            aiSupervisorScore: 0,
        });

    } catch (err) {
        console.error(`[Executor] Call Error Details:`);
        console.error(`[Executor] - Error: ${err.message}`);
        console.error(`[Executor] - Code: ${err.code || 'N/A'}`);
        console.error(`[Executor] - Status: ${err.status || 'N/A'}`);
        console.error(`[Executor] - More Info: ${err.moreInfo || 'N/A'}`);
    }

    // We don't need to manually create LiveCall here if the statusCallback is working,
    // but creating an initial one ensures immediate feedback in UI before first webhook hits.
    await LiveCall.create({
        user: debtor.user,
        debtorName: debtor.fullname,
        agent: agent.name,
        status: status === 'Completed' ? 'Ringing' : 'Failed',
        sentiment: 'Neutral',
        duration: 0,
        timestamp: Date.now()
    });

    debtor.interactionHistory.push({ type: 'Call', direction: 'Outbound', status, content: openingScript, metadata: { callSid, agentName: agent.name } });
    await Portfolio.findByIdAndUpdate(debtor.portfolio, { $inc: { contactAttempts: 1 } });

    return { nextNodeId: findNextNodeId(node, playbook.edges), delayMs: 0 };
};

const handleSmsNode = async (node, debtor, context) => {
    const { fromNumbers, brand, agent, playbook, rules } = context;
    
    const compliance = checkCompliance(debtor, rules);
    if (!compliance.allowed) {
        return { nextNodeId: node.id, delayMs: compliance.delayMs };
    }

    const fromNumber = fromNumbers[Math.floor(Math.random() * fromNumbers.length)]?.number;
    const toNumber = debtor.phone1;

    if (!fromNumber || !toNumber) {
         debtor.interactionHistory.push({ type: 'SMS', direction: 'Outbound', status: 'Failed', content: 'Missing phone number' });
         return { nextNodeId: findNextNodeId(node, playbook.edges), delayMs: 0 };
    }

    const body = await generateAiContent('sms_body', node.data.settings, debtor, agent, brand, context);

    let status = 'Failed';
    let sid = null;
    try {
        const client = twilio(brand.twilioSid, brand.twilioAuthToken);
        const message = await client.messages.create({ body, from: fromNumber, to: toNumber });
        sid = message.sid;
        status = 'Sent';
        
        debtor.complianceStats.dailyContactCount += 1;
        debtor.complianceStats.lastContactTime = new Date();
    } catch (err) {
        console.error(`[Executor] SMS Error: ${err.message}`);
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
    // In a voice conversation, negotiation is handled dynamically by processCallInteraction.
    // In a workflow, this node might just serve as a logic marker or send a specific offer.
    // For now, we treat it as a logging step for the workflow engine.
    return { nextNodeId: findNextNodeId(node, context.playbook.edges), delayMs: 0 };
};

const handleObjectionNode = async (node, debtor, context) => {
    // Handled dynamically in voice conversation.
    return { nextNodeId: findNextNodeId(node, context.playbook.edges), delayMs: 0 };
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
    try {
        if (condition.includes('balance')) {
            const val = parseFloat(condition.match(/\d+/)[0]);
            if (condition.includes('>')) result = debtor.currentbalance > val;
            else if (condition.includes('<')) result = debtor.currentbalance < val;
        } else {
            result = Math.random() > 0.5;
        }
    } catch (e) {
        console.warn("Condition evaluation failed", e);
    }

    return { nextNodeId: findNextNodeId(node, context.playbook.edges, result), delayMs: 0 };
};

const handleTagCrmNode = async (node, debtor, context) => {
    const { crmField, crmValue } = node.data.settings;
    debtor.interactionHistory.push({ type: 'Log', direction: 'Inbound', status: 'Completed', content: `CRM Update: Set ${crmField} to ${crmValue}`, metadata: { nodeId: node.id } });
    if (crmField === 'status') debtor.status = crmValue; 
    return { nextNodeId: findNextNodeId(node, context.playbook.edges), delayMs: 0 };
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
        case 'payment-negotiation':
            return handlePaymentNegotiationNode(node, debtor, context);
        case 'handle-objection':
            return handleObjectionNode(node, debtor, context);
        case 'delay':
        case 'wait':
        case 'schedule':
            return handleWaitNode(node, debtor, context);
        case 'decision':
            return handleDecisionNode(node, debtor, context);
        case 'tag-crm':
            return handleTagCrmNode(node, debtor, context);
        default:
            return { nextNodeId: findNextNodeId(node, context.playbook.edges), delayMs: 0 };
    }
};
