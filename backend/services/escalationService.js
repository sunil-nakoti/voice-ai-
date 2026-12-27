'use strict';

const crypto = require('crypto');
const Setting = require('../models/Setting');
const Notification = require('../models/Notification');
const LiveCall = require('../models/LiveCall');
const AIAgent = require('../models/AIAgent');
const { postOutcomeTocrm, Outcomes } = require('./crmBridgeService');
const googleSheetsService = require('./googleSheetsService');

/**
 * Signed Twilio webhook action URL builder so multi-turn <Gather> & transfer callbacks
 * authenticate cleanly via validateTwilioWebhook even when bridged from NovaDial.
 */
function buildSignedTwilioActionUrl({ apiUrl, routePath, apiKey = '', extraParams = {} }) {
    const cleanPath = routePath.startsWith('/') ? routePath : `/${routePath}`;
    const fullPath = `/api${cleanPath}`;
    const search = new URLSearchParams();
    if (apiKey) {
        const dialerTs = String(Date.now());
        const dialerSig = crypto
            .createHmac('sha256', apiKey)
            .update(`${fullPath}|${dialerTs}`)
            .digest('hex');
        search.set('apiKey', apiKey);
        search.set('dialerTs', dialerTs);
        search.set('dialerSig', dialerSig);
    }
    for (const [k, v] of Object.entries(extraParams)) {
        if (v !== undefined && v !== null && v !== '') {
            search.set(k, String(v));
        }
    }
    const qs = search.toString();
    return `${apiUrl}${cleanPath}${qs ? `?${qs}` : ''}`;
}

/**
 * Resolve per-agent + per-admin escalation & human handoff policy.
 */
async function resolveEscalationConfig({ agent = null, userId = null, tenant = null }) {
    const resolvedUserId = userId || agent?.user || tenant?.ownerUser || null;
    const setting = resolvedUserId ? await Setting.findOne({ user: resolvedUserId }).lean().catch(() => null) : null;

    const agentEsc = agent?.escalationConfig || agent?.configuration?.escalationConfig || {};
    const defaults = setting?.escalationDefaults || {};

    const primaryNum = (agentEsc.humanTransferNumber || defaults.fallbackHumanNumber || setting?.defaultContactPhone || '').trim();
    const backups = Array.isArray(agentEsc.backupNumbers) ? agentEsc.backupNumbers.map(n => String(n).trim()).filter(Boolean) : [];
    const targetNumbers = [primaryNum, ...backups].filter(Boolean);

    return {
        enabled: agentEsc.enabled !== false && defaults.enabled !== false,
        humanTransferNumber: targetNumbers[0] || '',
        backupNumbers: backups,
        targetNumbers,
        autoTransferOnDispute: agentEsc.autoTransferOnDispute !== false,
        legalRespectfulFallback: agentEsc.legalRespectfulFallback !== false && defaults.legalDeescalationEnabled !== false,
        adminGuidance: (agentEsc.adminGuidance || defaults.adminGuidance || '').trim(),
        shiftHoursEnabled: Boolean(agentEsc.shiftHoursEnabled),
        shiftStart: agentEsc.shiftStart || '09:00',
        shiftEnd: agentEsc.shiftEnd || '18:00',
        shiftTimezone: agentEsc.shiftTimezone || 'UTC',
    };
}

/**
 * Check whether human agents are currently on shift.
 */
function isHumanWithinShift(cfg) {
    if (!cfg || !cfg.enabled) return false;
    if (!cfg.humanTransferNumber) return false;
    if (!cfg.shiftHoursEnabled) return true;

    try {
        const nowParts = new Intl.DateTimeFormat('en-GB', {
            timeZone: cfg.shiftTimezone || 'UTC',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
        }).format(new Date()).split(':');
        const currentMins = parseInt(nowParts[0], 10) * 60 + parseInt(nowParts[1], 10);
        const [sh, sm] = String(cfg.shiftStart || '09:00').split(':').map(Number);
        const [eh, em] = String(cfg.shiftEnd || '18:00').split(':').map(Number);
        const startMins = (sh || 9) * 60 + (sm || 0);
        const endMins = (eh || 18) * 60 + (em || 0);
        return currentMins >= startMins && currentMins <= endMins;
    } catch {
        return true;
    }
}

/**
 * Load lightweight Google Sheet appointment snapshot (cached 45s) so AI knows existing slots without latency overhead.
 */
async function getSheetPromptContext(userId, sheetOverride = null) {
    if (!userId) return '';
    try {
        const res = await Promise.race([
            googleSheetsService.readSheetAppointments(userId, 15, sheetOverride, true),
            new Promise((resolve) => setTimeout(() => resolve({ configured: false, rows: [] }), 900)),
        ]);
        if (!res.configured || !res.rows.length) {
            return res.configured ? 'Admin Google Sheet is connected (currently empty — ready for new bookings).' : '';
        }
        const preview = res.rows.slice(0, 8).map(r =>
            `[${r['Appointment ID'] || r._rowNumber}] ${r['Customer Name'] || 'Customer'} | ${r.Date || ''} ${r.Time || ''} | ${r.Status || ''} | ${r.Purpose || ''}`
        ).join('; ');
        return `Connected Admin Google Sheet recent appointments (avoid overlapping slots): ${preview}`;
    } catch {
        return '';
    }
}

function getUpcomingCalendarReference(days = 10) {
    const out = [];
    const now = new Date();
    const base = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    for (let i = 0; i < days; i++) {
        const d = new Date(base.getTime() + i * 86400000);
        const iso = d.toISOString().slice(0, 10);
        const weekday = d.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
        out.push(`${iso}=${weekday}`);
    }
    return out.join(', ');
}

/**
 * Build comprehensive Legal Compliance, Respectful De-escalation, Human Escalation & Appointment instructions.
 */
function buildAgentOperationalPrompt({ agent, escalationCfg, sheetContext = '', companyName = '', tableName = '' }) {
    const hasHuman = isHumanWithinShift(escalationCfg);
    const adminGuidance = escalationCfg?.adminGuidance
        ? `ADMIN ESCALATION & POLICY GUIDANCE:\n${escalationCfg.adminGuidance}\n`
        : '';
    const bizName = companyName && !/^https?:\/\//i.test(companyName) ? companyName : '';

    return `
MANDATORY CONDUCT, IDENTITY CLARITY & COMPLIANCE RULES:
1. Keep replies natural, concise (1-2 short spoken sentences), polite, and TCPA/UDAAP compliant.
2. ${bizName ? `Represent "${bizName}" accurately` : 'Clearly state the organization/business name'} — NEVER invent unrelated facilities (e.g., never claim to be a hospital/clinic unless instructed) and never read raw website URLs aloud unless asked.
3. NEVER argue, pressure, threaten, or mislead. If the caller says "stop calling", "do not call", or "remove me": apologize politely and set action="opt_out".
4. ARGUMENT / ESCALATION HANDLING:
   - ${hasHuman
        ? 'A human supervisor/agent IS available. If hostility escalates or caller asks for a human/manager, politely confirm transfer and set action="transfer_human".'
        : 'NO human agent is available right now. De-escalate calmly, follow Admin Guidance, and offer to book a priority callback.'}
${adminGuidance}
APPOINTMENT BOOKING & CALENDAR MEMORY RULES${tableName ? ` (Calendar Table: ${tableName})` : ''}:
- Calendar reference (UTC): ${getUpcomingCalendarReference(10)}.
- Use the CONVERSATION SO FAR to remember customerName, dateStr, timeStr, email, and purpose stated in earlier turns! Never forget earlier turns.
- EMAIL IS OPTIONAL! Once you have the date (YYYY-MM-DD), time (HH:MM 24h), and customer name (from any turn), do NOT stall asking for email — immediately confirm the exact date & time aloud, set action="book_appointment", and fill appointment JSON fields.
- If the caller asks to change/reschedule or cancel an existing booking, set action="update_appointment" with the new dateStr/timeStr (or status="cancelled").
${sheetContext ? `- ${sheetContext}` : ''}
`.trim();
}

/**
 * Record escalation alert, notify admin, emit CRM event, and execute either live <Dial> transfer
 * or respectful legal de-escalation fallback when no human is available.
 */
async function handleVoiceTransferOrFallback({
    twiml,
    apiUrl,
    authParams = {},
    pollyVoice = 'Polly.Joanna-Neural',
    escalationCfg,
    callerId = '',
    customerNumber = '',
    callSid = '',
    reason = 'Escalation requested',
    agent = null,
    userId = null,
    tenant = null,
    callerDisplay = 'Customer',
}) {
    const resolvedUserId = userId || agent?.user || tenant?.ownerUser;
    const canTransfer = isHumanWithinShift(escalationCfg);

    // Log escalation alert cleanly
    if (resolvedUserId) {
        Notification.create({
            user: resolvedUserId,
            type: 'escalation',
            icon: 'warning',
            title: canTransfer ? 'Live Escalation → Human Transfer' : 'Escalation Alert (No Human Available)',
            debtorName: callerDisplay,
            message: `Call with ${callerDisplay} (${customerNumber || 'N/A'}) flagged for escalation: ${reason}.`,
            status: 'Unread',
            priority: 'High',
            createdAt: new Date().toISOString(),
        }).catch(() => {});

        LiveCall.create({
            user: resolvedUserId,
            debtorName: callerDisplay,
            agent: agent?.name || 'AI Agent',
            status: canTransfer ? 'Escalated' : 'De-escalated',
            sentiment: 'Negative',
            duration: 0,
            timestamp: Date.now(),
            metadata: { callSid, reason, transferTarget: escalationCfg?.humanTransferNumber || null },
        }).catch(() => {});

        if (agent?._id) {
            AIAgent.updateOne({ _id: agent._id }, { $inc: { escalationsHandled: 1 } }).exec().catch(() => {});
        }
    }

    try {
        if (tenant) {
            await postOutcomeTocrm(tenant, Outcomes.callTransferred({
                contactId: authParams.debtorId || undefined,
                reason,
                transferTarget: canTransfer ? escalationCfg.humanTransferNumber : 'ai_legal_fallback',
                agentName: agent?.name || 'AI Agent',
            }));
        }
    } catch { /* non-fatal */ }

    if (canTransfer) {
        const fallbackAction = buildSignedTwilioActionUrl({
            apiUrl,
            routePath: '/twilio/voice/transfer-status',
            apiKey: authParams.apiKey || '',
            extraParams: {
                agentId: authParams.agentId || agent?._id?.toString() || '',
                debtorId: authParams.debtorId || '',
                brandingProfileId: authParams.brandingProfileId || '',
                from: customerNumber || '',
                reason,
            },
        });
        twiml.say({ voice: pollyVoice }, 'I completely understand. Please hold for one moment while I connect you directly with a supervisor.');
        const dialOpts = {
            timeout: 22,
            action: fallbackAction,
            method: 'POST',
            ...(callerId && /^\+[1-9]\d{6,14}$/.test(callerId) ? { callerId } : {}),
        };
        const dial = twiml.dial(dialOpts);
        dial.number(escalationCfg.humanTransferNumber);
        return { transferred: true, target: escalationCfg.humanTransferNumber };
    }

    // No human available: keep conversation respectful, lawful, and offer guaranteed callback appointment
    const interactionAction = buildSignedTwilioActionUrl({
        apiUrl,
        routePath: '/twilio/voice/interaction',
        apiKey: authParams.apiKey || '',
        extraParams: {
            agentId: authParams.agentId || agent?._id?.toString() || '',
            debtorId: authParams.debtorId || '',
            brandingProfileId: authParams.brandingProfileId || '',
            from: customerNumber || '',
        },
    });
    const gather = twiml.gather({
        input: 'speech',
        action: interactionAction,
        timeout: 6,
        speechTimeout: 'auto',
    });
    gather.say(
        { voice: pollyVoice },
        'I hear your concern and I want to handle this respectfully. A live supervisor is not immediately available right now, so I have flagged this for priority review. Would you like me to schedule a guaranteed manager callback at a time that works for you, or would you prefer we stop contacting you?'
    );
    twiml.say({ voice: pollyVoice }, 'Thank you for letting us know. A supervisor will review your case promptly. Goodbye.');
    twiml.hangup();
    return { transferred: false, target: null };
}

module.exports = {
    buildSignedTwilioActionUrl,
    resolveEscalationConfig,
    isHumanWithinShift,
    getSheetPromptContext,
    buildAgentOperationalPrompt,
    handleVoiceTransferOrFallback,
};
