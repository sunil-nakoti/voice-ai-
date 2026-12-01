/**
 * tenantRoutes.js
 *
 * All tenant management endpoints. These are the routes the UI calls.
 *
 * GET    /api/tenant                     → Get current tenant profile
 * PATCH  /api/tenant/brand               → Update company branding
 * PATCH  /api/tenant/settings            → Update general settings (region, timezone, DNC)
 * PATCH  /api/tenant/hipaa               → Update HIPAA settings (owner only)
 * PATCH  /api/tenant/twilio              → Update Twilio + A2P config (admin+)
 * PATCH  /api/tenant/crm                 → Update CRM webhook config (admin+)
 * POST   /api/tenant/api-key/rotate      → Rotate inbound API key (admin+)
 * DELETE /api/tenant/api-key             → Revoke inbound API key (owner only)
 *
 * Member management:
 * GET    /api/tenant/members             → List all members
 * POST   /api/tenant/members/invite      → Invite a new member (admin+)
 * PATCH  /api/tenant/members/:memberId   → Update a member's role (admin+)
 * DELETE /api/tenant/members/:memberId   → Remove a member (admin+ or owner)
 * POST   /api/tenant/members/accept/:token → Accept an invite (public — uses token)
 *
 * Usage stats:
 * GET    /api/tenant/usage               → Current month call/SMS/email counts
 */

'use strict';

const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const nodemailer = require('nodemailer');

const Tenant = require('../models/Tenant');
const TenantMember = require('../models/TenantMember');
const User = require('../models/User');
const { protect, resolveTenant, requireTenantRole, requireOwner } = require('../middleware/authMiddleware');
const { encrypt } = require('../services/encryptionService');

// All routes in this file require a logged-in user + tenant resolution
router.use(protect, resolveTenant);

// ══════════════════════════════════════════════════════════════════════════════
// TENANT PROFILE
// ══════════════════════════════════════════════════════════════════════════════

// GET /api/tenant
// Returns the tenant profile for the current user.
// Sensitive encrypted fields are masked.
router.get('/', async (req, res) => {
    try {
        if (!req.tenant) {
            return res.status(404).json({ success: false, msg: 'No tenant profile found. Please complete onboarding.' });
        }

        const tenant = req.tenant.toObject();
        // Mask encrypted Twilio credentials before sending to UI
        if (tenant.twilioConfig?.authToken) tenant.twilioConfig.authToken = '••••••••';
        if (tenant.encryptedKeys) {
            Object.keys(tenant.encryptedKeys).forEach(k => {
                if (tenant.encryptedKeys[k]) tenant.encryptedKeys[k] = '••••••••';
            });
        }
        // Never send the raw apiKey — only the prefix
        delete tenant.apiKey;

        res.json({
            success: true,
            data: {
                ...tenant,
                tenantRole: req.tenantRole,
                seatUsed: await TenantMember.countDocuments({ tenant: req.tenant._id, status: 'active' }),
                seatLimit: req.tenant.seatLimit,
            },
        });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
});

// PATCH /api/tenant/brand
// Update company branding (admin+)
router.patch('/brand', requireTenantRole('admin'), async (req, res) => {
    try {
        const allowed = ['companyName', 'logoUrl', 'brandColor', 'websiteUrl',
            'supportEmail', 'supportPhone', 'streetAddress', 'city',
            'state', 'zipCode', 'country'];
        const update = {};
        allowed.forEach(k => { if (req.body[k] !== undefined) update[`brand.${k}`] = req.body[k]; });

        const tenant = await Tenant.findByIdAndUpdate(
            req.tenant._id,
            { $set: update },
            { new: true, runValidators: true }
        );
        res.json({ success: true, data: tenant.brand });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
});

// PATCH /api/tenant/settings
// Update general settings: regulatory region, timezone, DNC toggle, industry, agentLimit (admin+)
router.patch('/settings', requireTenantRole('admin'), async (req, res) => {
    try {
        const allowed = ['industry', 'regulatoryRegion', 'timezone', 'dncEnabled', 'agentLimit', 'seatLimit'];
        const update = {};
        allowed.forEach(k => { if (req.body[k] !== undefined) update[k] = req.body[k]; });

        const tenant = await Tenant.findByIdAndUpdate(
            req.tenant._id,
            { $set: update },
            { new: true, runValidators: true }
        );
        res.json({ success: true, data: { industry: tenant.industry, regulatoryRegion: tenant.regulatoryRegion, timezone: tenant.timezone, dncEnabled: tenant.dncEnabled, agentLimit: tenant.agentLimit, seatLimit: tenant.seatLimit } });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
});

// [Hydrogen 4] Client Tenant Voice Stack Tier endpoints (minimum_cost | balanced | premium)
router.get('/voice-presets', async (req, res) => {
    const { VOICE_STACK_PRESETS, LLM_PROVIDER_DEFAULT_MODELS, TTS_DEFAULT_VOICES } = require('../config/vapiConfig');
    res.json({
        success: true,
        presets: VOICE_STACK_PRESETS,
        llmDefaultModels: LLM_PROVIDER_DEFAULT_MODELS,
        ttsDefaultVoices: TTS_DEFAULT_VOICES,
        current: req.tenant?.voiceProfile || VOICE_STACK_PRESETS.balanced,
    });
});

router.patch('/voice-profile', requireTenantRole('admin'), async (req, res) => {
    try {
        const { VOICE_STACK_PRESETS, LLM_PROVIDER_DEFAULT_MODELS, TTS_DEFAULT_VOICES } = require('../config/vapiConfig');
        const { voiceTier = 'balanced', llmProvider, llmModel, ttsProvider, ttsVoiceId } = req.body;
        if (!VOICE_STACK_PRESETS[voiceTier]) {
            return res.status(400).json({ success: false, msg: 'Invalid voiceTier. Use minimum_cost, balanced, or premium.' });
        }
        const preset = VOICE_STACK_PRESETS[voiceTier];
        const chosenLlm = llmProvider || preset.llmProvider;
        const chosenTts = ttsProvider || preset.ttsProvider;

        const tenant = await Tenant.findByIdAndUpdate(
            req.tenant._id,
            {
                $set: {
                    voiceProfile: {
                        voiceTier,
                        llmProvider: chosenLlm,
                        llmModel: llmModel || (chosenLlm === preset.llmProvider ? preset.llmModel : (LLM_PROVIDER_DEFAULT_MODELS[chosenLlm] || preset.llmModel)),
                        ttsProvider: chosenTts,
                        ttsVoiceId: ttsVoiceId || (chosenTts === preset.ttsProvider ? preset.ttsVoiceId : (TTS_DEFAULT_VOICES[chosenTts] || preset.ttsVoiceId)),
                    },
                },
            },
            { new: true }
        );
        res.json({ success: true, data: tenant.voiceProfile });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
});

// ══════════════════════════════════════════════════════════════════════════════
// HIPAA SETTINGS
// UI: Render this panel for ALL tenants (not just healthcare).
// Each field in HipaaSettings maps 1:1 to a UI toggle.
// Only the tenant OWNER can toggle HIPAA mode (to prevent accidental changes
// that might disable PHI protections while data is in flight).
// ══════════════════════════════════════════════════════════════════════════════

// PATCH /api/tenant/hipaa
// Update any or all HIPAA settings fields.
// Body: { enabled, noTranscriptStorage, noAudioStorage, fieldLevelEncryption,
//         autoDeleteDays, restrictTranscriptAccess, auditLogEnabled, mfaRequired,
//         limitPhiDisclosure, requireVoiceConsent, smsPhiRestriction,
//         baaSignedAt, baaSignedByName, baaDocumentUrl, baaVersion }
router.patch('/hipaa', requireOwner, async (req, res) => {
    try {
        const allowedHipaaFields = [
            'enabled',
            'noTranscriptStorage',
            'noAudioStorage',
            'fieldLevelEncryption',
            'autoDeleteDays',
            'restrictTranscriptAccess',
            'auditLogEnabled',
            'mfaRequired',
            'limitPhiDisclosure',
            'requireVoiceConsent',
            'smsPhiRestriction',
            'baaSignedAt',
            'baaSignedByName',
            'baaDocumentUrl',
            'baaVersion',
        ];

        const update = {};
        allowedHipaaFields.forEach(k => {
            if (req.body[k] !== undefined) update[`hipaaSettings.${k}`] = req.body[k];
        });

        // Keep backward-compat hipaaMode flag in sync with hipaaSettings.enabled
        if (req.body.enabled !== undefined) {
            update['hipaaMode'] = req.body.enabled;
        }

        if (Object.keys(update).length === 0) {
            return res.json({ success: true, msg: 'No changes to save.', data: req.tenant.hipaaSettings });
        }

        const tenant = await Tenant.findByIdAndUpdate(
            req.tenant._id,
            { $set: update },
            { new: true, runValidators: true }
        );

        console.log(`[Tenant] HIPAA settings updated by owner ${req.user._id} for tenant ${tenant._id}`);

        // If HIPAA was just enabled, log a compliance event
        if (req.body.enabled === true) {
            console.log(`[Tenant] ✅ HIPAA mode ENABLED for tenant ${tenant._id} (${tenant.brand.companyName})`);
        }

        res.json({ success: true, data: tenant.hipaaSettings });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
});

// ══════════════════════════════════════════════════════════════════════════════
// TWILIO + A2P CONFIGURATION
// ══════════════════════════════════════════════════════════════════════════════

// PATCH /api/tenant/twilio
// Update Twilio config and A2P registration details.
// admin+ can update the config; A2P SIDs are typically set by the platform team
// after Trust Hub approval, but the client can also self-serve for 'client' mode.
//
// Body: {
//   a2pRegistrationMode: 'platform' | 'client' | 'none',
//   a2pBrandSid, a2pCampaignSid, a2pRegistered, a2pStatus,
//   messagingServiceSid, defaultFromNumber,
//   accountSid, authToken   ← encrypted before storage
// }
router.patch('/twilio', requireTenantRole('admin'), async (req, res) => {
    try {
        const plainFields = [
            'a2pRegistrationMode', 'a2pBrandSid', 'a2pCampaignSid',
            'a2pRegistered', 'a2pStatus', 'a2pTrustHubProfileSid',
            'a2pSubmittedAt', 'a2pApprovedAt',
            'messagingServiceSid', 'defaultFromNumber',
        ];
        const encryptedFields = ['accountSid', 'authToken'];
        const MASK = '••••••••';

        const update = {};
        plainFields.forEach(k => {
            if (req.body[k] !== undefined) update[`twilioConfig.${k}`] = req.body[k];
        });
        encryptedFields.forEach(k => {
            const val = req.body[k];
            if (val && val !== MASK) update[`twilioConfig.${k}`] = encrypt(val);
        });

        const tenant = await Tenant.findByIdAndUpdate(
            req.tenant._id,
            { $set: update },
            { new: true }
        );

        const safeConfig = { ...tenant.twilioConfig.toObject() };
        if (safeConfig.authToken) safeConfig.authToken = MASK;
        res.json({ success: true, data: safeConfig });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
});

// ══════════════════════════════════════════════════════════════════════════════
// CRM WEBHOOK INTEGRATION
// ══════════════════════════════════════════════════════════════════════════════

// PATCH /api/tenant/crm
// Configure the outbound webhook bridge (admin+)
router.patch('/crm', requireTenantRole('admin'), async (req, res) => {
    try {
        const MASK = '••••••••';
        const plainFields = ['crmName', 'webhookUrl', 'subscribedEvents', 'isActive'];
        const update = {};
        plainFields.forEach(k => {
            if (req.body[k] !== undefined) update[`crmIntegration.${k}`] = req.body[k];
        });
        if (req.body.webhookSecret && req.body.webhookSecret !== MASK) {
            update['crmIntegration.webhookSecret'] = encrypt(req.body.webhookSecret);
        }

        const tenant = await Tenant.findByIdAndUpdate(
            req.tenant._id,
            { $set: update },
            { new: true }
        );

        const safe = { ...tenant.crmIntegration.toObject() };
        if (safe.webhookSecret) safe.webhookSecret = MASK;
        res.json({ success: true, data: safe });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
});

// ══════════════════════════════════════════════════════════════════════════════
// INBOUND API KEY MANAGEMENT
// ══════════════════════════════════════════════════════════════════════════════

// POST /api/tenant/api-key/rotate
// Generates a new inbound API key. Returns plaintext ONCE.
router.post('/api-key/rotate', requireTenantRole('admin'), async (req, res) => {
    try {
        const tenant = await Tenant.findById(req.tenant._id).select('+apiKey');
        const rawKey = tenant.generateApiKey();
        await tenant.save();

        console.log(`[Tenant] API key rotated for tenant ${tenant._id} by user ${req.user._id}`);

        res.json({
            success: true,
            apiKey: rawKey,     // Show ONCE — not stored in plaintext
            apiKeyPrefix: tenant.apiKeyPrefix,
            warning: 'Store this key securely. It will not be shown again.',
        });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
});

// DELETE /api/tenant/api-key
// Revokes the inbound API key (owner only).
router.delete('/api-key', requireOwner, async (req, res) => {
    try {
        await Tenant.findByIdAndUpdate(req.tenant._id, {
            $unset: { apiKey: 1 },
            $set: { apiKeyPrefix: null, apiKeyLastUsedAt: null },
        });
        res.json({ success: true, msg: 'API key revoked. External integrations will no longer be able to inject contacts.' });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
});

// ══════════════════════════════════════════════════════════════════════════════
// MULTI-SEAT MEMBER MANAGEMENT
// ══════════════════════════════════════════════════════════════════════════════

// GET /api/tenant/members
// List all active + pending members of this tenant (manager+)
router.get('/members', requireTenantRole('manager'), async (req, res) => {
    try {
        const members = await TenantMember.find({
            tenant: req.tenant._id,
            status: { $ne: 'removed' },
        })
            .populate('user', 'name email createdAt')
            .populate('invitedByUser', 'name email')
            .sort({ createdAt: 1 });

        res.json({ success: true, data: members });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
});

// POST /api/tenant/members/invite
// Invite a new user by email. Sends an invite email with a time-limited token.
// Body: { email, role, label }
router.post('/members/invite', requireTenantRole('admin'), async (req, res) => {
    try {
        const { email, role = 'agent', label } = req.body;

        if (!email) return res.status(400).json({ success: false, msg: 'Email is required' });
        if (!TenantMember.schema.path('role').enumValues.includes(role)) {
            return res.status(400).json({ success: false, msg: `Invalid role: ${role}` });
        }

        // Enforce seat limit
        const currentCount = await TenantMember.countDocuments({
            tenant: req.tenant._id,
            status: { $in: ['active', 'invited'] },
        });
        if (req.tenant.seatLimit !== -1 && currentCount >= req.tenant.seatLimit) {
            return res.status(403).json({
                success: false,
                msg: `Seat limit reached (${req.tenant.seatLimit}). Upgrade your plan to add more members.`,
            });
        }

        // Owner cannot be invited as a member
        if (role === 'owner') {
            return res.status(400).json({ success: false, msg: 'Cannot invite a user as owner.' });
        }

        // Find or note the invited user (they may not have registered yet)
        let invitedUser = await User.findOne({ email: email.toLowerCase() });

        if (invitedUser) {
            // Check if already a member
            const existing = await TenantMember.findOne({ tenant: req.tenant._id, user: invitedUser._id });
            if (existing && existing.status === 'active') {
                return res.status(400).json({ success: false, msg: 'This user is already a member.' });
            }
            if (existing && existing.status === 'invited') {
                // Resend invite
                const rawToken = existing.generateInviteToken();
                await existing.save();
                // send email (see below)
                return sendInviteEmail(req.tenant, invitedUser.name || email, email, rawToken, res);
            }
        }

        // Create the TenantMember (pending invite)
        const member = new TenantMember({
            tenant: req.tenant._id,
            user: invitedUser?._id || null, // null if user doesn't exist yet
            role,
            label,
            status: 'invited',
            invitedByUser: req.user._id,
            invitedAt: new Date(),
        });
        const rawToken = member.generateInviteToken();
        await member.save();

        await sendInviteEmail(req.tenant, email, email, rawToken, res);
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
});

// POST /api/tenant/members/accept/:token
// Accept an invite (public — no auth required, the token IS the credential)
// Body: { name, password } — for new users who need to create an account
router.post('/members/accept/:token', async (req, res) => {
    try {
        const member = await TenantMember.findOne({
            inviteToken: req.params.token,
            status: 'invited',
            inviteTokenExpiry: { $gt: new Date() },
        });

        if (!member) {
            return res.status(400).json({ success: false, msg: 'Invite token is invalid or has expired.' });
        }

        // If no user linked yet, create the account
        let user = member.user ? await User.findById(member.user) : null;
        if (!user) {
            if (!req.body.email || !req.body.password) {
                return res.status(400).json({ success: false, msg: 'Please provide email and password to create your account.' });
            }
            user = await User.create({
                name: req.body.name || req.body.email,
                email: req.body.email,
                password: req.body.password,
            });
            member.user = user._id;
        }

        // Activate the membership
        member.status = 'active';
        member.acceptedAt = new Date();
        member.inviteToken = undefined;
        member.inviteTokenExpiry = undefined;
        await member.save();

        // Generate auth token
        const jwt = require('jsonwebtoken');
        const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
            expiresIn: process.env.JWT_EXPIRE || '30d',
        });

        res.json({
            success: true,
            msg: 'Welcome! You have joined the team.',
            token,
            user: { id: user._id, name: user.name, email: user.email },
            tenantRole: member.role,
        });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
});

// PATCH /api/tenant/members/:memberId
// Update a member's role or label (admin+ can change roles up to their own role)
router.patch('/members/:memberId', requireTenantRole('admin'), async (req, res) => {
    try {
        const member = await TenantMember.findOne({ _id: req.params.memberId, tenant: req.tenant._id });
        if (!member) return res.status(404).json({ success: false, msg: 'Member not found' });
        if (member.role === 'owner') return res.status(403).json({ success: false, msg: 'Cannot change the owner role.' });

        // Admins cannot promote someone to owner or admin level
        if (req.tenantRole === 'admin' && ['owner', 'admin'].includes(req.body.role)) {
            return res.status(403).json({ success: false, msg: 'Only the owner can grant admin or higher roles.' });
        }

        if (req.body.role) member.role = req.body.role;
        if (req.body.label) member.label = req.body.label;
        if (req.body.status && ['active', 'suspended'].includes(req.body.status)) {
            member.status = req.body.status;
        }
        await member.save();
        res.json({ success: true, data: member });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
});

// DELETE /api/tenant/members/:memberId
// Remove a member from this tenant (admin+ — cannot remove owner)
router.delete('/members/:memberId', requireTenantRole('admin'), async (req, res) => {
    try {
        const member = await TenantMember.findOne({ _id: req.params.memberId, tenant: req.tenant._id });
        if (!member) return res.status(404).json({ success: false, msg: 'Member not found' });
        if (member.role === 'owner') return res.status(403).json({ success: false, msg: 'Cannot remove the tenant owner.' });

        member.status = 'removed';
        await member.save();
        res.json({ success: true, msg: 'Member removed from tenant.' });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
});

// ══════════════════════════════════════════════════════════════════════════════
// USAGE STATS
// ══════════════════════════════════════════════════════════════════════════════

// GET /api/tenant/usage
router.get('/usage', async (req, res) => {
    try {
        if (!req.tenant) return res.status(404).json({ success: false, msg: 'No tenant found' });
        const t = req.tenant;
        const AIAgent = require('../models/AIAgent');
        res.json({
            success: true,
            data: {
                plan: t.plan,
                period: { start: t.usagePeriodStart },
                calls: { used: t.currentCallCount, limit: t.monthlyCallQuota },
                sms: { used: t.currentSmsCount, limit: t.monthlySmsQuota },
                email: { used: t.currentEmailCount, limit: t.monthlyEmailQuota },
                agents: {
                    limit: t.agentLimit || 3,
                    used: await AIAgent.countDocuments({ tenant: t._id })
                },
                voip: {
                    totalMinutes: Number((t.totalVoipMinutes || 0).toFixed(2)),
                    wholesaleCostIncurred: Number((t.totalVoipCostIncurred || 0).toFixed(2)), // what YOU pay to VoIP providers
                    clientBillable: Number((t.totalClientBillable || 0).toFixed(2)), // what you charge the client
                },
                seats: {
                    limit: t.seatLimit,
                    used: await TenantMember.countDocuments({ tenant: t._id, status: 'active' }),
                },
            },
        });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
});

// ──────────────────────────────────────────────────────────────────────────────
// Helper: send invite email
// ──────────────────────────────────────────────────────────────────────────────
async function sendInviteEmail(tenant, recipientName, recipientEmail, rawToken, res) {
    // [Hydrogen 4] Original: const inviteUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/accept-invite/${rawToken}`;
    const frontendBase = process.env.FRONTEND_URL || process.env.CLIENT_ORIGIN || (process.env.NODE_ENV === 'production' ? 'https://voiceagent.nksny.com' : 'http://localhost:3000');
    const inviteUrl = `${frontendBase}/accept-invite/${rawToken}`;

    try {
        if (process.env.SMTP_HOST) {
            const transporter = nodemailer.createTransport({
                host: process.env.SMTP_HOST,
                port: parseInt(process.env.SMTP_PORT || '587'),
                auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
            });
            await transporter.sendMail({
                from: `"${tenant.brand.companyName}" <${process.env.SMTP_USER}>`,
                to: recipientEmail,
                // [Hydrogen 4] Original: subject: `You've been invited to join ${tenant.brand.companyName} on Agent Platform`,
                subject: `You've been invited to join ${tenant.brand.companyName} on VoiceAgent`,
                html: `
                    <h2>You're invited!</h2>
                    <p>Hi ${recipientName},</p>
                    <p><strong>${tenant.brand.companyName}</strong> has invited you to join their workspace on the Agent Platform.</p>
                    <p><a href="${inviteUrl}" style="background:#6366F1;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;display:inline-block;">Accept Invite</a></p>
                    <p>This invite expires in 48 hours.</p>
                    <p style="color:#888;font-size:12px;">Or copy this link: ${inviteUrl}</p>
                `,
            });
        }
    } catch (emailErr) {
        console.error('[Tenant] Invite email failed (non-fatal):', emailErr.message);
    }

    // Always return success with the invite URL (in dev mode, return it directly)
    return res.status(201).json({
        success: true,
        msg: `Invite sent to ${recipientEmail}. Token expires in 48 hours.`,
        inviteUrl: process.env.NODE_ENV !== 'production' ? inviteUrl : undefined,
    });
}

// ══════════════════════════════════════════════════════════════════════════════
// SUPERADMIN PANEL — Platform-level admin only (User.role === 'admin')
// These routes are for the platform owner (you) to manage all client tenants.
// Auth: JWT + platform admin check (NOT tenant-scoped)
// ══════════════════════════════════════════════════════════════════════════════

// [Hydrogen 4] Original: const { protect: protectOnly, admin: requirePlatformAdmin } = require('../middleware/authMiddleware');
const { protect: protectOnly, superadmin: requirePlatformAdmin } = require('../middleware/authMiddleware');
const AIAgent = require('../models/AIAgent');
const AgentPersona = require('../models/AgentPersona');

/**
 * GET /api/admin/tenants
 * List all tenants with usage summary. Platform superadmin only.
 */
router.get('/admin/tenants', protectOnly, requirePlatformAdmin, async (req, res) => {
    try {
        const tenants = await Tenant.find({}).lean();

        // Enrich with agent counts
        const enriched = await Promise.all(tenants.map(async (t) => {
            // [Hydrogen 4] Original: const agentCount = await AgentPersona.countDocuments({ tenant: t._id });
            const [personaCount, aiAgentCount] = await Promise.all([
                AgentPersona.countDocuments({ tenant: t._id, isArchived: { $ne: true } }),
                AIAgent.countDocuments({ $or: [{ tenant: t._id }, { user: t.ownerUser }] }),
            ]);
            const agentCount = aiAgentCount + personaCount;
            return {
                id: t._id,
                companyName: t.brand?.companyName || 'Unnamed',
                industry: t.industry || 'general',
                plan: t.plan || 'starter',
                status: t.status || 'active',
                agentLimit: t.agentLimit || 3,
                agentCount,
                seatLimit: t.seatLimit || 3,
                voipMinutes: t.totalVoipMinutes || 0,
                voipCost: t.totalVoipCostIncurred || 0,
                billableAmt: t.totalClientBillable || 0,
                callCount: t.currentCallCount || 0,
                smsCount: t.currentSmsCount || 0,
                apiKeyPrefix: t.apiKeyPrefix || null,
                createdAt: t.createdAt,
            };
        }));

        return res.json({ success: true, total: enriched.length, tenants: enriched });
    } catch (err) {
        console.error('[SuperAdmin] GET /tenants error:', err.message);
        return res.status(500).json({ success: false, error: err.message });
    }
});

/**
 * GET /api/admin/tenants/:tenantId
 * Get a single tenant's full profile + usage. Platform superadmin only.
 */
router.get('/admin/tenants/:tenantId', protectOnly, requirePlatformAdmin, async (req, res) => {
    try {
        const tenant = await Tenant.findById(req.params.tenantId).lean();
        if (!tenant) return res.status(404).json({ success: false, error: 'Tenant not found.' });

        const agentPersonas = await AgentPersona.find({ tenant: tenant._id })
            .select('name role industry tone isArchived isDefault createdAt').lean();

        const aiAgents = await AIAgent.find({ user: tenant.ownerUser })
            .select('name configuration.basePersona configuration.role createdAt').lean();

        return res.json({
            success: true,
            tenant: {
                ...tenant,
                // Mask secrets
                apiKey: tenant.apiKey ? `${tenant.apiKeyPrefix}...` : null,
            },
            agentPersonas,
            aiAgents,
        });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

/**
 * PATCH /api/admin/tenants/:tenantId
 * Update a tenant's plan, limits, or status. Platform superadmin only.
 *
 * Body: { agentLimit, seatLimit, plan, status, monthlyCallQuota, monthlySmsQuota, monthlyEmailQuota }
 */
router.patch('/admin/tenants/:tenantId', protectOnly, requirePlatformAdmin, async (req, res) => {
    try {
        const allowed = ['agentLimit', 'seatLimit', 'plan', 'status',
            'monthlyCallQuota', 'monthlySmsQuota', 'monthlyEmailQuota'];
        const updates = {};
        for (const key of allowed) {
            if (req.body[key] !== undefined) updates[key] = req.body[key];
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ success: false, error: 'No valid fields to update.' });
        }

        const tenant = await Tenant.findByIdAndUpdate(req.params.tenantId, updates, { new: true }).lean();
        if (!tenant) return res.status(404).json({ success: false, error: 'Tenant not found.' });

        console.log(`[SuperAdmin] Tenant ${req.params.tenantId} updated:`, updates);
        return res.json({ success: true, tenant: { id: tenant._id, ...updates } });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

/**
 * DELETE /api/admin/tenants/:tenantId/suspend
 * Suspend a tenant account (sets status to 'suspended'). Platform superadmin only.
 */
router.patch('/admin/tenants/:tenantId/suspend', protectOnly, requirePlatformAdmin, async (req, res) => {
    try {
        const tenant = await Tenant.findByIdAndUpdate(
            req.params.tenantId,
            { status: 'suspended' },
            { new: true }
        ).lean();
        if (!tenant) return res.status(404).json({ success: false, error: 'Tenant not found.' });
        return res.json({ success: true, msg: `Tenant "${tenant.brand?.companyName}" suspended.` });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

/**
 * PATCH /api/admin/tenants/:tenantId/activate
 * Re-activate a suspended tenant.
 */
router.patch('/admin/tenants/:tenantId/activate', protectOnly, requirePlatformAdmin, async (req, res) => {
    try {
        const tenant = await Tenant.findByIdAndUpdate(
            req.params.tenantId,
            { status: 'active' },
            { new: true }
        ).lean();
        if (!tenant) return res.status(404).json({ success: false, error: 'Tenant not found.' });
        return res.json({ success: true, msg: `Tenant "${tenant.brand?.companyName}" activated.` });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

/**
 * GET /api/admin/tenants/:tenantId/usage
 * Detailed usage + cost report for a specific tenant. Platform superadmin only.
 */
router.get('/admin/tenants/:tenantId/usage', protectOnly, requirePlatformAdmin, async (req, res) => {
    try {
        const tenant = await Tenant.findById(req.params.tenantId)
            .select('brand industry plan status agentLimit seatLimit totalVoipMinutes totalVoipCostIncurred totalClientBillable currentCallCount currentSmsCount currentEmailCount monthlyCallQuota monthlySmsQuota monthlyEmailQuota usagePeriodStart').lean();
        if (!tenant) return res.status(404).json({ success: false, error: 'Tenant not found.' });

        const WHOLESALE_RATE = 0.05; // $ per minute
        const BILLABLE_RATE = 0.15; // $ per minute
        const profitMargin = (tenant.totalVoipMinutes || 0) * (BILLABLE_RATE - WHOLESALE_RATE);

        return res.json({
            success: true,
            tenant: {
                id: tenant._id,
                companyName: tenant.brand?.companyName,
                industry: tenant.industry,
                plan: tenant.plan,
                status: tenant.status,
            },
            limits: {
                agentLimit: tenant.agentLimit,
                seatLimit: tenant.seatLimit,
                monthlyCallQuota: tenant.monthlyCallQuota,
                monthlySmsQuota: tenant.monthlySmsQuota,
                monthlyEmailQuota: tenant.monthlyEmailQuota,
            },
            currentPeriod: {
                periodStart: tenant.usagePeriodStart,
                callCount: tenant.currentCallCount || 0,
                smsCount: tenant.currentSmsCount || 0,
                emailCount: tenant.currentEmailCount || 0,
            },
            billing: {
                totalVoipMinutes: tenant.totalVoipMinutes || 0,
                wholesaleCost: `$${((tenant.totalVoipCostIncurred || 0)).toFixed(2)}`,
                clientBillable: `$${((tenant.totalClientBillable || 0)).toFixed(2)}`,
                estimatedProfitMargin: `$${profitMargin.toFixed(2)}`,
                rateCard: {
                    wholesale: `$${WHOLESALE_RATE}/min`,
                    billable: `$${BILLABLE_RATE}/min`,
                },
            },
        });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

// [Hydrogen 4] Also ensure admin opening /admin/tenants has all existing users' tenants auto-provisioned & can rotate tenant API keys
router.post('/admin/tenants/:tenantId/api-key/rotate', protectOnly, requirePlatformAdmin, async (req, res) => {
    try {
        const tenant = await Tenant.findById(req.params.tenantId).select('+apiKey');
        if (!tenant) return res.status(404).json({ success: false, error: 'Tenant not found.' });
        const rawKey = tenant.generateApiKey();
        await tenant.save();
        return res.json({
            success: true,
            apiKey: rawKey,
            apiKeyPrefix: tenant.apiKeyPrefix,
            warning: 'Store this key securely. It will not be shown again.',
        });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

/**
 * GET /api/admin/stats
 * Platform-wide stats overview. Platform superadmin only.
 */
router.get('/admin/stats', protectOnly, requirePlatformAdmin, async (req, res) => {
    try {
        // [Hydrogen 4] Count both AgentPersona and AIAgent for accurate platform totals
        // const [totalTenants, activeTenants, trialTenants, suspendedTenants, totalAgentPersonas] = await Promise.all([
        //     Tenant.countDocuments({}),
        //     Tenant.countDocuments({ status: 'active' }),
        //     Tenant.countDocuments({ status: 'trial' }),
        //     Tenant.countDocuments({ status: 'suspended' }),
        //     AgentPersona.countDocuments({ isArchived: { $ne: true } }),
        // ]);
        const [totalTenants, activeTenants, trialTenants, suspendedTenants, totalAgentPersonas, totalAiAgents] = await Promise.all([
            Tenant.countDocuments({}),
            Tenant.countDocuments({ status: 'active' }),
            Tenant.countDocuments({ status: 'trial' }),
            Tenant.countDocuments({ status: 'suspended' }),
            AgentPersona.countDocuments({ isArchived: { $ne: true } }),
            AIAgent.countDocuments({}),
        ]);

        // Aggregate VoIP revenue across all tenants
        const revenueAgg = await Tenant.aggregate([
            {
                $group: {
                    _id: null,
                    totalMinutes: { $sum: '$totalVoipMinutes' },
                    totalWholesale: { $sum: '$totalVoipCostIncurred' },
                    totalBillable: { $sum: '$totalClientBillable' },
                }
            }
        ]);

        const revenue = revenueAgg[0] || { totalMinutes: 0, totalWholesale: 0, totalBillable: 0 };

        return res.json({
            success: true,
            tenants: { total: totalTenants, active: activeTenants, trial: trialTenants, suspended: suspendedTenants },
            // [Hydrogen 4] Original: agents:  { total: totalAgentPersonas },
            agents: { total: totalAgentPersonas + totalAiAgents },
            revenue: {
                totalVoipMinutes: revenue.totalMinutes,
                totalWholesaleCost: `$${revenue.totalWholesale.toFixed(2)}`,
                totalClientBillable: `$${revenue.totalBillable.toFixed(2)}`,
                estimatedProfit: `$${(revenue.totalBillable - revenue.totalWholesale).toFixed(2)}`,
            },
        });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

module.exports = router;
