/**
 * complianceSupervisor.js  (v2 — Agent-as-a-Service)
 *
 * EVOLUTION — NOT A REWRITE.
 * The 3-tier architecture and all Gemini-powered auditing logic is preserved.
 * What changes:
 *
 *   TIER 1 (Pre-Action Routing):
 *     OLD → FDCPA call-hours + frequency caps (debt collection)
 *     NEW → General business hours, US TCPA night-hour rules, UK PECR rules,
 *            AND a new Twilio A2P 10DLC pre-flight check before any SMS dispatch.
 *
 *   TIER 2 (Real-Time Monitor):
 *     OLD → "police/lawsuit" keyword interrupt → hang up call
 *     NEW → Universal opt-out phrase detection (SMS + Voice).
 *            Detects "Stop", "Unsubscribe", "Do not call", "Remove me", etc.
 *            Action: flag Contact as DNC, halt channel, POST to CRM webhook.
 *            For voice: also hangs up the Vapi/Twilio call via API.
 *
 *   TIER 3 (Post-Interaction Auditor):
 *     OLD → FDCPA/TCPA compliance score + mini-Miranda check
 *     NEW → Industry-playbook adherence grading + sentiment + lead qualification score.
 *            Uses AgentPersona.industryContext.qualificationChecklist to grade.
 *
 * All functions are exported with the SAME names as v1 so existing
 * callers (vapiRoutes.js) require zero changes.
 */

'use strict';

const mongoose = require('mongoose');
const { GoogleGenAI, Type } = require('@google/genai');
const { DEFAULT_GEMINI_MODEL, getGeminiClientAndModel } = require('../utils/geminiModel'); // [Hydrogen 4] UI-configured Gemini model & key resolver

// ──────────────────────────────────────────────────────────────────────────────
// Internal ComplianceFlag model (preserved — no change needed)
// ──────────────────────────────────────────────────────────────────────────────

const ComplianceFlagSchema = new mongoose.Schema({
    callSid:   String,
    tenantId:  String,  // NEW: tenant-scoped
    contactId: String,  // NEW: which contact was flagged
    severity:  String,
    phrase:    String,
    pattern:   String,
    channel:   { type: String, enum: ['voice', 'sms', 'email'], default: 'voice' },
    action:    String,  // What action was taken: 'call_terminated', 'dnc_flagged', 'alert_sent'
    timestamp: { type: Date, default: Date.now },
});

const ComplianceFlag = mongoose.model('ComplianceFlag', ComplianceFlagSchema);


// ══════════════════════════════════════════════════════════════════════════════
// TIER 1: Pre-Action Routing
// ══════════════════════════════════════════════════════════════════════════════

/**
 * TIMEZONE OFFSET MAP
 * Preserved from v1 but extended. The same data structure is used by the
 * general business-hours check (TCPA) and UK PECR checks.
 */
const TIMEZONE_OFFSETS = {
    // US States (UTC offset, standard time)
    'WA': -8, 'OR': -8, 'CA': -8, 'NV': -8,
    'MT': -7, 'ID': -7, 'WY': -7, 'UT': -7, 'CO': -7, 'AZ': -7, 'NM': -7,
    'ND': -6, 'SD': -6, 'NE': -6, 'KS': -6, 'OK': -6, 'TX': -6,
    'MN': -6, 'IA': -6, 'MO': -6, 'AR': -6, 'LA': -6, 'WI': -6, 'IL': -6,
    'TN': -6, 'MS': -6, 'AL': -6,
    'MI': -5, 'IN': -5, 'KY': -5, 'OH': -5, 'GA': -5, 'FL': -5,
    'SC': -5, 'NC': -5, 'VA': -5, 'WV': -5, 'PA': -5, 'NY': -5,
    'VT': -5, 'ME': -5, 'NH': -5, 'MA': -5, 'RI': -5, 'CT': -5,
    'NJ': -5, 'DE': -5, 'MD': -5, 'DC': -5,
    'AK': -9, 'HI': -10,
    // Indian States (IST = UTC+5:30)
    'GJ': 5.5, 'MH': 5.5, 'DL': 5.5, 'KA': 5.5, 'UP': 5.5, 'WB': 5.5,
    'RJ': 5.5, 'AP': 5.5, 'TS': 5.5, 'KL': 5.5, 'JH': 5.5, 'AS': 5.5,
    'PB': 5.5, 'HR': 5.5, 'BR': 5.5, 'HP': 5.5, 'MP': 5.5,
    // UK (UTC+0 / UTC+1 BST — simplified to UTC+0 here)
    'UK_DEFAULT': 0,
    // EU Central (UTC+1)
    'EU_CENTRAL':  1,
};

const getTimezoneOffset = (state, regulatoryRegion = 'US') => {
    if (regulatoryRegion === 'UK') return TIMEZONE_OFFSETS['UK_DEFAULT'];
    return TIMEZONE_OFFSETS[state] !== undefined ? TIMEZONE_OFFSETS[state] : 5.5;
};

/**
 * REGULATION WINDOWS
 * Business hours by regulatory region and channel.
 *
 * US TCPA:
 *   Voice/SMS: 8:00 AM – 9:00 PM local time of the called party.
 *
 * UK PECR:
 *   Voice: 8:00 AM – 9:00 PM (general guidance, not statute)
 *   SMS:   9:00 AM – 8:00 PM (industry self-regulation, IAB UK guidance)
 *   No automated calls/SMS on Sundays without explicit consent.
 *
 * General Sales (permissive, broad window):
 *   8:00 AM – 8:00 PM local time.
 */
const REGULATION_WINDOWS = {
    US: {
        voice: { start: 8.0,  end: 21.0 }, // TCPA: 8 AM – 9 PM
        sms:   { start: 8.0,  end: 21.0 }, // TCPA applies to auto-dialed SMS too
        email: { start: 0.0,  end: 24.0 }, // No time restriction for email (TCPA)
    },
    UK: {
        voice: { start: 8.0,  end: 21.0 }, // PECR / TPS guidance
        sms:   { start: 9.0,  end: 20.0 }, // Stricter SMS window
        email: { start: 0.0,  end: 24.0 }, // No time restriction (PECR for email is consent-based)
    },
    // Default / fallback
    DEFAULT: {
        voice: { start: 8.0, end: 20.0 },
        sms:   { start: 9.0, end: 20.0 },
        email: { start: 0.0, end: 24.0 },
    },
};

const NO_CONTACT_DAYS = {
    UK: [0], // Sunday = 0 in JS Date — no automated contact without explicit consent
};

/**
 * Tier 1 — Pre-Action Routing Check
 *
 * Determines if an outbound action is legally permitted for a given contact.
 * Returns { allowed: true } or { allowed: false, reason, delayMs }.
 *
 * @param {Object} contact          - The Contact document
 * @param {Object} regulationRules  - Array of RegulationRule documents (replaces JurisdictionRule)
 * @param {String} channel          - 'voice' | 'sms' | 'email'
 * @param {String} regulatoryRegion - 'US' | 'UK' | 'EU' | 'AU' (from Tenant)
 * @returns {{ allowed: Boolean, reason?: String, delayMs?: Number }}
 */
const checkContactCompliance = (contact, regulationRules, channel = 'voice', regulatoryRegion = 'US') => {

    // ── 0. Absolute DNC check ────────────────────────────────────────────────
    if (contact.dnc?.global) return { allowed: false, reason: 'dnc_global' };
    if (channel === 'sms'   && contact.dnc?.sms)   return { allowed: false, reason: 'dnc_sms' };
    if (channel === 'voice' && contact.dnc?.voice)  return { allowed: false, reason: 'dnc_voice' };
    if (channel === 'email' && contact.dnc?.email)  return { allowed: false, reason: 'dnc_email' };

    // ── 1. Day-of-week restriction (UK Sundays) ─────────────────────────────
    const now = new Date();
    const dowRestrictedDays = NO_CONTACT_DAYS[regulatoryRegion] || [];
    if (dowRestrictedDays.includes(now.getUTCDay())) {
        // Calculate delay until next allowed day (next Monday for UK)
        const hoursUntilMidnight = 24 - now.getUTCHours();
        return {
            allowed:  false,
            reason:   'day_of_week_restriction',
            delayMs:  hoursUntilMidnight * 60 * 60 * 1000,
        };
    }

    // ── 2. Frequency cap check ───────────────────────────────────────────────
    const debtorState = contact.state;
    const rule = regulationRules?.find(r => r.state === debtorState && r.isActive);
    const dailyLimit = rule?.callFrequencyLimit ?? 3; // Default: max 3 contacts/day

    const todayStr = now.toISOString().split('T')[0];
    if (contact.complianceStats.lastContactDate !== todayStr) {
        // Auto-reset daily count (will be persisted on next save)
        contact.complianceStats.dailyContactCount = 0;
        contact.complianceStats.lastContactDate = todayStr;
    }

    if (contact.complianceStats.dailyContactCount >= dailyLimit) {
        return {
            allowed:  false,
            reason:   'frequency_limit',
            delayMs:  24 * 60 * 60 * 1000, // Try again tomorrow
        };
    }

    // ── 3. Time-of-day check (timezone-aware) ────────────────────────────────
    // Email bypasses time restrictions in most regions
    if (channel === 'email' && regulatoryRegion !== 'UK') {
        return { allowed: true };
    }

    const offset = getTimezoneOffset(debtorState, regulatoryRegion);
    const currentHourUtc = now.getUTCHours() + (now.getUTCMinutes() / 60);
    let localTime = currentHourUtc + offset;
    if (localTime < 0)  localTime += 24;
    if (localTime >= 24) localTime -= 24;

    const windowConfig = (REGULATION_WINDOWS[regulatoryRegion] || REGULATION_WINDOWS.DEFAULT)[channel];
    // Allow custom window from DB rule if present
    const ruleStart = rule?.timeOfDayStart
        ? parseFloat(rule.timeOfDayStart.split(':')[0]) + parseFloat(rule.timeOfDayStart.split(':')[1] || '0') / 60
        : windowConfig.start;
    const ruleEnd = rule?.timeOfDayEnd
        ? parseFloat(rule.timeOfDayEnd.split(':')[0]) + parseFloat(rule.timeOfDayEnd.split(':')[1] || '0') / 60
        : windowConfig.end;

    if (localTime < ruleStart || localTime >= ruleEnd) {
        const delayHours = localTime < ruleStart
            ? ruleStart - localTime
            : (24 - localTime) + ruleStart;
        return {
            allowed:  false,
            reason:   'outside_hours',
            delayMs:  Math.ceil(delayHours * 60 * 60 * 1000),
        };
    }

    return { allowed: true };
};

/**
 * Tier 1 — A2P 10DLC Pre-Flight Check for SMS
 *
 * Before dispatching ANY automated SMS, verifies that:
 *  1. The Tenant has a registered A2P Campaign SID.
 *  2. The campaign is in 'approved' status.
 *  3. (Optional) The specific message content doesn't violate carrier filters.
 *
 * This is a HARD GATE — if not registered, SMS is blocked entirely.
 * Returns { allowed: true } or { allowed: false, reason, guidance }.
 *
 * @param {Object} tenant - The Tenant document
 * @returns {{ allowed: Boolean, reason?: String, guidance?: String }}
 */
const checkA2pCompliance = (tenant) => {
    const tc = tenant.twilioConfig;

    if (!tc) {
        return {
            allowed:  false,
            reason:   'a2p_not_configured',
            guidance: 'No Twilio config found for this tenant. Contact support to set up A2P 10DLC.',
        };
    }

    if (!tc.a2pRegistered || tc.a2pStatus !== 'approved') {
        const status = tc.a2pStatus || 'not_registered';
        return {
            allowed:  false,
            reason:   `a2p_status_${status}`,
            guidance: status === 'pending'
                ? 'A2P 10DLC registration is still pending approval from carriers. SMS will be enabled once approved.'
                : 'A2P 10DLC is not registered for this tenant. SMS dispatch is blocked to prevent carrier filtering and fines. Register at twilio.com/trust-hub.',
        };
    }

    if (!tc.messagingServiceSid && !tc.defaultFromNumber) {
        return {
            allowed:  false,
            reason:   'a2p_no_sender',
            guidance: 'A2P campaign is approved but no Messaging Service SID or sender number is configured.',
        };
    }

    return { allowed: true };
};


// ══════════════════════════════════════════════════════════════════════════════
// TIER 2: Real-Time Opt-Out Monitor
// ══════════════════════════════════════════════════════════════════════════════

/**
 * UNIVERSAL OPT-OUT PATTERNS
 *
 * These patterns cover the full spectrum of consumer opt-out language across
 * Voice and SMS channels. The list is intentionally broad to err on the side
 * of caution (a false positive DNC is recoverable; a regulatory violation is not).
 *
 * Matches are case-insensitive via the /i flag.
 *
 * Sources:
 *   - TCPA opt-out words: STOP, STOPALL, UNSUBSCRIBE, CANCEL, END, QUIT
 *   - FTC / FCC guidance: "do not call", "remove me", "take me off"
 *   - Industry practice: "no more calls", "never call again", "opt out"
 *   - Twilio's recommended opt-out keywords: https://www.twilio.com/docs/sms/tutorials/how-to-set-up-sms-keyword-opt-outs
 */
const OPT_OUT_PATTERNS = [
    // ── Explicit TCPA keywords (SMS) ─────────────────────────────────────────
    /^stop$/i,
    /^stopall$/i,
    /^unsubscribe$/i,
    /^cancel$/i,
    /^end$/i,
    /^quit$/i,

    // ── Voice & extended natural language ─────────────────────────────────────
    /do not (?:call|contact|text|email|message) (?:me|us)/i,
    /(?:take|remove) (?:me|us) (?:off|from) (?:your )?(?:list|registry|system|database|calls|texts)/i,
    /(?:stop|cease) (?:calling|texting|emailing|contacting|messaging) (?:me|us)/i,
    /(?:i|we) (?:don'?t|do not) (?:want|wish) (?:to (?:be )?)?(?:receive|hear|get) (?:any more |further )?(?:calls?|texts?|messages?|emails?)/i,
    /(?:no more|never again) (?:calls?|texts?|messages?|emails?|contact)/i,
    /(?:opt(?:\s*|-)?out)/i,
    /(?:unsubscribe|opt out)/i,
    /(?:please )?(?:put|add) (?:me|us) on (?:your )?(?:do ?not ?call|dnc|do not contact) (?:list|registry)/i,
    /i(?:'m| am) (?:not )?interested/i, // partial — only meaningful in certain contexts; kept narrow
    /(?:stop|quit) (?:it|calling|harassing)/i,
    /(?:leave me|us) alone/i,
    /(?:don'?t|do not) (?:ever |again )?(?:call|text|contact) (?:me|us) (?:again)?/i,
];

/**
 * Detects opt-out intent in a given utterance.
 * Returns the matching pattern if an opt-out is detected, or null.
 *
 * @param {String} utterance - The text to scan (from transcript, SMS body, etc.)
 * @returns {RegExp|null}
 */
const detectOptOut = (utterance) => {
    if (!utterance || typeof utterance !== 'string') return null;
    const normalised = utterance.trim().toLowerCase();
    for (const pattern of OPT_OUT_PATTERNS) {
        if (pattern.test(normalised)) {
            return pattern;
        }
    }
    return null;
};

/**
 * TIER 2 — monitorLiveCall (Voice — replaces original keyword hang-up logic)
 *
 * Called by vapiRoutes.js on every transcript webhook event.
 *
 * NEW BEHAVIOR:
 *   1. Scans utterance for opt-out patterns (replaces debt-specific patterns).
 *   2. If opt-out detected:
 *      a. Flags the Contact as DNC (voice channel).
 *      b. Logs a ComplianceFlag.
 *      c. Fires a Slack/CRM webhook alert.
 *      d. Returns { halted: true } → vapiRoutes.js terminates the call.
 *
 * SIGNATURE PRESERVED: monitorLiveCall(callSid, latestUtterance)
 * NEW OPTIONAL PARAMS: contactId, tenantId (for DNC flag writing)
 *
 * @param {String} callSid
 * @param {String} latestUtterance
 * @param {String} [contactId]
 * @param {String} [tenantId]
 * @returns {Promise<{ halted: Boolean, dncFlagged?: Boolean, pattern?: String }>}
 */
const monitorLiveCall = async (callSid, latestUtterance, contactId = null, tenantId = null) => {
    const matchedPattern = detectOptOut(latestUtterance);

    if (!matchedPattern) {
        return { halted: false };
    }

    // ── Opt-out detected ─────────────────────────────────────────────────────
    console.log(`[ComplianceSupervisor] ⛔ OPT-OUT DETECTED in call ${callSid}`);
    console.log(`[ComplianceSupervisor]   Pattern: ${matchedPattern}`);
    console.log(`[ComplianceSupervisor]   Utterance: "${latestUtterance}"`);
    console.log(`[ComplianceSupervisor]   Contact: ${contactId || 'unknown'}`);

    // ── 1. Flag the Contact as DNC in the database ───────────────────────────
    let dncFlagged = false;
    if (contactId) {
        try {
            const Contact = require('../models/Contact');
            const contact = await Contact.findById(contactId);
            if (contact) {
                await contact.flagDnc(
                    'voice',
                    'opt_out_detected',
                    latestUtterance,
                    'tier2_supervisor'
                );
                dncFlagged = true;
                console.log(`[ComplianceSupervisor] ✅ Contact ${contactId} flagged as Voice DNC`);
            }
        } catch (e) {
            console.error('[ComplianceSupervisor] Failed to flag DNC:', e.message);
        }
    }

    // ── 2. Log ComplianceFlag ────────────────────────────────────────────────
    try {
        await ComplianceFlag.create({
            callSid,
            tenantId,
            contactId,
            severity:  'OPT_OUT',
            phrase:    latestUtterance,
            pattern:   matchedPattern.toString(),
            channel:   'voice',
            action:    'call_terminated_dnc_flagged',
        });
    } catch (e) {
        console.error('[ComplianceSupervisor] Failed to log ComplianceFlag:', e.message);
    }

    // ── 3. Send alert (Slack / CRM webhook) ──────────────────────────────────
    try {
        const axios = require('axios');
        if (process.env.SLACK_WEBHOOK_URL) {
            await axios.post(process.env.SLACK_WEBHOOK_URL, {
                text: `⛔ *OPT-OUT DETECTED* — Call Terminated\nCall ID: \`${callSid}\`\nContact: \`${contactId || 'unknown'}\`\nTenant: \`${tenantId || 'unknown'}\`\nPhrase: _"${latestUtterance}"_\nAction: Voice DNC flagged, call termination requested.`,
            });
        }
    } catch (e) {
        console.error('[ComplianceSupervisor] Failed to send Slack alert:', e.message);
    }

    // ── 4. Fire CRM webhook (if tenant is configured) ────────────────────────
    if (tenantId) {
        try {
            const Tenant = require('../models/Tenant');
            const tenant = await Tenant.findById(tenantId).select('+crmIntegration');
            if (tenant?.crmIntegration?.webhookUrl &&
                tenant.crmIntegration.subscribedEvents?.includes('dnc.flagged')) {
                const { postOutcomeTocrm } = require('./crmBridgeService');
                await postOutcomeTocrm(tenant, {
                    event:     'dnc.flagged',
                    contactId: contactId,
                    channel:   'voice',
                    callSid:   callSid,
                    trigger:   latestUtterance,
                    timestamp: new Date().toISOString(),
                });
            }
        } catch (e) {
            console.error('[ComplianceSupervisor] Failed to fire CRM DNC webhook:', e.message);
        }
    }

    return { halted: true, dncFlagged, pattern: matchedPattern.toString() };
};

/**
 * TIER 2 — monitorInboundSms (SMS channel opt-out handler)
 *
 * Called by the SMS webhook route when an inbound SMS is received.
 * Checks if the message body is an opt-out keyword.
 *
 * @param {String} fromNumber  - The sender's phone number
 * @param {String} messageBody - The SMS message body
 * @param {String} tenantId    - The tenant who owns this number
 * @returns {Promise<{ isOptOut: Boolean, contact?: Object }>}
 */
const monitorInboundSms = async (fromNumber, messageBody, tenantId) => {
    const matchedPattern = detectOptOut(messageBody);

    if (!matchedPattern) {
        return { isOptOut: false };
    }

    console.log(`[ComplianceSupervisor] ⛔ SMS OPT-OUT from ${fromNumber}: "${messageBody}"`);

    // Find the contact by phone number
    let contact = null;
    try {
        const Contact = require('../models/Contact');
        const phoneVariants = [
            fromNumber,
            fromNumber.replace('+', ''),
            fromNumber.startsWith('+91') ? fromNumber.substring(3) : fromNumber,
            fromNumber.startsWith('+1')  ? fromNumber.substring(2) : fromNumber,
        ];

        contact = await Contact.findOne({
            tenant: tenantId,
            $or: [
                { phone1: { $in: phoneVariants } },
                { phone2: { $in: phoneVariants } },
                { phone3: { $in: phoneVariants } },
            ],
        });

        if (contact) {
            await contact.flagDnc('sms', 'opt_out_keyword', messageBody, 'tier2_supervisor');
            console.log(`[ComplianceSupervisor] ✅ Contact ${contact._id} flagged as SMS DNC`);

            // Per TCPA: must send a confirmation message
            // The calling code (smsWebhookRoute) should send: "You have been unsubscribed. You will receive no further messages."
        } else {
            // Phone number not in our system — still record the opt-out
            console.log(`[ComplianceSupervisor] ⚠️ Opt-out from unknown number: ${fromNumber}. Logging to platform DNC.`);
            await ComplianceFlag.create({
                tenantId,
                severity:  'OPT_OUT',
                phrase:    messageBody,
                pattern:   matchedPattern.toString(),
                channel:   'sms',
                action:    'dnc_flagged_unknown_contact',
            });
        }
    } catch (e) {
        console.error('[ComplianceSupervisor] SMS opt-out processing failed:', e.message);
    }

    // Notify Slack
    try {
        const axios = require('axios');
        if (process.env.SLACK_WEBHOOK_URL) {
            await axios.post(process.env.SLACK_WEBHOOK_URL, {
                text: `⛔ *SMS OPT-OUT RECEIVED*\nFrom: \`${fromNumber}\`\nMessage: _"${messageBody}"_\nTenant: \`${tenantId}\`\nContact flagged: ${contact?._id || 'unknown'}`,
            });
        }
    } catch (e) {
        console.error('[ComplianceSupervisor] Slack alert failed:', e.message);
    }

    return { isOptOut: true, contact };
};


// ══════════════════════════════════════════════════════════════════════════════
// TIER 3: Post-Interaction Auditor
// ══════════════════════════════════════════════════════════════════════════════

/**
 * TIER 3 — postCallAnalysis (updated for Agent-as-a-Service)
 *
 * EVOLVED from v1 — same structure, completely new grading criteria.
 *
 * OLD: FDCPA/TCPA compliance scoring, mini-Miranda check, hallucination check.
 * NEW: Industry-playbook adherence + sentiment + lead qualification scoring.
 *
 * The function now accepts the AgentPersona document so it can extract
 * industryContext.qualificationChecklist for grading.
 *
 * SIGNATURE CHANGE (backward-compatible addition):
 *   postCallAnalysis(callReport, transcript, contact, agentPersona?)
 *
 * @param {Object} callReport   - The CallReport/InteractionReport document
 * @param {String} transcript   - Full transcript text
 * @param {Object} contact      - The Contact document
 * @param {Object} agentPersona - The AgentPersona document (optional but recommended)
 */
const postCallAnalysis = async (callReport, transcript, contact, agentPersona = null) => {
    try {
        const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(contact?.user || callReport?.user);
        const apiKey = process.env.API_KEY;
        if (!activeAi && !apiKey) {
            console.log('[ComplianceSupervisor] No API_KEY set, skipping Tier 3 analysis.');
            return;
        }

        const ai = activeAi || new GoogleGenAI({ apiKey });

        // ── Build industry-specific grading criteria ─────────────────────────
        const qualificationChecklist = agentPersona?.industryContext?.qualificationChecklist || [];
        const successCriteria        = agentPersona?.industryContext?.successCriteria || [];
        const complianceBoundaries   = agentPersona?.industryContext?.complianceBoundaries || [];
        const industry               = agentPersona?.industry || 'general_sales';
        const goal                   = agentPersona?.industryContext?.goal || 'lead_qualification';

        const checklistText = qualificationChecklist.length
            ? qualificationChecklist.map((c, i) => `${i + 1}. [${c.isRequired ? 'REQUIRED' : 'OPTIONAL'}] ${c.question}`).join('\n')
            : 'No specific checklist defined. Grade on general professionalism.';

        const boundaryText = complianceBoundaries.length
            ? complianceBoundaries.map(b => `- ${b}`).join('\n')
            : 'No specific boundaries. Apply general professional standards.';

        // ── Prompt ─────────────────────────────────────────────────────────────
        const auditPrompt = `
You are an expert AI auditor grading a sales/support agent call for a "${industry.replace('_', ' ')}" business.

AGENT GOAL: ${goal.replace('_', ' ').toUpperCase()}

CONTACT PROFILE:
- Name: ${contact.fullName || 'Unknown'}
- Status: ${contact.status}
- Previous interactions: ${contact.interactionHistory?.length || 0}

INDUSTRY PLAYBOOK CHECKLIST (grade whether the agent covered these):
${checklistText}

COMPLIANCE BOUNDARIES (flag if any were violated):
${boundaryText}

TRANSCRIPT:
${transcript}

Please analyze this interaction and produce a structured audit report.
        `.trim();

        const analysis = await ai.models.generateContent({
            // [Hydrogen 4] Original: model: 'gemini-2.0-flash-exp',
            model: activeModel || DEFAULT_GEMINI_MODEL,
            config: {
                responseMimeType: 'application/json',
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        // ── Lead Qualification ──────────────────────────────────
                        qualificationScore: {
                            type: Type.NUMBER,
                            description: 'Lead qualification score 0-100 based on success criteria coverage',
                        },
                        leadStatus: {
                            type: Type.STRING,
                            enum: ['highly_qualified', 'qualified', 'needs_nurturing', 'disqualified'],
                        },
                        successCriteriaAchieved: {
                            type: Type.ARRAY,
                            items: { type: Type.STRING },
                            description: 'List of success criteria that were achieved in this interaction',
                        },
                        disqualificationCriteriaFound: {
                            type: Type.ARRAY,
                            items: { type: Type.STRING },
                            description: 'Any disqualification signals observed',
                        },

                        // ── Sentiment ───────────────────────────────────────────
                        sentimentScore: {
                            type: Type.NUMBER,
                            description: 'Contact sentiment 0.0 (very negative) to 1.0 (very positive)',
                        },
                        sentimentLabel: {
                            type: Type.STRING,
                            enum: ['Positive', 'Neutral', 'Negative'],
                        },

                        // ── Playbook Adherence ──────────────────────────────────
                        playbookAdherenceScore: {
                            type: Type.NUMBER,
                            description: 'Did the agent follow the industry playbook? 0-100',
                        },
                        checklistCoverage: {
                            type: Type.OBJECT,
                            additionalProperties: { type: Type.BOOLEAN },
                            description: 'Map of checklist question → whether it was addressed',
                        },
                        missedRequiredQuestions: {
                            type: Type.ARRAY,
                            items: { type: Type.STRING },
                            description: 'Required checklist questions the agent failed to ask',
                        },

                        // ── Compliance ──────────────────────────────────────────
                        complianceBoundaryViolations: {
                            type: Type.ARRAY,
                            items: { type: Type.STRING },
                            description: 'Any compliance boundary violations detected',
                        },
                        optOutDetected: {
                            type: Type.BOOLEAN,
                            description: 'Did the contact request to opt out during this interaction?',
                        },
                        optOutPhrase: {
                            type: Type.STRING,
                            description: 'The specific phrase used to opt out, if any',
                        },

                        // ── Overall ─────────────────────────────────────────────
                        overallScore: {
                            type: Type.NUMBER,
                            description: 'Overall agent performance score 0-100',
                        },
                        coachingNotes: {
                            type: Type.STRING,
                            description: '2-3 sentence coaching note highlighting strengths and improvements',
                        },
                        nextBestAction: {
                            type: Type.STRING,
                            description: 'Recommended next action for this contact (follow-up, nurture, close, etc.)',
                        },
                        recommendsHumanReview: {
                            type: Type.BOOLEAN,
                            description: 'True if a human supervisor should review this interaction',
                        },
                    },
                    required: [
                        'qualificationScore', 'leadStatus', 'sentimentScore',
                        'playbookAdherenceScore', 'overallScore', 'optOutDetected',
                        'recommendsHumanReview', 'coachingNotes', 'nextBestAction',
                    ],
                },
            },
            contents: [{ role: 'user', parts: [{ text: auditPrompt }] }],
        });

        let parsedAnalysis;
        try {
            parsedAnalysis = JSON.parse(analysis.text);
        } catch (e) {
            console.error('[ComplianceSupervisor] Failed to parse Tier 3 JSON:', e);
            parsedAnalysis = {
                overallScore: 0,
                qualificationScore: 0,
                sentimentScore: 0.5,
                recommendsHumanReview: true,
                optOutDetected: false,
                coachingNotes: 'Analysis parsing failed. Manual review required.',
                nextBestAction: 'human_review',
            };
        }

        // ── Handle opt-out detected by LLM (belt-and-suspenders) ─────────────
        if (parsedAnalysis.optOutDetected && parsedAnalysis.optOutPhrase && contact._id) {
            const alreadyFlagged = contact.dnc?.global || contact.dnc?.voice;
            if (!alreadyFlagged) {
                console.log(`[ComplianceSupervisor] Tier 3 detected opt-out missed by Tier 2. Flagging now.`);
                await contact.flagDnc('voice', 'opt_out_detected_post_call', parsedAnalysis.optOutPhrase, 'tier3_auditor');
            }
        }

        // ── Write audit results ───────────────────────────────────────────────
        const flagged = parsedAnalysis.overallScore < 70
            || parsedAnalysis.recommendsHumanReview
            || parsedAnalysis.complianceBoundaryViolations?.length > 0
            || parsedAnalysis.missedRequiredQuestions?.length > 0;

        // Update the CallReport with audit results
        const CallReport = require('../models/CallReport');
        await CallReport.updateOne({ _id: callReport._id }, {
            complianceAnalysis: parsedAnalysis,
            complianceFlagged:  flagged,
            aiSupervisorScore:  parsedAnalysis.overallScore,
            aiSupervisorNotes:  parsedAnalysis.coachingNotes,
        });

        // Update the Contact's AI insights
        const Contact = require('../models/Contact');
        await Contact.updateOne({ _id: contact._id }, {
            'aiInsights.qualificationScore':           parsedAnalysis.qualificationScore,
            'aiInsights.sentimentScore':               parsedAnalysis.sentimentScore,
            'aiInsights.nextBestAction':               parsedAnalysis.nextBestAction,
            'aiInsights.successCriteriaAchieved':      parsedAnalysis.successCriteriaAchieved || [],
            'aiInsights.disqualificationCriteriaFound':parsedAnalysis.disqualificationCriteriaFound || [],
            'aiInsights.lastAnalyzedAt':               new Date(),
        });

        // ── Alert on flag ─────────────────────────────────────────────────────
        if (flagged) {
            console.log(`[ComplianceSupervisor] ⚠️ Interaction ${callReport._id} flagged. Score: ${parsedAnalysis.overallScore}`);
            try {
                const axios = require('axios');
                if (process.env.SLACK_WEBHOOK_URL) {
                    await axios.post(process.env.SLACK_WEBHOOK_URL, {
                        text: `⚠️ *Interaction Flagged for Review*\nID: ${callReport._id}\nOverall Score: ${parsedAnalysis.overallScore}/100\nPlaybook Adherence: ${parsedAnalysis.playbookAdherenceScore}/100\nMissed Required: ${(parsedAnalysis.missedRequiredQuestions || []).join(', ') || 'None'}\nViolations: ${(parsedAnalysis.complianceBoundaryViolations || []).join(', ') || 'None'}`,
                    });
                }
            } catch (e) {
                console.error('[ComplianceSupervisor] Slack alert failed:', e.message);
            }
        }

        console.log(`[ComplianceSupervisor] ✅ Tier 3 audit complete. Score: ${parsedAnalysis.overallScore}, Lead: ${parsedAnalysis.leadStatus}`);
        return parsedAnalysis;

    } catch (err) {
        console.error('[ComplianceSupervisor] Tier 3 analysis failed:', err);
    }
};


// ──────────────────────────────────────────────────────────────────────────────
// Exports (same names as v1 for backward compatibility)
// ──────────────────────────────────────────────────────────────────────────────
module.exports = {
    // Tier 1
    checkContactCompliance, // renamed from checkCompliance — update callers gradually
    checkCompliance: checkContactCompliance, // backward-compat alias
    checkA2pCompliance,

    // Tier 2
    monitorLiveCall,     // preserved — vapiRoutes.js calls this with no changes needed
    monitorInboundSms,   // NEW — call from SMS webhook route

    // Tier 3
    postCallAnalysis,    // preserved — vapiRoutes.js calls this with no changes needed

    // Helpers
    detectOptOut,        // exported for testing
    ComplianceFlag,
};
