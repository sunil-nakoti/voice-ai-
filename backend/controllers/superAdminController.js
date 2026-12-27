// [Hydrogen 4] Platform SuperAdmin Controller (strictly gated by `superadmin` role)
// Mirrors CloudDialer's SuperAdmin Panel: tenant creation, suspend/hold, password reset,
// cascade delete, manual & gateway billing, PlanConfig management, & 3-tier AI Voice Stack selection.
'use strict';

const crypto = require('crypto');
const User = require('../models/User');
const Tenant = require('../models/Tenant');
const TenantMember = require('../models/TenantMember');
const AIAgent = require('../models/AIAgent');
const AgentPersona = require('../models/AgentPersona');
const Setting = require('../models/Setting');
const Campaign = require('../models/Campaign');
const CallReport = require('../models/CallReport');
const Debtor = require('../models/Debtor');
const Portfolio = require('../models/Portfolio');
const Notification = require('../models/Notification');
const Subscription = require('../models/Subscription');
const PlanConfig = require('../models/PlanConfig');
const { ensureTenantForUser } = require('../middleware/authMiddleware');
const { VOICE_STACK_PRESETS, LLM_PROVIDER_DEFAULT_MODELS, TTS_DEFAULT_VOICES } = require('../config/vapiConfig');

function generateTempPassword(length = 12) {
    return crypto.randomBytes(length).toString('base64').replace(/[^a-zA-Z0-9]/g, 'A').slice(0, length);
}

// GET /api/super-admin/voice-presets
exports.getVoicePresets = async (req, res) => {
    res.json({
        success: true,
        presets: VOICE_STACK_PRESETS,
        llmDefaultModels: LLM_PROVIDER_DEFAULT_MODELS,
        ttsDefaultVoices: TTS_DEFAULT_VOICES,
    });
};

// GET /api/super-admin/metrics
exports.getMetrics = async (req, res) => {
    try {
        const [totalAdmins, activeAdmins, suspendedAdmins, pastDueAdmins, plans, tenants, agentCount, personaCount] = await Promise.all([
            User.countDocuments({ role: 'admin' }),
            User.countDocuments({ role: 'admin', isSuspended: { $ne: true }, subscriptionStatus: 'active' }),
            User.countDocuments({ role: 'admin', isSuspended: true }),
            User.countDocuments({ role: 'admin', subscriptionStatus: 'past_due' }),
            PlanConfig.find({}).lean(),
            Tenant.find({}).select('plan voiceProfile totalVoipMinutes totalVoipCostIncurred totalClientBillable').lean(),
            AIAgent.countDocuments({}),
            AgentPersona.countDocuments({ isArchived: { $ne: true } }),
        ]);

        const planPriceMap = { starter: 49, growth: 149, enterprise: 399 };
        plans.forEach(p => { planPriceMap[p.tier] = p.price; });

        const activeUsers = await User.find({ role: 'admin', isSuspended: { $ne: true }, subscriptionStatus: 'active' }, 'planTier').lean();
        const mrr = activeUsers.reduce((sum, u) => sum + (planPriceMap[u.planTier] || 0), 0);

        const voiceTierCounts = { minimum_cost: 0, balanced: 0, premium: 0 };
        let totalVoipMinutes = 0;
        let totalClientBillable = 0;
        tenants.forEach(t => {
            const vt = t.voiceProfile?.voiceTier || 'balanced';
            voiceTierCounts[vt] = (voiceTierCounts[vt] || 0) + 1;
            totalVoipMinutes += t.totalVoipMinutes || 0;
            totalClientBillable += t.totalClientBillable || 0;
        });

        res.json({
            success: true,
            totalAdmins,
            activeAdmins,
            suspendedAdmins,
            pastDueAdmins,
            mrr,
            totalAgents: agentCount + personaCount,
            totalVoipMinutes,
            totalClientBillable: `$${totalClientBillable.toFixed(2)}`,
            voiceTierCounts,
        });
    } catch (err) {
        console.error('[SuperAdmin][Hydrogen 4] getMetrics error:', err.message);
        res.status(500).json({ success: false, msg: 'Failed to load metrics.' });
    }
};

// GET /api/super-admin/tenants
exports.listTenants = async (req, res) => {
    try {
        const users = await User.find({ role: 'admin' })
            .sort({ createdAt: -1 })
            .select('-password')
            .lean();

        const userIds = users.map(u => u._id);
        const [tenants, subscriptions] = await Promise.all([
            Tenant.find({ ownerUser: { $in: userIds } }).lean(),
            Subscription.find({ userId: { $in: userIds } }).lean(),
        ]);

        const tenantMap = Object.fromEntries(tenants.map(t => [t.ownerUser.toString(), t]));
        const subMap = Object.fromEntries(subscriptions.map(s => [s.userId.toString(), s]));

        const enriched = await Promise.all(users.map(async (u) => {
            const t = tenantMap[u._id.toString()] || null;
            const sub = subMap[u._id.toString()] || null;
            let agentCount = 0;
            if (t) {
                const [aCount, pCount] = await Promise.all([
                    AIAgent.countDocuments({ $or: [{ tenant: t._id }, { user: u._id }] }),
                    AgentPersona.countDocuments({ tenant: t._id, isArchived: { $ne: true } }),
                ]);
                agentCount = aCount + pCount;
            } else {
                agentCount = await AIAgent.countDocuments({ user: u._id });
            }

            return {
                _id: u._id,
                userId: u._id,
                tenantId: t?._id || null,
                name: u.name,
                email: u.email,
                company: t?.brand?.companyName || u.company || u.name,
                industry: t?.industry || 'sales',
                planTier: u.planTier || t?.plan || 'starter',
                subscriptionStatus: u.subscriptionStatus || sub?.status || 'active',
                paymentGateway: u.paymentGateway || sub?.gateway || 'manual',
                isSuspended: !!u.isSuspended || t?.status === 'suspended',
                tenantStatus: t?.status || (u.isSuspended ? 'suspended' : 'active'),
                agentLimit: t?.agentLimit ?? 3,
                seatLimit: t?.seatLimit ?? 3,
                agentCount,
                apiKeyPrefix: t?.apiKeyPrefix || null,
                voiceProfile: t?.voiceProfile || {
                    voiceTier: 'balanced',
                    llmProvider: 'google',
                    // [Hydrogen 4] Original: llmModel: 'gemini-2.5-flash',
                    llmModel: 'gemini-3.5-flash-lite',
                    ttsProvider: 'azure',
                    ttsVoiceId: 'en-US-JennyNeural',
                },
                voipMinutes: t?.totalVoipMinutes || 0,
                billableAmt: t?.totalClientBillable || 0,
                subscription: sub,
                createdAt: u.createdAt,
            };
        }));

        res.json({ success: true, total: enriched.length, tenants: enriched });
    } catch (err) {
        console.error('[SuperAdmin][Hydrogen 4] listTenants error:', err.message);
        res.status(500).json({ success: false, msg: 'Failed to list tenants.' });
    }
};

// POST /api/super-admin/tenants
exports.provisionTenant = async (req, res) => {
    try {
        const {
            name,
            email,
            password,
            company,
            industry = 'sales',
            planTier = 'starter',
            agentLimit,
            seatLimit,
            voiceTier,
            llmProvider,
            llmModel,
            ttsProvider,
            ttsVoiceId,
            gateway = 'manual',
            amountPaid,
            paymentNote,
        } = req.body;

        if (!name || !email) {
            return res.status(400).json({ success: false, msg: 'Admin name and email are required.' });
        }

        const normalizedEmail = String(email).trim().toLowerCase();
        const exists = await User.findOne({ email: normalizedEmail });
        if (exists) {
            return res.status(400).json({ success: false, msg: 'An account with this email already exists.' });
        }

        const planCfg = await PlanConfig.findOne({ tier: planTier }).lean();
        const effectiveAgents = agentLimit !== undefined ? Number(agentLimit) : (planCfg?.maxAgents ?? 3);
        const effectiveSeats = seatLimit !== undefined ? Number(seatLimit) : (planCfg?.maxSeats ?? 3);
        const chosenTier = voiceTier || planCfg?.defaultVoiceTier || 'balanced';
        const preset = VOICE_STACK_PRESETS[chosenTier] || VOICE_STACK_PRESETS.balanced;

        const chosenLlmProvider = llmProvider || preset.llmProvider;
        const chosenLlmModel = llmModel || (chosenLlmProvider === preset.llmProvider ? preset.llmModel : (LLM_PROVIDER_DEFAULT_MODELS[chosenLlmProvider] || preset.llmModel));
        const chosenTtsProvider = ttsProvider || preset.ttsProvider;
        const chosenTtsVoiceId = ttsVoiceId || (chosenTtsProvider === preset.ttsProvider ? preset.ttsVoiceId : (TTS_DEFAULT_VOICES[chosenTtsProvider] || preset.ttsVoiceId));

        const tempPassword = (password && String(password).trim().length >= 6) ? String(password).trim() : generateTempPassword(12);
        const companyName = (company || `${name.trim()} Workspace`).trim();

        const user = await User.create({
            name: name.trim(),
            email: normalizedEmail,
            password: tempPassword,
            role: 'admin',
            isSuspended: false,
            planTier,
            subscriptionStatus: 'active',
            paymentGateway: gateway,
            company: companyName,
        });

        const { tenant } = await ensureTenantForUser(user, { companyName, industry });
        let rawApiKey = null;
        if (tenant) {
            tenant.plan = planTier;
            tenant.status = 'active';
            tenant.agentLimit = effectiveAgents;
            tenant.seatLimit = effectiveSeats;
            tenant.voiceProfile = {
                voiceTier: preset.tier,
                llmProvider: chosenLlmProvider,
                llmModel: chosenLlmModel,
                ttsProvider: chosenTtsProvider,
                ttsVoiceId: chosenTtsVoiceId,
            };
            rawApiKey = tenant.generateApiKey();
            await tenant.save();
        }

        await Setting.findOneAndUpdate(
            { user: user._id },
            {
                $setOnInsert: {
                    user: user._id,
                    appName: companyName,
                    // [Hydrogen 4] Align initial Setting.geminiModel with provisioned Google LLM model
                    geminiModel: chosenLlmProvider === 'google' ? chosenLlmModel : 'gemini-3.5-flash-lite',
                },
            },
            { upsert: true }
        );

        const invoices = [];
        if (amountPaid !== undefined && amountPaid !== '' && !isNaN(Number(amountPaid))) {
            invoices.push({
                invoiceId: `manual_${Date.now()}`,
                amount: Math.round(Number(amountPaid) * 100),
                currency: 'usd',
                paidAt: new Date(),
                method: gateway,
                note: paymentNote || 'Initial manual provisioning',
            });
        }

        const subscription = await Subscription.create({
            userId: user._id,
            tenantId: tenant?._id || null,
            gateway,
            planTier,
            status: 'active',
            currentPeriodStart: new Date(),
            currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
            paymentNote: paymentNote || null,
            invoices,
        });

        res.status(201).json({
            success: true,
            message: `Client Admin "${user.name}" provisioned successfully.`,
            user: user.toJSON(),
            tenantId: tenant?._id,
            tempPassword,
            apiKey: rawApiKey,
            apiKeyPrefix: tenant?.apiKeyPrefix,
            subscription,
        });
    } catch (err) {
        console.error('[SuperAdmin][Hydrogen 4] provisionTenant error:', err.message);
        res.status(500).json({ success: false, msg: err.message });
    }
};

// PATCH /api/super-admin/tenants/:id/suspend
exports.toggleSuspend = async (req, res) => {
    try {
        const { id } = req.params;
        const { suspend } = req.body;
        if (typeof suspend !== 'boolean') {
            return res.status(400).json({ success: false, msg: '`suspend` must be a boolean.' });
        }

        const user = await User.findOne({ _id: id, role: 'admin' });
        if (!user) return res.status(404).json({ success: false, msg: 'Client Admin not found.' });

        user.isSuspended = suspend;
        await user.save();

        await Tenant.updateOne(
            { ownerUser: user._id },
            { $set: { status: suspend ? 'suspended' : 'active' } }
        );

        res.json({
            success: true,
            message: suspend ? 'Client Admin suspended & API access locked.' : 'Client Admin reactivated.',
            isSuspended: user.isSuspended,
        });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
};

// PATCH /api/super-admin/tenants/:id/hold
exports.holdService = async (req, res) => {
    try {
        const { id } = req.params;
        const { hold } = req.body;
        if (typeof hold !== 'boolean') {
            return res.status(400).json({ success: false, msg: '`hold` must be a boolean.' });
        }

        const user = await User.findOne({ _id: id, role: 'admin' });
        if (!user) return res.status(404).json({ success: false, msg: 'Client Admin not found.' });

        user.isSuspended = hold;
        if (hold) {
            user.subscriptionStatus = 'past_due';
        } else if (user.subscriptionStatus === 'past_due') {
            user.subscriptionStatus = 'active';
        }
        await user.save();

        await Tenant.updateOne(
            { ownerUser: user._id },
            { $set: { status: hold ? 'suspended' : 'active' } }
        );

        await Subscription.updateOne(
            { userId: user._id },
            { $set: { status: user.subscriptionStatus } }
        );

        res.json({
            success: true,
            message: hold ? 'Service placed on billing hold — access blocked.' : 'Service hold released.',
            isSuspended: user.isSuspended,
            subscriptionStatus: user.subscriptionStatus,
        });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
};

// POST /api/super-admin/tenants/:id/reset-password
exports.resetTenantPassword = async (req, res) => {
    try {
        const { id } = req.params;
        const { password } = req.body || {};
        const user = await User.findOne({ _id: id, role: 'admin' });
        if (!user) return res.status(404).json({ success: false, msg: 'Client Admin not found.' });

        const newPassword = (password && String(password).trim().length >= 6) ? String(password).trim() : generateTempPassword(12);
        user.password = newPassword;
        await user.save();

        res.json({
            success: true,
            message: 'Password reset successfully.',
            email: user.email,
            newPassword,
        });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
};

// POST /api/super-admin/tenants/:id/api-key/rotate
exports.rotateTenantApiKey = async (req, res) => {
    try {
        const tenant = await Tenant.findOne({
            $or: [{ _id: req.params.id }, { ownerUser: req.params.id }]
        }).select('+apiKey');
        if (!tenant) return res.status(404).json({ success: false, msg: 'Tenant workspace not found.' });

        const rawKey = tenant.generateApiKey();
        await tenant.save();

        res.json({
            success: true,
            apiKey: rawKey,
            apiKeyPrefix: tenant.apiKeyPrefix,
            // [Hydrogen 4] Original: warning: 'Store this key securely. Paste it into CloudDialer -> Agent Simulator Integration.',
            warning: 'Store this key securely. Paste it into NovaDial -> Settings -> VoiceAgent Integration.',
        });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
};

// PATCH /api/super-admin/tenants/:id/plan
exports.updatePlan = async (req, res) => {
    try {
        const { id } = req.params;
        const {
            planTier, agentLimit, seatLimit, subscriptionStatus,
            voiceTier, llmProvider, llmModel, ttsProvider, ttsVoiceId,
        } = req.body;

        const user = await User.findOne({ _id: id, role: 'admin' });
        if (!user) return res.status(404).json({ success: false, msg: 'Client Admin not found.' });

        if (planTier) user.planTier = planTier;
        if (subscriptionStatus) {
            user.subscriptionStatus = subscriptionStatus;
            if (subscriptionStatus === 'active') user.isSuspended = false;
        }
        await user.save();

        const tenantUpdate = {};
        if (planTier) tenantUpdate.plan = planTier;
        if (agentLimit !== undefined) tenantUpdate.agentLimit = Number(agentLimit);
        if (seatLimit !== undefined) tenantUpdate.seatLimit = Number(seatLimit);
        if (subscriptionStatus === 'active') tenantUpdate.status = 'active';
        if (voiceTier && VOICE_STACK_PRESETS[voiceTier]) {
            const p = VOICE_STACK_PRESETS[voiceTier];
            tenantUpdate['voiceProfile.voiceTier'] = voiceTier;
            tenantUpdate['voiceProfile.llmProvider'] = llmProvider || p.llmProvider;
            tenantUpdate['voiceProfile.llmModel'] = llmModel || LLM_PROVIDER_DEFAULT_MODELS[llmProvider || p.llmProvider] || p.llmModel;
            tenantUpdate['voiceProfile.ttsProvider'] = ttsProvider || p.ttsProvider;
            tenantUpdate['voiceProfile.ttsVoiceId'] = ttsVoiceId || TTS_DEFAULT_VOICES[ttsProvider || p.ttsProvider] || p.ttsVoiceId;
        } else {
            if (llmProvider) tenantUpdate['voiceProfile.llmProvider'] = llmProvider;
            if (llmModel) tenantUpdate['voiceProfile.llmModel'] = llmModel;
            if (ttsProvider) tenantUpdate['voiceProfile.ttsProvider'] = ttsProvider;
            if (ttsVoiceId) tenantUpdate['voiceProfile.ttsVoiceId'] = ttsVoiceId;
        }

        const tenant = await Tenant.findOneAndUpdate(
            { ownerUser: user._id },
            { $set: tenantUpdate },
            { new: true }
        );

        await Subscription.findOneAndUpdate(
            { userId: user._id },
            { $set: { ...(planTier ? { planTier } : {}), ...(subscriptionStatus ? { status: subscriptionStatus } : {}) } },
            { upsert: true }
        );

        res.json({ success: true, message: 'Plan & Voice Stack updated.', user: user.toJSON(), tenant });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
};

// PATCH /api/super-admin/tenants/:id/voice-profile
exports.updateVoiceProfile = async (req, res) => {
    try {
        const { id } = req.params;
        const { voiceTier, llmProvider, llmModel, ttsProvider, ttsVoiceId } = req.body;
        if (!voiceTier || !VOICE_STACK_PRESETS[voiceTier]) {
            return res.status(400).json({ success: false, msg: 'voiceTier must be minimum_cost, balanced, or premium.' });
        }

        const p = VOICE_STACK_PRESETS[voiceTier];
        const chosenLlm = llmProvider || p.llmProvider;
        const chosenTts = ttsProvider || p.ttsProvider;

        const tenant = await Tenant.findOneAndUpdate(
            { $or: [{ ownerUser: id }, { _id: id }] },
            {
                $set: {
                    voiceProfile: {
                        voiceTier,
                        llmProvider: chosenLlm,
                        llmModel: llmModel || (chosenLlm === p.llmProvider ? p.llmModel : (LLM_PROVIDER_DEFAULT_MODELS[chosenLlm] || p.llmModel)),
                        ttsProvider: chosenTts,
                        ttsVoiceId: ttsVoiceId || (chosenTts === p.ttsProvider ? p.ttsVoiceId : (TTS_DEFAULT_VOICES[chosenTts] || p.ttsVoiceId)),
                    },
                },
            },
            { new: true }
        );

        if (!tenant) return res.status(404).json({ success: false, msg: 'Tenant not found.' });
        res.json({ success: true, message: 'Voice stack updated.', voiceProfile: tenant.voiceProfile });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
};

// PATCH /api/super-admin/tenants/:id/billing
exports.updateBilling = async (req, res) => {
    try {
        const { id } = req.params;
        const { gateway, status, planTier, periodStart, periodEnd, paymentNote, addInvoice, amountPaid, currency = 'usd' } = req.body;

        const user = await User.findOne({ _id: id, role: 'admin' });
        if (!user) return res.status(404).json({ success: false, msg: 'Client Admin not found.' });

        if (gateway) user.paymentGateway = gateway;
        if (status) {
            user.subscriptionStatus = status;
            if (status === 'active') user.isSuspended = false;
        }
        if (planTier) user.planTier = planTier;
        await user.save();

        if (status === 'active' || planTier) {
            const tenantSet = {};
            if (status === 'active') tenantSet.status = 'active';
            if (planTier) tenantSet.plan = planTier;
            await Tenant.updateOne({ ownerUser: user._id }, { $set: tenantSet });
        }

        const subUpdate = { tenantId: (await Tenant.findOne({ ownerUser: user._id }).select('_id'))?._id || null };
        if (gateway) subUpdate.gateway = gateway;
        if (status) subUpdate.status = status;
        if (planTier) subUpdate.planTier = planTier;
        if (periodStart) subUpdate.currentPeriodStart = new Date(periodStart);
        if (periodEnd) subUpdate.currentPeriodEnd = new Date(periodEnd);
        if (paymentNote !== undefined) subUpdate.paymentNote = paymentNote;

        const pushOps = {};
        if (addInvoice && amountPaid !== undefined && amountPaid !== '' && !isNaN(Number(amountPaid))) {
            pushOps.invoices = {
                invoiceId: `manual_${Date.now()}`,
                amount: Math.round(parseFloat(amountPaid) * 100),
                currency: String(currency).toLowerCase(),
                paidAt: new Date(),
                method: gateway || 'manual',
                note: paymentNote || 'Recorded by SuperAdmin',
            };
        }

        const subscription = await Subscription.findOneAndUpdate(
            { userId: id },
            {
                $set: subUpdate,
                ...(pushOps.invoices ? { $push: pushOps } : {}),
            },
            { new: true, upsert: true }
        );

        res.json({ success: true, message: 'Billing & invoice updated.', subscription });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
};

// GET /api/super-admin/payments
exports.getPayments = async (req, res) => {
    try {
        const users = await User.find({ role: 'admin' })
            .sort({ createdAt: -1 })
            .select('name email company planTier subscriptionStatus paymentGateway isSuspended createdAt')
            .lean();

        const userIds = users.map(u => u._id);
        const subs = await Subscription.find({ userId: { $in: userIds } }).lean();
        const subMap = Object.fromEntries(subs.map(s => [s.userId.toString(), s]));

        const now = new Date();
        const payments = users.map(u => {
            const sub = subMap[u._id.toString()] || null;
            let overduedays = 0;
            if (sub && sub.status === 'past_due' && sub.updatedAt) {
                overduedays = Math.floor((now - new Date(sub.updatedAt)) / (1000 * 60 * 60 * 24));
            }
            const lastInv = sub?.invoices?.length ? sub.invoices[sub.invoices.length - 1] : null;
            return {
                ...u,
                subscription: sub,
                overduedays,
                lastPaidAt: lastInv?.paidAt || null,
                lastAmount: lastInv?.amount ?? null,
            };
        });

        res.json({ success: true, payments, total: payments.length });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
};

// DELETE /api/super-admin/tenants/:id (cascade scoped strictly to this admin & tenant)
exports.deleteTenant = async (req, res) => {
    try {
        const { id } = req.params;
        const user = await User.findOne({ _id: id, role: 'admin' });
        if (!user) {
            return res.status(404).json({ success: false, msg: 'Client Admin not found (cannot delete superadmin via this route).' });
        }

        const tenant = await Tenant.findOne({ ownerUser: user._id });
        const scopeQuery = tenant ? { $or: [{ tenant: tenant._id }, { user: user._id }] } : { user: user._id };

        await Promise.all([
            AIAgent.deleteMany(scopeQuery),
            tenant ? AgentPersona.deleteMany({ tenant: tenant._id }) : Promise.resolve(),
            Setting.deleteMany({ user: user._id }),
            Campaign.deleteMany({ user: user._id }),
            CallReport.deleteMany({ user: user._id }),
            Debtor.deleteMany({ user: user._id }),
            Portfolio.deleteMany({ user: user._id }),
            Notification.deleteMany({ user: user._id }),
            tenant ? TenantMember.deleteMany({ tenant: tenant._id }) : Promise.resolve(),
            Subscription.deleteMany({ userId: user._id }),
        ]);

        if (tenant) await Tenant.deleteOne({ _id: tenant._id });
        await User.deleteOne({ _id: user._id });

        res.json({ success: true, message: `Client Admin "${user.name}" and workspace permanently deleted.` });
    } catch (err) {
        console.error('[SuperAdmin][Hydrogen 4] deleteTenant error:', err.message);
        res.status(500).json({ success: false, msg: err.message });
    }
};

// GET /api/super-admin/plans
exports.getPlans = async (req, res) => {
    try {
        const plans = await PlanConfig.find({}).sort({ price: 1 }).lean();
        res.json({ success: true, plans });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
};

function syncVoicePlanFeatures(rawFeatures, { maxAgents, maxSeats }) {
    const list = Array.isArray(rawFeatures) ? rawFeatures.map(f => ({
        text: String(f?.text || '').trim(),
        included: f?.included !== false,
        soon: Boolean(f?.soon),
    })).filter(f => f.text) : [];

    if (maxAgents !== undefined && Number.isFinite(Number(maxAgents))) {
        const n = Number(maxAgents);
        const text = n >= 999 ? 'Unlimited AI Agents' : `Up to ${n} AI Agent${n === 1 ? '' : 's'}`;
        const idx = list.findIndex(f => /\bAI\s*Agents?\b|\bunlimited\s*agents?\b/i.test(f.text));
        if (idx >= 0) list[idx] = { ...list[idx], text, included: true };
        else list.unshift({ text, included: true, soon: false });
    }
    if (maxSeats !== undefined && Number.isFinite(Number(maxSeats))) {
        const s = Number(maxSeats);
        const seatText = s >= 999 ? 'Unlimited Team Seats' : `${s} Team Seat${s === 1 ? '' : 's'}`;
        const idx = list.findIndex(f => /\bTeam\s*Seats?\b|\bunlimited\s*team\s*seats?\b/i.test(f.text));
        if (idx >= 0) list[idx] = { ...list[idx], text: seatText, included: true };
        else list.splice(1, 0, { text: seatText, included: true, soon: false });
    }
    return list;
}

// PUT /api/super-admin/plans/:tier
exports.updatePlanConfig = async (req, res) => {
    try {
        const { tier } = req.params;
        if (!['starter', 'growth', 'enterprise'].includes(tier)) {
            return res.status(400).json({ success: false, msg: 'Invalid plan tier.' });
        }

        const { label, price, tagline, featured, features, maxAgents, maxSeats, defaultVoiceTier, allowedChannels } = req.body;
        const existingPlan = await PlanConfig.findOne({ tier }).lean();
        const updates = {};
        if (label !== undefined) updates.label = label;
        if (price !== undefined) updates.price = Number(price);
        if (tagline !== undefined) updates.tagline = tagline;
        if (featured !== undefined) updates.featured = !!featured;
        if (maxAgents !== undefined) updates.maxAgents = Number(maxAgents);
        if (maxSeats !== undefined) updates.maxSeats = Number(maxSeats);
        if (defaultVoiceTier !== undefined) updates.defaultVoiceTier = defaultVoiceTier;
        if (allowedChannels !== undefined) updates.allowedChannels = allowedChannels;

        updates.features = syncVoicePlanFeatures(
            features !== undefined ? features : (existingPlan?.features || []),
            { maxAgents: updates.maxAgents, maxSeats: updates.maxSeats }
        );

        const plan = await PlanConfig.findOneAndUpdate(
            { tier },
            { $set: updates },
            { new: true, upsert: true, runValidators: true }
        );

        // Sync limits to existing tenants on this tier if quotas changed
        if (maxAgents !== undefined || maxSeats !== undefined) {
            const tenantQuotaSet = {};
            if (maxAgents !== undefined) tenantQuotaSet.agentLimit = Number(maxAgents);
            if (maxSeats !== undefined) tenantQuotaSet.seatLimit = Number(maxSeats);
            await Tenant.updateMany({ plan: tier }, { $set: tenantQuotaSet });
        }

        res.json({ success: true, message: 'Plan config updated.', plan });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
};
