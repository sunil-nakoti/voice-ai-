/**
 * Tenant.js  (v2 — full Agent-as-a-Service build)
 *
 * Master record for every business renting AI agents from this platform.
 * Owns: Campaigns, Contacts, AgentPersonas, Members, API Keys, Compliance Settings.
 *
 * New in v2:
 *   - Multi-seat support via seatLimit + TenantMember join model
 *   - A2P 10DLC: dual registration mode (platform-managed vs client-managed)
 *   - Full HIPAA compliance settings block — each flag individually UI-toggleable
 *   - Audit log configuration
 */

'use strict';

const mongoose = require('mongoose');
const crypto   = require('crypto');
const toJSON   = require('./plugins/toJSON');

// ──────────────────────────────────────────────────────────────────────────────
// Sub-Schemas
// ──────────────────────────────────────────────────────────────────────────────

/**
 * TenantBrandSchema — evolved from BrandingProfile.
 * Embedded directly into Tenant for simplicity (one brand per tenant for now).
 * Can be extracted to its own collection if tenants need multi-brand support later.
 */
const TenantBrandSchema = new mongoose.Schema({
    companyName: { type: String, required: true },
    logoUrl:      String,
    brandColor:   { type: String, default: '#6366F1' },
    websiteUrl:   String,
    supportEmail: String,
    supportPhone: String,
    streetAddress: String,
    city:          String,
    state:         String,
    zipCode:       String,
    country:       { type: String, default: 'US' },
}, { _id: false });

/**
 * TwilioConfigSchema — the centralized Twilio credentials for this tenant.
 * We run on OUR Twilio infrastructure; client's phoneNumbers are provisioned here.
 * BYOK: If a client supplies their own Twilio SID, it overrides the platform default.
 */
const TwilioConfigSchema = new mongoose.Schema({
    // ── A2P 10DLC Registration ────────────────────────────────────────────────
    // REQUIRED before any automated SMS dispatch (US carriers will filter/block).
    //
    // Dual registration model:
    //   'platform'  → We (the platform) register the A2P Brand + Campaign on behalf
    //                 of the tenant using our Twilio account. Tenant provides business
    //                 info; we handle Trust Hub submission and pay the fees.
    //                 Best for: starter/growth plans, quick onboarding.
    //
    //   'client'    → Client already has their own Twilio account and has registered
    //                 their own A2P Brand + Campaign. They provide us the SIDs.
    //                 Best for: enterprise clients, BYOT (Bring Your Own Twilio).
    //
    //   'none'      → Not registered. SMS is blocked at Tier 1 compliance check.
    //
    a2pRegistrationMode: {
        type: String,
        enum: ['platform', 'client', 'none'],
        default: 'none',
    },
    // A2P Brand SID — set regardless of mode
    a2pBrandSid:    String, // e.g., "BNxxxxxxxx"
    // A2P Campaign SID — the specific use-case registration
    a2pCampaignSid: String, // e.g., "CJxxxxxxxx"
    a2pRegistered:  { type: Boolean, default: false },
    a2pStatus:      {
        type: String,
        enum: ['pending', 'approved', 'failed', 'not_registered'],
        default: 'not_registered',
    },
    // Trust Hub submission status (platform-managed only)
    a2pTrustHubProfileSid: String, // e.g., "BUxxxxxxxx"
    a2pSubmittedAt:        Date,
    a2pApprovedAt:         Date,
    // Messaging Service SID — strongly recommended for A2P (enables number pooling)
    messagingServiceSid: String, // e.g., "MGxxxxxxxx"
    // Default outbound caller ID
    defaultFromNumber: String,
    // BYOK Twilio credentials — only relevant when a2pRegistrationMode = 'client'
    // or when the tenant wants to use their own Twilio account entirely.
    // Stored AES-256-GCM encrypted via encryptionService.
    accountSid: String,
    authToken:  String,
}, { _id: false });

// ──────────────────────────────────────────────────────────────────────────────
// HipaaSettingsSchema — full HIPAA compliance configuration
// ──────────────────────────────────────────────────────────────────────────────
// Each field maps to a UI toggle in the Tenant Settings panel.
// The UI should show/hide the entire block based on tenant.industry === 'healthcare'.
// However, any tenant (e.g., legal, insurance) can enable these independently.

const HipaaSettingsSchema = new mongoose.Schema({
    // Master toggle — enables all HIPAA protections at once.
    // Set this to true for any healthcare tenant.
    enabled: { type: Boolean, default: false },

    // ── Data Storage Controls ─────────────────────────────────────────────────
    // When true: call transcripts are NOT stored in Contact.interactionHistory.
    // The playbookExecutor and vapiRoutes check this before writing.
    noTranscriptStorage: { type: Boolean, default: false },

    // When true: call recording URLs are NOT stored or returned to the UI.
    // Audio files are deleted from Twilio/Vapi after processing.
    noAudioStorage: { type: Boolean, default: false },

    // When true: Contact.primaryValue (financial) and certain customFields
    // are encrypted at the field level before storage.
    // Requires encryptionService to be applied in Contact save hooks.
    fieldLevelEncryption: { type: Boolean, default: false },

    // When true: Contact records are auto-deleted after this many days of inactivity.
    // HIPAA minimum necessary principle — don't keep PHI longer than needed.
    autoDeleteDays: { type: Number, default: null }, // null = never auto-delete

    // ── Access Controls ───────────────────────────────────────────────────────
    // When true: only members with role 'owner' or 'admin' can view raw transcripts.
    // Managers and agents see [REDACTED] in transcript views.
    restrictTranscriptAccess: { type: Boolean, default: false },

    // When true: all data access events are written to an immutable AuditLog.
    // Satisfies HIPAA § 164.312(b) — Audit Controls.
    auditLogEnabled: { type: Boolean, default: false },

    // When true: Members must complete MFA before accessing the dashboard.
    // Satisfies HIPAA § 164.312(d) — Person Authentication.
    mfaRequired: { type: Boolean, default: false },

    // ── Communication Controls ────────────────────────────────────────────────
    // When true: the AI agent cannot discuss, reference, or store specific
    // diagnoses, treatment details, or medication names.
    // This is injected as a complianceBoundary into AgentPersona.buildSystemPrompt().
    limitPhiDisclosure: { type: Boolean, default: false },

    // When true: every call must begin with an explicit consent statement
    // before the AI discusses any account-related information.
    requireVoiceConsent: { type: Boolean, default: false },

    // When true: SMS messages cannot contain any identifiable health information.
    // The Gemini SMS generator is instructed to omit all PHI.
    smsPhiRestriction: { type: Boolean, default: false },

    // ── BAA Tracking ──────────────────────────────────────────────────────────
    // HIPAA requires a signed Business Associate Agreement (BAA) between the
    // platform and the tenant before processing any PHI.
    // This is a legal/business process — tracked here for compliance records.
    baaSignedAt:    Date,
    baaSignedByName: String, // Name of the signatory
    baaDocumentUrl:  String, // Link to the signed BAA document (e.g., in DocuSign)
    baaVersion:      String, // Version of the BAA template signed (e.g., "v1.2")
}, { _id: false });

/**
 * EmailConfigSchema — preserved exactly from BrandingProfile.emailConfig.
 * Supports SMTP, SendGrid, and Mailgun per tenant.
 */
const EmailConfigSchema = new mongoose.Schema({
    provider:       { type: String, enum: ['smtp', 'sendgrid', 'mailgun'], default: 'smtp' },
    host:           String,
    port:           Number,
    user:           String,
    pass:           String,       // Stored encrypted
    apiKey:         String,       // For SendGrid/Mailgun — stored encrypted
    fromEmail:      String,
    fromName:       String,
    replyTo:        String,
    unsubscribeUrl: String,
}, { _id: false });

/**
 * CrmIntegrationSchema — the CRM-Agnostic Webhook Bridge config.
 * Defines where the platform will POST outcomes back to the client's CRM.
 */
const CrmIntegrationSchema = new mongoose.Schema({
    crmName:       String, // e.g., "HubSpot", "GoHighLevel", "Salesforce", "Custom"
    webhookUrl:    String, // The URL we POST outcomes to
    // Events the client wants to receive callbacks for
    subscribedEvents: {
        type: [String],
        enum: [
            'contact.created',
            'call.completed',
            'call.transferred',
            'sms.replied',
            'email.replied',
            'appointment.booked',
            'lead.qualified',
            'lead.disqualified',
            'dnc.flagged',
            'contact.status_changed',
        ],
        default: ['call.completed', 'dnc.flagged'],
    },
    // Outgoing auth: we sign payloads with this secret so the client can verify us
    webhookSecret:  String, // Stored encrypted — used to sign outbound HMAC
    isActive:       { type: Boolean, default: true },
    lastPingAt:     Date,
    lastPingStatus: String,
}, { _id: false });

/**
 * EncryptedKeysSchema — BYOK pattern for external AI/voice providers.
 * All values stored AES-256-GCM encrypted via encryptionService.
 */
const EncryptedKeysSchema = new mongoose.Schema({
    vapiApiKey:       String,
    elevenLabsApiKey: String,
    geminiApiKey:     String,
    openAiApiKey:     String,
    groqApiKey:       String, // [Hydrogen 4] Optional Groq BYOK key
}, { _id: false });

// [Hydrogen 4] Selectable AI Voice Stack & Cost Optimization tier per client tenant
const VoiceProfileSchema = new mongoose.Schema({
    voiceTier: {
        type: String,
        enum: ['minimum_cost', 'balanced', 'premium'],
        default: 'balanced',
    },
    llmProvider: {
        type: String,
        enum: ['google', 'openai', 'groq'],
        default: 'google',
    },
    llmModel: {
        type: String,
        // [Hydrogen 4] Original: default: 'gemini-2.5-flash',
        default: 'gemini-3.5-flash-lite',
    },
    ttsProvider: {
        type: String,
        enum: ['twilio_polly', 'azure', 'deepgram', 'playht', '11labs'],
        default: 'azure',
    },
    ttsVoiceId: {
        type: String,
        default: 'en-US-JennyNeural',
    },
}, { _id: false });

// ──────────────────────────────────────────────────────────────────────────────
// Root Tenant Schema
// ──────────────────────────────────────────────────────────────────────────────

const TenantSchema = new mongoose.Schema({
    // ── Ownership ─────────────────────────────────────────────────────────────
    // The founding user of this tenant (always has 'owner' role in TenantMember).
    // All subsequent members are in the TenantMember collection.
    ownerUser: {
        type: mongoose.Schema.Types.ObjectId,
        ref:  'User',
        required: true,
        unique: true,
    },

    // ── Identity ──────────────────────────────────────────────────────────────
    brand:    { type: TenantBrandSchema, required: true },
    industry: {
        type: String,
        enum: ['real_estate', 'hr_recruiting', 'healthcare', 'education', 'sales', 'debt_collection', 'custom'],
        required: true,
        default: 'sales',
    },

    // ── Multi-Seat & Agent Quota Configuration ───────────────────────────────
    // Maximum number of TenantMember records allowed (including owner).
    seatLimit: {
        type: Number,
        default: 3, // starter: 3, growth: 10, enterprise: unlimited (-1)
    },
    // Maximum number of active AI Agents this client is allowed to deploy.
    // Admin controls this per client plan!
    agentLimit: {
        type: Number,
        default: 3, // starter: 1, growth: 3, enterprise: 10, unlimited: -1
    },

    // ── API Access (Inbound — External CRMs inject leads with this key) ────────
    apiKey: {
        type: String,
        unique: true,
        sparse: true,
        select: false,
    },
    apiKeyPrefix:     String,
    apiKeyLastUsedAt: Date,

    // ── Subscription & Billing ─────────────────────────────────────────────────
    plan: {
        type: String,
        enum: ['starter', 'growth', 'enterprise'],
        default: 'starter',
    },
    status: {
        type: String,
        enum: ['active', 'suspended', 'trial', 'cancelled'],
        default: 'trial',
    },
    trialEndsAt: Date,
    // Monthly channel quotas (adjusted by plan at billing cycle)
    monthlyCallQuota:  { type: Number, default: 500 },
    monthlySmsQuota:   { type: Number, default: 2000 },
    monthlyEmailQuota: { type: Number, default: 5000 },
    // Current usage counters (reset monthly by a cron)
    currentCallCount:  { type: Number, default: 0 },
    currentSmsCount:   { type: Number, default: 0 },
    currentEmailCount: { type: Number, default: 0 },
    totalVoipMinutes:  { type: Number, default: 0 },
    totalVoipCostIncurred: { type: Number, default: 0 }, // What you pay to VoIP/AI providers
    totalClientBillable:   { type: Number, default: 0 }, // What you bill the client
    usagePeriodStart:  { type: Date, default: Date.now },

    // ── Infrastructure Configs ─────────────────────────────────────────────────
    twilioConfig:  { type: TwilioConfigSchema,  default: () => ({}) },
    emailConfig:   { type: EmailConfigSchema,   default: () => ({}) },
    encryptedKeys: { type: EncryptedKeysSchema, default: () => ({}) },
    // [Hydrogen 4] Tenant-level default AI Voice Stack / Cost Tier
    voiceProfile:  { type: VoiceProfileSchema,  default: () => ({}) },

    // ── CRM Integration ───────────────────────────────────────────────────────
    crmIntegration: { type: CrmIntegrationSchema, default: () => ({}) },

    // ── Regulatory & Compliance ────────────────────────────────────────────────
    regulatoryRegion: {
        type: String,
        enum: ['US', 'UK', 'EU', 'AU', 'CA'],
        default: 'US',
    },
    dncEnabled: { type: Boolean, default: true },

    // ── HIPAA Compliance Settings ──────────────────────────────────────────────
    // Full sub-document, each flag independently controllable from the UI.
    // When hipaaSettings.enabled = true, the Tier 2 & 3 supervisors and the
    // playbookExecutor read individual flags to enforce specific protections.
    //
    // UI Note: Show this section to ALL tenants (not just healthcare).
    // Legal, insurance, and mental health platforms also need these controls.
    hipaaSettings: { type: HipaaSettingsSchema, default: () => ({}) },

    // Backward-compat alias — playbookExecutor v1 checks tenant.hipaaMode.
    // This virtual keeps old code working while we migrate to hipaaSettings.enabled.
    // REMOVE after playbookExecutor is updated to use hipaaSettings.
    hipaaMode: { type: Boolean, default: false },

    // ── Metadata ──────────────────────────────────────────────────────────────
    timezone: { type: String, default: 'America/Chicago' },
    notes:    String,
}, { timestamps: true });

// ──────────────────────────────────────────────────────────────────────────────
// Indexes
// ──────────────────────────────────────────────────────────────────────────────
TenantSchema.index({ apiKey: 1 });
TenantSchema.index({ ownerUser: 1 });
TenantSchema.index({ industry: 1, status: 1 });

// ──────────────────────────────────────────────────────────────────────────────
// Methods
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Generates a new API key for this tenant, stores the full key encrypted-style
 * and returns the plaintext key ONCE (to be shown to the user).
 * We store a prefix + hash so we can look it up without exposing the full key.
 */
TenantSchema.methods.generateApiKey = function() {
    const rawKey = 'sk_live_' + crypto.randomBytes(32).toString('hex');
    this.apiKey = rawKey; // In production: store hashed version, return plaintext once
    this.apiKeyPrefix = rawKey.substring(0, 16) + '...';
    this.apiKeyLastUsedAt = null;
    return rawKey; // Show this to user ONCE, do not store plaintext in prod
};

/**
 * Checks if this tenant is within their monthly quotas.
 * Returns { allowed: true } or { allowed: false, reason: '...' }
 */
TenantSchema.methods.checkQuota = function(channel) {
    if (this.status === 'suspended' || this.status === 'cancelled') {
        return { allowed: false, reason: 'tenant_suspended' };
    }
    if (channel === 'call'  && this.currentCallCount  >= this.monthlyCallQuota)  return { allowed: false, reason: 'call_quota_exceeded' };
    if (channel === 'sms'   && this.currentSmsCount   >= this.monthlySmsQuota)   return { allowed: false, reason: 'sms_quota_exceeded' };
    if (channel === 'email' && this.currentEmailCount >= this.monthlyEmailQuota) return { allowed: false, reason: 'email_quota_exceeded' };
    return { allowed: true };
};

TenantSchema.plugin(toJSON);

module.exports = mongoose.model('Tenant', TenantSchema);
