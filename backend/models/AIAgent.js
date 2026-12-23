const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const AchievementSchema = new mongoose.Schema({
    name: String,
    description: String,
    icon: String,
    color: String,
}, { _id: false });

const AIAgentConfigurationSchema = new mongoose.Schema({
    basePersona: String,
    systemPrompt: String,
    responseLatency: Number,
    interruptionSensitivity: Number,
    negotiationModelId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'NegotiationModel'
    },
    defaultVoice: String,
    voiceLibraryId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'VoiceLibrary'
    },
    voiceLanguage: String,
    naturalPauses: Boolean,
    varyPitch: Boolean,
    accentMatchingEnabled: Boolean,
    tacticUrgency: Number,
    tacticEmpathy: Number,
    tacticSocialProof: Number,
    tacticAuthority: Number,
    // [Hydrogen 4] Per-agent AI Voice Stack & Cost Tier ('inherit' uses Tenant default voiceProfile)
    voiceTier: {
        type: String,
        enum: ['inherit', 'minimum_cost', 'balanced', 'premium'],
        default: 'inherit'
    },
    llmProvider: {
        type: String,
        enum: ['inherit', 'google', 'openai', 'groq'],
        default: 'inherit'
    },
    llmModel: String,
    ttsProvider: {
        type: String,
        enum: ['inherit', 'twilio_polly', 'azure', 'deepgram', 'playht', '11labs'],
        default: 'inherit'
    },
    ttsVoiceId: String,
}, { _id: false });

const AIAgentSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    // [Hydrogen 4] Link every AI Agent to a Tenant for strict multi-admin SaaS isolation
    tenant: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Tenant',
        index: true
    },
    // [Hydrogen 4] Optional industry tag for dialer/external CRM visibility
    industry: {
        type: String,
        default: 'general'
    },
    name: String,
    role: String,
    level: Number,
    rankTitle: String,
    currentXp: Number,
    xpToNextLevel: Number,
    totalXp: Number,
    achievements: [AchievementSchema],
    ptpRate: Number,
    rpcRate: Number,
    optInRate: Number,
    optOutRate: Number,
    paymentsMade: Number,
    logins: Number,
    complianceScore: Number,
    coachingSessions: Number,
    teamPtpLift: Number,
    efficiencyGain: Number,
    escalationsHandled: Number,
    auditsCompleted: Number,
    violationsDetected: Number,
    disputesResolved: Number,
    policyUpdates: Number,
    configuration: AIAgentConfigurationSchema,
    // [Hydrogen 4] Admin-guided Human Transfer & Respectful Legal Fallback rules
    escalationConfig: {
        enabled: { type: Boolean, default: true },
        humanTransferNumber: { type: String, trim: true, default: '' },
        backupNumbers: { type: [String], default: [] },
        adminGuidance: { type: String, default: '' },
        autoTransferOnDispute: { type: Boolean, default: true },
        legalRespectfulFallback: { type: Boolean, default: true },
        shiftHoursEnabled: { type: Boolean, default: false },
        shiftStart: { type: String, default: '09:00' },
        shiftEnd: { type: String, default: '18:00' },
        shiftTimezone: { type: String, default: 'UTC' },
    },
    isDefault: {
        type: Boolean,
        default: false
    },
    isPrometheusEnabled: Boolean,
    prometheusStatus: {
        challengerName: String,
        performanceLift: Number,
    },
});

AIAgentSchema.plugin(toJSON);

module.exports = mongoose.model('AIAgent', AIAgentSchema);