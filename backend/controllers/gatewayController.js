// [Hydrogen 4] Platform Super Admin Gateway Controller (Stripe & PayPal keys encrypted in DB)
'use strict';

const GatewayConfig = require('../models/GatewayConfig');
const User          = require('../models/User');
const Subscription  = require('../models/Subscription');

// Priority: DB stored encrypted key > .env fallback
async function getStripeClient() {
    const cfg = await GatewayConfig.findOne({ provider: 'stripe' });
    const key = cfg?.getSecretKey() || process.env.STRIPE_SECRET_KEY;
    if (!key || key.includes('REPLACE_ME')) return null;
    return require('stripe')(key);
}

async function getStripeWebhookSecret() {
    const cfg = await GatewayConfig.findOne({ provider: 'stripe' });
    return cfg?.getWebhookSecret() || process.env.STRIPE_WEBHOOK_SECRET || '';
}

async function getPayPalToken() {
    const cfg = await GatewayConfig.findOne({ provider: 'paypal' });
    const clientId  = cfg?.getClientId()     || process.env.PAYPAL_CLIENT_ID;
    const clientSec = cfg?.getClientSecret() || process.env.PAYPAL_CLIENT_SECRET;
    const baseUrl   = cfg?.baseUrl           || process.env.PAYPAL_BASE_URL || 'https://api-m.sandbox.paypal.com';
    if (!clientId || !clientSec || clientId.includes('REPLACE_ME')) {
        return { token: null, baseUrl };
    }

    const axios = require('axios');
    const { data } = await axios.post(
        `${baseUrl}/v1/oauth2/token`,
        'grant_type=client_credentials',
        {
            auth: { username: clientId, password: clientSec },
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        }
    );
    return { token: data.access_token, baseUrl };
}

exports.getGatewayConfigs = async (req, res) => {
    try {
        const [stripe, paypal] = await Promise.all([
            GatewayConfig.findOne({ provider: 'stripe' }),
            GatewayConfig.findOne({ provider: 'paypal' }),
        ]);
        res.json({
            success: true,
            stripe: stripe ? stripe.toPublic() : null,
            paypal: paypal ? paypal.toPublic() : null,
        });
    } catch (err) {
        console.error('[Gateway][Hydrogen 4] getConfigs error:', err.message);
        res.status(500).json({ success: false, msg: 'Failed to load gateway configs.' });
    }
};

exports.saveGatewayConfig = async (req, res) => {
    try {
        const { provider } = req.params;
        if (!['stripe', 'paypal'].includes(provider)) {
            return res.status(400).json({ success: false, msg: 'Invalid provider.' });
        }

        const {
            secretKey, webhookSecret, publishableKey,
            clientId, clientSecret, sandboxMode, baseUrl, planIds,
        } = req.body;

        let cfg = await GatewayConfig.findOne({ provider });
        if (!cfg) cfg = new GatewayConfig({ provider });

        if (secretKey     && !String(secretKey).includes('•'))     cfg.setSecretKey(secretKey.trim());
        if (webhookSecret && !String(webhookSecret).includes('•')) cfg.setWebhookSecret(webhookSecret.trim());
        if (clientId      && !String(clientId).includes('•'))      cfg.setClientId(clientId.trim());
        if (clientSecret  && !String(clientSecret).includes('•'))  cfg.setClientSecret(clientSecret.trim());
        if (publishableKey !== undefined) cfg.publishableKey = publishableKey;
        if (sandboxMode    !== undefined) cfg.sandboxMode    = !!sandboxMode;
        if (baseUrl        !== undefined) cfg.baseUrl        = baseUrl;
        if (planIds        !== undefined) cfg.planIds        = planIds;

        await cfg.save();
        res.json({ success: true, message: `${provider} config saved.`, config: cfg.toPublic() });
    } catch (err) {
        console.error('[Gateway][Hydrogen 4] saveConfig error:', err.message);
        res.status(500).json({ success: false, msg: 'Failed to save gateway config.' });
    }
};

exports.testGatewayConnection = async (req, res) => {
    const { provider } = req.params;
    try {
        let ok = false;
        let errorMsg = null;

        if (provider === 'stripe') {
            const stripe = await getStripeClient();
            if (!stripe) throw new Error('Stripe secret key is not configured.');
            const account = await stripe.account.retrieve();
            ok = !!account.id;
        } else if (provider === 'paypal') {
            const { token } = await getPayPalToken();
            if (!token) throw new Error('PayPal credentials are not configured.');
            ok = true;
        } else {
            return res.status(400).json({ success: false, msg: 'Invalid provider.' });
        }

        await GatewayConfig.findOneAndUpdate(
            { provider },
            { lastTestedAt: new Date(), lastTestOk: ok, lastTestError: errorMsg },
            { upsert: true }
        );

        res.json({ success: true, ok, message: `${provider} connection verified.` });
    } catch (err) {
        await GatewayConfig.findOneAndUpdate(
            { provider },
            { lastTestedAt: new Date(), lastTestOk: false, lastTestError: err.message },
            { upsert: true }
        ).catch(() => {});
        res.status(400).json({ success: false, ok: false, message: err.message });
    }
};

exports.getTransactions = async (req, res) => {
    try {
        const subs = await Subscription.find({ invoices: { $exists: true, $ne: [] } })
            .populate('userId', 'name email company')
            .lean();

        const transactions = [];
        for (const s of subs) {
            for (const inv of s.invoices || []) {
                transactions.push({
                    invoiceId: inv.invoiceId,
                    userId: s.userId?._id,
                    customerName: s.userId?.name || 'Client',
                    customerEmail: s.userId?.email || '',
                    company: s.userId?.company || '',
                    planTier: s.planTier,
                    gateway: inv.method || s.gateway,
                    amount: inv.amount,
                    currency: inv.currency || 'usd',
                    paidAt: inv.paidAt,
                    note: inv.note || s.paymentNote || '',
                    hostedUrl: inv.hostedUrl,
                });
            }
        }
        transactions.sort((a, b) => new Date(b.paidAt) - new Date(a.paidAt));
        res.json({ success: true, transactions });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
};

exports.getTenantBilling = async (req, res) => {
    try {
        const { id } = req.params;
        const [user, sub] = await Promise.all([
            User.findOne({ _id: id, role: 'admin' }).select('-password'),
            Subscription.findOne({ userId: id }),
        ]);
        if (!user) return res.status(404).json({ success: false, msg: 'Client admin not found.' });
        res.json({ success: true, user, subscription: sub });
    } catch (err) {
        res.status(500).json({ success: false, msg: err.message });
    }
};

module.exports.getStripeClient = getStripeClient;
module.exports.getStripeWebhookSecret = getStripeWebhookSecret;
module.exports.getPayPalToken = getPayPalToken;
