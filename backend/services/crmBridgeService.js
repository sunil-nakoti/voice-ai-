/**
 * crmBridgeService.js
 *
 * The CRM-Agnostic Outbound Webhook Bridge.
 *
 * This service is responsible for POSTing structured outcome payloads
 * back to whatever CRM the tenant uses (HubSpot, GoHighLevel, Salesforce,
 * custom webhooks, etc.).
 *
 * It:
 *  1. Formats a standardised payload regardless of event type.
 *  2. Signs the payload with the tenant's webhookSecret (HMAC-SHA256).
 *  3. POSTs to the tenant's configured webhookUrl.
 *  4. Retries on failure (max 3 attempts with exponential backoff).
 *  5. Logs all delivery attempts.
 *
 * Supported Events (must match Tenant.crmIntegration.subscribedEvents):
 *   contact.created         → New contact ingested via API
 *   call.completed          → Voice call finished
 *   call.transferred        → Call transferred to human
 *   sms.replied             → Inbound SMS received from contact
 *   email.replied           → Inbound email reply received
 *   appointment.booked      → AI successfully booked an appointment
 *   lead.qualified          → Contact hit qualification criteria
 *   lead.disqualified       → Contact hit disqualification criteria
 *   dnc.flagged             → Contact opted out (voice, SMS, email, or global)
 *   contact.status_changed  → Contact status changed in the workflow
 */

'use strict';

const crypto = require('crypto');
const axios  = require('axios');

// ──────────────────────────────────────────────────────────────────────────────
// Payload Builder
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Builds the standardised outbound payload.
 * All payloads share the same envelope structure regardless of event type.
 * The `data` field contains the event-specific content.
 *
 * @param {String} event      - One of the supported event names
 * @param {String} tenantId   - The tenant's MongoDB ID
 * @param {Object} data       - Event-specific payload
 * @returns {Object} The full envelope payload
 */
const buildPayload = (event, tenantId, data) => ({
    // Envelope
    apiVersion: '1.0',
    event,
    tenantId,
    timestamp: new Date().toISOString(),
    idempotencyKey: crypto.randomUUID(), // Allows CRM to deduplicate retries

    // Event data
    data,
});

// ──────────────────────────────────────────────────────────────────────────────
// HMAC Signing
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Signs the payload body with the tenant's webhook secret (HMAC-SHA256).
 * The signature is sent in the `X-Signature-256` header.
 *
 * The receiving CRM can verify authenticity:
 *   const sig = 'sha256=' + crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
 *   if (sig !== req.headers['x-signature-256']) throw new Error('Invalid signature');
 *
 * @param {String} bodyStr      - JSON stringified payload
 * @param {String} secret       - The tenant's webhookSecret
 * @returns {String} The HMAC-SHA256 signature string
 */
const signPayload = (bodyStr, secret) => {
    if (!secret) return null;
    const hmac = crypto.createHmac('sha256', secret);
    hmac.update(bodyStr);
    return 'sha256=' + hmac.digest('hex');
};

// ──────────────────────────────────────────────────────────────────────────────
// Delivery Engine (with retry)
// ──────────────────────────────────────────────────────────────────────────────

const MAX_RETRIES = 3;
const RETRY_DELAY_BASE_MS = 1000; // 1s, 2s, 4s

/**
 * Delivers a payload to a webhook URL with retries and HMAC signing.
 *
 * @param {String} webhookUrl  - The destination URL
 * @param {Object} payload     - The full payload object (pre-built)
 * @param {String} [secret]    - Optional HMAC secret for signing
 * @returns {Promise<{ success: Boolean, attempts: Number, lastError?: String }>}
 */
const deliverWebhook = async (webhookUrl, payload, secret = null) => {
    const bodyStr = JSON.stringify(payload);
    const signature = signPayload(bodyStr, secret);

    const headers = {
        'Content-Type':  'application/json',
        'User-Agent':    'AgentPlatform-Webhook/1.0',
        'X-Event-Type':  payload.event,
        'X-Tenant-ID':   payload.tenantId,
        'X-Idempotency-Key': payload.idempotencyKey,
    };
    if (signature) headers['X-Signature-256'] = signature;

    let lastError = null;
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
            const response = await axios.post(webhookUrl, bodyStr, {
                headers,
                timeout: 10000, // 10 second timeout per attempt
            });

            console.log(`[CrmBridge] ✅ Delivered "${payload.event}" to ${webhookUrl} (attempt ${attempt}) — Status: ${response.status}`);
            return { success: true, attempts: attempt };

        } catch (err) {
            lastError = err.message;
            const statusCode = err.response?.status;
            console.warn(`[CrmBridge] ⚠️ Delivery failed (attempt ${attempt}/${MAX_RETRIES}): ${lastError} — Status: ${statusCode}`);

            // Don't retry on 4xx client errors (bad URL, auth failure) — only 5xx / network
            if (statusCode && statusCode >= 400 && statusCode < 500) {
                console.error(`[CrmBridge] ❌ Client error ${statusCode} — not retrying.`);
                return { success: false, attempts: attempt, lastError };
            }

            if (attempt < MAX_RETRIES) {
                const delay = RETRY_DELAY_BASE_MS * Math.pow(2, attempt - 1);
                await new Promise(resolve => setTimeout(resolve, delay));
            }
        }
    }

    console.error(`[CrmBridge] ❌ Failed to deliver "${payload.event}" after ${MAX_RETRIES} attempts.`);
    return { success: false, attempts: MAX_RETRIES, lastError };
};

// ──────────────────────────────────────────────────────────────────────────────
// Public API
// ──────────────────────────────────────────────────────────────────────────────

/**
 * postOutcomeTocrm — the main function called by other services.
 *
 * Checks if:
 *  1. The tenant has a CRM webhook URL configured.
 *  2. The tenant is subscribed to this event type.
 *  3. Delivers the signed payload.
 *
 * @param {Object} tenant  - The Tenant document
 * @param {Object} outcomeData - Event-specific data (varies by event)
 * @returns {Promise<void>}
 */
const postOutcomeTocrm = async (tenant, outcomeData) => {
    const crm = tenant.crmIntegration;

    if (!crm?.webhookUrl || !crm?.isActive) {
        console.log(`[CrmBridge] No active webhook configured for tenant ${tenant._id}. Skipping.`);
        return;
    }

    const { event, ...data } = outcomeData;

    if (!crm.subscribedEvents?.includes(event)) {
        console.log(`[CrmBridge] Tenant ${tenant._id} not subscribed to "${event}". Skipping.`);
        return;
    }

    const payload = buildPayload(event, tenant._id.toString(), data);
    const secret  = crm.webhookSecret; // Should be decrypted before passing here

    await deliverWebhook(crm.webhookUrl, payload, secret);
};

/**
 * Standard Outcome Payload Factories
 * These helpers ensure all event payloads are consistently structured.
 * Call these to build the `outcomeData` object for postOutcomeTocrm().
 */

const Outcomes = {

    callCompleted: ({ contactId, externalId, callSid, duration, sentimentScore,
                      qualificationScore, leadStatus, nextBestAction, audioUrl, transcript }) => ({
        event: 'call.completed',
        contactId,
        externalContactId: externalId,
        callSid,
        duration,           // seconds
        sentimentScore,     // 0.0 – 1.0
        qualificationScore, // 0 – 100
        leadStatus,         // 'highly_qualified' | 'qualified' | 'needs_nurturing' | 'disqualified'
        nextBestAction,
        audioUrl,           // Recording URL (null if HIPAA mode)
        transcriptAvailable: !!transcript, // Don't send raw transcript; let CRM pull via API
    }),

    smsReplied: ({ contactId, externalId, fromNumber, messageBody, isOptOut }) => ({
        event: 'sms.replied',
        contactId,
        externalContactId: externalId,
        fromNumber,
        messageBody,
        isOptOut,           // True if this was an opt-out keyword
        receivedAt: new Date().toISOString(),
    }),

    dncFlagged: ({ contactId, externalId, channel, trigger, flaggedBy }) => ({
        event: 'dnc.flagged',
        contactId,
        externalContactId: externalId,
        channel,   // 'voice' | 'sms' | 'email' | 'all'
        trigger,   // The phrase that triggered the opt-out
        flaggedBy, // 'tier2_supervisor' | 'tier3_auditor' | 'admin'
        flaggedAt: new Date().toISOString(),
    }),

    appointmentBooked: ({ contactId, externalId, appointmentTime, channel, notes }) => ({
        event: 'appointment.booked',
        contactId,
        externalContactId: externalId,
        appointmentTime,   // ISO 8601
        channel,           // How the appointment was booked: 'voice' | 'sms' | 'email'
        notes,
        bookedAt: new Date().toISOString(),
    }),

    leadQualified: ({ contactId, externalId, qualificationScore, successCriteria, nextBestAction }) => ({
        event: 'lead.qualified',
        contactId,
        externalContactId: externalId,
        qualificationScore,
        successCriteriaAchieved: successCriteria,
        nextBestAction,
        qualifiedAt: new Date().toISOString(),
    }),

    leadDisqualified: ({ contactId, externalId, disqualificationCriteria }) => ({
        event: 'lead.disqualified',
        contactId,
        externalContactId: externalId,
        disqualificationCriteria,
        disqualifiedAt: new Date().toISOString(),
    }),

    contactStatusChanged: ({ contactId, externalId, oldStatus, newStatus, reason }) => ({
        event: 'contact.status_changed',
        contactId,
        externalContactId: externalId,
        oldStatus,
        newStatus,
        reason,
        changedAt: new Date().toISOString(),
    }),
};

module.exports = {
    postOutcomeTocrm,
    deliverWebhook,
    buildPayload,
    Outcomes,
};
