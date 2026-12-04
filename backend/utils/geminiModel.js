// [Hydrogen 4] Centralized Gemini model catalog, deprecation resolver, & Setting-aware client helper
const mongoose = require('mongoose');
const { GoogleGenAI } = require('@google/genai');

const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

const GEMINI_MODEL_OPTIONS = [
    {
        id: 'gemini-3.5-flash-lite',
        label: 'Gemini 3.5 Flash-Lite',
        note: 'Recommended · Fastest & Lowest Cost',
    },
    {
        id: 'gemini-3.5-flash',
        label: 'Gemini 3.5 Flash',
        note: 'Balanced Speed & Reasoning',
    },
    {
        id: 'gemini-3.5-pro',
        label: 'Gemini 3.5 Pro',
        note: 'Most Capable · Complex Tasks',
    },
    {
        id: 'gemini-2.5-pro',
        label: 'Gemini 2.5 Pro',
        note: 'Legacy Pro (Key-Dependent)',
    },
    {
        id: 'gemini-2.5-flash',
        label: 'Gemini 2.5 Flash',
        note: 'Legacy (Deprecated for new keys)',
    },
];

const DEPRECATED_GEMINI_MODELS = new Set([
    'gemini-2.5-flash',
    'models/gemini-2.5-flash',
    'gemini-2.0-flash-exp',
    'models/gemini-2.0-flash-exp',
    'gemini-1.5-flash',
    'models/gemini-1.5-flash',
]);

/**
 * Resolves a stored voice-stack Gemini model string, automatically upgrading
 * deprecated legacy defaults to DEFAULT_GEMINI_MODEL so older DB rows stay working.
 * @param {string} [requestedModel]
 * @returns {string}
 */
function resolveGeminiModel(requestedModel) {
    if (!requestedModel || typeof requestedModel !== 'string') {
        return DEFAULT_GEMINI_MODEL;
    }
    const normalized = requestedModel.trim();
    if (!normalized || DEPRECATED_GEMINI_MODELS.has(normalized)) {
        return DEFAULT_GEMINI_MODEL;
    }
    return normalized;
}

const configCache = new Map();
const aiClientCache = new Map();
const CACHE_TTL_MS = 5000;

function clearGeminiConfigCache(userId) {
    if (userId) {
        configCache.delete(String(userId));
    }
    configCache.delete('__global__');
}

function getAiClientForKey(apiKey) {
    const effectiveKey = (apiKey && String(apiKey).trim()) || process.env.API_KEY || '';
    if (!effectiveKey) {
        return null;
    }
    if (!aiClientCache.has(effectiveKey)) {
        aiClientCache.set(effectiveKey, new GoogleGenAI({ apiKey: effectiveKey }));
    }
    return aiClientCache.get(effectiveKey);
}

/**
 * Reads the Admin UI-configured `geminiModel` (and optional encrypted `geminiApiKey`)
 * from MongoDB `Setting`, falling back cleanly to `process.env.GEMINI_MODEL` /
 * `DEFAULT_GEMINI_MODEL` and `process.env.API_KEY`.
 * @param {string|import('mongoose').Types.ObjectId|null} [userId]
 * @returns {Promise<{ model: string, apiKey: string }>}
 */
async function getActiveGeminiConfig(userId = null) {
    const cacheKey = userId ? String(userId) : '__global__';
    const cached = configCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
        return cached.value;
    }

    let model = DEFAULT_GEMINI_MODEL;
    let apiKey = process.env.API_KEY || '';

    try {
        if (mongoose.connection && mongoose.connection.readyState === 1) {
            const Setting = require('../models/Setting');
            const { decrypt } = require('../services/encryptionService');

            let setting = null;
            if (userId) {
                setting = await Setting.findOne({ user: userId })
                    .select('geminiModel geminiApiKey')
                    .lean();
            }
            if (!setting || (!setting.geminiModel && !setting.geminiApiKey)) {
                const fallbackSetting = await Setting.findOne({
                    $or: [
                        { geminiModel: { $exists: true, $ne: '' } },
                        { geminiApiKey: { $exists: true, $ne: '' } },
                    ],
                })
                    .select('geminiModel geminiApiKey')
                    .lean();
                if (!setting) setting = fallbackSetting;
                else if (fallbackSetting) {
                    setting = {
                        geminiModel: setting.geminiModel || fallbackSetting.geminiModel,
                        geminiApiKey: setting.geminiApiKey || fallbackSetting.geminiApiKey,
                    };
                }
            }

            if (setting?.geminiModel && typeof setting.geminiModel === 'string' && setting.geminiModel.trim()) {
                model = setting.geminiModel.trim();
            }
            if (setting?.geminiApiKey && typeof setting.geminiApiKey === 'string' && setting.geminiApiKey.trim()) {
                try {
                    const decrypted = decrypt(setting.geminiApiKey);
                    if (decrypted && decrypted.trim()) {
                        apiKey = decrypted.trim();
                    }
                } catch {
                    // Preserve process.env.API_KEY fallback if decryption fails
                }
            }
        }
    } catch {
        // Fallback safely when DB is unavailable or during standalone unit tests
    }

    const value = { model, apiKey };
    configCache.set(cacheKey, { value, ts: Date.now() });
    return value;
}

/**
 * Convenience helper returning an initialized `@google/genai` client and
 * the currently selected Gemini model for the given user/workspace.
 */
async function getGeminiClientAndModel(userId = null) {
    const { model, apiKey } = await getActiveGeminiConfig(userId);
    const ai = getAiClientForKey(apiKey);
    return { ai, model, apiKey };
}

module.exports = {
    DEFAULT_GEMINI_MODEL,
    GEMINI_MODEL_OPTIONS,
    DEPRECATED_GEMINI_MODELS,
    resolveGeminiModel,
    clearGeminiConfigCache,
    getActiveGeminiConfig,
    getGeminiClientAndModel,
};
