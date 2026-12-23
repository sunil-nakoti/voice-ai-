const axios = require('axios');
// [Hydrogen 4] Original: const { VAPI_CONFIG, VapiConfigHelper } = require('../config/vapiConfig');
const { VAPI_CONFIG, VapiConfigHelper, resolveVoiceStack, TTS_DEFAULT_VOICES } = require('../config/vapiConfig');

class VapiService {
    constructor() {
        // ⚠️ HARDCODED KEY REMOVED — managed via Settings UI (encrypted in DB)
        // this.apiKey = "239bf460-dac2-4fe0-afd6-6c9caa7208ee";
        this.baseUrl = 'https://api.vapi.ai';
    }

    /**
     * Dynamically load the Vapi API key from DB (encrypted) or fall back to env var.
     * Called at the start of each API method so the key is always fresh.
     */
    // [Hydrogen 4] Support per-tenant/per-user Vapi key lookup before global fallback
    // async getApiKey() {
    //     try {
    //         const Setting = require('../models/Setting');
    //         const { decrypt } = require('./encryptionService');
    //         const setting = await Setting.findOne({}).lean();
    //         if (setting && setting.vapiApiKey) {
    //             return decrypt(setting.vapiApiKey);
    //         }
    //     } catch (e) {
    //         console.warn('[Vapi] Could not load key from DB, falling back to env:', e.message);
    //     }
    //     return process.env.VAPI_API_KEY || '';
    // }
    async getApiKey(userId = null, tenant = null) {
        try {
            const Setting = require('../models/Setting');
            const { decrypt } = require('./encryptionService');
            if (tenant?.encryptedKeys?.vapiApiKey) {
                return decrypt(tenant.encryptedKeys.vapiApiKey);
            }
            const query = userId ? { user: userId } : (tenant?.ownerUser ? { user: tenant.ownerUser } : {});
            const setting = await Setting.findOne(query).lean();
            if (setting && setting.vapiApiKey) {
                return decrypt(setting.vapiApiKey);
            }
        } catch (e) {
            console.warn('[Vapi] Could not load key from DB, falling back to env:', e.message);
        }
        return process.env.VAPI_API_KEY || '';
    }


    // Create Vapi assistant for campaign calls
    // [Hydrogen 4] Optional tenant parameter added cleanly with default
    async createAssistant(agentConfig, contactInfo, brandInfo, tenant = null) {
        try {
            console.log(`[🔍 VAPI LOOKUP] Checking if contactInfo has phone lookup capability`);

            // Check if this is a test call with phone lookup capability
            let actualContactInfo = contactInfo;
            if (contactInfo.phoneNumberLookup && typeof contactInfo.phoneNumberLookup === 'function') {
                console.log(`[🔍 VAPI LOOKUP] Test call detected with phone lookup function`);

                // For test calls, we'll use the phone number from the call to lookup real data
                // This will be handled in the makeCall function
            } else {
                console.log(`[🔍 VAPI LOOKUP] Regular contact object - no lookup needed`);
            }
            // [Hydrogen 4] Resolve per-agent / per-tenant selectable Voice Stack Tier ('balanced', 'minimum_cost', 'premium')
            const voiceStack = resolveVoiceStack(agentConfig, tenant);

            // [Hydrogen 4] Original hardcoded playht/elevenlabs fallback:
            // let voiceConfig = {
            //     provider: "playht",
            //     voiceId: "jennifer"
            // };
            let voiceConfig = {
                provider: voiceStack.ttsProvider === 'twilio_polly' ? 'azure' : voiceStack.ttsProvider,
                voiceId: voiceStack.ttsVoiceId || TTS_DEFAULT_VOICES[voiceStack.ttsProvider] || 'en-US-JennyNeural'
            };

            const hasExplicitTtsOverride =
                (agentConfig.configuration?.ttsProvider && agentConfig.configuration.ttsProvider !== 'inherit') ||
                (agentConfig.configuration?.voiceTier && agentConfig.configuration.voiceTier !== 'inherit');

            // Check if agent has voice library configured (honor VoiceLibrary unless explicit tier/provider override was chosen without ElevenLabs)
            if (agentConfig.configuration?.voiceLibraryId && (!hasExplicitTtsOverride || voiceStack.tier === 'premium')) {
                try {
                    const VoiceLibrary = require('../models/VoiceLibrary');
                    const voiceEntry = await VoiceLibrary.findById(agentConfig.configuration.voiceLibraryId);

                    if (voiceEntry) {
                        console.log(`[Vapi Voice] Found voice: ${voiceEntry.voiceName} (${voiceEntry.voiceProvider})`);

                        if (voiceEntry.voiceProvider === 'ElevenLabs' && voiceEntry.voiceId) {
                            // [Hydrogen 4] In Balanced tier, avoid accidental ElevenLabs charges unless explicitly on Premium or explicit 11labs override
                            if (voiceStack.tier === 'premium' || agentConfig.configuration?.ttsProvider === '11labs') {
                                voiceConfig = {
                                    provider: "11labs",
                                    voiceId: voiceEntry.voiceId
                                };
                                console.log(`[Vapi Voice] Using ElevenLabs voice: ${voiceEntry.voiceId}`);
                            } else {
                                console.log(`[Vapi Voice][Hydrogen 4] Skipping ElevenLabs VoiceLibrary (${voiceEntry.voiceName}) under '${voiceStack.tier}' cost tier -> using ${voiceConfig.provider}:${voiceConfig.voiceId}`);
                            }
                        } else if (voiceEntry.voiceProvider === 'Vapi' && voiceEntry.voiceId) {
                            // Use Vapi native voices with correct provider
                            voiceConfig = {
                                provider: "vapi",
                                voiceId: voiceEntry.voiceId
                            };
                            console.log(`[Vapi Voice] Using Vapi native voice: ${voiceEntry.voiceId}`);
                        } else if (voiceEntry.voiceProvider === 'Twilio' && voiceEntry.voiceId) {
                            // Map Twilio voices to Vapi compatible voices with proper Azure format
                            const twilioToVapiMapping = {
                                'Polly.Matthew': { provider: 'azure', voiceId: 'en-US-AndrewNeural' },
                                'Polly.Joanna': { provider: 'azure', voiceId: 'en-US-JennyNeural' },
                                'Polly.Amy': { provider: 'azure', voiceId: 'en-GB-AmyNeural' },
                                'Polly.Brian': { provider: 'azure', voiceId: 'en-GB-BrianNeural' },
                                'Polly.Emma': { provider: 'azure', voiceId: 'en-US-EmmaNeural' },
                                'Polly.Russell': { provider: 'azure', voiceId: 'en-AU-WilliamNeural' },
                                'Polly.Nicole': { provider: 'azure', voiceId: 'en-AU-NatashaNeural' },
                                'Polly.Joey': { provider: 'azure', voiceId: 'en-US-GuyNeural' },
                                // Common Twilio voices
                                'alice': { provider: 'azure', voiceId: 'en-US-JennyNeural' },
                                'man': { provider: 'azure', voiceId: 'en-US-AndrewNeural' },
                                'woman': { provider: 'azure', voiceId: 'en-US-JennyNeural' }
                            };

                            const mappedVoice = twilioToVapiMapping[voiceEntry.voiceId] ||
                                twilioToVapiMapping[voiceEntry.voiceName?.toLowerCase().split(' ')[0]];

                            if (mappedVoice) {
                                voiceConfig = mappedVoice;
                                console.log(`[Vapi Voice] ✅ Mapped ${voiceEntry.voiceName} (${voiceEntry.voiceId}) to ${mappedVoice.provider}:${mappedVoice.voiceId}`);
                            } else {
                                voiceConfig = { provider: 'azure', voiceId: 'en-US-AndrewNeural' };
                                console.log(`[Vapi Voice] ⚠️ Unknown voice ${voiceEntry.voiceName} (${voiceEntry.voiceId}), using default`);
                            }
                        } else {
                            // Default fallback
                            voiceConfig = { provider: 'azure', voiceId: 'en-US-AndrewNeural' };
                            console.log(`[Vapi Voice] Using default voice for provider: ${voiceEntry.voiceProvider}`);
                        }
                    }
                } catch (voiceError) {
                    console.log(`[Vapi Voice] Voice library error, using default:`, voiceError.message);
                }
            }

            const clientName = brandInfo?.companyName || 'our company';
            const agentRole = agentConfig.role || 'Representative';
            const industry = agentConfig.industry || brandInfo?.industry || 'Customer Care';
            const basePersona = agentConfig.configuration?.basePersona || agentConfig.basePersona || 'Professional, warm, and helpful';
            const customInstructions = agentConfig.configuration?.systemPrompt || agentConfig.systemPrompt || '';
            const knowledgeBase = agentConfig.industryContext?.knowledgeBase ? `\n\nKnowledge Base:\n${agentConfig.industryContext.knowledgeBase}` : '';

            const escalationService = require('./escalationService');
            const ownerUserId = agentConfig?.user || tenant?.ownerUser || null;
            const [escalationCfg, sheetContext] = await Promise.all([
                escalationService.resolveEscalationConfig({ agent: agentConfig, userId: ownerUserId, tenant }),
                escalationService.getSheetPromptContext(ownerUserId),
            ]);
            const operationalPrompt = escalationService.buildAgentOperationalPrompt({
                agent: agentConfig,
                escalationCfg,
                sheetContext,
            });
            const hasTransfer = escalationService.isHumanWithinShift(escalationCfg);

            const publicApiBase = process.env.API_URL || (process.env.PUBLIC_APP_URL ? `${process.env.PUBLIC_APP_URL.replace(/\/$/, '')}/api` : 'https://voiceagent.nksny.com/api');
            const serverWebhookUrl = `${publicApiBase}/vapi/webhook`;

            const vapiTools = [
                {
                    type: 'function',
                    function: {
                        name: 'check_availability',
                        description: 'Check open appointment slots in the Appointments table and the Admin Google Sheet for a given date.',
                        parameters: {
                            type: 'object',
                            properties: {
                                dateStr: { type: 'string', description: 'Date in YYYY-MM-DD format' },
                                timeStr: { type: 'string', description: 'Optional preferred time in HH:MM 24h format' },
                            },
                            required: ['dateStr'],
                        },
                    },
                    server: { url: serverWebhookUrl },
                },
                {
                    type: 'function',
                    function: {
                        name: 'book_appointment',
                        description: 'Book an appointment into the system table and append/sync to the Admin Google Sheet.',
                        parameters: {
                            type: 'object',
                            properties: {
                                customerName: { type: 'string' },
                                customerPhone: { type: 'string' },
                                customerEmail: { type: 'string' },
                                dateStr: { type: 'string', description: 'YYYY-MM-DD' },
                                timeStr: { type: 'string', description: 'HH:MM 24h' },
                                purpose: { type: 'string' },
                                notes: { type: 'string' },
                            },
                            required: ['customerName', 'dateStr', 'timeStr'],
                        },
                    },
                    server: { url: serverWebhookUrl },
                },
                {
                    type: 'function',
                    function: {
                        name: 'update_appointment',
                        description: 'Update/reschedule/cancel an existing appointment row in system table and Admin Google Sheet.',
                        parameters: {
                            type: 'object',
                            properties: {
                                appointmentId: { type: 'string' },
                                status: { type: 'string', enum: ['scheduled', 'confirmed', 'rescheduled', 'cancelled', 'completed'] },
                                dateStr: { type: 'string' },
                                timeStr: { type: 'string' },
                                notes: { type: 'string' },
                            },
                        },
                    },
                    server: { url: serverWebhookUrl },
                },
            ];

            if (hasTransfer && escalationCfg.humanTransferNumber) {
                vapiTools.push({
                    type: 'transferCall',
                    destinations: [{
                        type: 'number',
                        number: escalationCfg.humanTransferNumber,
                        message: 'Connecting you directly to our specialist now. Please stay on the line.',
                    }],
                });
            }

            const assistantConfig = {
                name: `${agentConfig.name} - ${clientName}`,
                metadata: {
                    userId: ownerUserId ? ownerUserId.toString() : '',
                    tenantId: tenant?._id ? tenant._id.toString() : '',
                    agentId: agentConfig?._id ? agentConfig._id.toString() : '',
                    agentName: agentConfig?.name || 'AI Agent',
                },
                serverUrl: serverWebhookUrl,
                model: {
                    provider: voiceStack.llmProvider,
                    model: voiceStack.llmModel,
                    tools: vapiTools,
                    messages: [
                        {
                            role: "system",
                            content: `You are ${agentConfig.name}, a ${agentRole} for ${clientName}.
Industry: ${industry}

Persona & Tone:
${basePersona}

Core Instructions:
${customInstructions || 'Provide exceptional, polite assistance. Answer inquiries accurately and guide the caller effectively.'}
${knowledgeBase}

${operationalPrompt}`
                        }
                    ],
                    temperature: 0.7
                },
                voice: voiceConfig,
                firstMessage: agentConfig.firstMessage || `Hello, thank you for contacting ${clientName}. This is ${agentConfig.name}, how may I assist you today?`,
                recordingEnabled: true,
                endCallMessage: "Thank you for your time. Have a wonderful day.",
                maxDurationSeconds: 600,
                silenceTimeoutSeconds: 30,
                responseDelaySeconds: 1
            };

            // [Hydrogen 4] Original: const apiKey = await this.getApiKey();
            const apiKey = await this.getApiKey(agentConfig?.user, tenant);
            if (!apiKey) {
                throw new Error('Vapi API key is not configured for this tenant.');
            }
            const response = await axios.post(`${this.baseUrl}/assistant`, assistantConfig, {
                headers: {
                    'Authorization': `Bearer ${apiKey}`,
                    'Content-Type': 'application/json'
                }
            });

            console.log('[Vapi] Assistant created:', response.data.id);
            return response.data;

        } catch (error) {
            console.error('[Vapi] Error creating assistant:', error.response?.data || error.message);
            throw error;
        }
    }

    // Make a call using Vapi
    async makeCall(assistantId, phoneNumber, fromNumber) {
        try {
            console.log(`[🔍 VAPI CALL LOOKUP] Starting call to: ${phoneNumber}`);

            // Check if we need to lookup this phone number in database
            const Debtor = require('../models/Debtor');
            let lookupResult = null;

            try {
                // Try multiple phone number formats for better matching
                const phoneVariants = [
                    phoneNumber,
                    `+${phoneNumber}`,
                    phoneNumber.startsWith('+') ? phoneNumber.substring(1) : `+${phoneNumber}`,
                    phoneNumber.startsWith('91') ? `+${phoneNumber}` : `+91${phoneNumber}`,
                    phoneNumber.startsWith('+91') ? phoneNumber.substring(3) : phoneNumber
                ];

                console.log(`[🔍 VAPI CALL LOOKUP] Searching for phone variants:`, phoneVariants);

                const foundContact = await Debtor.findOne({
                    $or: [
                        { phone: { $in: phoneVariants } },
                        { alternatePhone: { $in: phoneVariants } },
                        { workPhone: { $in: phoneVariants } },
                        { phone1: { $in: phoneVariants } },
                        { phone2: { $in: phoneVariants } },
                        { phone3: { $in: phoneVariants } }
                    ]
                });

                if (foundContact) {
                    console.log(`[✅ VAPI CALL LOOKUP] FOUND CONTACT FOR CALL:`);
                    console.log(`[✅ VAPI CALL LOOKUP] - Name: ${foundContact.fullname}`);
                    console.log(`[✅ VAPI CALL LOOKUP] - Account: ${foundContact.accountnumber || 'N/A'}`);

                    lookupResult = {
                        found: true,
                        debtor: foundContact,
                        contact: foundContact,
                        message: `Contact found: ${foundContact.fullname}`
                    };
                } else {
                    console.log(`[❌ VAPI CALL LOOKUP] NUMBER NOT FOUND: ${phoneNumber}`);
                    lookupResult = {
                        found: false,
                        debtor: null,
                        contact: null,
                        message: `Phone number not found in system.`
                    };
                }
            } catch (lookupError) {
                console.error(`[❌ VAPI CALL LOOKUP ERROR]:`, lookupError);
                lookupResult = {
                    found: false,
                    debtor: null,
                    contact: null,
                    message: 'System error during lookup.'
                };
            }
            // Ensure phone number is in E.164 format
            let formattedNumber = phoneNumber;
            if (!phoneNumber.startsWith('+')) {
                // If it's an Indian number (starts with 91 or 9)
                if (phoneNumber.startsWith('91') && phoneNumber.length === 12) {
                    formattedNumber = '+' + phoneNumber;
                } else if (phoneNumber.startsWith('9') && phoneNumber.length === 10) {
                    formattedNumber = '+91' + phoneNumber;
                } else if (phoneNumber.length === 10) {
                    // Assume US number
                    formattedNumber = '+1' + phoneNumber;
                } else {
                    // Default to adding +1 for US
                    formattedNumber = '+1' + phoneNumber;
                }
            }

            // Update assistant with lookup result if available
            if (lookupResult) {
                console.log(`[🔍 VAPI CALL LOOKUP] Updating assistant with lookup result`);

                const contactName = lookupResult.debtor?.fullname || lookupResult.contact?.fullName || 'valued customer';
                const updateConfig = {
                    firstMessage: lookupResult.found
                        ? `Hello ${contactName}! Thank you for reaching out. How can I help you today?`
                        : `Hello! Thank you for reaching out. How can I assist you today?`,

                    // [Hydrogen 4] Original:
                    // model: {
                    //     provider: "openai",
                    //     model: "gpt-4",
                    model: {
                        provider: VAPI_CONFIG.MODEL_CONFIG.provider,
                        model: VAPI_CONFIG.MODEL_CONFIG.model,
                        messages: [
                            {
                                role: "system",
                                content: lookupResult.found
                                    ? `You are an AI assistant.
CONTACT CONTEXT:
- Name: ${contactName}
- Phone: ${phoneNumber}
- Account Details: ${JSON.stringify(lookupResult.debtor || lookupResult.contact || {})}

Instructions:
1. Greet the caller warmly and address them by name when appropriate.
2. Provide helpful, accurate assistance based on their account information.
3. Keep answers concise, clear, and professional.`
                                    : `You are an AI assistant representing our company.
This caller's number was not recognized in our database.

Instructions:
1. Be polite and welcoming.
2. Ask how you may assist them today or collect their details for a team callback.`
                            }
                        ],
                        temperature: 0.7
                    }
                };

                try {
                    const apiKey = await this.getApiKey();
                    await axios.patch(`${this.baseUrl}/assistant/${assistantId}`, updateConfig, {
                        headers: {
                            'Authorization': `Bearer ${apiKey}`,
                            'Content-Type': 'application/json'
                        }
                    });
                    console.log(`[✅ VAPI CALL LOOKUP] Assistant updated with lookup result`);
                } catch (updateError) {
                    console.error(`[❌ VAPI CALL LOOKUP] Failed to update assistant:`, updateError.message);
                }
            }

            console.log(`[Vapi] Formatted phone number: ${phoneNumber} -> ${formattedNumber}`);

            const callConfig = {
                assistantId: assistantId,
                phoneNumberId: fromNumber, // Vapi phone number ID
                customer: {
                    number: formattedNumber
                }
            };

            const callApiKey = await this.getApiKey();
            const response = await axios.post(`${this.baseUrl}/call`, callConfig, {
                headers: {
                    'Authorization': `Bearer ${callApiKey}`,
                    'Content-Type': 'application/json'
                }
            });

            console.log('[Vapi] Call initiated:', response.data.id);
            return response.data;

        } catch (error) {
            console.error('[Vapi] Error making call:', error.response?.data || error.message);
            throw error;
        }
    }

    // Get call status and transcript
    async getCall(callId) {
        try {
            const apiKey = await this.getApiKey();
            const response = await axios.get(`${this.baseUrl}/call/${callId}`, {
                headers: {
                    'Authorization': `Bearer ${apiKey}`
                }
            });

            const call = response.data;
            console.log(`[Vapi] Call ${callId} status:`, call.status);
            console.log(`[Vapi] Call ${callId} endedReason:`, call.endedReason);
            console.log(`[Vapi] Call ${callId} duration:`, call.duration);
            console.log(`[Vapi] Call ${callId} startedAt:`, call.startedAt);
            console.log(`[Vapi] Call ${callId} endedAt:`, call.endedAt);
            console.log(`[Vapi] Call ${callId} artifact keys:`, Object.keys(call.artifact || {}));
            console.log(`[Vapi] Call ${callId} top-level keys:`, Object.keys(call));

            // Calculate duration from startedAt/endedAt if duration field missing
            if (!call.duration && call.startedAt && call.endedAt) {
                const start = new Date(call.startedAt).getTime();
                const end = new Date(call.endedAt).getTime();
                call.duration = Math.round((end - start) / 1000);
                console.log(`[Vapi] Calculated duration from timestamps: ${call.duration}s`);
            }

            // Extract transcript from artifact if not at top level
            if (!call.transcript && call.artifact?.transcript) {
                call.transcript = call.artifact.transcript;
            }
            if (!call.transcript && call.artifact?.messages) {
                call.transcript = call.artifact.messages;
            }

            return call;

        } catch (error) {
            console.error('[Vapi] Error getting call:', error.response?.data || error.message);
            throw error;
        }
    }

    // List all assistants
    async listAssistants() {
        try {
            const apiKey = await this.getApiKey();
            const response = await axios.get(`${this.baseUrl}/assistant`, {
                headers: {
                    'Authorization': `Bearer ${apiKey}`
                }
            });

            return response.data;

        } catch (error) {
            console.error('[Vapi] Error listing assistants:', error.response?.data || error.message);
            throw error;
        }
    }

    // Delete assistant
    async deleteAssistant(assistantId) {
        try {
            const apiKey = await this.getApiKey();
            await axios.delete(`${this.baseUrl}/assistant/${assistantId}`, {
                headers: {
                    'Authorization': `Bearer ${apiKey}`
                }
            });

            console.log('[Vapi] Assistant deleted:', assistantId);

        } catch (error) {
            console.error('[Vapi] Error deleting assistant:', error.response?.data || error.message);
            throw error;
        }
    }
}

module.exports = new VapiService();