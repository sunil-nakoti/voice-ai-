/**
 * Campaign.js  (v2 — Agent-as-a-Service)
 *
 * A Campaign is the primary organizational unit for a Tenant.
 * It groups Contacts under a specific AgentPersona and Playbook.
 *
 * Evolution from Portfolio + Campaign:
 *   - Tenant-scoped (tenant ref replaces user ref — user kept for backward compat)
 *   - activePersonaId replaces activeAgentId
 *   - Debt-specific ComplianceRules updated to general business rules
 *   - debtorCount / activeDebtorCount renamed to contactCount / activeContactCount
 *   - Kept: workflowSteps, channelStrategy (unchanged — campaignRunner uses these)
 */

'use strict';

const mongoose = require('mongoose');
const toJSON   = require('./plugins/toJSON');

const WorkflowStepSchema = new mongoose.Schema({
    week:             { type: Number, required: true, min: 1, max: 52 },
    channel:          { type: String, enum: ['SMS', 'Email', 'Call', 'Voicemail', 'Portal', 'None'], required: true },
    messageType:      String,
    intensity:        { type: String, enum: ['Low', 'Medium', 'High'], default: 'Low' },
    action:           String,
    complianceCheck:  { type: String, enum: ['Pending', 'Approved', 'Blocked'], default: 'Pending' },
    automationStatus: { type: String, enum: ['Automated', 'Human Review'], default: 'Automated' },
    templateId:       { type: mongoose.Schema.Types.ObjectId, ref: 'SmsTemplate' },
}, { _id: false });

/**
 * ComplianceRulesSchema — generalized from debt-specific FDCPA/TCPA to
 * general business outreach rules applicable to all industries.
 *
 * Debt-specific fields preserved with their enum values for backward compat,
 * but semantically they now mean general outreach consent/opt-out handling.
 */
const ComplianceRulesSchema = new mongoose.Schema({
    // US TCPA compliance (required for all US voice/SMS campaigns)
    tcpaCompliant:         { type: Boolean, default: true },
    // UK PECR compliance (required for UK campaigns)
    pecrCompliant:         { type: Boolean, default: false },
    // US/EU general data regulations
    gdprCompliant:         { type: Boolean, default: false },
    // Industry-specific regulations (free-form list e.g. ['HIPAA', 'FCRA'])
    industryRegulations:   { type: [String], default: [] },
    // Region / state compliance identifiers (UI backward compat for CampaignWorkflowViewer)
    stateLaws:             { type: [String], default: [] },
    // Max contacts per day across all channels
    callFrequencyCap:      { type: Number, default: 3 },
    timeRestrictions: {
        startTime:         { type: String, default: '08:00' },
        endTime:           { type: String, default: '21:00' },
    },
    consentRequired:       { type: Boolean, default: true },
    // Honor opt-outs immediately
    honorOptOut:           { type: Boolean, default: true },
    // Backward-compat aliases (old code may reference these)
    ceaseAndDesist:        { type: Boolean, default: true },  // = honorOptOut
    fdcpaCompliant:        { type: Boolean, default: false }, // debt collection only
    regulationFCompliant:  { type: Boolean, default: false }, // debt collection only
}, { _id: false });

const CampaignSchema = new mongoose.Schema({
    // ── Ownership ─────────────────────────────────────────────────────────────
    // tenant: primary ownership — all new code references this
    tenant: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Tenant',
        // Not required:true to allow gradual migration from user-scoped campaigns
    },
    // user: kept for backward compat — existing campaignRunner queries use this
    // Migrate gradually: when tenant is set, user becomes redundant
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
    },

    // ── Agent Assignment ──────────────────────────────────────────────────────
    // activePersonaId: the AgentPersona driving this campaign
    activePersonaId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AgentPersona',
        default: null,
    },
    // activePlaybookId: the Playbook (node graph) for this campaign
    activePlaybookId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Playbook',
        default: null,
    },
    // activePhoneNumberIds: Twilio numbers assigned to this campaign
    activePhoneNumberIds: [String],

    // ── Campaign Identity ─────────────────────────────────────────────────────
    name:     { type: String, required: true },
    strategy: String,
    status:   { type: String, enum: ['Draft', 'Active', 'Paused', 'Completed'], default: 'Draft' },

    // ── Workflow ──────────────────────────────────────────────────────────────
    workflowSteps:   [WorkflowStepSchema],
    complianceRules: ComplianceRulesSchema,
    channelStrategy: {
        primaryChannel:  { type: String, enum: ['SMS', 'Email', 'Call'] },
        fallbackChannel: { type: String, enum: ['SMS', 'Email', 'Call'] },
        bestDay:         String,
        bestWindow:      String,
    },

    // ── Metrics ───────────────────────────────────────────────────────────────
    contactCount:       { type: Number, default: 0 }, // was: debtorCount
    activeContactCount: { type: Number, default: 0 }, // was: activeDebtorCount
    // Backward-compat aliases
    debtorCount:        { type: Number, default: 0 },
    activeDebtorCount:  { type: Number, default: 0 },

    // ── Generation ────────────────────────────────────────────────────────────
    generatedBy: { type: String, enum: ['AI', 'Manual'], default: 'AI' },
    aiReasoning: String,

    // ── Branding (per-campaign override) ─────────────────────────────────────
    brandingProfileId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'BrandingProfile',
        default: null,
    },
}, { timestamps: true });

CampaignSchema.plugin(toJSON);

CampaignSchema.index({ tenant: 1, status: 1 });
CampaignSchema.index({ user:   1, status: 1 }); // backward compat
CampaignSchema.index({ status: 1 });

module.exports = mongoose.model('Campaign', CampaignSchema);

