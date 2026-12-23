/**
 * AgentPersona.js
 *
 * Evolved from: AIAgent + NegotiationModel (merged into a single coherent document).
 *
 * Architecture Decision:
 *   The old system had AIAgent hold a `configuration` sub-document and a separate
 *   NegotiationModel referenced by ID. This created a "two-step lookup" for the
 *   campaignRunner every time it needed to build a context. Here, we merge them:
 *
 *   - The Persona defines WHO the agent is (tone, voice, identity).
 *   - The EngagementStrategy defines HOW it engages (pacing, tactics, objections).
 *   - The IndustryContext defines WHAT it knows (scripts, qualifiers, boundaries).
 *
 *   This allows the playbookExecutor to do a SINGLE findById() and have everything
 *   it needs to construct an industry-aware, persona-accurate Gemini prompt.
 */

const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

// ──────────────────────────────────────────────────────────────────────────────
// Sub-Schemas: Engagement Strategy
// (Evolved from NegotiationModel — keeps all existing logic, renames concepts)
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Offer tier — in sales: a pricing tier, discount, or service package.
 * In debt: was a settlement tier. The same data structure, semantically broadened.
 */
const OfferTierSchema = new mongoose.Schema({
    label:              String, // e.g., "Best Deal", "Standard", "Minimum"
    discountPercentage: Number, // % discount off asking price / balance
    validForHours:      Number, // How long this offer is valid (for urgency tactics)
}, { _id: false });

const PaymentPlanConfigSchema = new mongoose.Schema({
    maxDurationMonths:          Number,
    minInstallmentPercentage:   Number,
    downPaymentRequiredPercentage: Number,
}, { _id: false });

/**
 * EngagementStrategySchema — replaces NegotiationModel.
 * Names are generalised but the underlying behavioral logic in
 * playbookExecutor.js maps 1:1 to the old fields.
 *
 * Old → New mapping:
 *   offerPacing         → offerPacing        (unchanged — logic preserved)
 *   hardshipProtocol    → objectionProtocol  (generalised)
 *   settlementTiers     → offerTiers         (generalised)
 *   allowedTactics      → allowedTactics     (unchanged)
 *   deescalationStrategy→ deescalationStrategy (unchanged)
 */
const EngagementStrategySchema = new mongoose.Schema({
    name:        String,
    description: String,

    // How aggressively to present offers:
    // 'gradual'   = start high, concede slowly (high-value lead gen, enterprise sales)
    // 'immediate' = show best deal first (volume campaigns, consumer retail)
    // 'consultative' = no "deal" presented, focus on understanding need first (healthcare, HR)
    offerPacing: {
        type: String,
        enum: ['gradual', 'immediate', 'consultative'],
        default: 'consultative',
    },

    // Pricing / offer tiers (empty for non-sales industries)
    offerTiers: [OfferTierSchema],

    // Payment plan options (for industries where installments apply: real estate, debt)
    paymentPlanOptions: {
        weekly:      PaymentPlanConfigSchema,
        'bi-weekly': PaymentPlanConfigSchema,
        monthly:     PaymentPlanConfigSchema,
    },
    allowCustomPlans: Boolean,

    // What to do when a contact claims hardship / raises an objection:
    // 'verify_income'    = ask to verify before proceeding
    // 'offer_pause'      = offer a 30-day pause
    // 'escalate_human'   = immediately transfer to a human
    // 'acknowledge_book' = acknowledge, then book a follow-up call
    objectionProtocol: {
        type: String,
        enum: ['verify_income', 'offer_pause', 'escalate_human', 'acknowledge_book', 'standard'],
        default: 'standard',
    },

    // Behavioral tactics the AI is permitted to use
    allowedTactics: {
        type: [String],
        enum: [
            'expiring_offer',    // "This offer is valid today only"
            'social_proof',      // "Many clients in your situation have chosen this"
            'authority_transfer',// "Let me check with my manager..." (simulated)
            'scarcity',          // "We only have 2 slots available this week"
            'reciprocity',       // Offer something free first
            'loss_aversion',     // "You'd be leaving X on the table"
        ],
        default: [],
    },

    deescalationStrategy: {
        type: String,
        enum: ['empathy_then_redirect', 'pause_and_transfer', 'acknowledge_and_close'],
        default: 'empathy_then_redirect',
    },
}, { _id: false });

// ──────────────────────────────────────────────────────────────────────────────
// Sub-Schemas: Industry Context
// (New — this is where the semantic abstraction power lives)
// ──────────────────────────────────────────────────────────────────────────────

/**
 * QualificationChecklistSchema — the industry-specific questions the agent
 * MUST ask during a call or SMS flow. Used by the Tier 3 Post-Interaction Auditor
 * to grade whether the agent adhered to the playbook.
 *
 * Examples:
 *   Real Estate:  "Did the agent ask for budget?", "Did they ask about timeline?"
 *   Healthcare:   "Did the agent avoid PHI?", "Did they confirm consent for callback?"
 *   HR:           "Did the agent confirm current employment status?"
 */
const QualificationChecklistSchema = new mongoose.Schema({
    question:      String, // The natural language criterion for the auditor
    isRequired:    { type: Boolean, default: false }, // If required and missed → compliance flag
    channel:       { type: String, enum: ['voice', 'sms', 'email', 'any'], default: 'any' },
}, { _id: false });

/**
 * ObjectionRuleSchema — structured objection handling.
 * The agent will be primed with these before each interaction.
 */
const ObjectionRuleSchema = new mongoose.Schema({
    trigger:  String,   // What the contact says, e.g., "I'm not interested"
    strategy: String,   // How to respond, e.g., "Acknowledge, then pivot to value prop"
    response: String,   // Optional: a suggested verbatim response
}, { _id: false });

/**
 * IndustryContextSchema — the deep industry knowledge embedded in the persona.
 * This is injected directly into the Gemini system prompt at runtime.
 */
const IndustryContextSchema = new mongoose.Schema({
    // The industry-specific goal of this agent
    goal: {
        type: String,
        enum: [
            'lead_qualification',  // Real Estate, Sales
            'appointment_booking', // Healthcare, HR, Real Estate
            'support_resolution',  // General Support
            'information_capture', // Education (enrollment inquiries)
            'follow_up',           // Any post-event follow-up
            'reactivation',        // Winback / re-engagement campaigns
            'debt_recovery',       // Preserved for debt collection use-case
        ],
        default: 'lead_qualification',
    },

    // Industry-specific compliance boundaries injected into the Gemini prompt
    // e.g., "Do NOT discuss specific medications.", "Do NOT make specific price guarantees."
    complianceBoundaries: [String],

    // Key qualification questions the agent MUST cover
    qualificationChecklist: [QualificationChecklistSchema],

    // Structured objection handling rules
    objectionHandlingRules: [ObjectionRuleSchema],

    // Custom knowledge base: product details, FAQs, pricing — injected as context
    // Keep concise (< 2000 tokens) for cost efficiency
    knowledgeBase: { type: String, maxlength: 8000 },

    // Key outcome labels for this industry (used in post-interaction audit grading)
    // e.g., Real Estate: ['budget_captured', 'timeline_captured', 'appointment_booked']
    // e.g., Healthcare:  ['consent_confirmed', 'appointment_booked', 'phi_not_disclosed']
    successCriteria: [String],
    disqualificationCriteria: [String], // e.g., "competitor_already_engaged"
}, { _id: false });

// ──────────────────────────────────────────────────────────────────────────────
// Sub-Schemas: Voice Configuration
// (Preserved 1:1 from AIAgent.configuration.voiceLibraryId / defaultVoice)
// ──────────────────────────────────────────────────────────────────────────────

const VoiceConfigSchema = new mongoose.Schema({
    voiceLibraryId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'VoiceLibrary',
    },
    defaultVoice:    String,   // Twilio/Vapi voice fallback name
    voiceLanguage:   String,   // e.g., 'en-US', 'en-GB'
    naturalPauses:   Boolean,
    varyPitch:       Boolean,
    accentMatchingEnabled: Boolean,
    responseLatency: { type: Number, default: 1 }, // seconds delay before AI speaks
    interruptionSensitivity: { type: Number, min: 0, max: 1, default: 0.5 },
}, { _id: false });

// ──────────────────────────────────────────────────────────────────────────────
// Root AgentPersona Schema
// ──────────────────────────────────────────────────────────────────────────────

const AgentPersonaSchema = new mongoose.Schema({
    // Ownership — tenant-scoped
    tenant: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Tenant',
        required: true,
    },

    // ── Identity ───────────────────────────────────────────────────────────────
    name:        { type: String, required: true }, // e.g., "Alex from Apex Realty"
    avatarUrl:   String,
    role:        String, // e.g., "Senior Leasing Agent", "Medical Scheduler"

    // The fundamental personality of the agent — injected verbatim into system prompt
    // e.g., "You are warm, professional, and solution-focused. You never pressure clients."
    basePersona:  { type: String, required: true },
    systemPrompt: String, // Additional instructions layered on top of basePersona

    // Tone slider — maps to Gemini temperature and persona framing
    tone: {
        type: String,
        enum: ['formal', 'professional', 'friendly', 'casual', 'empathetic', 'assertive'],
        default: 'professional',
    },

    // ── Industry & Goal ────────────────────────────────────────────────────────
    industry: {
        type: String,
        enum: ['real_estate', 'hr_recruiting', 'healthcare', 'education', 'sales', 'debt_collection', 'custom'],
        required: true,
    },

    // ── Deep Context (the merged NegotiationModel + industry knowledge) ─────────
    engagementStrategy: { type: EngagementStrategySchema, default: () => ({}) },
    industryContext:    { type: IndustryContextSchema,    default: () => ({}) },
    voiceConfig:        { type: VoiceConfigSchema,        default: () => ({}) },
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

    // ── Performance Metrics (preserved from AIAgent — useful for dashboards) ───
    stats: {
        callCount:        { type: Number, default: 0 },
        smsCount:         { type: Number, default: 0 },
        emailCount:       { type: Number, default: 0 },
        conversionRate:   { type: Number, default: 0 }, // % of leads that hit a successCriteria
        avgSentimentScore:{ type: Number, default: 0 },
        complianceScore:  { type: Number, default: 100 }, // Starts at 100, decremented on flags
        avgCallDuration:  { type: Number, default: 0 },   // seconds
    },

    // ── A/B Testing Hook (preserved from AIAgent.prometheusStatus) ────────────
    abTest: {
        isEnabled:        { type: Boolean, default: false },
        challengerPersonaId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'AgentPersona',
        },
        trafficSplitPct:  { type: Number, default: 50 }, // % routed to challenger
        performanceLift:  Number,
    },

    isDefault:  { type: Boolean, default: false },
    isArchived: { type: Boolean, default: false },

}, { timestamps: true });

// ──────────────────────────────────────────────────────────────────────────────
// Indexes
// ──────────────────────────────────────────────────────────────────────────────
AgentPersonaSchema.index({ tenant: 1 });
AgentPersonaSchema.index({ tenant: 1, industry: 1 });
AgentPersonaSchema.index({ tenant: 1, isDefault: 1 });

// ──────────────────────────────────────────────────────────────────────────────
// Methods
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Builds the full system prompt string that will be injected into Gemini.
 * This is the core abstraction: one method that produces an industry-aware,
 * persona-accurate prompt regardless of the channel (voice/sms/email).
 *
 * @param {Object} contact - The Contact document for the current interaction
 * @param {Object} brand   - The TenantBrand for the current tenant
 * @param {String} channel - 'voice' | 'sms' | 'email'
 * @returns {String} The system prompt string
 */
AgentPersonaSchema.methods.buildSystemPrompt = function(contact, brand, channel = 'voice') {
    const ic = this.industryContext;
    const es = this.engagementStrategy;

    const complianceBoundaryText = ic.complianceBoundaries?.length
        ? `\nCOMPLIANCE BOUNDARIES (NEVER violate these):\n${ic.complianceBoundaries.map(b => `- ${b}`).join('\n')}`
        : '';

    const objectionText = ic.objectionHandlingRules?.length
        ? `\nOBJECTION HANDLING:\n${ic.objectionHandlingRules.map(o => `- If contact says "${o.trigger}": ${o.strategy}`).join('\n')}`
        : '';

    const tacticText = es.allowedTactics?.length
        ? `\nALLOWED PERSUASION TACTICS: ${es.allowedTactics.join(', ')}`
        : '';

    const knowledgeText = ic.knowledgeBase
        ? `\nKNOWLEDGE BASE:\n${ic.knowledgeBase}`
        : '';

    const contactContext = `
CONTACT PROFILE:
- Name: ${contact.fullName || 'the contact'}
- Account/ID: ${contact.externalId || contact._id}
- Custom Fields: ${JSON.stringify(contact.customFields || {})}
- Tags: ${(contact.tags || []).join(', ')}
- Previous Interactions: ${contact.interactionHistory?.length || 0}
    `.trim();

    return `
You are ${this.name}, a ${this.role || 'specialist'} at ${brand.companyName}.
Industry: ${this.industry.replace('_', ' ').toUpperCase()}
Goal: ${ic.goal?.replace('_', ' ').toUpperCase() || 'Assist the contact'}
Tone: ${this.tone}

PERSONA:
${this.basePersona}
${this.systemPrompt ? `\nADDITIONAL INSTRUCTIONS:\n${this.systemPrompt}` : ''}

${contactContext}
${complianceBoundaryText}
${objectionText}
${tacticText}
${knowledgeText}

CHANNEL: This is a ${channel} interaction. Adapt your response style accordingly.
${channel === 'sms' ? '- Keep responses under 160 characters where possible. Be conversational, not formal.' : ''}
${channel === 'email' ? '- Write a structured email. Include a clear subject, body, and call-to-action.' : ''}
${channel === 'voice' ? '- Speak naturally. Use short sentences. Pause appropriately.' : ''}
    `.trim();
};

AgentPersonaSchema.plugin(toJSON);

module.exports = mongoose.model('AgentPersona', AgentPersonaSchema);
