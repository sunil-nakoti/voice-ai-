import React, { useState, useEffect } from 'react';
import { apiService } from '../../services/apiService.ts';
import { useToast } from '../../hooks/useToast.ts';
import ApiIntegrationGuide from './ApiIntegrationGuide.tsx';
import GeminiModelCard from './GeminiModelCard.tsx';
import LlmEngineSelect from './LlmEngineSelect.tsx';

const MASK = '••••••••';

interface ApiKeyField {
    key: string;
    label: string;
    description: string;
    icon: string;
    placeholder: string;
    isEmail?: boolean;
}

const API_KEY_FIELDS: ApiKeyField[] = [
    { key: 'vapiApiKey', label: 'Vapi API Key', description: 'AI voice call infrastructure', icon: '🎙️', placeholder: 'Enter your Vapi API key...' },
    { key: 'elevenLabsApiKey', label: 'ElevenLabs API Key', description: 'Ultra-realistic text-to-speech', icon: '🔊', placeholder: 'Enter your ElevenLabs API key...' },
    { key: 'emailUser', label: 'SMTP Email Address', description: 'Email account used to send messages', icon: '📧', placeholder: 'your@email.com', isEmail: true },
    { key: 'emailPass', label: 'SMTP App Password', description: 'Gmail App Password or SMTP password', icon: '🔐', placeholder: 'Enter SMTP password or app password...' },
    { key: 'geminiApiKey', label: 'Google Gemini API Key', description: 'AI brain for content generation', icon: '🤖', placeholder: 'Enter your Gemini API key...' },
    { key: 'openAiApiKey', label: 'OpenAI API Key', description: 'Secondary AI model (optional)', icon: '⚡', placeholder: 'sk-...' },
];

const ApiKeyManager: React.FC = () => {
    const addToast = useToast();
    const [keyValues, setKeyValues] = useState<Record<string, string>>({});
    const [revealed, setRevealed] = useState<Record<string, boolean>>({});
    const [saving, setSaving] = useState(false);
    const [loading, setLoading] = useState(true);
    const [configuredKeys, setConfiguredKeys] = useState<Record<string, boolean>>({});
    const [initialGeminiModel, setInitialGeminiModel] = useState<string>('');
    // [Hydrogen 4] Dialer/CRM Tenant API Key & Workspace Voice Cost Tier state inside Settings -> API & Integrations
    const [tenantPrefix, setTenantPrefix] = useState<string | null>(null);
    const [generatedKey, setGeneratedKey] = useState<string>('');
    const [rotating, setRotating] = useState(false);
    const [voiceProfile, setVoiceProfile] = useState<{
        voiceTier: string;
        llmProvider: string;
        llmModel: string;
        ttsProvider: string;
        ttsVoiceId: string;
    }>({
        voiceTier: 'balanced',
        llmProvider: 'google',
        llmModel: 'gemini-3.5-flash-lite', // [Hydrogen 4] Original: 'gemini-2.5-flash'
        ttsProvider: 'azure',
        ttsVoiceId: 'en-US-JennyNeural',
    });
    const [savingVoice, setSavingVoice] = useState(false);

    useEffect(() => {
        // [Hydrogen 4] Fetch both settings and tenant API key prefix + workspace voiceProfile
        Promise.all([
            apiService.getSettings().catch(() => ({})),
            apiService.getTenantProfile().catch(() => null),
        ]).then(([data, tenantData]: any) => {
            const cfg: Record<string, boolean> = {};
            API_KEY_FIELDS.forEach(f => { cfg[f.key] = data?.[f.key] === MASK; });
            setConfiguredKeys(cfg);
            if (data?.geminiModel) setInitialGeminiModel(data.geminiModel);
            if (tenantData?.apiKeyPrefix) setTenantPrefix(tenantData.apiKeyPrefix);
            if (tenantData?.voiceProfile) {
                setVoiceProfile(prev => ({ ...prev, ...tenantData.voiceProfile }));
            }
        })
            .catch(console.error)
            .finally(() => setLoading(false));
    }, []);

    // [Hydrogen 4] Save Workspace Default AI Voice Stack
    const handleSaveVoiceProfile = async () => {
        setSavingVoice(true);
        try {
            const res: any = await apiService.updateTenantVoiceProfile(voiceProfile);
            if (res) setVoiceProfile(res);
            addToast(`Workspace AI Voice Stack updated to ${voiceProfile.voiceTier.replace('_', ' ')}!`, 'success');
        } catch (e: any) {
            addToast(e.message || 'Failed to update voice stack.', 'error');
        } finally {
            setSavingVoice(false);
        }
    };

    // [Hydrogen 4] Generate/Rotate Tenant API Key
    const handleGenerateKey = async () => {
        setRotating(true);
        try {
            const res: any = await apiService.rotateInboundApiKey();
            setGeneratedKey(res.apiKey || '');
            if (res.apiKeyPrefix) setTenantPrefix(res.apiKeyPrefix);
            addToast('Dialer integration API key generated!', 'success');
        } catch (e: any) {
            addToast(e.message || 'Failed to generate API key.', 'error');
        } finally {
            setRotating(false);
        }
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            const toSave: Record<string, string> = {};
            API_KEY_FIELDS.forEach(f => {
                if (keyValues[f.key]?.trim()) toSave[f.key] = keyValues[f.key].trim();
            });
            if (!Object.keys(toSave).length) {
                addToast('No new keys entered.', 'info');
                return;
            }
            await apiService.updateApiKeys(toSave);
            const newCfg = { ...configuredKeys };
            Object.keys(toSave).forEach(k => { newCfg[k] = true; });
            setConfiguredKeys(newCfg);
            setKeyValues({});
            addToast('API keys saved and encrypted! 🔒', 'success');
        } catch (e: any) {
            addToast(e.message || 'Failed to save.', 'error');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return <div className="animate-pulse h-64 bg-slate-200 dark:bg-brand-secondary rounded-xl" />;
    }

    return (
        <div className="space-y-4">
            {/* Header Banner */}
            <div className="bg-gradient-to-r from-sky-600 to-indigo-600 p-5 rounded-xl text-white shadow-lg">
                <div className="flex items-center gap-3 mb-1">
                    <span className="text-2xl">🔐</span>
                    <h3 className="text-lg font-bold">API Key Manager</h3>
                </div>
                <p className="text-sky-100 text-sm">
                    All keys are encrypted with <strong>AES-256-GCM</strong> before being stored in MongoDB.
                    They are <strong>never</strong> returned to the browser in plaintext. Hardcoded values have been removed from source code.
                </p>
            </div>

            {/* [Hydrogen 4] Platform / Dialer API Key generator card */}
            <div className="bg-white dark:bg-brand-secondary p-5 rounded-xl border-2 border-indigo-200 dark:border-indigo-700/60 shadow-sm space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h4 className="text-base font-bold text-slate-900 dark:text-white">🔑 NovaDial Integration API Key (X-Api-Key)</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {/* [Hydrogen 4] Original hardcoded http://localhost:5000 */}
                            Status: <strong>{tenantPrefix ? `Configured (${tenantPrefix})` : 'Not generated yet'}</strong> — Connect NovaDial at URL <code className="bg-slate-100 dark:bg-slate-800 px-1 rounded">{typeof window !== 'undefined' ? window.location.origin : 'https://voiceagent.nksny.com'}</code>
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleGenerateKey}
                        disabled={rotating}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow transition-colors disabled:opacity-50"
                    >
                        {rotating ? 'Generating...' : '🔄 Generate API Key'}
                    </button>
                </div>
                {generatedKey && (
                    <div className="p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-300 dark:border-amber-700 rounded-lg flex items-center gap-2">
                        <code className="flex-1 text-xs font-mono text-amber-900 dark:text-amber-200 break-all">{generatedKey}</code>
                        <button
                            type="button"
                            onClick={() => { navigator.clipboard.writeText(generatedKey); addToast('Copied!', 'success'); }}
                            className="px-3 py-1 bg-amber-600 text-white text-xs font-semibold rounded"
                        >
                            Copy
                        </button>
                    </div>
                )}
            </div>

            {/* [Hydrogen 4] Direct Admin UI Google Gemini AI Model Selector */}
            <GeminiModelCard initialModel={initialGeminiModel || undefined} />

            {/* [Hydrogen 4] Workspace AI Voice Cost Stack Selector */}
            <div className="bg-white dark:bg-brand-secondary p-5 rounded-xl border border-slate-200 dark:border-slate-700/60 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                        <h4 className="text-base font-bold text-slate-900 dark:text-white">💸 Default AI Voice Stack &amp; Cost Strategy</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Select how this workspace handles voice calls by default (individual agents can still override). Plug BYOK Google Gemini + Deepgram keys in Vapi to avoid retail LLM/TTS markups.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleSaveVoiceProfile}
                        disabled={savingVoice}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow transition-colors disabled:opacity-50"
                    >
                        {savingVoice ? 'Saving...' : 'Save Voice Stack'}
                    </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {[
                        {
                            tier: 'balanced',
                            title: 'Balanced Quality-to-Cost ★',
                            cost: '~$0.06–0.09/min · <0.7s',
                            keys: 'Keys: Gemini (API_KEY) + Vapi (VAPI_API_KEY)',
                            // [Hydrogen 4] Original: 'Uses Vapi + Gemini 2.5 Flash ...'
                            summary: 'Uses Vapi + Gemini 3.5 Flash-Lite (or GPT-4o-mini / Groq) + Azure/Deepgram/PlayHT (~75% cheaper than GPT-4 + ElevenLabs).',
                            llmProvider: 'google',
                            llmModel: 'gemini-3.5-flash-lite', // [Hydrogen 4] Original: 'gemini-2.5-flash'
                            ttsProvider: 'azure',
                            ttsVoiceId: 'en-US-JennyNeural',
                        },
                        {
                            tier: 'minimum_cost',
                            title: 'Minimum-Cost ($0 Vapi / $0 11Labs)',
                            cost: '~$0.008–0.015/min · ~1.5–2s',
                            keys: 'Keys: Google Gemini + CloudDialer Twilio',
                            // [Hydrogen 4] Original: '... + Gemini 2.5 Flash.'
                            summary: 'Skips Vapi & ElevenLabs completely. Runs Twilio <Gather input="speech"> + Polly Neural + Gemini 3.5 Flash-Lite.',
                            llmProvider: 'google',
                            llmModel: 'gemini-3.5-flash-lite', // [Hydrogen 4] Original: 'gemini-2.5-flash'
                            ttsProvider: 'twilio_polly',
                            ttsVoiceId: 'Polly.Joanna-Neural',
                        },
                        {
                            tier: 'premium',
                            title: 'Premium Studio Quality',
                            cost: '~$0.18–0.30/min · <0.7s',
                            keys: 'Keys: OpenAI + ElevenLabs + Vapi',
                            summary: 'Vapi + OpenAI GPT-4o / GPT-4 + ElevenLabs ultra-realistic voices for VIP client tiers.',
                            llmProvider: 'openai',
                            llmModel: 'gpt-4o',
                            ttsProvider: '11labs',
                            ttsVoiceId: '21m00Tcm4TlvDq8ikWAM',
                        },
                    ].map(opt => {
                        const selected = voiceProfile.voiceTier === opt.tier;
                        return (
                            <button
                                key={opt.tier}
                                type="button"
                                onClick={() => setVoiceProfile({
                                    voiceTier: opt.tier,
                                    llmProvider: opt.llmProvider,
                                    llmModel: opt.llmModel,
                                    ttsProvider: opt.ttsProvider,
                                    ttsVoiceId: opt.ttsVoiceId,
                                })}
                                className={`text-left p-3.5 rounded-xl border-2 transition-all ${selected
                                    ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-900/20'
                                    : 'border-slate-200 dark:border-slate-700 hover:border-slate-300'
                                    }`}
                            >
                                <div className="flex items-center justify-between gap-2 mb-1">
                                    <span className="text-xs font-bold text-slate-900 dark:text-white">{opt.title}</span>
                                </div>
                                <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mb-1">{opt.cost}</p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">{opt.summary}</p>
                                <p className="text-[10px] font-medium text-indigo-600 dark:text-indigo-400">{opt.keys}</p>
                            </button>
                        );
                    })}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-700/50">
                    <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">LLM Model</label>
                        {/* [Hydrogen 4] Replaced fixed 2-Gemini select with full shared LlmEngineSelect */}
                        <LlmEngineSelect
                            llmProvider={voiceProfile.llmProvider}
                            llmModel={voiceProfile.llmModel}
                            onChange={(llmProvider, llmModel) => setVoiceProfile(prev => ({ ...prev, llmProvider, llmModel }))}
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">TTS Voice Provider</label>
                        <select
                            value={voiceProfile.ttsProvider}
                            onChange={e => {
                                const ttsProvider = e.target.value;
                                const voices: Record<string, string> = {
                                    azure: 'en-US-JennyNeural',
                                    deepgram: 'aura-asteria-en',
                                    playht: 'jennifer',
                                    twilio_polly: 'Polly.Joanna-Neural',
                                    '11labs': '21m00Tcm4TlvDq8ikWAM',
                                };
                                setVoiceProfile(prev => ({ ...prev, ttsProvider, ttsVoiceId: voices[ttsProvider] || prev.ttsVoiceId }));
                            }}
                            className="w-full text-xs p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-white"
                        >
                            <option value="azure">Azure Neural (en-US-JennyNeural)</option>
                            <option value="deepgram">Deepgram Aura (aura-asteria-en)</option>
                            <option value="playht">PlayHT (jennifer)</option>
                            <option value="twilio_polly">Twilio Polly Neural ($0 Vapi fee)</option>
                            <option value="11labs">ElevenLabs (Studio)</option>
                        </select>
                    </div>
                </div>
            </div>

            {/* Key Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {API_KEY_FIELDS.map(field => {
                    const isConfigured = configuredKeys[field.key];
                    const inputType = revealed[field.key] ? 'text' : (field.isEmail ? 'email' : 'password');

                    return (
                        <div
                            key={field.key}
                            className="bg-white dark:bg-brand-secondary p-4 rounded-xl border border-slate-200 dark:border-slate-700/60 shadow-sm hover:shadow-md transition-shadow"
                        >
                            {/* Label row */}
                            <div className="flex items-start justify-between mb-3">
                                <div className="flex items-center gap-2.5">
                                    <span className="text-xl leading-none">{field.icon}</span>
                                    <div>
                                        <p className="text-sm font-semibold text-slate-800 dark:text-white leading-tight">{field.label}</p>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{field.description}</p>
                                    </div>
                                </div>
                                <span className={`flex-shrink-0 ml-2 text-xs font-medium px-2 py-0.5 rounded-full whitespace-nowrap ${isConfigured
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400'
                                    : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400'
                                    }`}>
                                    {isConfigured ? '✅ Configured' : '⚠️ Not Set'}
                                </span>
                            </div>

                            {/* Input */}
                            <div className="relative">
                                <input
                                    id={`api-key-${field.key}`}
                                    type={inputType}
                                    value={keyValues[field.key] || ''}
                                    onChange={e => setKeyValues(p => ({ ...p, [field.key]: e.target.value }))}
                                    placeholder={isConfigured ? '(leave blank to keep current key)' : field.placeholder}
                                    autoComplete="off"
                                    className="w-full pr-10 p-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500 dark:text-slate-200 placeholder-slate-400"
                                />
                                {!field.isEmail && (
                                    <button
                                        type="button"
                                        onClick={() => setRevealed(p => ({ ...p, [field.key]: !p[field.key] }))}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                                        title={revealed[field.key] ? 'Hide' : 'Reveal'}
                                    >
                                        {revealed[field.key] ? '🙈' : '👁️'}
                                    </button>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Save Footer */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white dark:bg-brand-secondary p-4 rounded-xl border border-slate-200 dark:border-slate-700/60 shadow-sm">
                <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <span>🔒</span>
                    <span>Keys are stored encrypted in your database. Leave a field blank to keep its current value.</span>
                </p>
                <button
                    id="save-api-keys-btn"
                    onClick={handleSave}
                    disabled={saving}
                    className="flex-shrink-0 flex items-center gap-2 bg-gradient-to-r from-sky-500 to-indigo-500 hover:from-sky-600 hover:to-indigo-600 text-white font-semibold py-2 px-5 rounded-lg transition-all disabled:opacity-60 shadow-md hover:shadow-lg"
                >
                    {saving
                        ? <><span className="animate-spin inline-block">⚙️</span>&nbsp;Saving...</>
                        : <><span>💾</span>&nbsp;Save API Keys</>
                    }
                </button>
            </div>

            <ApiIntegrationGuide />
        </div>
    );
};

export default ApiKeyManager;
