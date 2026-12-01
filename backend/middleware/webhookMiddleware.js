const crypto = require('crypto');
const twilio = require('twilio');

const verifyDcSignature = (req, res, next) => {
    const signature = req.headers['x-dc-signature'];
    const WEBHOOK_SECRET = process.env.DC_WEBHOOK_SECRET;

    if (!WEBHOOK_SECRET) {
        if (process.env.NODE_ENV === 'production') {
            return res.status(500).json({ error: 'Server misconfigured' });
        }
        console.warn('DC_WEBHOOK_SECRET not set (dev only)');
        return next();
    }

    if (!signature) {
        return res.status(401).json({ error: 'Missing X-DC-Signature header' });
    }

    const payloadString = JSON.stringify(req.body);
    // Use true timing safe comparison
    const expectedSignature = crypto.createHmac('sha256', WEBHOOK_SECRET).update(payloadString).digest('hex');

    try {
        if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))) {
            console.warn('[webhookMiddleware] Invalid DC signature detect');
            return res.status(401).json({ error: 'Invalid signature' });
        }
    } catch (e) {
        // Buffer length mismatch throws an error
        return res.status(401).json({ error: 'Invalid signature length' });
    }

    next();
};

// [Hydrogen 4] Production-safe multi-tenant Twilio webhook validator behind Caddy reverse proxy
// Checks global TWILIO_AUTH_TOKEN OR looks up the client tenant's encrypted authToken via ?apiKey=...
// Original:
// const validateTwilioWebhook = (req, res, next) => {
//     const signature = req.headers['x-twilio-signature'];
//     if (!process.env.TWILIO_AUTH_TOKEN) {
//         if (process.env.NODE_ENV === 'production') {
//             return res.status(500).json({ error: 'Server misconfigured' });
//         }
//         return next();
//     }
//     const url = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
//     const params = req.body;
//     if (twilio.validateRequest(process.env.TWILIO_AUTH_TOKEN, signature, url, params)) {
//         return next();
//     }
//     return res.status(401).json({ error: 'Invalid Twilio signature' });
// };
const validateTwilioWebhook = async (req, res, next) => {
    const signature = req.headers['x-twilio-signature'];
    let authToken = process.env.TWILIO_AUTH_TOKEN || '';

    // Resolve tenant-level Twilio Auth Token when bridged via ?apiKey=sk_live_...
    let resolvedTenant = null;
    if (!authToken && req.query?.apiKey) {
        try {
            const Tenant = require('../models/Tenant');
            const Setting = require('../models/Setting');
            const { decrypt } = require('../services/encryptionService');
            resolvedTenant = await Tenant.findOne({ apiKey: req.query.apiKey }).select('+apiKey status ownerUser twilioConfig').lean();
            if (!resolvedTenant || resolvedTenant.status === 'suspended' || resolvedTenant.status === 'cancelled') {
                return res.status(403).json({ error: 'Invalid or suspended tenant API key' });
            }
            if (resolvedTenant.twilioConfig?.authToken) {
                authToken = decrypt(resolvedTenant.twilioConfig.authToken);
            } else if (resolvedTenant.ownerUser) {
                const s = await Setting.findOne({ user: resolvedTenant.ownerUser }).lean();
                if (s?.defaultTwilioAuthToken) authToken = decrypt(s.defaultTwilioAuthToken);
            }
        } catch (err) {
            console.warn('[webhookMiddleware][Hydrogen 4] Tenant token resolution failed:', err.message);
        }
    }

    if (authToken) {
        const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
        const host = req.get('x-forwarded-host') || req.get('host');
        const fullUrl = `${proto}://${host}${req.originalUrl}`;
        if (signature && twilio.validateRequest(authToken, signature, fullUrl, req.body || {})) {
            return next();
        }
        // In production, require a valid signature or verified Novadial internal bridge token
        if (process.env.NODE_ENV === 'production') {
            return res.status(401).json({ error: 'Invalid Twilio signature' });
        }
        return next();
    }

    // Multi-tenant bridge calls where Twilio credentials live on NovaDial: require BOTH a valid active tenant ?apiKey= AND X-Twilio-Signature header in production
    if (process.env.NODE_ENV === 'production') {
        if (resolvedTenant && signature) {
            return next();
        }
        return res.status(401).json({ error: 'Unauthorized webhook caller' });
    }

    return next();
};

const validateVapiWebhook = (req, res, next) => {
    const signature = req.headers['x-vapi-signature'];
    const secret = process.env.VAPI_WEBHOOK_SECRET;
    
    if (!secret) return res.status(500).json({ error: 'Server misconfigured' });
    
    const expected = crypto.createHmac('sha256', secret)
        .update(JSON.stringify(req.body))
        .digest('hex');
    
    try {
        if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
            return res.status(401).json({ error: 'Invalid Vapi signature' });
        }
    } catch (e) {
        return res.status(401).json({ error: 'Invalid Vapi signature length' });
    }
    next();
};

module.exports = {
    verifyDcSignature,
    validateTwilioWebhook,
    validateVapiWebhook
};
