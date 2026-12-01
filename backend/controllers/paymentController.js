// [Hydrogen 4] SaaS Payment Controller — Stripe Checkout, PayPal Subscriptions & Auto-Provisioning
// Works seamlessly with gateway credentials saved in DB (SuperAdmin Portal) or .env fallback.
'use strict';

const crypto = require('crypto');
const axios = require('axios');
const User = require('../models/User');
const Tenant = require('../models/Tenant');
const Setting = require('../models/Setting');
const Subscription = require('../models/Subscription');
const PlanConfig = require('../models/PlanConfig');
const GatewayConfig = require('../models/GatewayConfig');
const { ensureTenantForUser } = require('../middleware/authMiddleware');
const { VOICE_STACK_PRESETS } = require('../config/vapiConfig');
const { getStripeClient, getStripeWebhookSecret, getPayPalToken } = require('./gatewayController');

function generateTempPassword(length = 12) {
    return crypto.randomBytes(length).toString('base64').replace(/[^a-zA-Z0-9]/g, 'A').slice(0, length);
}

/**
 * Provision a paid SaaS client admin workspace (called by Stripe/PayPal webhooks or verify-session).
 */
async function provisionNewTenant({
    name,
    email,
    company,
    planTier = 'starter',
    voiceTier = null,
    gateway = 'stripe',
    gatewaySubId = null,
    gatewayCustomerId = null,
    planId = null,
    amountCents = 0,
    currency = 'usd',
    hostedUrl = null,
}) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!normalizedEmail) throw new Error('Customer email is required for provisioning.');

    const planCfg = await PlanConfig.findOne({ tier: planTier }).lean();
    const maxAgents = planCfg?.maxAgents ?? (planTier === 'enterprise' ? 999 : planTier === 'growth' ? 10 : 3);
    const maxSeats = planCfg?.maxSeats ?? (planTier === 'enterprise' ? 999 : planTier === 'growth' ? 10 : 3);
    const resolvedVoiceTier = voiceTier || planCfg?.defaultVoiceTier || 'balanced';
    const voicePreset = VOICE_STACK_PRESETS[resolvedVoiceTier] || VOICE_STACK_PRESETS.balanced;

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
        existing.planTier = planTier;
        existing.subscriptionStatus = 'active';
        existing.paymentGateway = gateway;
        existing.isSuspended = false;
        await existing.save();

        const tenant = await Tenant.findOneAndUpdate(
            { ownerUser: existing._id },
            {
                $set: {
                    plan: planTier,
                    status: 'active',
                    agentLimit: maxAgents,
                    seatLimit: maxSeats,
                    'voiceProfile.voiceTier': voicePreset.tier,
                    'voiceProfile.llmProvider': voicePreset.llmProvider,
                    'voiceProfile.llmModel': voicePreset.llmModel,
                    'voiceProfile.ttsProvider': voicePreset.ttsProvider,
                    'voiceProfile.ttsVoiceId': voicePreset.ttsVoiceId,
                },
            },
            { new: true }
        );

        const invoicePush = amountCents > 0 ? {
            invoices: {
                invoiceId: `${gateway}_${Date.now()}`,
                amount: amountCents,
                currency,
                paidAt: new Date(),
                hostedUrl,
                method: gateway,
            }
        } : null;

        await Subscription.findOneAndUpdate(
            { userId: existing._id },
            {
                $set: {
                    tenantId: tenant?._id || null,
                    gateway,
                    gatewaySubscriptionId: gatewaySubId,
                    gatewayCustomerId,
                    planId,
                    planTier,
                    status: 'active',
                    currentPeriodStart: new Date(),
                    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
                },
                ...(invoicePush ? { $push: invoicePush } : {}),
            },
            { upsert: true, new: true }
        );

        return { user: existing, tenant, alreadyExisted: true, tempPassword: null };
    }

    const tempPassword = generateTempPassword(12);
    const displayName = (name || normalizedEmail.split('@')[0]).trim();
    const companyName = (company || `${displayName} Workspace`).trim();

    const newUser = await User.create({
        name: displayName,
        email: normalizedEmail,
        password: tempPassword,
        role: 'admin',
        isSuspended: false,
        planTier,
        subscriptionStatus: 'active',
        paymentGateway: gateway,
        company: companyName,
    });

    const { tenant } = await ensureTenantForUser(newUser, { companyName });
    let rawApiKey = null;
    if (tenant) {
        tenant.plan = planTier;
        tenant.status = 'active';
        tenant.agentLimit = maxAgents;
        tenant.seatLimit = maxSeats;
        tenant.voiceProfile = {
            voiceTier: voicePreset.tier,
            llmProvider: voicePreset.llmProvider,
            llmModel: voicePreset.llmModel,
            ttsProvider: voicePreset.ttsProvider,
            ttsVoiceId: voicePreset.ttsVoiceId,
        };
        if (!tenant.apiKey) rawApiKey = tenant.generateApiKey();
        await tenant.save();
    }

    await Setting.findOneAndUpdate(
        { user: newUser._id },
        { $setOnInsert: { user: newUser._id, appName: companyName } },
        { upsert: true }
    );

    await Subscription.create({
        userId: newUser._id,
        tenantId: tenant?._id || null,
        gateway,
        gatewaySubscriptionId: gatewaySubId,
        gatewayCustomerId,
        planId,
        planTier,
        status: 'active',
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        invoices: amountCents > 0 ? [{
            invoiceId: `${gateway}_${Date.now()}`,
            amount: amountCents,
            currency,
            paidAt: new Date(),
            hostedUrl,
            method: gateway,
        }] : [],
    });

    console.log(`[SaaS Payment][Hydrogen 4] Provisioned admin ${normalizedEmail} (${planTier}, voiceTier=${voicePreset.tier})`);
    return { user: newUser, tenant, apiKey: rawApiKey, tempPassword, alreadyExisted: false };
}

// GET /api/saas-payments/plans (Public)
exports.getPublicPlans = async (req, res) => {
    try {
        const [plans, stripeCfg, paypalCfg] = await Promise.all([
            PlanConfig.find({}).sort({ price: 1 }).lean(),
            GatewayConfig.findOne({ provider: 'stripe' }),
            GatewayConfig.findOne({ provider: 'paypal' }),
        ]);

        const stripePub = stripeCfg?.publishableKey || process.env.STRIPE_PUBLISHABLE_KEY || '';
        const stripeEnabled = !!(stripeCfg?.getSecretKey() || process.env.STRIPE_SECRET_KEY);
        const paypalClientId = paypalCfg?.getClientId() || process.env.PAYPAL_CLIENT_ID || '';
        const paypalEnabled = !!paypalClientId;

        res.json({
            success: true,
            plans,
            voicePresets: VOICE_STACK_PRESETS,
            gateways: {
                stripe: { enabled: stripeEnabled, publishableKey: stripePub },
                paypal: { enabled: paypalEnabled, clientId: paypalClientId },
            },
        });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
};

// POST /api/saas-payments/create-checkout-session (Public)
exports.createCheckoutSession = async (req, res) => {
    try {
        const { planTier = 'starter', email, name, company, voiceTier } = req.body;
        const stripe = await getStripeClient();
        if (!stripe) {
            return res.status(400).json({
                success: false,
                msg: 'Stripe payment gateway is not configured yet. Ask the Platform Super Admin to configure Stripe or create your account.',
            });
        }

        const [planCfg, stripeCfg] = await Promise.all([
            PlanConfig.findOne({ tier: planTier }).lean(),
            GatewayConfig.findOne({ provider: 'stripe' }),
        ]);
        if (!planCfg) return res.status(400).json({ success: false, msg: 'Invalid plan selected.' });

        // [Hydrogen 4] Original: const clientOrigin = process.env.CLIENT_URL || 'http://localhost:3000';
        const clientOrigin = process.env.CLIENT_URL || process.env.CLIENT_ORIGIN || (process.env.NODE_ENV === 'production' ? 'https://voiceagent.nksny.com' : 'http://localhost:3000');
        const configuredPriceId = stripeCfg?.planIds?.[planTier];

        const lineItem = configuredPriceId
            ? { price: configuredPriceId, quantity: 1 }
            : {
                price_data: {
                    currency: 'usd',
                    product_data: {
                        // [Hydrogen 4] Original: name: `Agent Simulator — ${planCfg.label} Plan`,
                        name: `VoiceAgent — ${planCfg.label} Plan`,
                        description: planCfg.tagline || `${planCfg.maxAgents} AI Agents`,
                    },
                    unit_amount: Math.round(Number(planCfg.price) * 100),
                    recurring: { interval: 'month' },
                },
                quantity: 1,
            };

        const session = await stripe.checkout.sessions.create({
            mode: 'subscription',
            customer_email: email ? String(email).trim().toLowerCase() : undefined,
            line_items: [lineItem],
            metadata: {
                planTier,
                name: name || '',
                company: company || '',
                voiceTier: voiceTier || planCfg.defaultVoiceTier || 'balanced',
            },
            success_url: `${clientOrigin}/#/pricing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${clientOrigin}/#/pricing?checkout=cancelled`,
        });

        res.json({ success: true, url: session.url, sessionId: session.id });
    } catch (err) {
        console.error('[SaaS Payment][Hydrogen 4] Stripe checkout error:', err.message);
        res.status(500).json({ success: false, msg: err.message });
    }
};

// GET /api/saas-payments/verify-session/:sessionId
exports.verifyStripeSession = async (req, res) => {
    try {
        const stripe = await getStripeClient();
        if (!stripe) return res.status(400).json({ success: false, msg: 'Stripe not configured.' });

        const session = await stripe.checkout.sessions.retrieve(req.params.sessionId);
        if (session.payment_status !== 'paid' && session.status !== 'complete') {
            return res.status(400).json({ success: false, msg: 'Checkout payment not completed yet.' });
        }

        const email = session.customer_details?.email || session.customer_email;
        const result = await provisionNewTenant({
            name: session.metadata?.name || session.customer_details?.name || email?.split('@')[0],
            email,
            company: session.metadata?.company,
            planTier: session.metadata?.planTier || 'starter',
            voiceTier: session.metadata?.voiceTier || null,
            gateway: 'stripe',
            gatewaySubId: session.subscription || session.id,
            gatewayCustomerId: session.customer,
            amountCents: session.amount_total || 0,
        });

        res.json({
            success: true,
            email: result.user.email,
            tempPassword: result.tempPassword,
            alreadyExisted: result.alreadyExisted,
        });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
};

// POST /api/saas-payments/webhook/stripe (raw body)
exports.handleStripeWebhook = async (req, res) => {
    const stripe = await getStripeClient();
    const whSecret = await getStripeWebhookSecret();
    const sig = req.headers['stripe-signature'];

    let event;
    try {
        if (stripe && whSecret && sig) {
            event = stripe.webhooks.constructEvent(req.body, sig, whSecret);
        } else {
            event = typeof req.body === 'string' || Buffer.isBuffer(req.body)
                ? JSON.parse(req.body.toString('utf8'))
                : req.body;
        }
    } catch (err) {
        console.error('[Stripe Webhook][Hydrogen 4] Signature failed:', err.message);
        return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    try {
        const obj = event?.data?.object;
        switch (event.type) {
            case 'checkout.session.completed': {
                const email = obj.customer_details?.email || obj.customer_email;
                if (email) {
                    await provisionNewTenant({
                        name: obj.metadata?.name || obj.customer_details?.name,
                        email,
                        company: obj.metadata?.company,
                        planTier: obj.metadata?.planTier || 'starter',
                        voiceTier: obj.metadata?.voiceTier || null,
                        gateway: 'stripe',
                        gatewaySubId: obj.subscription,
                        gatewayCustomerId: obj.customer,
                        amountCents: obj.amount_total || 0,
                    });
                }
                break;
            }
            case 'invoice.payment_succeeded': {
                const sub = await Subscription.findOne({ gatewaySubscriptionId: obj.subscription });
                if (sub) {
                    sub.status = 'active';
                    sub.invoices.push({
                        invoiceId: obj.id,
                        amount: obj.amount_paid || 0,
                        currency: obj.currency || 'usd',
                        paidAt: new Date(),
                        hostedUrl: obj.hosted_invoice_url || null,
                        method: 'stripe',
                    });
                    await sub.save();
                    await User.findByIdAndUpdate(sub.userId, { subscriptionStatus: 'active', isSuspended: false });
                    if (sub.tenantId) await Tenant.findByIdAndUpdate(sub.tenantId, { status: 'active' });
                }
                break;
            }
            case 'invoice.payment_failed': {
                const sub = await Subscription.findOne({ gatewaySubscriptionId: obj.subscription });
                if (sub) {
                    sub.status = 'past_due';
                    await sub.save();
                    await User.findByIdAndUpdate(sub.userId, { subscriptionStatus: 'past_due' });
                }
                break;
            }
            case 'customer.subscription.deleted': {
                const sub = await Subscription.findOne({ gatewaySubscriptionId: obj.id });
                if (sub) {
                    sub.status = 'canceled';
                    sub.canceledAt = new Date();
                    await sub.save();
                    await User.findByIdAndUpdate(sub.userId, { subscriptionStatus: 'canceled', isSuspended: true });
                    if (sub.tenantId) await Tenant.findByIdAndUpdate(sub.tenantId, { status: 'suspended' });
                }
                break;
            }
            default:
                break;
        }
        res.json({ received: true });
    } catch (err) {
        console.error('[Stripe Webhook][Hydrogen 4] Processing error:', err.message);
        res.status(500).json({ error: err.message });
    }
};

// POST /api/saas-payments/confirm-paypal-subscription
exports.confirmPayPalSubscription = async (req, res) => {
    try {
        const { subscriptionId, email, name, company, planTier = 'starter', voiceTier } = req.body;
        if (!subscriptionId || !email) {
            return res.status(400).json({ success: false, msg: 'subscriptionId and email are required.' });
        }

        const { token, baseUrl } = await getPayPalToken();
        if (!token) {
            return res.status(400).json({ success: false, msg: 'PayPal gateway not configured.' });
        }

        const { data } = await axios.get(`${baseUrl}/v1/billing/subscriptions/${subscriptionId}`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        if (!['ACTIVE', 'APPROVED'].includes(data.status)) {
            return res.status(400).json({ success: false, msg: `PayPal subscription status is ${data.status}.` });
        }

        const planCfg = await PlanConfig.findOne({ tier: planTier }).lean();
        const result = await provisionNewTenant({
            name: name || data.subscriber?.name?.given_name,
            email,
            company,
            planTier,
            voiceTier,
            gateway: 'paypal',
            gatewaySubId: subscriptionId,
            gatewayCustomerId: data.subscriber?.payer_id || null,
            planId: data.plan_id,
            amountCents: planCfg ? Math.round(planCfg.price * 100) : 0,
        });

        res.json({
            success: true,
            email: result.user.email,
            tempPassword: result.tempPassword,
            alreadyExisted: result.alreadyExisted,
        });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
};

module.exports.provisionNewTenant = provisionNewTenant;
