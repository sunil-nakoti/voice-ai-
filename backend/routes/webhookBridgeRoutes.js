/**
 * webhookBridgeRoutes.js
 *
 * Public-facing API routes for the CRM-Agnostic Inbound Webhook Bridge.
 *
 * These routes are authenticated via TENANT API KEY (not JWT),
 * because external CRMs/systems call these endpoints, not browser sessions.
 *
 * POST /api/v1/ingest/leads        → Inject one or more Contacts into a Campaign
 * POST /api/v1/ingest/events       → Post a CRM event (status update, note, etc.)
 * GET  /api/v1/ingest/schema       → Returns the expected payload schema (self-documenting)
 * POST /api/v1/ingest/webhook-test → Sends a test ping back to the tenant's CRM URL
 */

'use strict';

const express = require('express');
const router  = express.Router();

const Tenant      = require('../models/Tenant');
const Campaign    = require('../models/Campaign');
const Contact     = require('../models/Contact');
const { checkA2pCompliance } = require('../services/complianceSupervisor_v2');
const { postOutcomeTocrm, Outcomes } = require('../services/crmBridgeService');

// ──────────────────────────────────────────────────────────────────────────────
// Middleware: Tenant API Key Authentication
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Resolves the Tenant from the `X-Api-Key` header.
 * Attaches `req.tenant` for downstream use.
 *
 * Security model:
 *   - The API key is stored in Tenant.apiKey (should be hashed in production).
 *   - The key is sent in `X-Api-Key` header (NOT Authorization Bearer — that's for JWTs).
 *   - We never return the full API key in any response.
 */
const resolveTenant = async (req, res, next) => {
    const apiKey = req.headers['x-api-key'];

    if (!apiKey) {
        return res.status(401).json({
            success: false,
            error: 'Missing X-Api-Key header.',
            docs:   'Obtain your API key from the platform dashboard under Settings → API.',
        });
    }

    try {
        // In production: compare hash of apiKey, not plaintext
        const tenant = await Tenant.findOne({ apiKey }).select('+apiKey');
        if (!tenant) {
            return res.status(401).json({ success: false, error: 'Invalid API key.' });
        }

        if (tenant.status === 'suspended' || tenant.status === 'cancelled') {
            return res.status(403).json({
                success: false,
                error:   `Tenant account is ${tenant.status}. Contact support.`,
            });
        }

        // Update last-used timestamp asynchronously (don't block the request)
        Tenant.updateOne({ _id: tenant._id }, { apiKeyLastUsedAt: new Date() }).exec();

        req.tenant = tenant;
        next();
    } catch (err) {
        console.error('[WebhookBridge] Tenant resolution error:', err.message);
        return res.status(500).json({ success: false, error: 'Internal server error.' });
    }
};

// Apply tenant auth to all routes in this router
router.use(resolveTenant);

// ──────────────────────────────────────────────────────────────────────────────
// POST /api/v1/ingest/leads
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Ingest one or more contacts into a campaign queue.
 *
 * Expected body:
 * {
 *   "campaignId": "64abc...",        // Required: which campaign to inject into
 *   "contacts": [                     // Array of 1-100 contact objects
 *     {
 *       "externalId":    "hs_12345",  // Your CRM's ID for this contact
 *       "fullName":      "Jane Smith",
 *       "email":         "jane@example.com",
 *       "phone1":        "+12025551234",
 *       "state":         "CA",        // Used for timezone/compliance checks
 *       "country":       "US",
 *       "primaryValue":  750000,      // Optional: listing price, balance, salary, etc.
 *       "clientAccount": "Apex Realty", // Optional: company/property/creditor
 *       "tags":          ["buyer", "pre-approved"],
 *       "customFields":  { "property_type": "residential", "hs_lead_source": "web" }
 *     }
 *   ]
 * }
 *
 * Successful response:
 * {
 *   "success": true,
 *   "ingested": 3,
 *   "skipped": 1,     // e.g., already exists
 *   "failed": 0,
 *   "contacts": [...] // Array of created/updated contact IDs
 * }
 */
router.post('/leads', async (req, res) => {
    const tenant = req.tenant;
    const { campaignId, contacts } = req.body;

    // ── Validation ────────────────────────────────────────────────────────────
    if (!campaignId) {
        return res.status(400).json({ success: false, error: '`campaignId` is required.' });
    }
    if (!Array.isArray(contacts) || contacts.length === 0) {
        return res.status(400).json({ success: false, error: '`contacts` must be a non-empty array.' });
    }
    if (contacts.length > 100) {
        return res.status(400).json({ success: false, error: 'Maximum 100 contacts per request.' });
    }

    // ── Verify campaign belongs to this tenant ────────────────────────────────
    const campaign = await Campaign.findOne({ _id: campaignId, tenant: tenant._id });
    if (!campaign) {
        return res.status(404).json({ success: false, error: 'Campaign not found for this tenant.' });
    }
    if (campaign.status === 'Completed') {
        return res.status(400).json({ success: false, error: 'Cannot inject into a completed campaign.' });
    }

    // ── Check SMS A2P compliance if campaign uses SMS ─────────────────────────
    if (campaign.channelStrategy?.primaryChannel === 'SMS' ||
        campaign.channelStrategy?.fallbackChannel === 'SMS') {
        const a2pCheck = checkA2pCompliance(tenant);
        if (!a2pCheck.allowed) {
            return res.status(403).json({
                success:  false,
                error:    `A2P 10DLC check failed: ${a2pCheck.reason}`,
                guidance: a2pCheck.guidance,
            });
        }
    }

    // ── Check tenant quota ────────────────────────────────────────────────────
    // We're adding contacts (not yet consuming call/SMS quota), so this is informational.
    // Quota will be enforced at dispatch time by the campaignRunner.

    // ── Process contacts ──────────────────────────────────────────────────────
    const results = { ingested: 0, skipped: 0, failed: 0, contacts: [] };

    for (const raw of contacts) {
        try {
            if (!raw.phone1 && !raw.email) {
                results.failed++;
                console.warn(`[WebhookBridge] Contact missing phone and email, skipping.`);
                continue;
            }

            // Upsert by externalId — supports re-syncing from CRM without duplicates
            const upsertFilter = raw.externalId
                ? { tenant: tenant._id, externalId: raw.externalId }
                : { tenant: tenant._id, phone1: raw.phone1 };

            const contactData = {
                tenant:       tenant._id,
                campaign:     campaign._id,
                fullName:     raw.fullName || raw.name || 'Unknown',
                email:        raw.email,
                phone1:       raw.phone1,
                phone2:       raw.phone2,
                phone3:       raw.phone3,
                state:        raw.state,
                country:      raw.country || 'US',
                externalId:   raw.externalId,
                primaryValue: raw.primaryValue,
                clientAccount:raw.clientAccount,
                tags:         raw.tags || [],
                customFields: raw.customFields || {},
                source:       'crm_webhook',
                status:       'new',
                // Initialise workflow state so campaignRunner can pick this up
                workflowState: {
                    status:        'Idle',
                    currentNodeId: null,
                },
            };

            const contact = await Contact.findOneAndUpdate(
                upsertFilter,
                { $setOnInsert: contactData, $set: { 'customFields': contactData.customFields, tags: contactData.tags } },
                { upsert: true, new: true, setDefaultsOnInsert: true }
            );

            if (contact.wasNew) {
                results.ingested++;
                results.contacts.push({ id: contact._id, externalId: contact.externalId, status: 'created' });

                // Fire CRM webhook: contact.created
                await postOutcomeTocrm(tenant, {
                    event:     'contact.created',
                    contactId: contact._id.toString(),
                    externalId: contact.externalId,
                    fullName:  contact.fullName,
                    campaignId: campaign._id.toString(),
                });
            } else {
                results.skipped++;
                results.contacts.push({ id: contact._id, externalId: contact.externalId, status: 'already_exists' });
            }

        } catch (err) {
            results.failed++;
            console.error(`[WebhookBridge] Failed to ingest contact:`, err.message);
        }
    }

    console.log(`[WebhookBridge] Ingest complete — ${results.ingested} created, ${results.skipped} skipped, ${results.failed} failed`);

    return res.status(200).json({ success: true, ...results });
});


// ──────────────────────────────────────────────────────────────────────────────
// POST /api/v1/ingest/events
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Post a CRM-originated event to update a contact's state.
 *
 * Use cases:
 *   - Contact booked an appointment in the CRM → stop calling
 *   - Contact marked as DNC in HubSpot → propagate to platform
 *   - Contact's status changed in the CRM → update workflowState
 *
 * Expected body:
 * {
 *   "externalId": "hs_12345",
 *   "event": "contact.status_changed" | "dnc.flagged" | "appointment.booked",
 *   "data": { ... event-specific fields ... }
 * }
 */
router.post('/events', async (req, res) => {
    const tenant = req.tenant;
    const { externalId, event, data } = req.body;

    if (!externalId || !event) {
        return res.status(400).json({ success: false, error: '`externalId` and `event` are required.' });
    }

    const contact = await Contact.findOne({ tenant: tenant._id, externalId });
    if (!contact) {
        return res.status(404).json({ success: false, error: `Contact with externalId "${externalId}" not found.` });
    }

    switch (event) {
        case 'dnc.flagged': {
            const channel = data?.channel || 'all';
            await contact.flagDnc(channel, 'crm_webhook', data?.reason || 'CRM flagged', 'crm_webhook');
            console.log(`[WebhookBridge] DNC flagged for contact ${contact._id} (channel: ${channel}) via CRM event.`);
            break;
        }
        case 'appointment.booked': {
            // Stop the campaign workflow for this contact
            contact.status = 'converted';
            contact.workflowState.status = 'Completed';
            contact.nextExecutionTime    = null;
            contact.addInteraction({
                type:      'System',
                direction: 'Inbound',
                status:    'Completed',
                content:   `Appointment booked via CRM. Workflow stopped.`,
                metadata:  { event, data },
            });
            await contact.save();
            console.log(`[WebhookBridge] Appointment booked for contact ${contact._id}. Workflow stopped.`);
            break;
        }
        case 'contact.status_changed': {
            const oldStatus = contact.status;
            if (data?.newStatus) {
                contact.status = data.newStatus;
                contact.addInteraction({
                    type:     'Webhook',
                    direction:'Inbound',
                    status:   'Completed',
                    content:  `Status changed from ${oldStatus} to ${data.newStatus} via CRM event.`,
                    metadata: { event, data },
                });
                await contact.save();
            }
            break;
        }
        default:
            return res.status(400).json({ success: false, error: `Unsupported event type: "${event}".` });
    }

    return res.status(200).json({ success: true, contactId: contact._id, event });
});


// ──────────────────────────────────────────────────────────────────────────────
// GET /api/v1/ingest/schema
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Self-documenting schema endpoint.
 * Returns the expected payload structure so CRM developers can integrate easily.
 */
router.get('/schema', (req, res) => {
    res.json({
        success:    true,
        apiVersion: '1.0',
        tenant: {
            id:       req.tenant._id,
            industry: req.tenant.industry,
            plan:     req.tenant.plan,
        },
        endpoints: {
            ingestLeads: {
                method:      'POST',
                path:        '/api/v1/ingest/leads',
                description: 'Inject contacts into a campaign queue.',
                body: {
                    campaignId: 'string (required)',
                    contacts: [{
                        externalId:    'string (recommended — your CRM contact ID)',
                        fullName:      'string',
                        email:         'string',
                        phone1:        'string (E.164 format, e.g., +12025551234)',
                        state:         'string (2-letter US state or country code)',
                        country:       'string (default: US)',
                        primaryValue:  'number (optional: price, balance, salary)',
                        clientAccount: 'string (optional: company, property, creditor)',
                        tags:          '[string]',
                        customFields:  '{ key: string, value: string }',
                    }],
                },
            },
            postEvent: {
                method: 'POST',
                path:   '/api/v1/ingest/events',
                body: {
                    externalId: 'string (your CRM contact ID)',
                    event:      'contact.status_changed | dnc.flagged | appointment.booked',
                    data:       '{ ...event-specific fields }',
                },
            },
        },
        outboundWebhookEvents: [
            'contact.created', 'call.completed', 'sms.replied', 'email.replied',
            'appointment.booked', 'lead.qualified', 'lead.disqualified',
            'dnc.flagged', 'contact.status_changed',
        ],
        outboundPayloadEnvelope: {
            apiVersion:      '1.0',
            event:           'string',
            tenantId:        'string',
            timestamp:       'ISO 8601',
            idempotencyKey:  'UUID v4 (use to deduplicate)',
            data:            '{ ...event-specific }',
        },
        outboundSecurity: 'HMAC-SHA256 via X-Signature-256 header',
    });
});


// ──────────────────────────────────────────────────────────────────────────────
// POST /api/v1/ingest/webhook-test
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Sends a test ping to the tenant's configured CRM webhook URL.
 * Useful for verifying the integration is working during setup.
 */
router.post('/webhook-test', async (req, res) => {
    const tenant = req.tenant;
    const { deliverWebhook, buildPayload } = require('../services/crmBridgeService');

    if (!tenant.crmIntegration?.webhookUrl) {
        return res.status(400).json({ success: false, error: 'No webhook URL configured for this tenant.' });
    }

    const testPayload = buildPayload('webhook.test', tenant._id.toString(), {
        message: 'This is a test ping from the Agent Platform. Your webhook is configured correctly.',
        tenantName: tenant.brand.companyName,
        industry:   tenant.industry,
    });

    const result = await deliverWebhook(
        tenant.crmIntegration.webhookUrl,
        testPayload,
        tenant.crmIntegration.webhookSecret
    );

    return res.json({ success: result.success, attempts: result.attempts, error: result.lastError });
});


// ──────────────────────────────────────────────────────────────────────────────
// GET /api/v1/agents
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Returns all active AI agents for this tenant.
 * Used by the external dialer to populate the agent selector dropdown.
 *
 * Response:
 * {
 *   "success": true,
 *   "agents": [
 *     { "id": "...", "name": "Dr. Sarah", "role": "Dental Receptionist", "industry": "healthcare", "persona": "Professional", "goal": "Book appointments", "isActive": true }
 *   ]
 * }
 */
router.get('/agents', async (req, res) => {
    try {
        // [Hydrogen 4] Original only queried AgentPersona, missing agents created via UI (/api/agents -> AIAgent):
        // const AgentPersona = require('../models/AgentPersona');
        // const agents = await AgentPersona.find({ tenant: req.tenant._id, isArchived: { $ne: true } })
        //     .select('name role industry industryContext.goal basePersona tone isDefault')
        //     .lean();
        //
        // return res.json({
        //     success: true,
        //     tenantId: req.tenant._id,
        //     agentCount: agents.length,
        //     agentLimit: req.tenant.agentLimit || 3,
        //     agents: agents.map(a => ({
        //         id:       a._id,
        //         name:     a.name,
        //         role:     a.role || 'AI Representative',
        //         industry: a.industry || 'general',
        //         persona:  a.basePersona || 'Professional',
        //         goal:     a.industryContext?.goal || 'assist_contacts',
        //         tone:     a.tone || 'professional',
        //         isDefault: a.isDefault || false,
        //         isActive:  true,
        //     })),
        // });

        const AgentPersona = require('../models/AgentPersona');
        const AIAgent = require('../models/AIAgent');

        const [personas, aiAgents] = await Promise.all([
            AgentPersona.find({ tenant: req.tenant._id, isArchived: { $ne: true } })
                .select('name role industry industryContext.goal basePersona tone voiceConfig isDefault')
                .lean(),
            AIAgent.find({ $or: [{ tenant: req.tenant._id }, { user: req.tenant.ownerUser }] })
                .select('name role industry configuration isDefault')
                .lean(),
        ]);

        const seenIds = new Set();
        const combinedAgents = [];

        for (const a of aiAgents) {
            const idStr = a._id.toString();
            if (seenIds.has(idStr)) continue;
            seenIds.add(idStr);
            combinedAgents.push({
                id:        a._id,
                name:      a.name,
                role:      a.role || 'AI Representative',
                industry:  a.industry || req.tenant.industry || 'general',
                persona:   a.configuration?.basePersona || 'professional',
                goal:      'assist_contacts',
                tone:      a.configuration?.basePersona || 'professional',
                isDefault: a.isDefault || false,
                isActive:  true,
                configuration: {
                    voiceLanguage: a.configuration?.voiceLanguage || 'en-US',
                    basePersona:   a.configuration?.basePersona || 'professional',
                    defaultVoice:  a.configuration?.defaultVoice || 'Zephyr',
                },
            });
        }

        for (const p of personas) {
            const idStr = p._id.toString();
            if (seenIds.has(idStr)) continue;
            seenIds.add(idStr);
            combinedAgents.push({
                id:        p._id,
                name:      p.name,
                role:      p.role || 'AI Representative',
                industry:  p.industry || req.tenant.industry || 'general',
                persona:   p.basePersona || 'Professional',
                goal:      p.industryContext?.goal || 'assist_contacts',
                tone:      p.tone || 'professional',
                isDefault: p.isDefault || false,
                isActive:  true,
                configuration: {
                    voiceLanguage: p.voiceConfig?.voiceLanguage || 'en-US',
                    basePersona:   p.basePersona || 'professional',
                    defaultVoice:  p.voiceConfig?.defaultVoice || 'Zephyr',
                },
            });
        }

        return res.json({
            success: true,
            tenantId: req.tenant._id,
            agentCount: combinedAgents.length,
            agentLimit: req.tenant.agentLimit || 3,
            agents: combinedAgents,
        });
    } catch (err) {
        console.error('[WebhookBridge] GET /agents error:', err.message);
        return res.status(500).json({ success: false, error: 'Internal server error.' });
    }
});


// ──────────────────────────────────────────────────────────────────────────────
// GET /api/v1/campaigns
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Returns all campaigns for this tenant (active and draft).
 * Used by external dialer to let users pick which campaign to route a call into.
 */
router.get('/campaigns', async (req, res) => {
    try {
        const campaigns = await Campaign.find({
            tenant: req.tenant._id,
            status: { $in: ['Draft', 'Active', 'Paused'] }
        })
        .select('name status channelStrategy.primaryChannel contactCount activeContactCount createdAt')
        .lean();

        return res.json({
            success: true,
            campaigns: campaigns.map(c => ({
                id:             c._id,
                name:           c.name,
                status:         c.status,
                primaryChannel: c.channelStrategy?.primaryChannel || 'Call',
                contactCount:   c.contactCount || 0,
                activeContacts: c.activeContactCount || 0,
                createdAt:      c.createdAt,
            })),
        });
    } catch (err) {
        console.error('[WebhookBridge] GET /campaigns error:', err.message);
        return res.status(500).json({ success: false, error: 'Internal server error.' });
    }
});


module.exports = router;
