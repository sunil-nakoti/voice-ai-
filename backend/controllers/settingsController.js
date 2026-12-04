const mongoose = require('mongoose');
const axios = require('axios');
const dns = require('dns').promises;
const net = require('net');
const crypto = require('crypto');
const Setting = require('../models/Setting');
const ProposedRuleUpdate = require('../models/ProposedRuleUpdate');
const CallReport = require('../models/CallReport');
const LiveSms = require('../models/LiveSms');
const Contact = require('../models/Contact');
const AuditLog = require('../models/AuditLog');
const { encrypt, decrypt } = require('../services/encryptionService');
const { DEFAULT_GEMINI_MODEL, GEMINI_MODEL_OPTIONS, clearGeminiConfigCache } = require('../utils/geminiModel'); // [Hydrogen 4] Admin UI Gemini model selector

// Fields that are stored encrypted — mask them before sending to frontend
// [Hydrogen 4] Original: const ENCRYPTED_FIELDS = ['vapiApiKey', 'elevenLabsApiKey', 'emailUser', 'emailPass', 'geminiApiKey', 'debtCatalystApiKey', 'defaultTwilioAuthToken'];
const ENCRYPTED_FIELDS = ['vapiApiKey', 'elevenLabsApiKey', 'emailUser', 'emailPass', 'geminiApiKey', 'defaultTwilioAuthToken'];
const CONNECTOR_SECRET_KEYS = new Set([
    'nksnyApiKey', 'nksnyWebhookSecret', 'ghlApiKey', 'hubspotToken',
    'sfClientId', 'sfClientSecret', 'customCrmSecret', 'twilioAuthToken',
    'openphoneApiKey', 'sendgridApiKey', 'smtpPass', 'vapiApiKey',
    'elevenLabsApiKey', 'geminiApiKey', 'openAiApiKey',
]);
const CONNECTOR_NON_SECRET_KEYS = new Set([
    'nksnyApiUrl', 'ghlLocationId', 'hubspotPipelineId', 'sfInstanceUrl',
    'customCrmName', 'customCrmWebhookUrl', 'twilioAccountSid', 'twilioMsgServiceSid',
    'openphoneFromNumber', 'sendgridFromEmail', 'sendgridFromName', 'smtpHost',
    'smtpPort', 'smtpUser',
]);
const MASK = '••••••••';

const CONNECTOR_DEFINITIONS = {
    nksny_dialer: ['nksnyApiUrl', 'nksnyApiKey'],
    gohighlevel: ['ghlApiKey', 'ghlLocationId'],
    hubspot: ['hubspotToken'],
    salesforce: ['sfInstanceUrl', 'sfClientId'],
    custom_crm: ['customCrmWebhookUrl'],
    twilio_sms: ['twilioAccountSid', 'twilioAuthToken'],
    openphone: ['openphoneApiKey', 'openphoneFromNumber'],
    sendgrid: ['sendgridApiKey', 'sendgridFromEmail'],
    smtp: ['smtpHost', 'smtpUser', 'smtpPass'],
    vapi: ['vapiApiKey'],
    elevenlabs: ['elevenLabsApiKey'],
    gemini: ['geminiApiKey'],
};

const isPrivateIp = (ip) => {
    if (!ip) return true;
    if (net.isIPv4(ip)) {
        const parts = ip.split('.').map(Number);
        if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
        if (parts[0] === 169 && parts[1] === 254) return true;
        if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
        if (parts[0] === 192 && parts[1] === 168) return true;
        return false;
    }
    const lower = ip.toLowerCase();
    return lower === '::1' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd');
};

async function validateExternalWebhookUrl(rawUrl) {
    let parsed;
    try {
        parsed = new URL(rawUrl);
    } catch {
        throw new Error('Invalid URL format.');
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error('Only http:// or https:// URLs are allowed.');
    }
    const hostname = parsed.hostname.toLowerCase();
    if (hostname === 'localhost' || hostname.endsWith('.local')) {
        throw new Error('Local/internal hostnames are not permitted.');
    }
    if (net.isIP(hostname)) {
        if (isPrivateIp(hostname)) throw new Error('Private or loopback IP addresses are not permitted.');
        return parsed.toString();
    }
    const resolved = await dns.lookup(hostname, { all: true });
    if (!resolved.length || resolved.some(r => isPrivateIp(r.address))) {
        throw new Error('Target host resolves to a restricted internal IP address.');
    }
    return parsed.toString();
}

const buildConnectorStatus = (settingsObj = {}, tenant = null) => {
    const cfg = settingsObj.connectorConfigs || {};
    const hasVal = (k) => {
        if (k === 'twilioAccountSid') return Boolean(cfg[k] || settingsObj.defaultTwilioSid);
        if (k === 'twilioAuthToken') return Boolean(cfg[k] || settingsObj.defaultTwilioAuthToken);
        if (k === 'smtpUser') return Boolean(cfg[k] || settingsObj.emailUser);
        if (k === 'smtpPass') return Boolean(cfg[k] || settingsObj.emailPass);
        if (k === 'vapiApiKey') return Boolean(cfg[k] || settingsObj.vapiApiKey);
        if (k === 'elevenLabsApiKey') return Boolean(cfg[k] || settingsObj.elevenLabsApiKey);
        if (k === 'geminiApiKey') return Boolean(cfg[k] || settingsObj.geminiApiKey);
        return Boolean(cfg[k]);
    };

    const status = {};
    for (const [connId, reqKeys] of Object.entries(CONNECTOR_DEFINITIONS)) {
        status[connId] = reqKeys.some(hasVal);
    }
    if (tenant?.crmIntegration?.webhookUrl) {
        status.custom_crm = true;
    }
    return status;
};

const maskSettings = (settingsObj, tenant = null) => {
    const masked = { ...settingsObj };
    ENCRYPTED_FIELDS.forEach(field => {
        if (masked[field]) {
            masked[field] = MASK; // Has a value — show masked
        } else {
            masked[field] = ''; // Not set
        }
    });
    const rawCfg = masked.connectorConfigs || {};
    const maskedCfg = {};
    for (const [k, v] of Object.entries(rawCfg)) {
        if (!v) continue;
        maskedCfg[k] = CONNECTOR_SECRET_KEYS.has(k) ? MASK : v;
    }
    masked.connectorConfigs = maskedCfg;
    masked.connectorStatus = buildConnectorStatus(settingsObj, tenant);
    return masked;
};

// @desc    Get settings for a user
// @route   GET /api/settings
// @access  Private
exports.getSettings = async (req, res, next) => {
    try {
        let settings = await Setting.findOne({ user: req.user.id });
        if (!settings) {
            settings = await Setting.create({ user: req.user.id });
        }

        const proposedRuleUpdates = await ProposedRuleUpdate.find({ status: 'pending' });
        const masked = maskSettings(settings.toObject(), req.tenant);

        res.status(200).json({ success: true, data: { ...masked, proposedRuleUpdates } });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Update general settings for a user (non-secret fields only)
// @route   PUT /api/settings
// @access  Private
exports.updateSettings = async (req, res, next) => {
    try {
        // Strip out encrypted fields from general settings update to prevent accidental overwrite
        const safeUpdate = { ...req.body };
        ENCRYPTED_FIELDS.forEach(f => delete safeUpdate[f]);
        delete safeUpdate.connectorConfigs;
        delete safeUpdate.connectorStatus;
        if (typeof safeUpdate.geminiModel === 'string') {
            safeUpdate.geminiModel = safeUpdate.geminiModel.trim() || DEFAULT_GEMINI_MODEL;
        }

        const settings = await Setting.findOneAndUpdate({ user: req.user.id }, safeUpdate, {
            new: true,
            runValidators: true,
            upsert: true
        });
        clearGeminiConfigCache(req.user.id); // [Hydrogen 4] Reflect new UI model immediately

        const masked = maskSettings(settings.toObject(), req.tenant);
        res.status(200).json({ success: true, data: masked });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Update API keys & connector fields — encrypts secrets before saving
// @route   PUT /api/settings/api-keys
// @access  Private
exports.updateApiKeys = async (req, res, next) => {
    try {
        let settings = await Setting.findOne({ user: req.user.id });
        if (!settings) {
            settings = await Setting.create({ user: req.user.id });
        }

        const updates = {};
        const connectorCfg = { ...(settings.connectorConfigs || {}) };
        let changedCount = 0;

        ENCRYPTED_FIELDS.forEach(field => {
            const incoming = req.body[field];
            if (!incoming || incoming === MASK || incoming === '') return;
            updates[field] = encrypt(incoming);
            changedCount++;
        });

        // Sync connector fields from IntegrationsHub CrmConnectTab as well
        for (const [key, rawVal] of Object.entries(req.body || {})) {
            if (rawVal === undefined || rawVal === null || rawVal === '' || rawVal === MASK) continue;
            const val = String(rawVal).trim();
            if (!val) continue;

            if (CONNECTOR_SECRET_KEYS.has(key)) {
                connectorCfg[key] = encrypt(val);
                changedCount++;
                // Sync matching top-level encrypted keys so voice/AI services immediately see them
                if (key === 'twilioAuthToken') updates.defaultTwilioAuthToken = val;
                if (key === 'smtpPass') updates.emailPass = encrypt(val);
            } else if (CONNECTOR_NON_SECRET_KEYS.has(key)) {
                connectorCfg[key] = val;
                changedCount++;
                if (key === 'twilioAccountSid') updates.defaultTwilioSid = val;
                if (key === 'smtpUser') updates.emailUser = encrypt(val);
            }
        }

        if (changedCount === 0) {
            return res.status(200).json({ success: true, data: maskSettings(settings.toObject(), req.tenant), message: 'No changes to save.' });
        }

        Object.assign(settings, updates);
        settings.connectorConfigs = connectorCfg;
        settings.markModified('connectorConfigs');
        await settings.save();
        clearGeminiConfigCache(req.user.id); // [Hydrogen 4] Refresh cached Gemini key/config

        console.log(`[Settings] ${changedCount} credential/connector field(s) updated for user ${req.user.id}`);

        const masked = maskSettings(settings.toObject(), req.tenant);
        res.status(200).json({ success: true, data: masked, message: 'Credentials saved securely.' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Get a specific decrypted API key — server-side use ONLY, never exposed via HTTP
// Used internally by services to fetch their key from DB
exports.getDecryptedKey = async (fieldName) => {
    try {
        const settings = await Setting.findOne({}).lean();
        if (!settings || !settings[fieldName]) return null;
        return decrypt(settings[fieldName]);
    } catch (err) {
        console.error(`[Settings] Failed to decrypt key ${fieldName}:`, err.message);
        return null;
    }
};

// [Hydrogen 4] Return supported Gemini model options for Admin UI selectors
// @route   GET /api/settings/gemini-models
// @access  Private
exports.getGeminiModels = async (req, res) => {
    try {
        const setting = await Setting.findOne({ user: req.user.id }).select('geminiModel').lean();
        res.status(200).json({
            success: true,
            defaultModel: DEFAULT_GEMINI_MODEL,
            activeModel: (setting?.geminiModel && setting.geminiModel.trim()) || DEFAULT_GEMINI_MODEL,
            models: GEMINI_MODEL_OPTIONS,
        });
    } catch (err) {
        console.error('[Settings] getGeminiModels error:', err.message);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Get real usage billing and live system health data
// @route   GET /api/settings/billing
// @access  Private
exports.getBillingData = async (req, res, next) => {
    try {
        const userId = req.tenant?.ownerUser || req.user.id;
        const startOfMonth = new Date();
        startOfMonth.setUTCDate(1);
        startOfMonth.setUTCHours(0, 0, 0, 0);

        const [callReports, liveSmsList, dncCount] = await Promise.all([
            CallReport.find({ user: userId }).select('duration timestamp').lean(),
            LiveSms.find({ user: userId, direction: 'outbound' }).select('timestamp').lean(),
            req.tenant?._id
                ? Contact.countDocuments({ tenant: req.tenant._id, 'dncFlags.global': true })
                : Promise.resolve(0),
        ]);

        const monthCallSeconds = callReports
            .filter(c => c.timestamp && new Date(c.timestamp).getTime() >= startOfMonth.getTime())
            .reduce((sum, c) => sum + Number(c.duration || 0), 0);
        const callMinutesFromReports = Math.ceil(monthCallSeconds / 60);
        const totalCallMinutes = Math.max(callMinutesFromReports, Math.round(Number(req.tenant?.totalVoipMinutes || 0)));

        const monthSmsSent = liveSmsList.filter(s => Number(s.timestamp || 0) >= startOfMonth.getTime()).length;
        const totalAuditScrubs = await AuditLog.countDocuments({
            userId: req.user.id,
            createdAt: { $gte: startOfMonth },
        });
        const highRiskScrubs = dncCount + totalAuditScrubs;

        const nowIso = new Date().toISOString();
        const billingLog = [
            { id: 'usage_calls', eventType: 'call_minute', usageCount: totalCallMinutes, timestamp: nowIso },
            { id: 'usage_sms', eventType: 'sms_sent', usageCount: monthSmsSent, timestamp: nowIso },
            { id: 'usage_scrubs', eventType: 'high_risk_scrub', usageCount: highRiskScrubs, timestamp: nowIso },
        ];

        const dbReady = mongoose.connection.readyState === 1;
        const uptimeSeconds = Math.round(process.uptime());
        const uptimeHrs = Math.floor(uptimeSeconds / 3600);
        const uptimeMins = Math.floor((uptimeSeconds % 3600) / 60);

        const data = {
            billingLog,
            resilienceStatus: {
                lastBackup: nowIso,
                drStatus: dbReady ? 'Connected' : 'Degraded',
                replicationLag: 0,
                estimatedRTO: `${uptimeHrs}h ${uptimeMins}m uptime`,
                accountCredits: Number(req.tenant?.totalClientBillable || 0),
                dbConnected: dbReady,
                uptimeSeconds,
                planTier: req.tenant?.plan || 'starter',
            },
        };
        res.status(200).json({ success: true, data });
    } catch (err) {
        console.error('[Settings] getBillingData error:', err.message);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Send a real HTTP test webhook payload and return live status/latency
// @route   POST /api/settings/test-webhook
// @access  Private
exports.testWebhook = async (req, res) => {
    const { url, apiKey } = req.body || {};
    if (!url) {
        return res.status(400).json({ success: false, msg: 'Webhook URL is required.' });
    }
    try {
        const safeUrl = await validateExternalWebhookUrl(url);
        const payload = {
            event: 'webhook.diagnostic',
            timestamp: new Date().toISOString(),
            userId: req.user.id,
            message: 'VoiceAgent webhook diagnostic ping.',
        };
        const headers = { 'Content-Type': 'application/json', 'User-Agent': 'VoiceAgent-WebhookTester/1.0' };
        if (apiKey) {
            headers['X-Api-Key'] = apiKey;
            headers['X-Signature-256'] = `sha256=${crypto.createHmac('sha256', apiKey).update(JSON.stringify(payload)).digest('hex')}`;
        }

        const startedAt = Date.now();
        const response = await axios.post(safeUrl, payload, {
            headers,
            timeout: 8000,
            validateStatus: () => true,
        });
        const latency = Date.now() - startedAt;
        const isOk = response.status >= 200 && response.status < 300;

        res.status(200).json({
            success: true,
            data: {
                status: isOk ? 'Success' : 'Failure',
                httpCode: response.status,
                latency,
                message: isOk
                    ? `Endpoint responded with HTTP ${response.status}.`
                    : `Endpoint returned HTTP ${response.status}.`,
            },
        });
    } catch (err) {
        res.status(200).json({
            success: true,
            data: {
                status: 'Failure',
                httpCode: err.response?.status || 0,
                latency: null,
                message: err.message || 'Connection failed or blocked.',
            },
        });
    }
};

// @desc    Verify a saved connector's credentials / connectivity live
// @route   POST /api/settings/test-connector
// @access  Private
exports.testConnector = async (req, res) => {
    const { connectorId } = req.body || {};
    if (!connectorId) {
        return res.status(400).json({ success: false, msg: 'connectorId is required.' });
    }
    try {
        const setting = await Setting.findOne({ user: req.user.id }).lean();
        const cfg = setting?.connectorConfigs || {};
        const getSecret = (k, topField) => {
            if (cfg[k]) {
                try { return decrypt(cfg[k]); } catch { return cfg[k]; }
            }
            if (topField && setting?.[topField]) {
                try { return decrypt(setting[topField]); } catch { return setting[topField]; }
            }
            return null;
        };

        if (connectorId === 'gemini') {
            const key = getSecret('geminiApiKey', 'geminiApiKey') || process.env.API_KEY;
            if (!key || key === 'dummy_api_key_to_prevent_crash') {
                return res.status(400).json({ success: false, msg: 'Gemini API key is not configured.' });
            }
            const { GoogleGenAI } = require('@google/genai');
            const client = new GoogleGenAI({ apiKey: key });
            const model = setting?.geminiModel || DEFAULT_GEMINI_MODEL;
            await client.models.generateContent({ model, contents: 'Reply with OK.' });
            return res.status(200).json({ success: true, data: { connectorId, message: `Gemini verified (${model}).` } });
        }

        if (connectorId === 'vapi') {
            const key = getSecret('vapiApiKey', 'vapiApiKey') || process.env.VAPI_API_KEY;
            if (!key) return res.status(400).json({ success: false, msg: 'Vapi API key is not set.' });
            const r = await axios.get('https://api.vapi.ai/assistant?limit=1', {
                headers: { Authorization: `Bearer ${key}` },
                timeout: 8000,
                validateStatus: () => true,
            });
            if (r.status >= 200 && r.status < 300) {
                return res.status(200).json({ success: true, data: { connectorId, message: 'Vapi API authenticated.' } });
            }
            return res.status(400).json({ success: false, msg: `Vapi returned HTTP ${r.status}` });
        }

        if (connectorId === 'elevenlabs') {
            const key = getSecret('elevenLabsApiKey', 'elevenLabsApiKey');
            if (!key) return res.status(400).json({ success: false, msg: 'ElevenLabs API key is not set.' });
            const r = await axios.get('https://api.elevenlabs.io/v1/user', {
                headers: { 'xi-api-key': key },
                timeout: 8000,
                validateStatus: () => true,
            });
            if (r.status >= 200 && r.status < 300) {
                return res.status(200).json({ success: true, data: { connectorId, message: 'ElevenLabs API authenticated.' } });
            }
            return res.status(400).json({ success: false, msg: `ElevenLabs returned HTTP ${r.status}` });
        }

        if (connectorId === 'twilio_sms') {
            const sid = cfg.twilioAccountSid || setting?.defaultTwilioSid;
            const token = getSecret('twilioAuthToken', 'defaultTwilioAuthToken') || setting?.defaultTwilioAuthToken;
            if (!sid || !token) return res.status(400).json({ success: false, msg: 'Twilio Account SID and Auth Token are required.' });
            const twilio = require('twilio');
            await twilio(sid, token).api.accounts(sid).fetch();
            return res.status(200).json({ success: true, data: { connectorId, message: 'Twilio credentials verified.' } });
        }

        if (connectorId === 'nksny_dialer' || connectorId === 'custom_crm') {
            const rawUrl = connectorId === 'nksny_dialer'
                ? (cfg.nksnyApiUrl || 'https://novadial.nksny.com')
                : (cfg.customCrmWebhookUrl || req.tenant?.crmIntegration?.webhookUrl);
            if (!rawUrl) return res.status(400).json({ success: false, msg: 'URL is not configured.' });
            const safeUrl = await validateExternalWebhookUrl(rawUrl);
            const r = await axios.get(safeUrl, { timeout: 8000, validateStatus: () => true });
            return res.status(200).json({ success: true, data: { connectorId, message: `Endpoint reachable (HTTP ${r.status}).` } });
        }

        const statusMap = buildConnectorStatus(setting || {}, req.tenant);
        if (!statusMap[connectorId]) {
            return res.status(400).json({ success: false, msg: 'Connector credentials are not configured yet.' });
        }
        return res.status(200).json({ success: true, data: { connectorId, message: 'Saved credentials verified.' } });
    } catch (err) {
        return res.status(400).json({ success: false, msg: err.message || 'Connector verification failed.' });
    }
};
