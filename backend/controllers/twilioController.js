
const twilio = require('twilio');
const BrandingProfile = require('../models/BrandingProfile');
const PhoneNumber = require('../models/PhoneNumber');
const AIAgent = require('../models/AIAgent');
const Notification = require('../models/Notification');
const Debtor = require('../models/Debtor');
const Setting = require('../models/Setting');
const CallReport = require('../models/CallReport');
const LiveCall = require('../models/LiveCall');
const LiveSms = require('../models/LiveSms');
const { processCallInteraction, processTestCallInteraction } = require('../services/playbookExecutor');
const { broadcastUpdate } = require('./liveController');
const elevenLabsService = require('../services/elevenLabsService');
const fs = require('fs');
const path = require('path');
const { DEFAULT_GEMINI_MODEL, resolveGeminiModel, getGeminiClientAndModel, getAiClientForKey } = require('../utils/geminiModel'); // [Hydrogen 4] Centralized Gemini model & Setting resolver
const escalationService = require('../services/escalationService');
const appointmentService = require('../services/appointmentService');
const { auditTelecomCallReport } = require('../services/complianceSupervisor_v2');

// [Hydrogen 4] Single production-safe resolver for VoiceAgent public /api base URL
const getPublicApiUrl = () =>
    process.env.API_URL ||
    (process.env.PUBLIC_APP_URL ? `${process.env.PUBLIC_APP_URL.replace(/\/$/, '')}/api` : null) ||
    (process.env.NODE_ENV === 'production' ? 'https://voiceagent.nksny.com/api' : 'http://localhost:5000/api');

// Helper to get an authenticated Twilio client for a user's brand
const getTwilioClient = async (userId, brandingProfileId) => {
    const brandingProfile = await BrandingProfile.findById(brandingProfileId);
    if (!brandingProfile || brandingProfile.user.toString() !== userId) {
        throw new Error('Branding profile not found or not authorized.');
    }
    if (!brandingProfile.twilioSid || !brandingProfile.twilioAuthToken) {
        throw new Error('Twilio credentials for this branding profile are not configured.');
    }
    return twilio(brandingProfile.twilioSid, brandingProfile.twilioAuthToken);
};

// @desc    Search for available Twilio numbers
// @route   POST /api/twilio/search-numbers
// @access  Private
exports.searchNumbers = async (req, res) => {
    const { areaCode } = req.body;

    try {
        const settings = await Setting.findOne({ user: req.user.id });
        if (!settings || !settings.defaultTwilioSid || !settings.defaultTwilioAuthToken) {
            return res.status(400).json({ success: false, msg: 'Default Twilio credentials are not configured in settings.' });
        }
        const client = twilio(settings.defaultTwilioSid, settings.defaultTwilioAuthToken);
        const availableNumbers = await client.availablePhoneNumbers('US').local.list({ areaCode, limit: 10 });
        res.status(200).json({ success: true, data: availableNumbers });
    } catch (error) {
        console.error('Twilio search error:', error);
        res.status(500).json({ success: false, msg: error.message || 'Failed to search for numbers.' });
    }
};

// @desc    Purchase a Twilio number
// @route   POST /api/twilio/purchase-number
// @access  Private
exports.purchaseNumber = async (req, res) => {
    const { phoneNumber } = req.body;
    try {
        const settings = await Setting.findOne({ user: req.user.id });
        if (!settings || !settings.defaultTwilioSid || !settings.defaultTwilioAuthToken) {
            return res.status(400).json({ success: false, msg: 'Default Twilio credentials are not configured in settings.' });
        }
        const client = twilio(settings.defaultTwilioSid, settings.defaultTwilioAuthToken);

        const purchasedNumber = await client.incomingPhoneNumbers.create({ phoneNumber });

        const newPhoneNumber = await PhoneNumber.create({
            user: req.user.id,
            sid: purchasedNumber.sid,
            number: purchasedNumber.phoneNumber,
            status: 'incubating',
            healthScore: 100,
            callsLastHour: 0,
            lastUsedTimestamp: Date.now(),
            incubationStart: Date.now(),
            voicemailDetection: true,
            attestationStatus: 'pending'
        });

        res.status(201).json({ success: true, data: newPhoneNumber });
    } catch (error) {
        console.error('Twilio purchase error:', error);
        res.status(500).json({ success: false, msg: error.message || 'Failed to purchase number.' });
    }
};

// @desc    Make a live test call
// @route   POST /api/twilio/test-call
// @access  Private
exports.makeTestCall = async (req, res) => {
    const { to, agentId, brandingProfileId } = req.body;
    try {
        const client = await getTwilioClient(req.user.id, brandingProfileId);
        const [agent, brand] = await Promise.all([
            AIAgent.findById(agentId),
            BrandingProfile.findById(brandingProfileId)
        ]);

        if (!agent || !brand || !brand.phoneNumber) {
            return res.status(404).json({ success: false, msg: 'Agent, brand, or brand phone number not found.' });
        }

        // Use test mode - no debtor needed for test calls
        const testDebtorId = "test_call_" + Date.now();

        console.log(`[🚀 VAPI TEST CALL] Using VAPI AI for test call`);
        console.log(`[VAPI Test] Agent: ${agent.name}`);
        console.log(`[VAPI Test] From: ${brand.phoneNumber} To: ${to}`);

        const vapiService = require('../services/vapiService');

        // Create test debtor object for VAPI with phone lookup capability
        console.log(`[🧪 TWILIO TEST] Creating dynamic test debtor with phone lookup`);

        const testDebtor = {
            fullname: 'Test User (Dynamic)',
            currentbalance: 0, // Will be replaced by real data if number found
            // [Hydrogen 4] Original: creditorName: 'Agent Simulator',
            creditorName: 'VoiceAgent',
            state: 'Unknown',

            // Add phone lookup capability
            phoneNumberLookup: async (phoneNumber) => {
                console.log(`[📞 TWILIO TEST LOOKUP] Phone lookup requested: ${phoneNumber}`);
                try {
                    const foundDebtor = await Debtor.findOne({
                        $or: [
                            { phone: phoneNumber },
                            { alternatePhone: phoneNumber },
                            { workPhone: phoneNumber }
                        ]
                    });

                    if (foundDebtor) {
                        console.log(`[✅ TWILIO TEST LOOKUP] FOUND CONTACT: ${foundDebtor.fullname}`);

                        return {
                            found: true,
                            message: `This number is in our system. Name: ${foundDebtor.fullname}, Organization: ${foundDebtor.creditorName || 'VoiceAgent'}, State: ${foundDebtor.state}`,
                            debtor: foundDebtor
                        };
                    } else {
                        console.log(`[❌ TWILIO TEST LOOKUP] NUMBER NOT FOUND: ${phoneNumber}`);
                        return {
                            found: false,
                            // [Hydrogen 4] Original: message: `This number is not in our system. This is . Agent Simulator. This system uses AI agents.`,
                            message: `This number is not in our system. This is VoiceAgent AI assistant.`,
                            debtor: null
                        };
                    }
                } catch (error) {
                    console.error(`[❌ TWILIO TEST LOOKUP ERROR]:`, error);
                    return {
                        found: false,
                        message: 'System error. Please try again later.',
                        debtor: null
                    };
                }
            }
        };

        console.log(`[🧪 TWILIO TEST] Test debtor created with lookup capability:`);
        console.log(`[🧪 TWILIO TEST] - Name: ${testDebtor.fullname}`);
        console.log(`[🧪 TWILIO TEST] - Balance: $${testDebtor.currentbalance}`);
        console.log(`[🧪 TWILIO TEST] - Has phoneNumberLookup: ${typeof testDebtor.phoneNumberLookup === 'function'}`);

        // [Hydrogen 4] Fetch tenant for per-tenant voice tier resolution & respect minimum_cost bypass
        let agentTenant = null;
        if (agent.tenant) {
            const Tenant = require('../models/Tenant');
            agentTenant = await Tenant.findById(agent.tenant).lean();
        }
        const { resolveVoiceStack } = require('../config/vapiConfig');
        const testVoiceStack = resolveVoiceStack(agent, agentTenant);

        if (!testVoiceStack.usesVapi) {
            // [Hydrogen 4] Original: const apiUrl = process.env.API_URL || (process.env.PUBLIC_APP_URL ? `${process.env.PUBLIC_APP_URL}/api` : 'http://localhost:5000/api');
            const apiUrl = getPublicApiUrl();
            const pollyVoice = (testVoiceStack.ttsVoiceId && String(testVoiceStack.ttsVoiceId).startsWith('Polly.'))
                ? testVoiceStack.ttsVoiceId
                : 'Polly.Joanna-Neural';
            const testTwiml = new twilio.twiml.VoiceResponse();
            const gather = testTwiml.gather({
                input: 'speech',
                action: `${apiUrl}/twilio/voice/interaction?debtorId=${testDebtorId}&agentId=${agent._id}&brandingProfileId=${brandingProfileId}&testMode=true`,
                timeout: 6,
                speechTimeout: 'auto',
            });
            gather.say({ voice: pollyVoice }, `Hello, this is ${agent.name} from ${brand.companyName || 'Agent Simulator'}. How can I help you today?`);
            const twilioCall = await client.calls.create({
                twiml: testTwiml.toString(),
                to,
                from: brand.phoneNumber,
            });
            res.status(200).json({ success: true, data: { sid: twilioCall.sid, provider: 'TWILIO_GEMINI_MIN_COST', voiceTier: testVoiceStack.tier } });
            return;
        }

        // Create VAPI Assistant for test call
        console.log(`[🤖 VAPI Test] Creating VAPI assistant...`);
        // [Hydrogen 4] Original: const assistant = await vapiService.createAssistant(agent, testDebtor, brand);
        const assistant = await vapiService.createAssistant(agent, testDebtor, brand, agentTenant);

        if (assistant && assistant.id) {
            console.log(`[✅ VAPI Test] Assistant created: ${assistant.id}`);

            // Make test call using VAPI
            console.log(`[📞 VAPI Test] Initiating VAPI test call...`);
            const vapiCall = await vapiService.makeCall(assistant.id, to, process.env.VAPI_PHONE_NUMBER_ID);

            if (vapiCall && vapiCall.id) {
                console.log(`[✅ VAPI TEST CALL SUCCESS!]`);
                console.log(`[📞 Call ID: ${vapiCall.id}]`);

                // Schedule cleanup
                setTimeout(async () => {
                    try {
                        await vapiService.deleteAssistant(assistant.id);
                        console.log(`[🧹 VAPI Test] Assistant cleaned up: ${assistant.id}`);
                    } catch (error) {
                        console.error(`[VAPI Test] Cleanup error:`, error.message);
                    }
                }, 300000); // 5 minutes

                res.status(200).json({ success: true, data: { sid: vapiCall.id, provider: 'VAPI' } });
                return;
            }
        }

        // If VAPI fails, return error
        res.status(500).json({ success: false, msg: 'VAPI test call failed. Please check your VAPI configuration.' });
    } catch (error) {
        console.error('Twilio call error:', error);
        res.status(500).json({ success: false, msg: error.message || 'Failed to initiate test call.' });
    }
};

// [Hydrogen 4] Helper to resolve tenant and tenant-scoped AI agent strictly for external dialer redirects
async function resolveDialerTenantAndAgent(apiKey, agentId) {
    const Tenant = require('../models/Tenant');
    const AgentPersona = require('../models/AgentPersona');
    const User = require('../models/User'); // [Hydrogen 4]

    const tenant = await Tenant.findOne({ apiKey }).select('+apiKey').lean();
    if (!tenant || tenant.status === 'suspended' || tenant.status === 'cancelled') {
        return { tenant: null, agent: null };
    }

    // [Hydrogen 4] Reject dialer bridge calls if the tenant's admin user is suspended or past_due (non-manual)
    if (tenant.ownerUser) {
        const owner = await User.findById(tenant.ownerUser).select('isSuspended subscriptionStatus paymentGateway').lean();
        if (owner?.isSuspended || (owner?.subscriptionStatus === 'past_due' && owner?.paymentGateway !== 'manual')) {
            console.warn(`[DialerBridge][Hydrogen 4] Blocked call for suspended/overdue tenant owner: ${tenant.ownerUser}`);
            return { tenant: null, agent: null };
        }
    }

    let agent = null;
    if (agentId) {
        agent = await AIAgent.findOne({
            _id: agentId,
            $or: [{ tenant: tenant._id }, { user: tenant.ownerUser }]
        }).lean().catch(() => null);

        if (!agent) {
            const persona = await AgentPersona.findOne({
                _id: agentId,
                tenant: tenant._id,
                isArchived: { $ne: true }
            }).lean().catch(() => null);
            if (persona) {
                agent = {
                    _id: persona._id,
                    user: tenant.ownerUser,
                    name: persona.name,
                    role: persona.role,
                    industry: persona.industry,
                    configuration: {
                        basePersona: persona.basePersona,
                        systemPrompt: persona.systemPrompt,
                        defaultVoice: persona.voiceConfig?.defaultVoice || 'Polly.Amy',
                        voiceLanguage: persona.voiceConfig?.voiceLanguage || 'en-US',
                        voiceLibraryId: persona.voiceConfig?.voiceLibraryId,
                    },
                    industryContext: persona.industryContext,
                };
            }
        }
    }

    // Strict per-tenant fallback: only pick an agent belonging to THIS tenant/owner
    if (!agent) {
        agent = await AIAgent.findOne({
            $or: [{ tenant: tenant._id }, { user: tenant.ownerUser }]
        }).sort({ createdAt: -1 }).lean();
    }

    return { tenant, agent };
}

// [Hydrogen 4] Build interactive TwiML for external dialer calls (Vapi when configured, otherwise Gemini/Twilio speech loop)
async function respondWithDialerAiCall({ tenant, targetAgent, from, to, callSid, direction, res }) {
    const twiml = new twilio.twiml.VoiceResponse();
    // [Hydrogen 4] Original: const apiUrl = process.env.API_URL || (process.env.PUBLIC_APP_URL ? `${process.env.PUBLIC_APP_URL}/api` : 'http://localhost:5000/api');
    const apiUrl = getPublicApiUrl();
    const brandFallback = await BrandingProfile.findOne({ user: tenant.ownerUser }).sort({ createdAt: -1 }).lean();
    const brandInfo = brandFallback || { companyName: tenant.brand?.companyName || 'VoiceAgent' };

    const callerDisplay = (direction === 'Inbound' ? (from || to) : (to || from)) || 'External Caller';
    const agentName = targetAgent.name || 'AI Assistant';
    const rawCompany = brandInfo.companyName || tenant.brand?.companyName || 'our team';
    const companyName = /byocdialer/i.test(rawCompany)
        ? (tenant.brand?.companyName && !/byocdialer/i.test(tenant.brand.companyName) ? tenant.brand.companyName : 'our team')
        : rawCompany;
    const baseIntro = `Hello, this is ${agentName} calling from ${companyName}. How can I help you today?`;
    const { resolveVoiceStack } = require('../config/vapiConfig');
    const voiceStack = resolveVoiceStack(targetAgent, tenant);
    console.log(`[DialerBridge][Hydrogen 4] Resolved Voice Stack -> tier=${voiceStack.tier}, usesVapi=${voiceStack.usesVapi}, llm=${voiceStack.llmProvider}/${voiceStack.llmModel}, tts=${voiceStack.ttsProvider}:${voiceStack.ttsVoiceId}`);

    try {
        const Tenant = require('../models/Tenant');
        Tenant.updateOne({ _id: tenant._id }, { $inc: { currentCallCount: 1 } }).exec().catch(() => { });
        await LiveCall.create({
            user: tenant.ownerUser,
            debtorName: callerDisplay,
            agent: agentName,
            status: 'Connected',
            duration: 0,
            timestamp: Date.now(),
            metadata: {
                callSid: callSid || undefined,
                provider: voiceStack.usesVapi ? 'Vapi' : 'Twilio-Gemini',
            },
        }).catch(() => { });
        if (callSid) {
            await CallReport.findOneAndUpdate(
                { callSid },
                {
                    $setOnInsert: {
                        user: tenant.ownerUser,
                        callSid,
                        debtorName: callerDisplay,
                        agentName,
                        timestamp: new Date().toISOString(),
                        outcome: 'Connected',
                        duration: 0,
                        transcript: voiceStack.usesVapi ? [] : [{ speaker: 'AI', text: baseIntro, timestamp: 0 }],
                    }
                },
                { upsert: true, new: true }
            ).catch(() => { });
        }
        broadcastUpdate({
            type: direction === 'Inbound' ? 'incoming_call' : 'call_status',
            data: {
                id: callSid || `dialer_${Date.now()}`,
                debtorName: callerDisplay,
                agent: agentName,
                status: 'Connected',
                direction,
                provider: 'VoiceAgent',
                from,
                to,
                timestamp: Date.now(),
            }
        });
    } catch (logErr) {
        console.warn('[DialerBridge][Hydrogen 4] Non-fatal logging error:', logErr.message);
    }

    // [Hydrogen 4] Only call Vapi when tier uses Vapi ('balanced' or 'premium'); 'minimum_cost' uses $0-fee Gemini + Twilio <Gather> + Polly
    if (voiceStack.usesVapi) {
        try {
            const vapiService = require('../services/vapiService');
            const vapiKey = await vapiService.getApiKey(tenant.ownerUser, tenant);
            if (vapiKey) {
                const assistant = await vapiService.createAssistant(
                    targetAgent,
                    { firstName: 'Customer', phone1: from || to || '' },
                    brandInfo,
                    tenant
                );
                if (assistant && assistant.id) {
                    console.log(`[DialerBridge][Hydrogen 4] Vapi assistant created: ${assistant.id}`);
                    const dial = twiml.dial();
                    dial.sip(`sip:${assistant.id}@${process.env.VAPI_SIP_URI || 'sip.vapi.ai'}`);
                    setTimeout(async () => {
                        try { await vapiService.deleteAssistant(assistant.id); } catch { }
                    }, 300000);
                    res.type('text/xml');
                    return res.send(twiml.toString());
                }
            }
        } catch (vapiErr) {
            console.warn('[DialerBridge][Hydrogen 4] Vapi unavailable, using Gemini/Twilio voice fallback:', vapiErr.message);
        }
    }

    const apiKeyParam = tenant.apiKey || '';
    const agentIdParam = targetAgent._id?.toString() || '';
    const pollyVoice = (voiceStack.ttsVoiceId && String(voiceStack.ttsVoiceId).startsWith('Polly.'))
        ? voiceStack.ttsVoiceId
        : 'Polly.Joanna-Neural';

    const actionUrl = escalationService.buildSignedTwilioActionUrl({
        apiUrl,
        routePath: '/twilio/voice/interaction',
        apiKey: apiKeyParam,
        extraParams: {
            agentId: agentIdParam,
            from: from || '',
            to: to || '',
        },
    });

    const gather = twiml.gather({
        input: 'speech',
        speechModel: 'phone_call',
        enhanced: true,
        action: actionUrl,
        timeout: 6,
        speechTimeout: '1',
    });
    gather.say({ voice: pollyVoice }, baseIntro);
    twiml.say({ voice: pollyVoice }, 'Thank you for calling. Goodbye.');
    twiml.hangup();

    res.type('text/xml');
    return res.send(twiml.toString());
}

// @desc    Handle voice interaction webhook
// @route   POST /api/twilio/voice/interaction
// @access  Public (Webhook)
exports.handleVoiceInteraction = async (req, res) => {
    // Debug: Log all incoming data
    console.log(`[Twilio Voice] === WEBHOOK DEBUG ===`);
    console.log(`[Twilio Voice] Headers:`, req.headers);
    console.log(`[Twilio Voice] Body:`, req.body);
    console.log(`[Twilio Voice] Query:`, req.query);
    console.log(`[Twilio Voice] =====================`);

    const { CallSid, SpeechResult, UnstableSpeechResult } = req.body;
    const { debtorId, agentId, brandingProfileId, testMode, apiKey, from, to } = req.query;

    // Use either SpeechResult or UnstableSpeechResult
    const speechText = SpeechResult || UnstableSpeechResult || '';

    // [Hydrogen 4] Handle external dialer conversational turn (?apiKey=...&agentId=...) with Escalation, Legal Fallback & Google Sheet Appointments
    if (apiKey) {
        const twiml = new twilio.twiml.VoiceResponse();
        try {
            const { tenant, agent } = await resolveDialerTenantAndAgent(apiKey, agentId);
            if (!tenant || !agent) {
                twiml.say('This session has ended. Goodbye.');
                twiml.hangup();
                res.type('text/xml');
                return res.send(twiml.toString());
            }

            const apiUrl = getPublicApiUrl();
            const actionUrl = escalationService.buildSignedTwilioActionUrl({
                apiUrl,
                routePath: '/twilio/voice/interaction',
                apiKey,
                extraParams: {
                    agentId: agent._id.toString(),
                    from: from || '',
                    to: to || '',
                },
            });
            const { resolveVoiceStack } = require('../config/vapiConfig');
            const voiceStack = resolveVoiceStack(agent, tenant);
            const pollyVoice = (voiceStack.ttsVoiceId && String(voiceStack.ttsVoiceId).startsWith('Polly.'))
                ? voiceStack.ttsVoiceId
                : 'Polly.Joanna-Neural';

            if (!speechText || speechText.trim() === '') {
                const retryGather = twiml.gather({ input: 'speech', speechModel: 'phone_call', enhanced: true, action: actionUrl, timeout: 6, speechTimeout: '1' });
                retryGather.say({ voice: pollyVoice }, "I didn't catch that. Could you please repeat?");
                res.type('text/xml');
                return res.send(twiml.toString());
            }

            // Load context in parallel to eliminate sequential DB + Google Sheet turn latency
            const [userSetting, escalationCfg, assignedTable, existingReport, brandProfile] = await Promise.all([
                Setting.findOne({ user: tenant.ownerUser }).lean().catch(() => null),
                escalationService.resolveEscalationConfig({ agent, userId: tenant.ownerUser, tenant }),
                appointmentService.resolveAppointmentTable({
                    userId: tenant.ownerUser,
                    tenantId: tenant._id,
                    agentId: agent._id?.toString(),
                    agentName: agent.name,
                }).catch(() => null),
                CallSid ? CallReport.findOne({ callSid: CallSid }).select('timestamp transcript').lean().catch(() => null) : Promise.resolve(null),
                BrandingProfile.findOne({ user: tenant.ownerUser }).sort({ createdAt: -1 }).select('companyName').lean().catch(() => null),
            ]);

            const rawBiz = brandProfile?.companyName || tenant.brand?.companyName || '';
            const businessName = /byocdialer/i.test(rawBiz)
                ? (tenant.brand?.companyName && !/byocdialer/i.test(tenant.brand.companyName) ? tenant.brand.companyName : '')
                : rawBiz;

            const sheetOverride = appointmentService.getTableSheetOverride(assignedTable);
            const sheetContext = await escalationService.getSheetPromptContext(tenant.ownerUser, sheetOverride);

            const historyTurns = Array.isArray(existingReport?.transcript)
                ? existingReport.transcript.slice(-10).map(t => `${t.speaker === 'AI' ? agent.name : 'Caller'}: ${t.text}`).join('\n')
                : '';

            let aiReply = `I understand. Let me make sure we handle that smoothly for you — could you confirm the date and time you prefer?`;
            let aiAction = 'continue';
            let escalationReason = '';
            let apptPayload = null;

            try {
                const { Type } = require('@google/genai');
                const { decrypt } = require('../services/encryptionService');
                let geminiKey = process.env.API_KEY;
                if (tenant.encryptedKeys?.geminiApiKey) {
                    geminiKey = decrypt(tenant.encryptedKeys.geminiApiKey);
                } else if (userSetting?.geminiApiKey) {
                    geminiKey = decrypt(userSetting.geminiApiKey);
                }
                const aiClient = getAiClientForKey(geminiKey);
                if (aiClient) {
                    const sysPrompt = agent.configuration?.systemPrompt || 'Be helpful, concise, and professional.';
                    const configuredSettingModel = userSetting?.geminiModel && userSetting.geminiModel.trim();
                    const geminiModel = voiceStack.llmProvider === 'google'
                        ? resolveGeminiModel(voiceStack.llmModel || configuredSettingModel)
                        : (configuredSettingModel || DEFAULT_GEMINI_MODEL);

                    const opsPrompt = escalationService.buildAgentOperationalPrompt({
                        agent,
                        escalationCfg,
                        sheetContext,
                        companyName: businessName,
                        tableName: assignedTable?.name || '',
                    });

                    const resp = await aiClient.models.generateContent({
                        model: geminiModel,
                        contents: `You are ${agent.name}${businessName ? ` representing ${businessName}` : ''}.\nCore Instructions: ${sysPrompt}\n\n${opsPrompt}\n\nCONVERSATION SO FAR:\n${historyTurns || '(start of call)'}\n\nLatest Caller (${from || 'Customer'}) utterance: "${speechText}"\nRespond naturally in 1-2 brief spoken sentences and choose the exact next action.`,
                        config: {
                            temperature: 0.35,
                            maxOutputTokens: 200,
                            thinkingConfig: { thinkingBudget: 0 },
                            responseMimeType: 'application/json',
                            responseSchema: {
                                type: Type.OBJECT,
                                properties: {
                                    response_text: { type: Type.STRING },
                                    action: {
                                        type: Type.STRING,
                                        enum: ['continue', 'hangup', 'transfer_human', 'book_appointment', 'update_appointment', 'opt_out'],
                                    },
                                    escalation_reason: { type: Type.STRING },
                                    appointment: {
                                        type: Type.OBJECT,
                                        properties: {
                                            customerName: { type: Type.STRING },
                                            customerEmail: { type: Type.STRING },
                                            dateStr: { type: Type.STRING },
                                            timeStr: { type: Type.STRING },
                                            purpose: { type: Type.STRING },
                                            notes: { type: Type.STRING },
                                            status: { type: Type.STRING },
                                        },
                                    },
                                },
                                required: ['response_text', 'action'],
                            },
                        },
                    });
                    if (resp?.text) {
                        const parsed = JSON.parse(resp.text.trim());
                        if (parsed.response_text) aiReply = parsed.response_text.trim();
                        if (parsed.action) aiAction = parsed.action;
                        if (parsed.escalation_reason) escalationReason = parsed.escalation_reason;
                        if (parsed.appointment) apptPayload = parsed.appointment;
                    }
                }
            } catch (aiErr) {
                console.warn('[DialerBridge][Hydrogen 4] Gemini reply fallback:', aiErr.message);
            }

            // Persist transcript turn non-blocking on standard turns for minimum turn latency
            if (CallSid) {
                const elapsedSec = existingReport?.timestamp
                    ? Math.max(1, Math.round((Date.now() - new Date(existingReport.timestamp).getTime()) / 1000))
                    : 1;
                CallReport.findOneAndUpdate(
                    { callSid: CallSid },
                    {
                        $setOnInsert: {
                            user: tenant.ownerUser,
                            callSid: CallSid,
                            debtorName: from || 'External Caller',
                            agentName: agent.name || 'AI Agent',
                            timestamp: new Date().toISOString(),
                            outcome: aiAction === 'transfer_human' ? 'Escalated' : aiAction === 'opt_out' ? 'DNC Opt-Out' : 'Connected',
                        },
                        $set: { duration: elapsedSec },
                        $push: {
                            transcript: {
                                $each: [
                                    { speaker: 'Debtor', text: speechText, timestamp: Math.max(0, elapsedSec - 1) },
                                    { speaker: 'AI', text: aiReply, timestamp: elapsedSec },
                                ]
                            }
                        }
                    },
                    { upsert: true }
                ).catch(trErr => console.warn('[DialerBridge][Hydrogen 4] Transcript persist warning:', trErr.message));
            }

            if (aiAction === 'book_appointment' && apptPayload) {
                try {
                    await appointmentService.createAndSyncAppointment({
                        userId: tenant.ownerUser,
                        tenantId: tenant._id,
                        tableId: assignedTable?._id || null,
                        agentId: agent._id?.toString(),
                        agentName: agent.name || 'AI Agent',
                        callSid: CallSid || null,
                        customerName: apptPayload.customerName || 'Caller',
                        customerPhone: from || to || 'Unknown',
                        customerEmail: apptPayload.customerEmail || '',
                        scheduledDateStr: apptPayload.dateStr,
                        scheduledTimeStr: apptPayload.timeStr,
                        purpose: apptPayload.purpose || 'Scheduled Consultation',
                        notes: apptPayload.notes || speechText,
                        source: 'dialer_bridge',
                    });
                } catch (bookErr) {
                    console.warn('[DialerBridge] Appointment booking error:', bookErr.message);
                }
                const confirmGather = twiml.gather({ input: 'speech', speechModel: 'phone_call', enhanced: true, action: actionUrl, timeout: 5, speechTimeout: '1' });
                confirmGather.say({ voice: pollyVoice }, aiReply);
                twiml.say({ voice: pollyVoice }, 'Thank you, we look forward to speaking with you. Goodbye.');
                twiml.hangup();
                res.type('text/xml');
                return res.send(twiml.toString());
            }

            if (aiAction === 'update_appointment' && apptPayload) {
                try {
                    const existingAppt = await appointmentService.findLatestAppointmentForCaller({
                        userId: tenant.ownerUser,
                        callSid: CallSid || null,
                        customerPhone: from || '',
                        tableId: assignedTable?._id || null,
                    });
                    if (existingAppt) {
                        await appointmentService.updateAndSyncAppointment({
                            appointmentId: existingAppt._id,
                            userId: tenant.ownerUser,
                            updates: {
                                scheduledDateStr: apptPayload.dateStr,
                                scheduledTimeStr: apptPayload.timeStr,
                                status: apptPayload.status || 'rescheduled',
                                notes: apptPayload.notes || existingAppt.notes,
                            },
                        });
                    } else if (apptPayload.dateStr) {
                        await appointmentService.createAndSyncAppointment({
                            userId: tenant.ownerUser,
                            tenantId: tenant._id,
                            tableId: assignedTable?._id || null,
                            agentId: agent._id?.toString(),
                            agentName: agent.name || 'AI Agent',
                            callSid: CallSid || null,
                            customerName: apptPayload.customerName || 'Caller',
                            customerPhone: from || to || 'Unknown',
                            customerEmail: apptPayload.customerEmail || '',
                            scheduledDateStr: apptPayload.dateStr,
                            scheduledTimeStr: apptPayload.timeStr,
                            purpose: apptPayload.purpose || 'Rescheduled Appointment',
                            notes: apptPayload.notes || speechText,
                            source: 'dialer_bridge',
                        });
                    }
                } catch (updErr) {
                    console.warn('[DialerBridge] Appointment update error:', updErr.message);
                }
                const updGather = twiml.gather({ input: 'speech', speechModel: 'phone_call', enhanced: true, action: actionUrl, timeout: 5, speechTimeout: '1' });
                updGather.say({ voice: pollyVoice }, aiReply);
                twiml.say({ voice: pollyVoice }, 'Goodbye.');
                twiml.hangup();
                res.type('text/xml');
                return res.send(twiml.toString());
            }

            if (aiAction === 'transfer_human') {
                await escalationService.handleVoiceTransferOrFallback({
                    twiml,
                    apiUrl,
                    authParams: { apiKey, agentId: agent._id.toString() },
                    pollyVoice,
                    escalationCfg,
                    callerId: to || '',
                    customerNumber: from || '',
                    callSid: CallSid || '',
                    reason: escalationReason || speechText.slice(0, 120),
                    agent,
                    userId: tenant.ownerUser,
                    tenant,
                    callerDisplay: from || 'External Caller',
                });
                res.type('text/xml');
                return res.send(twiml.toString());
            }

            if (aiAction === 'opt_out' || aiAction === 'hangup') {
                if (CallSid) {
                    auditTelecomCallReport({ callSid: CallSid, userId: tenant.ownerUser, companyName: businessName }).catch(() => {});
                }
                twiml.say({ voice: pollyVoice }, aiReply);
                twiml.hangup();
                res.type('text/xml');
                return res.send(twiml.toString());
            }

            const nextGather = twiml.gather({ input: 'speech', speechModel: 'phone_call', enhanced: true, action: actionUrl, timeout: 6, speechTimeout: '1' });
            nextGather.say({ voice: pollyVoice }, aiReply);
            twiml.say({ voice: pollyVoice }, 'Goodbye.');
            twiml.hangup();
            res.type('text/xml');
            return res.send(twiml.toString());
        } catch (err) {
            console.error('[DialerBridge][Hydrogen 4] Interaction error:', err.message);
            twiml.say('Thank you for calling. Goodbye.');
            twiml.hangup();
            res.type('text/xml');
            return res.send(twiml.toString());
        }
    }

    console.log(`[Twilio Voice] Interaction for ${CallSid || 'UNKNOWN_CALL'}: "${speechText}"`);
    console.log(`[Twilio Voice] Params - DebtorId: ${debtorId}, AgentId: ${agentId}, BrandingId: ${brandingProfileId}, TestMode: ${testMode}`);

    if (!speechText || speechText.trim() === '') {
        console.log(`[Twilio Voice] No speech detected, sending fallback response`);
        const twiml = new twilio.twiml.VoiceResponse();
        twiml.say("I didn't hear anything. Are you still there?");
        twiml.gather({
            input: 'speech',
            // [Hydrogen 4] Original: action: `${process.env.API_URL || (process.env.PUBLIC_APP_URL ? `${process.env.PUBLIC_APP_URL}/api` : "http://localhost:5000/api")}/twilio/voice/interaction?debtorId=${debtorId}&agentId=${agentId}&brandingProfileId=${brandingProfileId}&testMode=${testMode}`,
            action: `${getPublicApiUrl()}/twilio/voice/interaction?debtorId=${debtorId}&agentId=${agentId}&brandingProfileId=${brandingProfileId}&testMode=${testMode}`,
            timeout: 5,
            speechTimeout: 'auto'
        });
        res.type('text/xml');
        return res.send(twiml.toString());
    }

    try {
        console.log(`[Twilio Voice] Processing speech: "${speechText}"`);

        // Handle test mode differently
        if (testMode === 'true') {
            const twimlResponse = await processTestCallInteraction(CallSid, speechText, debtorId, agentId, brandingProfileId);
            console.log(`[Twilio Voice] Generated Test TwiML response`);
            res.type('text/xml');
            res.send(twimlResponse);
        } else {
            const twimlResponse = await processCallInteraction(CallSid, speechText, debtorId, agentId, brandingProfileId);
            console.log(`[Twilio Voice] Generated TwiML response`);
            res.type('text/xml');
            res.send(twimlResponse);
        }
    } catch (error) {
        console.error("[Twilio Voice] Error processing voice interaction:", error);
        const twiml = new twilio.twiml.VoiceResponse();
        twiml.say("We are experiencing technical difficulties. Goodbye.");
        twiml.hangup();
        res.type('text/xml');
        res.send(twiml.toString());
    }
};

// @desc    Handle Twilio call status updates (Ringing, Connected, etc.)
// @route   POST /api/twilio/call-status
// @access  Public (Webhook)
exports.handleCallStatus = async (req, res) => {
    // Debug: Log all incoming data
    console.log(`[Twilio Status] === WEBHOOK DEBUG ===`);
    console.log(`[Twilio Status] Headers:`, req.headers);
    console.log(`[Twilio Status] Body:`, req.body);
    console.log(`[Twilio Status] Query:`, req.query);
    console.log(`[Twilio Status] =======================`);

    const { CallSid, CallStatus, CallDuration, RecordingUrl } = req.body;
    const { debtorName, agentName, debtorId, testMode } = req.query; // Passed via callback URL params

    // Map Twilio status to our status enum

    let mappedStatus = 'Ringing';
    if (CallStatus === 'in-progress' || CallStatus === 'answered') mappedStatus = 'Connected';
    else if (CallStatus === 'completed') mappedStatus = 'Completed';
    else if (CallStatus === 'failed' || CallStatus === 'busy' || CallStatus === 'no-answer') mappedStatus = 'Failed';

    console.log(`[Twilio Status] ${CallSid || 'UNKNOWN_CALL'} -> ${CallStatus || 'UNKNOWN_STATUS'} (${mappedStatus})`);
    console.log(`[Twilio Status] Debtor: ${debtorName}, Agent: ${agentName}, DebtorId: ${debtorId}, TestMode: ${testMode}`);

    // Skip database updates for test calls
    if (testMode === 'true') {
        console.log(`[Twilio Status] Test call status update - skipping database operations`);
        res.status(200).send('OK');
        return;
    }

    // Broadcast update via SSE for real-time dashboard updates (for non-test calls)
    broadcastUpdate({
        type: 'call_status',
        data: {
            id: CallSid || 'unknown', // Use CallSid as temporary ID for the live feed
            // [Hydrogen 4] Original: debtorName: debtorName || 'Unknown Debtor',
            debtorName: debtorName || 'Unknown Caller',
            agent: agentName || 'AI Agent',
            status: mappedStatus,
            sentiment: 'Neutral', // Default, will update via analysis in future updates
            duration: CallDuration ? parseInt(CallDuration) : 0,
            timestamp: Date.now()
        }
    });

    // Update LiveCall & CallReport by CallSid even for external dialer bridge calls without debtorId
    if (CallSid && (!debtorId || debtorId === 'dummy_test_debtor')) {
        try {
            const parsedDur = CallDuration ? parseInt(CallDuration, 10) : 0;
            await LiveCall.updateOne(
                { 'metadata.callSid': CallSid },
                { $set: { status: mappedStatus, duration: parsedDur, timestamp: Date.now() } }
            ).catch(() => { });
            if (mappedStatus === 'Completed' || mappedStatus === 'Failed') {
                const updatedReport = await CallReport.findOneAndUpdate(
                    { callSid: CallSid },
                    { $set: { outcome: mappedStatus, duration: parsedDur } },
                    { new: true }
                ).lean().catch(() => null);
                if (updatedReport?._id && !updatedReport.aiSupervisorScore) {
                    auditTelecomCallReport({
                        callReportId: updatedReport._id,
                        userId: updatedReport.user,
                    }).catch(() => {});
                }
                if (parsedDur > 0 && updatedReport?.user) {
                    const Tenant = require('../models/Tenant');
                    await Tenant.updateOne(
                        { ownerUser: updatedReport.user },
                        { $inc: { totalVoipMinutes: Number((parsedDur / 60).toFixed(2)) } }
                    ).catch(() => { });
                }
            }
        } catch (sidErr) {
            console.warn('[Twilio Status] Non-fatal CallSid status update error:', sidErr.message);
        }
    }

    // Update LiveCall document
    if (debtorId && debtorId !== 'dummy_test_debtor') {
        try {
            // 1. Update LiveCall
            await LiveCall.findOneAndUpdate(
                { debtorName: debtorName, status: { $in: ['Ringing', 'Connected'] } }, // Try to find existing active call
                {
                    user: debtorId, // Assuming debtorId maps to user or similar ID if available, otherwise ignore
                    debtorName: debtorName,
                    agent: agentName || 'AI Agent',
                    status: mappedStatus,
                    timestamp: Date.now()
                },
                { upsert: true, new: true }
            );

            // 2. Update CallReport (Final Status & Duration)
            if (mappedStatus === 'Completed' || mappedStatus === 'Failed') {
                await CallReport.findOneAndUpdate(
                    { callSid: CallSid },
                    {
                        $set: {
                            outcome: mappedStatus,
                            duration: CallDuration ? parseInt(CallDuration) : 0
                        }
                    }
                );

                // 3. Update Debtor History
                const debtorObj = await Debtor.findByIdAndUpdate(debtorId, {
                    $push: {
                        interactionHistory: {
                            type: 'Call',
                            direction: 'Outbound',
                            status: mappedStatus,
                            content: `Call ended. Duration: ${CallDuration}s. Status: ${CallStatus}`,
                            metadata: { callSid: CallSid, recordingUrl: RecordingUrl || null },
                            timestamp: new Date()
                        }
                    }
                }, { new: true });

                // --- CRM BRIDGE: Post voice call completion ---
                if (mappedStatus === 'Completed' && debtorObj) {
                    try {
                        const { postOutcomeTocrm, Outcomes } = require('../services/crmBridgeService');
                        if (debtorObj.tenant) {
                            const TenantModel = require('../models/Tenant');
                            const tenantDoc = await TenantModel.findById(debtorObj.tenant).lean();
                            if (tenantDoc) {
                                await postOutcomeTocrm(tenantDoc, Outcomes.callCompleted({
                                    contactId: debtorObj._id?.toString(),
                                    externalId: debtorObj.accountnumber,
                                    callSid: CallSid,
                                    duration: CallDuration ? parseInt(CallDuration) : 0,
                                    sentimentScore: null,
                                    qualificationScore: 50,
                                    leadStatus: 'needs_nurturing',
                                    nextBestAction: null,
                                    audioUrl: RecordingUrl || null,
                                    transcript: null
                                }));
                            }
                        }
                    } catch (err) {
                        console.warn('[twilioController] CRM voice event push failed', err.message);
                    }
                }
            }

        } catch (err) {
            console.error("[Twilio Status] Error updating Call Status/History:", err);
        }
    }

    res.status(200).send('OK');
};

// @desc    Send a manual SMS
// @route   POST /api/twilio/send-sms
// @access  Private
exports.sendSms = async (req, res) => {
    const { notificationId, message } = req.body;
    try {
        const notification = await Notification.findById(notificationId);
        if (!notification || !notification.debtorId) {
            return res.status(404).json({ success: false, msg: 'Notification or associated debtor not found.' });
        }

        const debtor = await Debtor.findById(notification.debtorId).populate('portfolio');
        if (!debtor || !debtor.phone1 || !debtor.portfolio) {
            return res.status(404).json({ success: false, msg: 'Debtor, phone number, or portfolio not found.' });
        }

        const brandingProfileId = debtor.portfolio.brandingProfileId;
        if (!brandingProfileId) {
            return res.status(400).json({ success: false, msg: 'Debtor portfolio is not associated with a branding profile.' });
        }

        const client = await getTwilioClient(req.user.id, brandingProfileId);
        const brand = await BrandingProfile.findById(brandingProfileId);

        if (!brand || !brand.phoneNumber) {
            return res.status(404).json({ success: false, msg: 'Branding profile or "from" phone number not found.' });
        }

        const sms = await client.messages.create({
            body: message,
            from: brand.phoneNumber,
            to: debtor.phone1,
        });

        res.status(200).json({ success: true, data: { sid: sms.sid } });
    } catch (error) {
        console.error('Twilio SMS error:', error);
        res.status(500).json({ success: false, msg: error.message || 'Failed to send SMS.' });
    }
};

// @desc    Send a manual test SMS
// @route   POST /api/twilio/test-sms
// @access  Private
exports.sendTestSms = async (req, res) => {
    const { to, message, brandingProfileId } = req.body;
    try {
        if (!to || !message || !brandingProfileId) {
            return res.status(400).json({ success: false, msg: 'to, message, and brandingProfileId are required.' });
        }

        const client = await getTwilioClient(req.user.id, brandingProfileId);
        const brand = await BrandingProfile.findById(brandingProfileId);

        if (!brand || !brand.phoneNumber) {
            return res.status(404).json({ success: false, msg: 'Branding profile or "from" phone number not found.' });
        }

        const sms = await client.messages.create({
            body: message,
            from: brand.phoneNumber,
            to: to,
        });

        res.status(200).json({ success: true, data: { sid: sms.sid } });
    } catch (error) {
        console.error('Twilio Test SMS error:', error);
        res.status(500).json({ success: false, msg: error.message || 'Failed to send test SMS.' });
    }
};

// @desc    Get existing Twilio numbers
// @route   GET /api/twilio/existing-numbers
// @access  Private
exports.getExistingNumbers = async (req, res) => {
    try {
        const settings = await Setting.findOne({ user: req.user.id });
        if (!settings || !settings.defaultTwilioSid || !settings.defaultTwilioAuthToken) {
            return res.status(400).json({ success: false, msg: 'Default Twilio credentials are not configured in settings.' });
        }
        const client = twilio(settings.defaultTwilioSid, settings.defaultTwilioAuthToken);

        // Get all purchased numbers from Twilio
        const twilioNumbers = await client.incomingPhoneNumbers.list();

        // Get already assigned numbers from our database
        const assignedNumbers = await PhoneNumber.find({ user: req.user.id }).select('sid number');
        const assignedSids = assignedNumbers.map(num => num.sid);

        // Filter out already assigned numbers
        const availableNumbers = twilioNumbers.filter(num => !assignedSids.includes(num.sid));

        res.status(200).json({ success: true, data: availableNumbers });
    } catch (error) {
        console.error('Twilio existing numbers error:', error);
        res.status(500).json({ success: false, msg: error.message || 'Failed to fetch existing numbers.' });
    }
};

// @desc    Assign existing Twilio number
// @route   POST /api/twilio/assign-existing-number
// @access  Private
exports.assignExistingNumber = async (req, res) => {
    const { sid, phoneNumber } = req.body;
    try {
        // Check if number already exists in our database
        const existingNumber = await PhoneNumber.findOne({ sid, user: req.user.id });
        if (existingNumber) {
            return res.status(400).json({ success: false, msg: 'This number is already assigned.' });
        }

        const newPhoneNumber = await PhoneNumber.create({
            user: req.user.id,
            sid: sid,
            number: phoneNumber,
            status: 'active',
            healthScore: 85,
            callsLastHour: 0,
            lastUsedTimestamp: Date.now(),
            voicemailDetection: true,
            attestationStatus: 'unverified'
        });

        // Auto-configure webhooks for the assigned number
        const settings = await Setting.findOne({ user: req.user.id });
        if (settings && settings.defaultTwilioSid && settings.defaultTwilioAuthToken) {
            try {
                const client = twilio(settings.defaultTwilioSid, settings.defaultTwilioAuthToken);
                // [Hydrogen 4] Original: const apiUrl = process.env.API_URL || (process.env.PUBLIC_APP_URL ? `${process.env.PUBLIC_APP_URL}/api` : "http://localhost:5000/api");
                const apiUrl = getPublicApiUrl();

                await client.incomingPhoneNumbers(sid).update({
                    voiceUrl: `${apiUrl}/twilio/incoming-call`,
                    voiceMethod: 'POST',
                    smsUrl: `${apiUrl}/twilio/incoming-sms`,
                    smsMethod: 'POST',
                    statusCallback: `${apiUrl}/twilio/call-status`,
                    statusCallbackMethod: 'POST'
                });

                console.log(`[Twilio Assign] Webhook configured automatically for ${phoneNumber}`);
            } catch (webhookError) {
                console.error(`[Twilio Assign] Failed to configure webhook for ${phoneNumber}:`, webhookError.message);
                // Don't fail the assignment if webhook config fails
            }
        }

        res.status(201).json({
            success: true,
            data: newPhoneNumber,
            message: 'Number assigned and webhooks configured automatically'
        });
    } catch (error) {
        console.error('Twilio assign existing number error:', error);
        res.status(500).json({ success: false, msg: error.message || 'Failed to assign existing number.' });
    }
};

// @desc    Handle incoming calls (auto-answer with AI)
// @route   POST /api/twilio/incoming-call
// @access  Public (Webhook)
exports.handleIncomingCall = async (req, res) => {
    console.log(`[Twilio Incoming] === INCOMING CALL WEBHOOK ===`);
    console.log(`[Twilio Incoming] Headers:`, req.headers);
    console.log(`[Twilio Incoming] Body:`, req.body);
    console.log(`[Twilio Incoming] =============================`);

    const { CallSid, From, To, CallStatus } = req.body;

    // [Hydrogen 4] Handle inbound calls redirected from CloudDialer (?apiKey=...&agentId=...)
    if (req.query.apiKey) {
        try {
            const { tenant, agent } = await resolveDialerTenantAndAgent(req.query.apiKey, req.query.agentId);
            if (!tenant || !agent) {
                const errTwiml = new twilio.twiml.VoiceResponse();
                errTwiml.say('Our AI assistant is temporarily unavailable. Goodbye.');
                errTwiml.hangup();
                res.type('text/xml');
                return res.send(errTwiml.toString());
            }
            return await respondWithDialerAiCall({
                tenant,
                targetAgent: agent,
                from: req.query.from || From,
                to: req.query.to || To,
                callSid: CallSid,
                direction: 'Inbound',
                res,
            });
        } catch (dialerInboundErr) {
            console.error('[Twilio Incoming][Hydrogen 4] Dialer redirect error:', dialerInboundErr.message);
            const errTwiml = new twilio.twiml.VoiceResponse();
            errTwiml.say('Service unavailable. Goodbye.');
            errTwiml.hangup();
            res.type('text/xml');
            return res.send(errTwiml.toString());
        }
    }

    try {
        // Find the phone number in our database to get associated branding profile
        console.log(`[Twilio Incoming] Looking for phone number: ${To}`);
        const phoneNumber = await PhoneNumber.findOne({
            $or: [
                { number: To },
                { number: To.replace('+1', '') },
                { number: To.replace('+', '') }
            ]
        });
        console.log(`[Twilio Incoming] Phone number found:`, phoneNumber ? `${phoneNumber.number} (User: ${phoneNumber.user})` : 'Not found');
        if (!phoneNumber) {
            console.log(`[Twilio Incoming] Phone number ${To} not found in database`);
            const twiml = new twilio.twiml.VoiceResponse();
            twiml.say('This number is not configured. Goodbye.');
            twiml.hangup();
            res.type('text/xml');
            return res.send(twiml.toString());
        }

        // Get user's default agent and branding profile
        console.log(`[Twilio Incoming] Looking for agent and branding profile for user: ${phoneNumber.user}`);
        let defaultAgent = await AIAgent.findOne({ user: phoneNumber.user }).sort({ createdAt: -1 });
        let brandingProfile = await BrandingProfile.findOne({ user: phoneNumber.user }).sort({ createdAt: -1 });

        console.log(`[Twilio Incoming] Agent found:`, defaultAgent ? defaultAgent.name : 'Not found');
        console.log(`[Twilio Incoming] Branding profile found:`, brandingProfile ? brandingProfile.companyName : 'Not found');

        if (!defaultAgent || !brandingProfile) {
            console.log(`[Twilio Incoming] No agent or branding profile found for user ${phoneNumber.user}`);
            const twiml = new twilio.twiml.VoiceResponse();
            twiml.say('Service temporarily unavailable. Please call back later.');
            twiml.hangup();
            res.type('text/xml');
            return res.send(twiml.toString());
        }

        // Create or find debtor record for incoming caller
        let debtor = await Debtor.findOne({ phone1: From });
        if (!debtor) {
            // Find or create a default portfolio for incoming callers
            const Portfolio = require('../models/Portfolio');
            let defaultPortfolio = await Portfolio.findOne({
                user: phoneNumber.user,
                name: 'Incoming Calls'
            });

            if (!defaultPortfolio) {
                defaultPortfolio = await Portfolio.create({
                    user: phoneNumber.user,
                    name: 'Incoming Calls',
                    description: 'Auto-created portfolio for incoming call contacts',
                    brandingProfileId: brandingProfile._id,
                    status: 'Active'
                });
            }

            // Create new debtor record for unknown caller
            debtor = await Debtor.create({
                user: phoneNumber.user,
                portfolio: defaultPortfolio._id,
                firstName: 'Unknown',
                lastName: 'Caller',
                fullname: 'Unknown Caller',
                phone1: From,
                status: 'Active',
                interactionHistory: []
            });
        }

        console.log(`[Vapi Incoming] 🚀 TRYING VAPI AI FOR INCOMING CALL`);
        console.log(`[Vapi Incoming] Agent: ${defaultAgent.name}`);
        console.log(`[Vapi Incoming] Caller: ${debtor.fullname}`);
        console.log(`[Vapi Incoming] From: ${From} To: ${To}`);

        // Try Vapi AI first
        try {
            const vapiService = require('../services/vapiService');

            // Create Vapi Assistant for incoming call
            console.log(`[Vapi Incoming] 🤖 Creating Vapi assistant...`);
            const assistant = await vapiService.createAssistant(defaultAgent, debtor, brandingProfile);

            if (assistant && assistant.id) {
                console.log(`[Vapi Incoming] ✅ Assistant created: ${assistant.id}`);

                // Transfer call to Vapi
                console.log(`[Vapi Incoming] 📞 Transferring to Vapi...`);
                const vapiCall = await vapiService.makeCall(assistant.id, From, process.env.VAPI_PHONE_NUMBER_ID);

                if (vapiCall && vapiCall.id) {
                    console.log(`[Vapi Incoming] ✅ VAPI INCOMING CALL SUCCESS!`);
                    console.log(`[Vapi Incoming] 📞 Call ID: ${vapiCall.id}`);

                    // Create live call record
                    await LiveCall.create({
                        user: phoneNumber.user,
                        debtorName: `${debtor.firstName} ${debtor.lastName}`,
                        agent: defaultAgent.name,
                        status: 'Connected',
                        timestamp: Date.now()
                    });

                    // Broadcast incoming call to live dashboard
                    broadcastUpdate({
                        type: 'incoming_call',
                        data: {
                            id: vapiCall.id,
                            debtorName: `${debtor.firstName} ${debtor.lastName}`,
                            agent: defaultAgent.name,
                            status: 'Connected',
                            direction: 'Inbound',
                            provider: 'Vapi',
                            from: From,
                            to: To,
                            timestamp: Date.now()
                        }
                    });

                    // Schedule cleanup
                    setTimeout(async () => {
                        try {
                            await vapiService.deleteAssistant(assistant.id);
                            console.log(`[Vapi Incoming] 🧹 Assistant cleaned up: ${assistant.id}`);
                        } catch (error) {
                            console.error(`[Vapi Incoming] Cleanup error:`, error.message);
                        }
                    }, 300000); // 5 minutes

                    // Hangup original call since Vapi will handle it
                    const twiml = new twilio.twiml.VoiceResponse();
                    twiml.say('Connecting you to our AI assistant.');
                    twiml.hangup();
                    res.type('text/xml');
                    return res.send(twiml.toString());
                }
            }

            throw new Error('Vapi call failed');

        } catch (vapiError) {
            console.log(`[Vapi Incoming] ❌ VAPI FAILED, FALLING BACK TO GEMINI`);
            console.log(`[Vapi Incoming] Error: ${vapiError.message}`);

            // Fallback to original Gemini AI implementation
            // Generate AI greeting using agent's system prompt
            const { ai: greetingAi, model: greetingModel } = await getGeminiClientAndModel(defaultAgent?.user);
            const greetingClient = greetingAi || getAiClientForKey(process.env.API_KEY || process.env.GEMINI_API_KEY);
            if (!greetingClient) {
                throw new Error('Gemini API key not configured for incoming call greeting');
            }

            let greeting = 'Hello, thank you for calling. How can I help you today?';

            try {
                const greetingPrompt = `
                    You are ${defaultAgent.name}, ${defaultAgent.configuration?.systemPrompt || 'a professional AI assistant'}.
                    
                    Company: ${brandingProfile.companyName}
                    Phone: ${brandingProfile.phoneNumber}
                    
                    Generate a natural phone greeting (under 25 words) that:
                    1. Uses your persona and role
                    2. Welcomes the caller professionally
                    3. Mentions the company name
                    4. Asks how you can help
                    
                    Generate only the greeting text:
                `;

                const greetingResult = await greetingClient.models.generateContent({
                    // [Hydrogen 4] Original: model: 'gemini-2.5-flash',
                    model: greetingModel || DEFAULT_GEMINI_MODEL,
                    contents: greetingPrompt
                });

                greeting = greetingResult.text.trim().replace(/["']/g, '');
                console.log(`[Twilio Incoming] AI Generated Greeting: "${greeting}"`);

            } catch (error) {
                console.log(`[Twilio Incoming] AI greeting failed, using fallback`);
                // Fallback to system prompt based greeting
                if (defaultAgent.configuration && defaultAgent.configuration.systemPrompt) {
                    greeting = defaultAgent.configuration.systemPrompt
                        .replace(/{branding.companyName}/g, brandingProfile.companyName)
                        .replace(/{branding.phoneNumber}/g, brandingProfile.phoneNumber)
                        .split('.')[0] + '. How can I help you today?';
                }
            }

            // Get voice configuration from agent
            let voiceConfig = { voice: 'alice', language: 'en-US' };

            if (defaultAgent.configuration.voiceLibraryId) {
                try {
                    const VoiceLibrary = require('../models/VoiceLibrary');
                    const voiceEntry = await VoiceLibrary.findById(defaultAgent.configuration.voiceLibraryId);
                    if (voiceEntry) {
                        if (voiceEntry.voiceProvider === 'Twilio' && voiceEntry.voiceId) {
                            voiceConfig.voice = voiceEntry.voiceId;
                            voiceConfig.language = voiceEntry.languageTag;
                        }
                    }
                } catch (error) {
                    console.error(`[Twilio Incoming] Voice config error:`, error);
                }
            }

            // [Hydrogen 4] Original: const apiUrl = process.env.API_URL || (process.env.PUBLIC_APP_URL ? `${process.env.PUBLIC_APP_URL}/api` : "http://localhost:5000/api");
            const apiUrl = getPublicApiUrl();

            // Create live call record
            await LiveCall.create({
                user: phoneNumber.user,
                debtorName: `${debtor.firstName} ${debtor.lastName}`,
                agent: defaultAgent.name,
                status: 'Connected',
                timestamp: Date.now()
            });

            // Broadcast incoming call to live dashboard
            broadcastUpdate({
                type: 'incoming_call',
                data: {
                    id: CallSid,
                    debtorName: `${debtor.firstName} ${debtor.lastName}`,
                    agent: defaultAgent.name,
                    status: 'Connected',
                    direction: 'Inbound',
                    provider: 'Gemini',
                    from: From,
                    to: To,
                    timestamp: Date.now()
                }
            });

            // Auto-answer with AI response
            const twiml = new twilio.twiml.VoiceResponse();
            twiml.say({ language: voiceConfig.language }, 'This call is recorded for quality assurance.');
            twiml.say({ voice: voiceConfig.voice, language: voiceConfig.language }, greeting);
            twiml.gather({
                input: 'speech',
                action: `${apiUrl}/twilio/voice/interaction?debtorId=${debtor._id}&agentId=${defaultAgent._id}&brandingProfileId=${brandingProfile._id}`,
                timeout: 4,
                speechTimeout: 'auto',
                language: voiceConfig.language
            });

            console.log(`[Twilio Incoming] Fallback: Auto-answered call from ${From} with Gemini AI`);

            res.type('text/xml');
            res.send(twiml.toString());
        }

    } catch (error) {
        console.error('[Twilio Incoming] Error handling incoming call:', error);
        const twiml = new twilio.twiml.VoiceResponse();
        twiml.say('We are experiencing technical difficulties. Please try again later.');
        twiml.hangup();
        res.type('text/xml');
        res.send(twiml.toString());
    }
};

// @desc    Configure webhook for phone number
// @route   POST /api/twilio/configure-webhook/:phoneNumberId
// @access  Private
exports.configureWebhook = async (req, res) => {
    try {
        const phoneNumber = await PhoneNumber.findById(req.params.phoneNumberId);

        if (!phoneNumber || phoneNumber.user.toString() !== req.user.id) {
            return res.status(404).json({ success: false, msg: 'Phone number not found or not authorized.' });
        }

        const settings = await Setting.findOne({ user: req.user.id });
        if (!settings || !settings.defaultTwilioSid || !settings.defaultTwilioAuthToken) {
            return res.status(400).json({ success: false, msg: 'Default Twilio credentials are not configured in settings.' });
        }

        const client = twilio(settings.defaultTwilioSid, settings.defaultTwilioAuthToken);
        // [Hydrogen 4] Original: const apiUrl = process.env.API_URL || (process.env.PUBLIC_APP_URL ? `${process.env.PUBLIC_APP_URL}/api` : "http://localhost:5000/api");
        const apiUrl = getPublicApiUrl();

        // Update the phone number's webhook URL for incoming calls and SMS
        await client.incomingPhoneNumbers(phoneNumber.sid).update({
            voiceUrl: `${apiUrl}/twilio/incoming-call`,
            voiceMethod: 'POST',
            smsUrl: `${apiUrl}/twilio/incoming-sms`,
            smsMethod: 'POST',
            statusCallback: `${apiUrl}/twilio/call-status`,
            statusCallbackMethod: 'POST'
        });

        res.status(200).json({
            success: true,
            message: 'Webhook configured successfully for incoming calls and SMS',
            callWebhookUrl: `${apiUrl}/twilio/incoming-call`,
            smsWebhookUrl: `${apiUrl}/twilio/incoming-sms`
        });
    } catch (error) {
        console.error('Webhook configuration error:', error);
        res.status(500).json({ success: false, msg: error.message || 'Failed to configure webhook.' });
    }
};

// @desc    Handle incoming SMS (auto-reply with AI)
// @route   POST /api/twilio/incoming-sms
// @access  Public (Webhook)
exports.handleIncomingSms = async (req, res) => {
    console.log(`[Twilio SMS] === INCOMING SMS WEBHOOK ===`);
    console.log(`[Twilio SMS] Headers:`, req.headers);
    console.log(`[Twilio SMS] Body:`, req.body);
    console.log(`[Twilio SMS] =============================`);

    const { MessageSid, From, To, Body } = req.body;

    try {
        // Find the phone number in our database
        const phoneNumber = await PhoneNumber.findOne({
            $or: [
                { number: To },
                { number: To.replace('+1', '') },
                { number: To.replace('+', '') }
            ]
        });

        if (!phoneNumber) {
            console.log(`[Twilio SMS] Phone number ${To} not found in database`);
            return res.status(200).send('OK'); // Don't reply to unknown numbers
        }

        // Get user's agent and branding profile
        const [defaultAgent, brandingProfile] = await Promise.all([
            AIAgent.findOne({ user: phoneNumber.user }).sort({ createdAt: -1 }),
            BrandingProfile.findOne({ user: phoneNumber.user }).sort({ createdAt: -1 })
        ]);

        if (!defaultAgent || !brandingProfile) {
            console.log(`[Twilio SMS] No agent or branding profile found`);
            return res.status(200).send('OK');
        }

        // Create or find debtor record
        let debtor = await Debtor.findOne({
            $or: [
                { phone1: From },
                { phone2: From },
                { phone3: From }
            ]
        });

        if (!debtor) {
            // Find or create a default portfolio for SMS users
            const Portfolio = require('../models/Portfolio');
            let defaultPortfolio = await Portfolio.findOne({
                user: phoneNumber.user,
                name: 'SMS Contacts'
            });

            if (!defaultPortfolio) {
                defaultPortfolio = await Portfolio.create({
                    user: phoneNumber.user,
                    name: 'SMS Contacts',
                    description: 'Auto-created portfolio for SMS conversations',
                    brandingProfileId: brandingProfile._id,
                    status: 'Active'
                });
            }

            debtor = await Debtor.create({
                user: phoneNumber.user,
                portfolio: defaultPortfolio._id,
                firstName: 'SMS',
                lastName: 'User',
                fullname: 'SMS User',
                phone1: From,
                status: 'Active',
                interactionHistory: []
            });
        }

        console.log(`[Twilio SMS] Processing SMS from ${From}: "${Body}"`);

        // --- SMS OPT-OUT COMPLIANCE (TCPA) ---
        const optOutKeywords = ['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT'];
        const helpKeywords = ['HELP', 'INFO'];
        const messageBody = Body?.trim().toUpperCase();

        if (helpKeywords.includes(messageBody)) {
            const client = twilio(brandingProfile.twilioSid, brandingProfile.twilioAuthToken);
            try {
                const helpReply = `${brandingProfile.companyName}: For help with your account, call ${brandingProfile.phoneNumber}. Reply STOP to unsubscribe. Msg&data rates may apply.`;
                await client.messages.create({ to: From, from: To, body: helpReply });

                debtor.interactionHistory.push({
                    type: 'SMS',
                    direction: 'Inbound',
                    status: 'Completed',
                    content: `HELP REQUEST: ${Body} -> Sent compliance response.`,
                    timestamp: new Date()
                });
                await debtor.save();

                return res.status(200).send('OK');
            } catch (err) {
                console.error(`[Twilio SMS] Error sending HELP confirmation:`, err);
            }
        }

        if (optOutKeywords.includes(messageBody)) {
            // 1. Mark debtor as opted out
            debtor.smsOptOut = true;
            debtor.smsOptOutDate = new Date();
            debtor.smsOptOutMessage = messageBody;
            debtor.status = 'Cease and Desist';

            debtor.interactionHistory.push({
                type: 'SMS',
                direction: 'Inbound',
                status: 'Completed',
                content: `OPT OUT RECEIVED: ${Body}`,
                timestamp: new Date()
            });
            await debtor.save();

            // 2. Send TCPA-compliant confirmation (one final allowed message)
            const client = twilio(brandingProfile.twilioSid, brandingProfile.twilioAuthToken);
            try {
                await client.messages.create({
                    to: From,
                    from: To,
                    body: 'You have been unsubscribed and will receive no further messages. Reply HELP for help.'
                });
            } catch (twilioErr) {
                console.error('[Twilio SMS] Failed to send opt-out confirmation', twilioErr);
            }

            // 3. Push opt-out event to CRM bridge
            try {
                const { postOutcomeTocrm, Outcomes } = require('../services/crmBridgeService');
                if (debtor.tenant) {
                    const TenantModel = require('../models/Tenant');
                    const tenantDoc = await TenantModel.findById(debtor.tenant).lean();
                    if (tenantDoc) {
                        await postOutcomeTocrm(tenantDoc, Outcomes.dncFlagged({
                            contactId: debtor._id?.toString(),
                            externalId: debtor.accountnumber,
                            channel: 'sms',
                            trigger: messageBody,
                            flaggedBy: 'tier2_supervisor'
                        }));
                    }
                }
            } catch (dcErr) {
                console.warn('[Twilio SMS] CRM opt-out push failed', dcErr.message);
            }

            return res.status(200).send('OK');
        }

        // Generate AI response using Gemini with agent's system prompt + failover
        // Get conversation history for context
        const recentSms = debtor.interactionHistory
            .filter(h => h.type === 'SMS')
            .slice(-5)
            .map(h => `${h.direction}: ${h.content}`)
            .join('\n');

        const prompt = `
            You are ${defaultAgent.name}, ${defaultAgent.configuration?.systemPrompt || 'a professional AI assistant'}.
            
            Company: ${brandingProfile.companyName}
            Phone: ${brandingProfile.phoneNumber}
            
            Customer Details:
            - Name: ${debtor.firstName} ${debtor.lastName}
            - Phone: ${debtor.phone1}
            - Balance: ${debtor.currentbalance ? '$' + debtor.currentbalance : 'Unknown'}
            
            Recent SMS History:
            ${recentSms || 'No previous messages'}
            
            Current Customer Message: "${Body}"
            
            Instructions:
            1. Use your persona and system prompt to respond naturally
            2. Keep response under 160 characters for SMS
            3. Be helpful and professional
            4. If they need account details, direct them to call ${brandingProfile.phoneNumber}
            5. Handle their specific question or concern
            6. Don't use generic responses - be contextual
            
            Generate a personalized SMS response:
        `;

        const { ai: smsAi, model: smsModel } = await getGeminiClientAndModel(debtor?.user || defaultAgent?.user);
        const smsClient = smsAi || getAiClientForKey(process.env.API_KEY || process.env.GEMINI_API_KEY);
        if (!smsClient) {
            throw new Error('Gemini API key not configured for incoming SMS');
        }
        const result = await smsClient.models.generateContent({
            // [Hydrogen 4] Original: model: 'gemini-2.5-flash',
            model: smsModel || DEFAULT_GEMINI_MODEL,
            contents: prompt
        });

        const aiResponse = result.text.trim();
        console.log(`[Twilio SMS] AI Response: "${aiResponse}"`);

        // Send AI response back via SMS (with error handling)
        let responseMessage = null;
        try {
            const client = twilio(brandingProfile.twilioSid, brandingProfile.twilioAuthToken);

            responseMessage = await client.messages.create({
                body: aiResponse,
                from: To,
                to: From
            });

            console.log(`[Twilio SMS] AI reply sent: ${responseMessage.sid}`);
        } catch (smsError) {
            console.error(`[Twilio SMS] Failed to send SMS reply:`, smsError.message);
            console.log(`[Twilio SMS] SMS received and logged, but reply failed due to permissions`);
        }

        // Log the conversation (always log incoming, only log outgoing if sent successfully)
        const interactions = [
            {
                type: 'SMS',
                direction: 'Inbound',
                status: 'Received',
                content: Body,
                timestamp: new Date()
            }
        ];

        if (responseMessage) {
            interactions.push({
                type: 'SMS',
                direction: 'Outbound',
                status: 'Sent',
                content: aiResponse,
                metadata: { sid: responseMessage.sid, agentName: defaultAgent.name },
                timestamp: new Date()
            });
        }

        await debtor.addInteraction(...interactions);
        await debtor.save();

        // Create live SMS records (always create inbound, only create outbound if sent)
        const liveSmsPromises = [
            LiveSms.create({
                user: phoneNumber.user,
                debtorName: `${debtor.firstName} ${debtor.lastName}`,
                direction: 'inbound',
                message: Body,
                timestamp: Date.now(),
                status: 'received'
            })
        ];

        if (responseMessage) {
            liveSmsPromises.push(
                LiveSms.create({
                    user: phoneNumber.user,
                    debtorName: `${debtor.firstName} ${debtor.lastName}`,
                    direction: 'outbound',
                    message: aiResponse,
                    timestamp: Date.now(),
                    status: 'sent'
                })
            );
        }

        await Promise.all(liveSmsPromises);

        // Broadcast to live dashboard (always broadcast incoming, only broadcast reply if sent)
        const broadcastData = {
            type: 'sms_conversation',
            data: {
                from: From,
                to: To,
                userMessage: Body,
                agent: defaultAgent.name,
                timestamp: Date.now()
            }
        };

        if (responseMessage) {
            broadcastData.data.aiResponse = aiResponse;
        }

        broadcastUpdate(broadcastData);

        res.status(200).send('OK');

    } catch (error) {
        console.error('[Twilio SMS] Error handling incoming SMS:', error);
        res.status(200).send('OK'); // Always return OK to Twilio
    }
};

// @desc    Handle Twilio recording status callback
// @route   POST /api/twilio/recording-status
// @access  Public
exports.handleRecordingStatus = async (req, res) => {
    const { CallSid, RecordingUrl, RecordingStatus, CallStatus, CallDuration } = req.body;
    console.log(`[Twilio Webhook] Received recording status for CallSid: ${CallSid}, Status: ${RecordingStatus}`);

    if (RecordingStatus === 'completed' && RecordingUrl) {
        try {
            // Find the corresponding call report by the CallSid and update it
            // This assumes the CallReport was created when the call initiated
            const updatedReport = await CallReport.findOneAndUpdate(
                { callSid: CallSid },
                {
                    $set: {
                        audioUrl: RecordingUrl,
                        // Only update outcome/duration if not already set by call-status
                        ...(CallStatus ? { outcome: CallStatus } : {}),
                        ...(CallDuration ? { duration: parseInt(CallDuration) } : {})
                    }
                },
                { new: true }
            );

            if (updatedReport) {
                console.log(`[Twilio Webhook] Successfully updated CallReport ${updatedReport.id} with recording URL.`);
            } else {
                console.warn(`[Twilio Webhook] Could not find a CallReport for CallSid: ${CallSid}`);
            }

        } catch (error) {
            console.error(`[Twilio Webhook] Error updating CallReport for CallSid: ${CallSid}`, error);
        }
    }

    res.status(200).send('OK');
};

// @desc    Generate ElevenLabs audio for TwiML
// @route   GET /api/twilio/elevenlabs-audio/:voiceId
// @access  Public (Webhook)
exports.generateElevenLabsAudio = async (req, res) => {
    const { voiceId } = req.params;
    const { text } = req.query;

    try {
        if (!text || !voiceId) {
            return res.status(400).send('Missing text or voiceId');
        }

        console.log(`[ElevenLabs] Generating audio for voice: ${voiceId}, text: "${text}"`);

        const audioResult = await elevenLabsService.generateSpeech(text, voiceId);

        res.set({
            'Content-Type': 'audio/mpeg',
            'Content-Length': audioResult.audioData.length,
            'Cache-Control': 'public, max-age=3600'
        });

        res.send(audioResult.audioData);

    } catch (error) {
        console.error('[ElevenLabs] Audio generation failed:', error);
        // Fallback to Twilio TTS
        const twiml = new twilio.twiml.VoiceResponse();
        twiml.say(text);
        res.type('text/xml');
        res.send(twiml.toString());
    }
};

// @desc    Create TwiML App
// @route   POST /api/twilio/create-twiml-app
// @access  Private
exports.createTwimlApp = async (req, res) => {
    const { friendlyName } = req.body;
    try {
        const settings = await Setting.findOne({ user: req.user.id });
        if (!settings || !settings.defaultTwilioSid || !settings.defaultTwilioAuthToken) {
            return res.status(400).json({ success: false, msg: 'Default Twilio credentials are not configured in settings.' });
        }

        const client = twilio(settings.defaultTwilioSid, settings.defaultTwilioAuthToken);
        // [Hydrogen 4] Original: const apiUrl = process.env.API_URL || (process.env.PUBLIC_APP_URL ? `${process.env.PUBLIC_APP_URL}/api` : "http://localhost:5000/api");
        const apiUrl = getPublicApiUrl();

        const twimlApp = await client.applications.create({
            friendlyName: friendlyName || `ARC-AI-${req.user.id}`,
            voiceUrl: `${apiUrl}/twilio/voice`,
            voiceMethod: 'POST',
            smsUrl: `${apiUrl}/twilio/incoming-sms`,
            smsMethod: 'POST',
            statusCallback: `${apiUrl}/twilio/call-status`,
            statusCallbackMethod: 'POST'
        });

        res.status(201).json({
            success: true,
            data: twimlApp,
            message: 'TwiML App created successfully'
        });
    } catch (error) {
        console.error('TwiML App creation error:', error);
        res.status(500).json({ success: false, msg: error.message || 'Failed to create TwiML App.' });
    }
};

// @desc    Auto-assign TwiML App to phone number
// @route   POST /api/twilio/assign-twiml-app
// @access  Private
exports.assignTwimlAppToNumber = async (req, res) => {
    const { phoneNumber, twimlAppSid } = req.body;
    try {
        const settings = await Setting.findOne({ user: req.user.id });
        if (!settings || !settings.defaultTwilioSid || !settings.defaultTwilioAuthToken) {
            return res.status(400).json({ success: false, msg: 'Twilio credentials not configured.' });
        }

        const client = twilio(settings.defaultTwilioSid, settings.defaultTwilioAuthToken);
        // [Hydrogen 4] Original: const apiUrl = process.env.API_URL || (process.env.PUBLIC_APP_URL ? `${process.env.PUBLIC_APP_URL}/api` : "http://localhost:5000/api");
        const apiUrl = getPublicApiUrl();

        // Update phone number with TwiML app or direct URLs
        const updatedNumber = await client.incomingPhoneNumbers(phoneNumber).update({
            voiceApplicationSid: twimlAppSid || undefined,
            voiceUrl: twimlAppSid ? undefined : `${apiUrl}/twilio/voice`,
            voiceMethod: 'POST',
            smsUrl: `${apiUrl}/twilio/incoming-sms`,
            smsMethod: 'POST',
            statusCallback: `${apiUrl}/twilio/call-status`,
            statusCallbackMethod: 'POST'
        });

        console.log(`[Twilio] Successfully assigned TwiML app to number: ${phoneNumber}`);

        res.status(200).json({
            success: true,
            data: updatedNumber,
            message: 'TwiML App assigned to phone number successfully'
        });
    } catch (error) {
        console.error('TwiML App assignment error:', error);
        res.status(500).json({ success: false, msg: error.message || 'Failed to assign TwiML App.' });
    }
};

// @desc    Auto-configure phone number when assigning from pool
// @route   POST /api/twilio/auto-configure-number
// @access  Private
exports.autoConfigurePhoneNumber = async (req, res) => {
    const { phoneNumberSid } = req.body;
    try {
        const settings = await Setting.findOne({ user: req.user.id });
        if (!settings || !settings.defaultTwilioSid || !settings.defaultTwilioAuthToken) {
            return res.status(400).json({ success: false, msg: 'Twilio credentials not configured.' });
        }

        const client = twilio(settings.defaultTwilioSid, settings.defaultTwilioAuthToken);
        // [Hydrogen 4] Original: const apiUrl = process.env.API_URL || (process.env.PUBLIC_APP_URL ? `${process.env.PUBLIC_APP_URL}/api` : "http://localhost:5000/api");
        const apiUrl = getPublicApiUrl();

        // Get or create TwiML app for this user
        let twimlApp;
        try {
            const apps = await client.applications.list({ limit: 50 });
            twimlApp = apps.find(app => app.friendlyName === `ARC-AI-${req.user.id}`);

            if (!twimlApp) {
                twimlApp = await client.applications.create({
                    friendlyName: `ARC-AI-${req.user.id}`,
                    voiceUrl: `${apiUrl}/twilio/voice`,
                    voiceMethod: 'POST',
                    voiceFallbackUrl: `${apiUrl}/twilio/voice`,
                    voiceFallbackMethod: 'POST',
                    smsUrl: `${apiUrl}/twilio/incoming-sms`,
                    smsMethod: 'POST',
                    smsFallbackUrl: `${apiUrl}/twilio/incoming-sms`,
                    smsFallbackMethod: 'POST',
                    statusCallback: `${apiUrl}/twilio/call-status`,
                    statusCallbackMethod: 'POST'
                });
                console.log(`[Twilio] Created new TwiML app: ${twimlApp.sid}`);
            }
        } catch (appError) {
            console.log('[Twilio] TwiML app creation failed, using direct URLs');
            twimlApp = null;
        }

        // Configure the phone number with direct URLs (no TwiML app)
        const updateConfig = {
            voiceUrl: `${apiUrl}/twilio/incoming-call`,
            voiceMethod: 'POST',
            smsUrl: `${apiUrl}/twilio/incoming-sms`,
            smsMethod: 'POST',
            statusCallback: `${apiUrl}/twilio/call-status`,
            statusCallbackMethod: 'POST',
            voiceApplicationSid: '' // Clear any existing TwiML app
        };

        const updatedNumber = await client.incomingPhoneNumbers(phoneNumberSid).update(updateConfig);

        console.log(`[Twilio] Auto-configured phone number: ${updatedNumber.phoneNumber}`);

        res.status(200).json({
            success: true,
            data: {
                phoneNumber: updatedNumber.phoneNumber,
                voiceUrl: updateConfig.voiceUrl,
                configured: true
            },
            message: 'Phone number configured successfully'
        });
    } catch (error) {
        console.error('Auto-configure phone number error:', error);
        res.status(500).json({ success: false, msg: error.message || 'Failed to configure phone number.' });
    }
};

// @desc    Handle incoming SMS status (carrier rejections, delivery)
// @route   POST /api/twilio/sms-status
// @access  Public (Webhook)
exports.handleSmsStatus = async (req, res) => {
    const { MessageStatus, MessageSid, To, From, ErrorCode } = req.body;

    if (MessageStatus === 'failed' || MessageStatus === 'undelivered') {
        console.log(`[Twilio SMS] ❌ Message ${MessageSid} to ${To} failed. Code: ${ErrorCode}`);

        try {
            const Debtor = require('../models/Debtor');
            const PhoneNumber = require('../models/PhoneNumber');
            const A2PCampaign = require('../models/A2PCampaign');

            const debtor = await Debtor.findOne({
                $or: [
                    { phone1: To },
                    { phone2: To },
                    { phone3: To }
                ]
            });

            if (debtor) {
                // If it's a hard carrier block like 30007 (Message Filtering) or 30008 (Unknown error)
                if (ErrorCode === '30007' || ErrorCode === '30008' || ErrorCode === '30034' || ErrorCode === '30041') {
                    debtor.interactionHistory.push({
                        type: 'System',
                        direction: 'Outbound',
                        status: 'Failed',
                        content: `Carrier blocked SMS due to suspected spam or A2P issue. Code: ${ErrorCode}`
                    });
                    // Consider pausing SMS for this debtor or campaign
                    debtor.smsOptOut = true; // Temporary protection to prevent reputation burn
                    debtor.smsOptOutMessage = `CARRIER_BLOCK_${ErrorCode}`;
                    await debtor.save();
                    console.log(`[Twilio SMS] Marked debtor ${debtor.fullname} as smsOptOut due to carrier block.`);
                }
            }

            if (From && (ErrorCode === '30007' || ErrorCode === '30034' || ErrorCode === '30041')) {
                // Update A2P campaign health
                const phoneNumberDoc = await PhoneNumber.findOne({ number: From });
                if (phoneNumberDoc && phoneNumberDoc.brandId) {
                    const campaign = await A2PCampaign.findOne({ brandId: phoneNumberDoc.brandId });
                    if (campaign) {
                        campaign.vettingScore = Math.max(0, campaign.vettingScore - 5);
                        // If rejected outright
                        if (ErrorCode === '30034') campaign.registrationStatus = 'REJECTED';
                        await campaign.save();
                        console.log(`[Twilio SMS] Decreased A2P vetting score for brand ${phoneNumberDoc.brandId} due to error ${ErrorCode}`);
                    }
                }
            }

        } catch (err) {
            console.error('[Twilio SMS] Error handling SMS status:', err);
        }
    }
    res.status(200).send('OK');
};



// ─── handleOutboundAnswered ───────────────────────────────────────────────────
// @desc    Handle outbound calls answered and routed from the SaaS Dialer
//          Called when dialer campaign has agentSimEnabled=true.
//          Query params: ?apiKey=<tenant-api-key>&agentId=<AIAgent._id>&campaignId=<id>
// @route   POST /api/twilio/outbound-answered
// @access  Public (Twilio webhook — called via Dialer redirect)
exports.handleOutboundAnswered = async (req, res) => {
    const { From, To, CallSid } = req.body;
    const { apiKey, agentId, campaignId } = req.query;

    console.log(`[Outbound-Answered] Call from dialer: CallSid=${CallSid}, agentId=${agentId}`);

    const twiml = new twilio.twiml.VoiceResponse();

    if (!apiKey || !agentId) {
        console.error('[Outbound-Answered] Missing apiKey or agentId in query params');
        twiml.say('Configuration error. Goodbye.');
        twiml.hangup();
        res.type('text/xml');
        return res.send(twiml.toString());
    }

    try {
        // [Hydrogen 4] Original used wrong tenant.user || tenant.owner fields and un-scoped fallback:
        // const Tenant = require('../models/Tenant');
        // const tenant = await Tenant.findOne({ apiKey }).select('+apiKey');
        // if (!tenant) {
        //     console.error('[Outbound-Answered] Invalid API key — tenant not found');
        //     twiml.say('Service unavailable. Goodbye.');
        //     twiml.hangup();
        //     res.type('text/xml');
        //     return res.send(twiml.toString());
        // }
        // const agent = await AIAgent.findOne({ _id: agentId, user: tenant.user || tenant.owner }).lean();
        // if (!agent) {
        //     const fallbackAgent = await AIAgent.findOne().sort({ createdAt: -1 }).lean();
        //     ...
        // }
        // const targetAgent = agent || await AIAgent.findOne().sort({ createdAt: -1 }).lean();
        // const brandingProfile = await BrandingProfile.findOne({ user: targetAgent.user }).sort({ createdAt: -1 }).lean();

        const { tenant, agent: targetAgent } = await resolveDialerTenantAndAgent(apiKey, agentId);
        if (!tenant) {
            console.error('[Outbound-Answered] Invalid API key — tenant not found');
            twiml.say('Service unavailable. Goodbye.');
            twiml.hangup();
            res.type('text/xml');
            return res.send(twiml.toString());
        }
        if (!targetAgent) {
            console.error('[Outbound-Answered] No AI agent found for tenant:', tenant._id);
            twiml.say('Our AI agents are unavailable. Goodbye.');
            twiml.hangup();
            res.type('text/xml');
            return res.send(twiml.toString());
        }

        return await respondWithDialerAiCall({
            tenant,
            targetAgent,
            from: req.query.from || From,
            to: req.query.to || To,
            callSid: CallSid,
            direction: 'Outbound',
            res,
        });

    } catch (error) {
        console.error('[Outbound-Answered] Error:', error.message);
        twiml.say('An error occurred. Goodbye.');
        twiml.hangup();
        res.type('text/xml');
        return res.send(twiml.toString());
    }
};

// ─── handleTransferStatus ─────────────────────────────────────────────────────
// @desc    Handles <Dial action="..."> callback when live human transfer fails/goes unanswered
// @route   POST /api/twilio/voice/transfer-status
// @access  Public (Twilio webhook)
exports.handleTransferStatus = async (req, res) => {
    const { DialCallStatus, CallSid } = req.body || {};
    const { apiKey, agentId, debtorId, brandingProfileId, from, reason } = req.query || {};
    const twiml = new twilio.twiml.VoiceResponse();

    if (DialCallStatus === 'completed' || DialCallStatus === 'answered') {
        twiml.hangup();
        res.type('text/xml');
        return res.send(twiml.toString());
    }

    try {
        const apiUrl = getPublicApiUrl();
        const interactionAction = escalationService.buildSignedTwilioActionUrl({
            apiUrl,
            routePath: '/twilio/voice/interaction',
            apiKey: apiKey || '',
            extraParams: {
                agentId: agentId || '',
                debtorId: debtorId || '',
                brandingProfileId: brandingProfileId || '',
                from: from || '',
            },
        });

        const gather = twiml.gather({
            input: 'speech',
            action: interactionAction,
            timeout: 6,
            speechTimeout: 'auto',
        });
        gather.say(
            { voice: 'Polly.Joanna-Neural' },
            'Our supervisor is currently assisting another client and could not pick up right away. I want to make sure you are treated respectfully and taken care of. Would you like me to schedule a guaranteed manager callback appointment for you right now?'
        );
        twiml.say({ voice: 'Polly.Joanna-Neural' }, 'Thank you for letting us know. A supervisor will review your call and reach out promptly. Goodbye.');
        twiml.hangup();

        if (CallSid) {
            await CallReport.findOneAndUpdate(
                { callSid: CallSid },
                { $push: { transcript: { speaker: 'AI', text: `[Human transfer ${DialCallStatus || 'unavailable'}] Offered respectful callback fallback.`, timestamp: 0 } } }
            ).catch(() => {});
        }
        console.log(`[TransferStatus] Dial status=${DialCallStatus} for CallSid=${CallSid} (reason=${reason || 'escalation'}) -> fallback active`);
    } catch (err) {
        console.error('[TransferStatus] Error:', err.message);
        twiml.say('Thank you for your patience. A specialist will follow up with you. Goodbye.');
        twiml.hangup();
    }

    res.type('text/xml');
    return res.send(twiml.toString());
};

exports.handleDialerCallEnded = async (req, res) => {
    try {
        const apiKey = req.headers['x-api-key'] || req.body?.apiKey;
        const { callSid, outcome, status, duration, recordingUrl } = req.body || {};
        if (!apiKey || !callSid) {
            return res.status(400).json({ success: false, error: 'X-Api-Key and callSid are required.' });
        }
        const { tenant } = await resolveDialerTenantAndAgent(apiKey, null);
        if (!tenant) {
            return res.status(401).json({ success: false, error: 'Invalid tenant API key.' });
        }

        const parsedDur = Number(duration) || 0;
        const rawState = String(outcome || status || '');
        const mappedOutcome = /completed/i.test(rawState)
            ? 'Completed'
            : /no-answer|busy|failed|cancel/i.test(rawState)
                ? 'Failed'
                : (rawState || 'Completed');
        const updateSet = { outcome: mappedOutcome };
        if (parsedDur > 0) updateSet.duration = parsedDur;
        if (recordingUrl) updateSet.audioUrl = recordingUrl;

        const report = await CallReport.findOneAndUpdate(
            { callSid, user: tenant.ownerUser },
            { $set: updateSet },
            { new: true }
        );
        await LiveCall.updateOne(
            { 'metadata.callSid': callSid },
            { $set: { status: mappedOutcome, duration: parsedDur, timestamp: Date.now() } }
        ).catch(() => {});

        if (report && !report.aiSupervisorScore) {
            auditTelecomCallReport({
                callReportId: report._id,
                userId: tenant.ownerUser,
                companyName: tenant.brand?.companyName || '',
            }).catch(() => {});
        }
        return res.status(200).json({ success: true, reportId: report?._id || null });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
};

// ─── handleDialerSmsReply ─────────────────────────────────────────────────────
// @desc    AI SMS endpoint for NovaDial Inbox (Auto-Reply OR "AI Suggest Reply")
// @route   POST /api/twilio/dialer-sms
// @access  Tenant API Key (X-Api-Key header)
exports.handleDialerSmsReply = async (req, res) => {
    try {
        const apiKey = req.headers['x-api-key'] || req.body?.apiKey;
        const { from, to, body, agentId, threadHistory = [] } = req.body || {};

        if (!apiKey || !body) {
            return res.status(400).json({ success: false, error: 'X-Api-Key and message body are required.' });
        }

        const { tenant, agent } = await resolveDialerTenantAndAgent(apiKey, agentId);
        if (!tenant || !agent) {
            return res.status(401).json({ success: false, error: 'Invalid tenant API key or AI agent not found.' });
        }

        const upperBody = String(body).trim().toUpperCase();
        const optOutWords = ['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT'];
        const helpWords = ['HELP', 'INFO'];
        const companyName = tenant.brand?.companyName || 'our team';

        if (optOutWords.includes(upperBody)) {
            return res.status(200).json({
                success: true,
                optOutDetected: true,
                intent: 'opt_out',
                reply: `You have been unsubscribed from ${companyName} messages and will receive no further texts. Reply HELP for support.`,
            });
        }

        if (helpWords.includes(upperBody)) {
            return res.status(200).json({
                success: true,
                optOutDetected: false,
                intent: 'help',
                reply: `${companyName}: Need assistance? Reply with your question or appointment preference, or reply STOP to opt out.`,
            });
        }

        const { Type } = require('@google/genai');
        const { decrypt } = require('../services/encryptionService');
        const userSetting = await Setting.findOne({ user: tenant.ownerUser }).lean();
        let geminiKey = process.env.API_KEY;
        if (tenant.encryptedKeys?.geminiApiKey) geminiKey = decrypt(tenant.encryptedKeys.geminiApiKey);
        else if (userSetting?.geminiApiKey) geminiKey = decrypt(userSetting.geminiApiKey);

        if (!geminiKey || geminiKey === 'dummy_api_key_to_prevent_crash') {
            return res.status(200).json({
                success: true,
                intent: 'reply',
                reply: `Thank you for messaging ${companyName}. Our team (${agent.name}) has received your note and will assist you shortly.`,
            });
        }

        const escalationCfg = await escalationService.resolveEscalationConfig({ agent, userId: tenant.ownerUser, tenant });
        const sheetContext = await escalationService.getSheetPromptContext(tenant.ownerUser);
        const opsPrompt = escalationService.buildAgentOperationalPrompt({ agent, escalationCfg, sheetContext });
        const historyStr = (Array.isArray(threadHistory) ? threadHistory.slice(-6) : [])
            .map(m => `${m.direction === 'outbound' ? 'Agent' : 'Contact'}: ${m.body || ''}`)
            .join('\n');

        const aiClient = getAiClientForKey(geminiKey);
        if (!aiClient) {
            return res.status(200).json({
                success: true,
                intent: 'reply',
                reply: `Thank you for messaging ${companyName}. Our team (${agent.name}) has received your note and will assist you shortly.`,
            });
        }
        const model = resolveGeminiModel(agent.configuration?.llmModel || userSetting?.geminiModel);
        const resp = await aiClient.models.generateContent({
            model: model || DEFAULT_GEMINI_MODEL,
            contents: `You are ${agent.name} for ${companyName}.\nInstructions: ${agent.configuration?.systemPrompt || 'Be helpful, concise, and polite.'}\n${opsPrompt}\n\nRecent SMS Thread:\n${historyStr || '(new thread)'}\nIncoming SMS from ${from || 'Customer'} (to DID ${to || ''}): "${body}"\nGenerate a helpful, concise SMS reply under 300 characters.`,
            config: {
                responseMimeType: 'application/json',
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        reply_text: { type: Type.STRING },
                        intent: { type: Type.STRING, enum: ['reply', 'book_appointment', 'escalate_human', 'opt_out'] },
                        appointment: {
                            type: Type.OBJECT,
                            properties: {
                                customerName: { type: Type.STRING },
                                customerEmail: { type: Type.STRING },
                                dateStr: { type: Type.STRING },
                                timeStr: { type: Type.STRING },
                                purpose: { type: Type.STRING },
                                notes: { type: Type.STRING },
                            },
                        },
                    },
                    required: ['reply_text', 'intent'],
                },
            },
        });

        const parsed = JSON.parse(resp.text.trim());
        let appointmentBooked = null;
        if (parsed.intent === 'book_appointment' && parsed.appointment?.dateStr) {
            appointmentBooked = await appointmentService.createAndSyncAppointment({
                userId: tenant.ownerUser,
                tenantId: tenant._id,
                agentId: agent._id?.toString(),
                agentName: agent.name,
                customerName: parsed.appointment.customerName || 'SMS Contact',
                customerPhone: from || 'Unknown',
                customerEmail: parsed.appointment.customerEmail || '',
                scheduledDateStr: parsed.appointment.dateStr,
                scheduledTimeStr: parsed.appointment.timeStr || '10:00',
                purpose: parsed.appointment.purpose || 'SMS Scheduled Appointment',
                notes: parsed.appointment.notes || body,
                source: 'ai_sms',
            }).catch(() => null);
        }

        if (parsed.intent === 'escalate_human') {
            Notification.create({
                user: tenant.ownerUser,
                type: 'escalation',
                icon: 'warning',
                title: 'SMS Escalation Requested',
                debtorName: from || 'SMS Contact',
                message: `SMS conversation from ${from} requires human attention: "${body.slice(0, 120)}"`,
                status: 'Unread',
                priority: 'High',
                createdAt: new Date().toISOString(),
            }).catch(() => {});
        }

        return res.status(200).json({
            success: true,
            optOutDetected: parsed.intent === 'opt_out',
            intent: parsed.intent,
            reply: parsed.reply_text,
            appointmentBooked,
        });
    } catch (error) {
        console.error('[DialerSMS] AI error:', error.message);
        return res.status(500).json({ success: false, error: error.message });
    }
};

// ─── handleAiVoiceTurn ────────────────────────────────────────────────────────
// @desc    JSON AI Voice Turn endpoint for non-Twilio carriers (e.g. Plivo <GetInput>)
// @route   POST /api/twilio/voice-turn
// @access  Tenant API Key (X-Api-Key header)
exports.handleAiVoiceTurn = async (req, res) => {
    try {
        const apiKey = req.headers['x-api-key'] || req.body?.apiKey;
        const { callSid, agentId, campaignId, from, to, speechText = '', isOpening = false } = req.body || {};
        if (!apiKey) {
            return res.status(400).json({ ok: false, error: 'X-Api-Key is required.' });
        }

        const { tenant, agent } = await resolveDialerTenantAndAgent(apiKey, agentId);
        if (!tenant || !agent) {
            return res.status(401).json({ ok: false, error: 'Invalid tenant API key or AI agent not found.' });
        }

        const [userSetting, escalationCfg, assignedTable, existingReport, brandProfile] = await Promise.all([
            Setting.findOne({ user: tenant.ownerUser }).lean().catch(() => null),
            escalationService.resolveEscalationConfig({ agent, userId: tenant.ownerUser, tenant }),
            appointmentService.resolveAppointmentTable({
                userId: tenant.ownerUser,
                tenantId: tenant._id,
                agentId: agent._id?.toString(),
                agentName: agent.name,
            }).catch(() => null),
            callSid ? CallReport.findOne({ callSid }).select('timestamp transcript').lean().catch(() => null) : Promise.resolve(null),
            BrandingProfile.findOne({ user: tenant.ownerUser }).sort({ createdAt: -1 }).select('companyName').lean().catch(() => null),
        ]);

        const rawBiz = brandProfile?.companyName || tenant.brand?.companyName || '';
        const companyName = /byocdialer/i.test(rawBiz)
            ? (tenant.brand?.companyName && !/byocdialer/i.test(tenant.brand.companyName) ? tenant.brand.companyName : 'our team')
            : (rawBiz || 'our team');
        const { resolveVoiceStack } = require('../config/vapiConfig');
        const voiceStack = resolveVoiceStack(agent, tenant);
        const pollyVoice = (voiceStack.ttsVoiceId && String(voiceStack.ttsVoiceId).startsWith('Polly.'))
            ? voiceStack.ttsVoiceId
            : 'Polly.Joanna-Neural';

        if (isOpening || !String(speechText || '').trim()) {
            const greeting = `Hello, this is ${agent.name || 'your AI assistant'} calling from ${companyName}. How can I help you today?`;
            if (callSid) {
                await CallReport.findOneAndUpdate(
                    { callSid },
                    {
                        $setOnInsert: {
                            user: tenant.ownerUser,
                            callSid,
                            debtorName: from || to || 'External Caller',
                            agentName: agent.name || 'AI Agent',
                            timestamp: new Date().toISOString(),
                            outcome: 'Connected',
                            duration: 0,
                            transcript: [{ speaker: 'AI', text: greeting, timestamp: 0 }],
                        },
                    },
                    { upsert: true }
                ).catch(() => {});
            }
            return res.status(200).json({ ok: true, intent: 'greeting', sayText: greeting, voice: pollyVoice });
        }

        const sheetOverride = appointmentService.getTableSheetOverride(assignedTable);
        const sheetContext = await escalationService.getSheetPromptContext(tenant.ownerUser, sheetOverride);
        const historyTurns = Array.isArray(existingReport?.transcript)
            ? existingReport.transcript.slice(-10).map(t => `${t.speaker === 'AI' ? agent.name : 'Caller'}: ${t.text}`).join('\n')
            : '';

        let aiReply = 'Thank you. Could you confirm your preferred date, time, and full name so I can finalize that for you?';
        let aiAction = 'continue';
        let apptPayload = null;

        try {
            const { Type } = require('@google/genai');
            const { decrypt } = require('../services/encryptionService');
            let geminiKey = process.env.API_KEY;
            if (tenant.encryptedKeys?.geminiApiKey) geminiKey = decrypt(tenant.encryptedKeys.geminiApiKey);
            else if (userSetting?.geminiApiKey) geminiKey = decrypt(userSetting.geminiApiKey);

            const aiClient = getAiClientForKey(geminiKey);
            if (aiClient) {
                const sysPrompt = agent.configuration?.systemPrompt || 'Be helpful, concise, and professional.';
                const configuredModel = userSetting?.geminiModel && userSetting.geminiModel.trim();
                const geminiModel = voiceStack.llmProvider === 'google'
                    ? resolveGeminiModel(voiceStack.llmModel || configuredModel)
                    : (configuredModel || DEFAULT_GEMINI_MODEL);
                const opsPrompt = escalationService.buildAgentOperationalPrompt({
                    agent,
                    escalationCfg,
                    sheetContext,
                    companyName,
                    tableName: assignedTable?.name || '',
                });
                const resp = await aiClient.models.generateContent({
                    model: geminiModel,
                    contents: `You are ${agent.name} representing ${companyName}.\nCore Instructions: ${sysPrompt}\n\n${opsPrompt}\n\nCONVERSATION SO FAR:\n${historyTurns || '(start of call)'}\n\nLatest Caller (${from || 'Customer'}) utterance: "${speechText}"\nRespond naturally in 1-2 brief spoken sentences.`,
                    config: {
                        temperature: 0.35,
                        maxOutputTokens: 200,
                        thinkingConfig: { thinkingBudget: 0 },
                        responseMimeType: 'application/json',
                        responseSchema: {
                            type: Type.OBJECT,
                            properties: {
                                response_text: { type: Type.STRING },
                                action: { type: Type.STRING, enum: ['continue', 'hangup', 'transfer_human', 'book_appointment', 'update_appointment', 'opt_out'] },
                                appointment: {
                                    type: Type.OBJECT,
                                    properties: {
                                        customerName: { type: Type.STRING },
                                        customerEmail: { type: Type.STRING },
                                        dateStr: { type: Type.STRING },
                                        timeStr: { type: Type.STRING },
                                        purpose: { type: Type.STRING },
                                        notes: { type: Type.STRING },
                                        status: { type: Type.STRING },
                                    },
                                },
                            },
                            required: ['response_text', 'action'],
                        },
                    },
                });
                if (resp?.text) {
                    const parsed = JSON.parse(resp.text.trim());
                    if (parsed.response_text) aiReply = parsed.response_text.trim();
                    if (parsed.action) aiAction = parsed.action;
                    if (parsed.appointment) apptPayload = parsed.appointment;
                }
            }
        } catch (aiErr) {
            console.warn('[VoiceTurn][Plivo] Gemini reply fallback:', aiErr.message);
        }

        if (callSid) {
            const elapsedSec = existingReport?.timestamp
                ? Math.max(1, Math.round((Date.now() - new Date(existingReport.timestamp).getTime()) / 1000))
                : 1;
            CallReport.findOneAndUpdate(
                { callSid },
                {
                    $setOnInsert: {
                        user: tenant.ownerUser,
                        callSid,
                        debtorName: from || to || 'External Caller',
                        agentName: agent.name || 'AI Agent',
                        timestamp: new Date().toISOString(),
                        outcome: aiAction === 'transfer_human' ? 'Escalated' : aiAction === 'opt_out' ? 'DNC Opt-Out' : 'Connected',
                    },
                    $set: { duration: elapsedSec },
                    $push: {
                        transcript: {
                            $each: [
                                { speaker: 'Debtor', text: speechText, timestamp: Math.max(0, elapsedSec - 1) },
                                { speaker: 'AI', text: aiReply, timestamp: elapsedSec },
                            ],
                        },
                    },
                },
                { upsert: true }
            ).catch(() => {});
        }

        if (aiAction === 'book_appointment' && apptPayload) {
            await appointmentService.createAndSyncAppointment({
                userId: tenant.ownerUser,
                tenantId: tenant._id,
                tableId: assignedTable?._id || null,
                agentId: agent._id?.toString(),
                agentName: agent.name || 'AI Agent',
                callSid: callSid || null,
                customerName: apptPayload.customerName || 'Caller',
                customerPhone: from || to || 'Unknown',
                customerEmail: apptPayload.customerEmail || '',
                scheduledDateStr: apptPayload.dateStr,
                scheduledTimeStr: apptPayload.timeStr,
                purpose: apptPayload.purpose || 'Scheduled Consultation',
                notes: apptPayload.notes || speechText,
                source: 'dialer_bridge',
            }).catch(() => {});
        } else if (aiAction === 'update_appointment' && apptPayload) {
            const existingAppt = await appointmentService.findLatestAppointmentForCaller({
                userId: tenant.ownerUser,
                callSid: callSid || null,
                customerPhone: from || '',
                tableId: assignedTable?._id || null,
            }).catch(() => null);
            if (existingAppt) {
                await appointmentService.updateAndSyncAppointment({
                    appointmentId: existingAppt._id,
                    userId: tenant.ownerUser,
                    updates: {
                        scheduledDateStr: apptPayload.dateStr,
                        scheduledTimeStr: apptPayload.timeStr,
                        status: apptPayload.status || 'rescheduled',
                        notes: apptPayload.notes || existingAppt.notes,
                    },
                }).catch(() => {});
            } else if (apptPayload.dateStr) {
                await appointmentService.createAndSyncAppointment({
                    userId: tenant.ownerUser,
                    tenantId: tenant._id,
                    tableId: assignedTable?._id || null,
                    agentId: agent._id?.toString(),
                    agentName: agent.name || 'AI Agent',
                    callSid: callSid || null,
                    customerName: apptPayload.customerName || 'Caller',
                    customerPhone: from || to || 'Unknown',
                    customerEmail: apptPayload.customerEmail || '',
                    scheduledDateStr: apptPayload.dateStr,
                    scheduledTimeStr: apptPayload.timeStr,
                    purpose: apptPayload.purpose || 'Rescheduled Appointment',
                    notes: apptPayload.notes || speechText,
                    source: 'dialer_bridge',
                }).catch(() => {});
            }
        }

        const hasHuman = aiAction === 'transfer_human' && escalationCfg?.enabled && escalationCfg?.humanTransferNumber && escalationService.isWithinShiftHours(escalationCfg);
        return res.status(200).json({
            ok: true,
            intent: hasHuman ? 'transfer' : (aiAction === 'hangup' || aiAction === 'opt_out' ? 'end' : aiAction),
            sayText: aiReply,
            voice: pollyVoice,
            transferNumber: hasHuman ? escalationCfg.humanTransferNumber : null,
        });
    } catch (error) {
        console.error('[VoiceTurn] Error:', error.message);
        return res.status(500).json({ ok: false, error: error.message });
    }
};
