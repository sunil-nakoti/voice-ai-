const mongoose = require('mongoose');

const BrandedCallingSettingsSchema = new mongoose.Schema({
    isEnabled: Boolean,
    defaultBrandingProfileId: String,
}, { _id: false });

const EmailNotificationSettingsSchema = new mongoose.Schema({
    enabled: { type: Boolean, default: false },
    recipientEmail: { type: String, default: '' },
    onComplianceAlert: { type: Boolean, default: true },
    onAgentCreation: { type: Boolean, default: false },
}, { _id: false });

const SettingSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        unique: true
    },
    appName: {
        // [Hydrogen 4] Original: default: 'Agent Simulator'
        type: String,
        default: 'VoiceAgent'
    },
    brandColor: {
        type: String,
        default: '#0EA5E9' // Default is sky-500 from tailwind config
    },
    defaultContactPhone: {
        type: String,
        default: ''
    },
    defaultContactEmail: {
        type: String,
        default: ''
    },
    callingCadence: {
        type: String,
        default: 'human-simulated'
    },
    isBehaviorSimulationEnabled: {
        type: Boolean,
        default: true
    },
    incubationHours: {
        type: Number,
        default: 48
    },
    brandedCallingSettings: {
        type: BrandedCallingSettingsSchema,
        default: () => ({ isEnabled: true, defaultBrandingProfileId: null })
    },
    isAutoComplianceEnabled: {
        type: Boolean,
        default: false
    },
    emailNotifications: {
        type: EmailNotificationSettingsSchema,
        default: () => ({ enabled: false, recipientEmail: '', onComplianceAlert: true, onAgentCreation: false })
    },
    // debtCatalystApiKey removed — not used
    defaultTwilioSid: {
        type: String,
        default: ''
    },
    defaultTwilioAuthToken: {
        type: String,
        default: ''
    },
    twilioCallStatusWebhookUrl: {
        type: String,
        default: ''
    },
    twilioIncomingMessageWebhookUrl: {
        type: String,
        default: ''
    },

    // --- Encrypted API Keys (AES-256-GCM via encryptionService) ---
    vapiApiKey: {
        type: String,
        default: ''
    },
    elevenLabsApiKey: {
        type: String,
        default: ''
    },
    emailUser: {
        type: String,
        default: ''
    },
    emailPass: {
        type: String,
        default: ''
    },
    geminiApiKey: {
        type: String,
        default: ''
    },
    // [Hydrogen 4] Admin UI-selectable Gemini model across AI features & voice fallbacks
    geminiModel: {
        type: String,
        default: 'gemini-3.5-flash-lite',
        trim: true
    },
    // Persisted excluded US/region codes from Compliance -> State Management
    excludedStates: {
        type: [String],
        default: []
    },
    // Persisted connector fields from Integrations Hub -> CRM & Channel Connectors
    connectorConfigs: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
    }
});

module.exports = mongoose.model('Setting', SettingSchema);