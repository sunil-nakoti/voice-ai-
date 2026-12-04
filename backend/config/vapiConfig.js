// Vapi Configuration Helper
// Manages configuration options for Vapi voice AI integration

// [Hydrogen 4] Selectable AI Voice Stack & Cost Optimization Tiers
// Client tenants (and individual AI Agents) can choose between:
//   - minimum_cost : $0 Vapi / $0 ElevenLabs (Gemini 3.5 Flash-Lite + CloudDialer/Twilio <Gather> + Polly Neural)
//   - balanced     : Recommended Default (Vapi + Gemini 3.5 Flash-Lite / GPT-4o-mini / Groq + Azure/Deepgram/PlayHT)
//   - premium      : Studio Quality (Vapi + OpenAI GPT-4o / GPT-4 + ElevenLabs)
const VOICE_STACK_PRESETS = {
    minimum_cost: {
        tier: 'minimum_cost',
        label: 'Minimum-Cost ($0 Vapi / $0 ElevenLabs)',
        // [Hydrogen 4] Original: 'Google Gemini 2.5 Flash + Twilio <Gather> speech + Polly Neural TTS. Zero Vapi or ElevenLabs fees.'
        description: 'Google Gemini 3.5 Flash-Lite + Twilio <Gather> speech + Polly Neural TTS. Zero Vapi or ElevenLabs fees.',
        usesVapi: false,
        llmProvider: 'google',
        llmModel: 'gemini-3.5-flash-lite', // [Hydrogen 4] Original: 'gemini-2.5-flash'
        ttsProvider: 'twilio_polly',
        ttsVoiceId: 'Polly.Joanna-Neural',
        estimatedCostPerMin: '$0.008 - $0.015/min',
    },
    balanced: {
        tier: 'balanced',
        label: 'Balanced Quality-to-Cost (Recommended)',
        // [Hydrogen 4] Original: 'Vapi + Google Gemini 2.5 Flash (or GPT-4o-mini / Groq Llama 3.3) + Azure / Deepgram / PlayHT TTS (~75% savings).'
        description: 'Vapi + Google Gemini 3.5 Flash-Lite (or GPT-4o-mini / Groq Llama 3.3) + Azure / Deepgram / PlayHT TTS (~75% savings).',
        usesVapi: true,
        llmProvider: 'google',
        llmModel: 'gemini-3.5-flash-lite', // [Hydrogen 4] Original: 'gemini-2.5-flash'
        ttsProvider: 'azure',
        ttsVoiceId: 'en-US-JennyNeural',
        estimatedCostPerMin: '$0.06 - $0.09/min',
    },
    premium: {
        tier: 'premium',
        label: 'Premium Studio Voice',
        description: 'Vapi + OpenAI GPT-4o / GPT-4 + ElevenLabs ultra-realistic voice for high-value calls.',
        usesVapi: true,
        llmProvider: 'openai',
        llmModel: 'gpt-4o',
        ttsProvider: '11labs',
        ttsVoiceId: '21m00Tcm4TlvDq8ikWAM',
        estimatedCostPerMin: '$0.18 - $0.30/min',
    },
};

const TTS_DEFAULT_VOICES = {
    twilio_polly: 'Polly.Joanna-Neural',
    azure: 'en-US-JennyNeural',
    deepgram: 'aura-asteria-en',
    playht: 'jennifer',
    '11labs': '21m00Tcm4TlvDq8ikWAM',
    vapi: 'elliot',
};

const LLM_PROVIDER_DEFAULT_MODELS = {
    google: 'gemini-3.5-flash-lite', // [Hydrogen 4] Original: 'gemini-2.5-flash'
    openai: 'gpt-4o-mini',
    groq: 'llama-3.3-70b-versatile',
};

function resolveVoiceStack(agent = null, tenant = null) {
    const agentCfg = agent?.configuration || {};
    const tenantProfile = tenant?.voiceProfile || {};

    const agentTier = agentCfg.voiceTier && agentCfg.voiceTier !== 'inherit' ? agentCfg.voiceTier : null;
    const tenantTier = tenantProfile.voiceTier && VOICE_STACK_PRESETS[tenantProfile.voiceTier]
        ? tenantProfile.voiceTier
        : 'balanced';

    const effectiveTier = agentTier && VOICE_STACK_PRESETS[agentTier] ? agentTier : tenantTier;
    const preset = VOICE_STACK_PRESETS[effectiveTier] || VOICE_STACK_PRESETS.balanced;

    const cleanOverride = (val) => (val && val !== 'inherit' ? val : null);

    // If overriding at agent tier level explicitly, apply agent overrides first, else fall back to tenant profile (only when inheriting tier)
    const inheritTenantOverrides = !agentTier;
    const llmProvider =
        cleanOverride(agentCfg.llmProvider) ||
        (inheritTenantOverrides ? cleanOverride(tenantProfile.llmProvider) : null) ||
        preset.llmProvider;

    const rawLlmModel =
        cleanOverride(agentCfg.llmModel) ||
        (inheritTenantOverrides ? cleanOverride(tenantProfile.llmModel) : null);

    const llmModel = rawLlmModel ||
        (llmProvider === preset.llmProvider ? preset.llmModel : (LLM_PROVIDER_DEFAULT_MODELS[llmProvider] || preset.llmModel));

    const ttsProvider =
        cleanOverride(agentCfg.ttsProvider) ||
        (inheritTenantOverrides ? cleanOverride(tenantProfile.ttsProvider) : null) ||
        preset.ttsProvider;

    const rawTtsVoiceId =
        cleanOverride(agentCfg.ttsVoiceId) ||
        (inheritTenantOverrides ? cleanOverride(tenantProfile.ttsVoiceId) : null);

    const ttsVoiceId = rawTtsVoiceId ||
        (ttsProvider === preset.ttsProvider ? preset.ttsVoiceId : (TTS_DEFAULT_VOICES[ttsProvider] || preset.ttsVoiceId));

    return {
        tier: effectiveTier,
        label: preset.label,
        usesVapi: effectiveTier !== 'minimum_cost' && ttsProvider !== 'twilio_polly',
        llmProvider,
        llmModel,
        ttsProvider,
        ttsVoiceId,
        estimatedCostPerMin: preset.estimatedCostPerMin,
        source: agentTier ? 'agent' : (tenantProfile.voiceTier ? 'tenant' : 'default'),
    };
}

const VAPI_CONFIG = {
    // Default voice settings
    // [Hydrogen 4] Original:
    // DEFAULT_VOICE: {
    //     provider: "11labs",
    //     voiceId: "21m00Tcm4TlvDq8ikWAM" // Default ElevenLabs voice
    // },
    DEFAULT_VOICE: {
        provider: "azure",
        voiceId: "en-US-JennyNeural" // Balanced Quality-to-Cost default voice
    },

    // Call settings
    CALL_SETTINGS: {
        maxDurationSeconds: 600,        // 10 minutes max
        silenceTimeoutSeconds: 30,      // 30 seconds silence timeout
        responseDelaySeconds: 1,        // 1 second response delay
        recordingEnabled: true          // Enable call recording
    },

    // Model settings
    // [Hydrogen 4] Original:
    // MODEL_CONFIG: {
    //     provider: "openai",
    //     model: "gpt-4",
    //     temperature: 0.7
    // },
    MODEL_CONFIG: {
        provider: "google",
        model: "gemini-3.5-flash-lite", // [Hydrogen 4] Original: "gemini-2.5-flash"
        temperature: 0.7
    },

    // Webhook events to handle
    WEBHOOK_EVENTS: [
        'call-start',
        'call-end',
        'transcript',
        'function-call'
    ],

    // Compliance settings
    COMPLIANCE: {
        recordingDisclosure: true,  // "This call is being recorded"
        respectDoNotCall: true,     // Honor DNC requests
        timeZoneCompliance: true    // Respect calling hours
    },

    // Retry settings
    RETRY_CONFIG: {
        maxRetries: 3,
        retryDelay: 5000,          // 5 seconds
        fallbackToTwilio: true     // Fallback if Vapi fails
    }
};

// Helper functions
const VapiConfigHelper = {

    // Get voice configuration for agent
    getVoiceConfig(agent) {
        if (agent.configuration?.voiceLibraryId) {
            return {
                provider: "11labs",
                voiceId: agent.configuration.voiceLibraryId
            };
        }
        return VAPI_CONFIG.DEFAULT_VOICE;
    },

    /**
     * Build a dynamic system prompt for the AI agent.
     * Works for any industry (Dental, Real Estate, Sales, Legal, etc.).
     *
     * @param {Object} agent   - Agent document (name, role, configuration, industry)
     * @param {Object} contact - Contact/lead information (fullname, phone, etc.)
     * @param {Object} brand   - Branding info (companyName)
     */
    buildSystemPrompt(agent, contact, brand) {
        const industry = agent.industry || agent.configuration?.industry || 'General';
        const role     = agent.role || agent.configuration?.role || 'AI Representative';
        const persona  = agent.configuration?.basePersona || 'professional and helpful';
        const goal     = agent.configuration?.goal || 'assist the contact with their inquiry';

        const basePrompt = `You are ${agent.name}, a ${role} for ${brand?.companyName || 'our company'}.

Industry: ${industry}
Persona: ${persona}
Your Goal: ${goal}
System Instructions: ${agent.configuration?.systemPrompt || 'Be professional and helpful.'}

Contact Information:
- Name: ${contact?.fullname || 'the caller'}
- Account/ID: ${contact?.accountnumber || contact?.id || 'N/A'}

Instructions:
1. Be professional, empathetic, and focused on the goal.
2. Listen carefully to the contact and address their concerns.
3. Keep responses concise and clear.
4. End the call politely if the contact requests to stop.
5. Never make promises outside your authority.
6. Always respect the contact's time.

Remember: Represent ${brand?.companyName || 'the company'} professionally at all times.`;

        return basePrompt;
    },

    // Build first message for outbound calls
    buildFirstMessage(agent, contact, brand) {
        const firstName = contact?.fullname ? contact.fullname.split(' ')[0] : 'there';
        return `Hello ${firstName}, this is ${agent.name} calling from ${brand?.companyName || 'our team'}. How are you today?`;
    },

    // Check if Vapi is enabled
    isVapiEnabled() {
        return process.env.VAPI_API_KEY && process.env.DISABLE_VAPI !== 'true';
    },

    // Get webhook URL
    getWebhookUrl() {
        // [Hydrogen 4] Original: const baseUrl = process.env.API_URL || 'https://your-domain.com'; return `${baseUrl}/api/vapi/webhook`;
        const publicBase = (process.env.PUBLIC_APP_URL || process.env.API_URL || 'https://voiceagent.nksny.com').replace(/\/api\/?$/, '').replace(/\/$/, '');
        return `${publicBase}/api/vapi/webhook`;
    },

    // Validate configuration
    validateConfig() {
        const errors = [];

        if (!process.env.VAPI_API_KEY) {
            errors.push('VAPI_API_KEY is required');
        }

        if (!process.env.API_URL) {
            errors.push('API_URL is required for webhook configuration');
        }

        return {
            isValid: errors.length === 0,
            errors
        };
    }
};

// [Hydrogen 4] Original:
// module.exports = {
//     VAPI_CONFIG,
//     VapiConfigHelper
// };
module.exports = {
    VAPI_CONFIG,
    VapiConfigHelper,
    VOICE_STACK_PRESETS,
    TTS_DEFAULT_VOICES,
    LLM_PROVIDER_DEFAULT_MODELS,
    resolveVoiceStack
};
