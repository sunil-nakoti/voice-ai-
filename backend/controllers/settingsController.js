const Setting = require('../models/Setting');
const ProposedRuleUpdate = require('../models/ProposedRuleUpdate');
const { encrypt, decrypt } = require('../services/encryptionService');
const { DEFAULT_GEMINI_MODEL, GEMINI_MODEL_OPTIONS, clearGeminiConfigCache } = require('../utils/geminiModel'); // [Hydrogen 4] Admin UI Gemini model selector

// Fields that are stored encrypted — mask them before sending to frontend
// [Hydrogen 4] Original: const ENCRYPTED_FIELDS = ['vapiApiKey', 'elevenLabsApiKey', 'emailUser', 'emailPass', 'geminiApiKey', 'debtCatalystApiKey', 'defaultTwilioAuthToken'];
const ENCRYPTED_FIELDS = ['vapiApiKey', 'elevenLabsApiKey', 'emailUser', 'emailPass', 'geminiApiKey', 'defaultTwilioAuthToken'];
const MASK = '••••••••';

const maskSettings = (settingsObj) => {
    const masked = { ...settingsObj };
    ENCRYPTED_FIELDS.forEach(field => {
        if (masked[field]) {
            masked[field] = MASK; // Has a value — show masked
        } else {
            masked[field] = ''; // Not set
        }
    });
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
        const masked = maskSettings(settings.toObject());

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
        if (typeof safeUpdate.geminiModel === 'string') {
            safeUpdate.geminiModel = safeUpdate.geminiModel.trim() || DEFAULT_GEMINI_MODEL;
        }

        const settings = await Setting.findOneAndUpdate({ user: req.user.id }, safeUpdate, {
            new: true,
            runValidators: true,
            upsert: true
        });
        clearGeminiConfigCache(req.user.id); // [Hydrogen 4] Reflect new UI model immediately

        const masked = maskSettings(settings.toObject());
        res.status(200).json({ success: true, data: masked });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Update API keys — encrypts before saving, ignores unchanged masked values
// @route   PUT /api/settings/api-keys
// @access  Private
exports.updateApiKeys = async (req, res, next) => {
    try {
        let settings = await Setting.findOne({ user: req.user.id });
        if (!settings) {
            settings = await Setting.create({ user: req.user.id });
        }

        const updates = {};

        ENCRYPTED_FIELDS.forEach(field => {
            const incoming = req.body[field];
            // Skip if field not provided, empty, or still showing the mask (user didn't change it)
            if (!incoming || incoming === MASK || incoming === '') return;
            updates[field] = encrypt(incoming);
        });

        if (Object.keys(updates).length === 0) {
            return res.status(200).json({ success: true, data: maskSettings(settings.toObject()), message: 'No changes to save.' });
        }

        Object.assign(settings, updates);
        await settings.save();
        clearGeminiConfigCache(req.user.id); // [Hydrogen 4] Refresh cached Gemini key/config

        console.log(`[Settings] ${Object.keys(updates).length} API key(s) updated for user ${req.user.id}`);

        const masked = maskSettings(settings.toObject());
        res.status(200).json({ success: true, data: masked, message: 'API keys saved securely.' });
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

// @desc    Get billing and resilience data
// @route   GET /api/settings/billing
// @access  Private
exports.getBillingData = async (req, res, next) => {
    try {
        const data = {
            billingLog: [],
            resilienceStatus: {
                lastBackup: new Date().toISOString(),
                drStatus: 'N/A',
                replicationLag: 0,
                estimatedRTO: 'N/A',
                accountCredits: 0
            },
        };
        res.status(200).json({ success: true, data: data });
    } catch (err) {
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};
