/**
 * IntegrationsHub.tsx
 *
 * The CRM & Integrations Hub — the central place for tenants to:
 *   1. Connect their external AI/voice/SMS/email services (BYOK)
 *   2. Connect external CRM platforms (dialer.nksny.com, GoHighLevel, HubSpot, etc.)
 *   3. Configure outbound webhook delivery for outcomes
 *   4. Test connections in real time
 *   5. View live connection status for all integrated services
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Icon } from './Icon.tsx';
import { apiService } from '../services/apiService.ts';
import { useToast } from '../hooks/useToast.ts';
import GeminiModelCard from './settings/GeminiModelCard.tsx';

// ──────────────────────────────────────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────────────────────────────────────

type HubTab = 'api_keys' | 'crm_connect' | 'webhooks' | 'team';

interface ConnectorDef {
    id: string;
    name: string;
    logo: string;
    category: 'crm' | 'dialer' | 'sms' | 'email' | 'voice_ai';
    description: string;
    docsUrl?: string;
    fields: { key: string; label: string; placeholder: string; secret?: boolean }[];
    accent: string;
    badge?: string;
}

// ──────────────────────────────────────────────────────────────────────────────
// CRM / Platform Connector Definitions
// ──────────────────────────────────────────────────────────────────────────────

const CONNECTORS: ConnectorDef[] = [
    // ── Dialer / CRM ──────────────────────────────────────────────────────────
    {
        id: 'nksny_dialer',
        // [Hydrogen 4] Original: name: 'nksny Dialer', docsUrl: 'https://dialer.nksny.com', placeholder: 'https://dialer.nksny.com/api'
        name: 'NovaDial (AI Dialer)',
        logo: '📡',
        category: 'dialer',
        description: 'Your built-in CRM & dialer at novadial.nksny.com. Connect your AI agents to receive inbound leads and push call outcomes.',
        docsUrl: 'https://novadial.nksny.com',
        fields: [
            { key: 'nksnyApiUrl', label: 'Dialer Base URL', placeholder: 'https://novadial.nksny.com/api' },
            { key: 'nksnyApiKey', label: 'API Key', placeholder: 'Enter your NovaDial API key...', secret: true },
            { key: 'nksnyWebhookSecret', label: 'Webhook Secret (for inbound)', placeholder: 'Signing secret for verifying events...', secret: true },
        ],
        accent: 'from-violet-600 to-purple-700',
        badge: 'Primary CRM',
    },
    {
        id: 'gohighlevel',
        name: 'GoHighLevel',
        logo: '⚡',
        category: 'crm',
        description: 'Connect GoHighLevel to push contacts into campaigns and receive outcome webhooks back into GHL.',
        fields: [
            { key: 'ghlApiKey', label: 'GHL API Key', placeholder: 'Enter your GHL API key...', secret: true },
            { key: 'ghlLocationId', label: 'Location ID', placeholder: 'GHL Location ID...' },
        ],
        accent: 'from-orange-500 to-amber-600',
    },
    {
        id: 'hubspot',
        name: 'HubSpot',
        logo: '🔶',
        category: 'crm',
        description: 'Bi-directional HubSpot integration — push contacts in, get deal stage updates back.',
        fields: [
            { key: 'hubspotToken', label: 'Private App Token', placeholder: 'pat-na1-...', secret: true },
            { key: 'hubspotPipelineId', label: 'Pipeline ID', placeholder: 'HubSpot pipeline for qualified leads...' },
        ],
        accent: 'from-orange-400 to-red-500',
    },
    {
        id: 'salesforce',
        name: 'Salesforce',
        logo: '☁️',
        category: 'crm',
        description: 'Push contacts and log AI interaction outcomes to Salesforce CRM.',
        fields: [
            { key: 'sfInstanceUrl', label: 'Instance URL', placeholder: 'https://yourorg.salesforce.com' },
            { key: 'sfClientId', label: 'Connected App Client ID', placeholder: 'Consumer Key...', secret: true },
            { key: 'sfClientSecret', label: 'Client Secret', placeholder: 'Consumer Secret...', secret: true },
        ],
        accent: 'from-sky-500 to-blue-600',
    },
    {
        id: 'custom_crm',
        name: 'Custom CRM / REST',
        logo: '🔌',
        category: 'crm',
        description: 'Any CRM with a REST API or webhook receiver. Set a URL and signing secret — we\'ll deliver outcomes to it.',
        fields: [
            { key: 'customCrmName', label: 'CRM Name', placeholder: 'e.g. My Internal CRM' },
            { key: 'customCrmWebhookUrl', label: 'Webhook URL', placeholder: 'https://your-crm.com/webhook/ai-outcomes' },
            { key: 'customCrmSecret', label: 'Signing Secret', placeholder: 'HMAC secret for payload verification...', secret: true },
        ],
        accent: 'from-slate-500 to-slate-700',
    },

    // ── SMS Platforms ─────────────────────────────────────────────────────────
    {
        id: 'twilio_sms',
        name: 'Twilio SMS',
        logo: '💬',
        category: 'sms',
        description: 'Your primary SMS channel via Twilio. Supports A2P 10DLC, messaging services, and number pooling.',
        fields: [
            { key: 'twilioAccountSid', label: 'Account SID', placeholder: 'ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx' },
            { key: 'twilioAuthToken', label: 'Auth Token', placeholder: 'Your Twilio Auth Token...', secret: true },
            { key: 'twilioMsgServiceSid', label: 'Messaging Service SID', placeholder: 'MGxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx' },
        ],
        accent: 'from-red-500 to-rose-600',
        badge: 'Required for SMS',
    },
    {
        id: 'openphone',
        name: 'OpenPhone',
        logo: '📱',
        category: 'sms',
        description: 'Route AI-generated SMS through your OpenPhone workspace numbers.',
        fields: [
            { key: 'openphoneApiKey', label: 'OpenPhone API Key', placeholder: 'op_live_...', secret: true },
            { key: 'openphoneFromNumber', label: 'From Number', placeholder: '+1 (555) 000-0000' },
        ],
        accent: 'from-emerald-500 to-teal-600',
    },

    // ── Email ─────────────────────────────────────────────────────────────────
    {
        id: 'sendgrid',
        name: 'SendGrid',
        logo: '📨',
        category: 'email',
        description: 'Deliver AI-generated emails through SendGrid with full open/click tracking.',
        fields: [
            { key: 'sendgridApiKey', label: 'SendGrid API Key', placeholder: 'SG.xxxxxxxx...', secret: true },
            { key: 'sendgridFromEmail', label: 'From Email', placeholder: 'agent@yourcompany.com' },
            { key: 'sendgridFromName', label: 'From Name', placeholder: 'Alex from Acme Corp' },
        ],
        accent: 'from-cyan-500 to-sky-600',
    },
    {
        id: 'smtp',
        name: 'SMTP / Gmail',
        logo: '📧',
        category: 'email',
        description: 'Use any SMTP server including Gmail (App Password required).',
        fields: [
            { key: 'smtpHost', label: 'SMTP Host', placeholder: 'smtp.gmail.com' },
            { key: 'smtpPort', label: 'SMTP Port', placeholder: '587' },
            { key: 'smtpUser', label: 'Email Address', placeholder: 'your@gmail.com' },
            { key: 'smtpPass', label: 'App Password', placeholder: 'xxxx xxxx xxxx xxxx', secret: true },
        ],
        accent: 'from-rose-500 to-pink-600',
    },

    // ── Voice AI ──────────────────────────────────────────────────────────────
    {
        id: 'vapi',
        name: 'Vapi',
        logo: '🎙️',
        category: 'voice_ai',
        description: 'AI voice call infrastructure. Powers live voice outreach and inbound handling.',
        fields: [
            { key: 'vapiApiKey', label: 'Vapi API Key', placeholder: 'Enter your Vapi API key...', secret: true },
        ],
        accent: 'from-indigo-500 to-violet-600',
        badge: 'Required for Voice',
    },
    {
        id: 'elevenlabs',
        name: 'ElevenLabs',
        logo: '🔊',
        category: 'voice_ai',
        description: 'Ultra-realistic text-to-speech for your AI agent voices.',
        fields: [
            { key: 'elevenLabsApiKey', label: 'ElevenLabs API Key', placeholder: 'Enter your ElevenLabs API key...', secret: true },
        ],
        accent: 'from-yellow-500 to-orange-500',
    },
    {
        id: 'gemini',
        name: 'Google Gemini',
        logo: '🤖',
        category: 'voice_ai',
        description: 'The AI brain for content generation, dynamic scripts, and SMS/email generation.',
        fields: [
            { key: 'geminiApiKey', label: 'Gemini API Key', placeholder: 'Enter your Gemini API key...', secret: true },
        ],
        accent: 'from-blue-500 to-indigo-600',
        badge: 'Required for AI',
    },
];

const CATEGORY_LABELS: Record<string, string> = {
    dialer: '📡 Dialers & CRMs',
    crm: '🏢 CRM Platforms',
    sms: '💬 SMS Channels',
    email: '📧 Email Channels',
    voice_ai: '🎙️ Voice & AI',
};

const MASK = '••••••••';

// ──────────────────────────────────────────────────────────────────────────────
// Webhook Events Reference
// ──────────────────────────────────────────────────────────────────────────────

const WEBHOOK_EVENTS = [
    { event: 'contact.created', description: 'A new contact was injected via the CRM Bridge API' },
    { event: 'call.completed', description: 'An outbound AI voice call ended (includes transcript summary)' },
    { event: 'call.transferred', description: 'AI agent escalated call to a human agent' },
    { event: 'sms.replied', description: 'A contact replied to an AI-sent SMS' },
    { event: 'email.replied', description: 'A contact replied to an AI-sent email' },
    { event: 'appointment.booked', description: 'AI agent confirmed a calendar appointment' },
    { event: 'lead.qualified', description: 'Contact passed qualification criteria' },
    { event: 'lead.disqualified', description: 'Contact failed qualification or opted out' },
    { event: 'dnc.flagged', description: 'Contact requested to be removed (opt-out / DNC)' },
    { event: 'contact.status_changed', description: 'Contact moved to a new workflow stage' },
];

// ──────────────────────────────────────────────────────────────────────────────
// Sub-components
// ──────────────────────────────────────────────────────────────────────────────

const StatusBadge: React.FC<{ configured: boolean }> = ({ configured }) => (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${configured
        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400'
        : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400'
        }`}>
        <span className={`w-1.5 h-1.5 rounded-full ${configured ? 'bg-emerald-500' : 'bg-amber-500'}`} />
        {configured ? 'Connected' : 'Not Set'}
    </span>
);

// ──────────────────────────────────────────────────────────────────────────────
// API Keys Tab — BYOK for all AI/voice/sms/email services
// ──────────────────────────────────────────────────────────────────────────────

const ApiKeysTab: React.FC = () => {
    const addToast = useToast();
    const MASK = '••••••••';

    const AI_KEY_FIELDS = [
        { key: 'vapiApiKey', label: 'Vapi API Key', icon: '🎙️', desc: 'AI voice call infrastructure', placeholder: 'Enter your Vapi key...', secret: true },
        { key: 'elevenLabsApiKey', label: 'ElevenLabs API Key', icon: '🔊', desc: 'Ultra-realistic text-to-speech', placeholder: 'Enter your ElevenLabs key...', secret: true },
        { key: 'geminiApiKey', label: 'Google Gemini API Key', icon: '🤖', desc: 'AI brain for all content generation', placeholder: 'Enter your Gemini key...', secret: true },
        { key: 'openAiApiKey', label: 'OpenAI API Key', icon: '⚡', desc: 'Fallback AI model (optional)', placeholder: 'sk-...', secret: true },
    ];

    const COMM_KEY_FIELDS = [
        { key: 'emailUser', label: 'SMTP Email Address', icon: '📧', desc: 'Account used to send emails', placeholder: 'your@gmail.com', secret: false },
        { key: 'emailPass', label: 'SMTP App Password', icon: '🔐', desc: 'Gmail App Password or SMTP pass', placeholder: 'xxxx xxxx xxxx xxxx', secret: true },
    ];

    const [keyValues, setKeyValues] = useState<Record<string, string>>({});
    const [revealed, setRevealed] = useState<Record<string, boolean>>({});
    const [configured, setConfigured] = useState<Record<string, boolean>>({});
    const [saving, setSaving] = useState(false);
    const [loading, setLoading] = useState(true);

    // [Hydrogen 4] Dialer / External CRM Inbound API Key state right inside the API Keys tab
    const [tenantPrefix, setTenantPrefix] = useState<string | null>(null);
    const [generatedTenantKey, setGeneratedTenantKey] = useState<string>('');
    const [generatingTenantKey, setGeneratingTenantKey] = useState(false);
    const [initialGeminiModel, setInitialGeminiModel] = useState<string>('');

    const allFields = [...AI_KEY_FIELDS, ...COMM_KEY_FIELDS];

    useEffect(() => {
        // [Hydrogen 4] Fetch both BYOK settings AND tenant inbound API key status
        Promise.all([
            apiService.getSettings().catch(() => ({})),
            apiService.getTenantProfile().catch(() => null),
        ]).then(([data, tenantData]: any) => {
            const cfg: Record<string, boolean> = {};
            allFields.forEach(f => { cfg[f.key] = data?.[f.key] === MASK; });
            setConfigured(cfg);
            if (data?.geminiModel) setInitialGeminiModel(data.geminiModel);
            if (tenantData?.apiKeyPrefix) {
                setTenantPrefix(tenantData.apiKeyPrefix);
            }
        }).catch(console.error).finally(() => setLoading(false));
    }, []);

    // [Hydrogen 4] Generate / Rotate Dialer Integration API Key directly from API Keys tab
    const handleGenerateTenantApiKey = async () => {
        setGeneratingTenantKey(true);
        try {
            const res: any = await apiService.rotateInboundApiKey();
            setGeneratedTenantKey(res.apiKey || '');
            if (res.apiKeyPrefix) setTenantPrefix(res.apiKeyPrefix);
            addToast('API key generated! Copy it and paste into CloudDialer Settings → Agent Simulator.', 'success');
        } catch (e: any) {
            addToast(e.message || 'Failed to generate API key.', 'error');
        } finally {
            setGeneratingTenantKey(false);
        }
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            const toSave: Record<string, string> = {};
            allFields.forEach(f => {
                if (keyValues[f.key]?.trim()) toSave[f.key] = keyValues[f.key].trim();
            });
            if (!Object.keys(toSave).length) { addToast('No new keys entered.', 'info'); return; }
            await apiService.updateApiKeys(toSave);
            const newCfg = { ...configured };
            Object.keys(toSave).forEach(k => { newCfg[k] = true; });
            setConfigured(newCfg);
            setKeyValues({});
            addToast('API keys saved & encrypted! 🔒', 'success');
        } catch (e: any) {
            addToast(e.message || 'Failed to save.', 'error');
        } finally { setSaving(false); }
    };

    if (loading) return <div className="animate-pulse h-64 bg-slate-200 dark:bg-brand-secondary rounded-xl" />;

    const renderGroup = (title: string, fields: typeof AI_KEY_FIELDS) => (
        <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-widest">{title}</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {fields.map(field => {
                    const isCfg = configured[field.key];
                    const inputType = revealed[field.key] ? 'text' : (field.secret ? 'password' : 'email');
                    return (
                        <div key={field.key} className="bg-white dark:bg-brand-secondary p-4 rounded-xl border border-slate-200 dark:border-slate-700/60 shadow-sm hover:shadow-md transition-shadow">
                            <div className="flex items-start justify-between mb-3">
                                <div className="flex items-center gap-2.5">
                                    <span className="text-xl">{field.icon}</span>
                                    <div>
                                        <p className="text-sm font-semibold text-slate-800 dark:text-white">{field.label}</p>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{field.desc}</p>
                                    </div>
                                </div>
                                <StatusBadge configured={isCfg} />
                            </div>
                            <div className="relative">
                                <input
                                    id={`key-${field.key}`}
                                    type={inputType}
                                    value={keyValues[field.key] || ''}
                                    onChange={e => setKeyValues(p => ({ ...p, [field.key]: e.target.value }))}
                                    placeholder={isCfg ? '(leave blank to keep current)' : field.placeholder}
                                    autoComplete="off"
                                    className="w-full pr-10 p-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:text-slate-200 placeholder-slate-400"
                                />
                                {field.secret && (
                                    <button type="button" onClick={() => setRevealed(p => ({ ...p, [field.key]: !p[field.key] }))}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors text-sm">
                                        {revealed[field.key] ? '🙈' : '👁️'}
                                    </button>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-700 p-6 rounded-2xl text-white shadow-lg">
                <div className="flex items-center gap-3 mb-2">
                    <span className="text-3xl">🔐</span>
                    <div>
                        <h3 className="text-xl font-bold">API Key Manager</h3>
                        <p className="text-indigo-200 text-sm">BYOK — Bring Your Own Keys. All credentials encrypted with AES-256-GCM.</p>
                    </div>
                </div>
                <div className="flex gap-3 mt-3 text-xs">
                    <span className="bg-white/20 px-3 py-1 rounded-full">🔒 AES-256-GCM encrypted</span>
                    <span className="bg-white/20 px-3 py-1 rounded-full">🚫 Never returned in plaintext</span>
                    <span className="bg-white/20 px-3 py-1 rounded-full">✅ Per-tenant isolation</span>
                </div>
            </div>

            {/* [Hydrogen 4] Platform / Dialer Integration API Key Card right at top of API Keys tab */}
            <div className="bg-white dark:bg-brand-secondary p-6 rounded-2xl border-2 border-indigo-200 dark:border-indigo-700/60 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                        <span className="text-3xl">🔑</span>
                        <div>
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                                {/* [Hydrogen 4] Original: CloudDialer / External CRM Integration API Key */}
                                NovaDial / External CRM Integration API Key
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                Use this <strong>X-Api-Key</strong> in NovaDial (<strong>Settings → VoiceAgent</strong>) so your dialer connects exclusively to your isolated AI agents.
                            </p>
                        </div>
                    </div>
                    <button
                        id="generate-platform-api-key-btn"
                        onClick={handleGenerateTenantApiKey}
                        disabled={generatingTenantKey}
                        className="flex-shrink-0 flex items-center gap-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-sm font-semibold py-2.5 px-5 rounded-xl shadow transition-all disabled:opacity-60"
                    >
                        {generatingTenantKey ? '⏳ Generating...' : '🔄 Generate API Key'}
                    </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="bg-slate-50 dark:bg-slate-800/80 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                        <span className="text-slate-500 dark:text-slate-400 block mb-1">VoiceAgent Server URL:</span>
                        {/* [Hydrogen 4] Original: <code className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">http://localhost:5000</code> */}
                        <code className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">{typeof window !== 'undefined' ? window.location.origin : 'https://voiceagent.nksny.com'}</code>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-800/80 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                        <span className="text-slate-500 dark:text-slate-400 block mb-1">Current Key Status:</span>
                        <span className="font-mono font-semibold text-slate-800 dark:text-white">
                            {tenantPrefix ? `Active (${tenantPrefix})` : 'Click "Generate API Key" to view/create'}
                        </span>
                    </div>
                </div>

                {generatedTenantKey && (
                    <div className="p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-300 dark:border-amber-700 rounded-lg">
                        <p className="text-xs font-bold text-amber-800 dark:text-amber-300 mb-1.5">
                            ⚠️ Copy &amp; save this API key now — it won&apos;t be displayed again!
                        </p>
                        <div className="flex items-center gap-2">
                            <code className="flex-1 text-xs font-mono bg-white dark:bg-slate-900 p-2.5 rounded border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 break-all">
                                {generatedTenantKey}
                            </code>
                            <button
                                type="button"
                                onClick={() => { navigator.clipboard.writeText(generatedTenantKey); addToast('API key copied to clipboard!', 'success'); }}
                                className="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg"
                            >
                                📋 Copy
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* [Hydrogen 4] Direct Admin UI Google Gemini Model Selector */}
            <GeminiModelCard initialModel={initialGeminiModel || undefined} />

            {renderGroup('AI & Voice Services', AI_KEY_FIELDS)}
            {renderGroup('Communication Services', COMM_KEY_FIELDS)}

            <div className="flex items-center justify-between bg-white dark:bg-brand-secondary p-4 rounded-xl border border-slate-200 dark:border-slate-700/60 shadow-sm">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                    🔒 Keys are encrypted before storage. Leave a field blank to keep its current value.
                </p>
                <button id="save-all-api-keys" onClick={handleSave} disabled={saving}
                    className="flex items-center gap-2 bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-600 hover:to-violet-700 text-white font-semibold py-2 px-5 rounded-lg transition-all disabled:opacity-60 shadow-md">
                    {saving ? <><span className="animate-spin">⚙️</span> Saving...</> : <><span>💾</span> Save All Keys</>}
                </button>
            </div>
        </div>
    );
};

// ──────────────────────────────────────────────────────────────────────────────
// CRM Connect Tab
// ──────────────────────────────────────────────────────────────────────────────

const CrmConnectTab: React.FC = () => {
    const addToast = useToast();
    const [activeConnector, setActiveConnector] = useState<string | null>(null);
    const [fieldValues, setFieldValues] = useState<Record<string, Record<string, string>>>({});
    const [revealed, setRevealed] = useState<Record<string, boolean>>({});
    const [saving, setSaving] = useState<string | null>(null);
    const [connected, setConnected] = useState<Record<string, boolean>>({});
    const [testing, setTesting] = useState<string | null>(null);

    const categories = ['dialer', 'crm', 'sms', 'email', 'voice_ai'] as const;

    useEffect(() => {
        apiService.getSettings().then((data: any) => {
            if (data?.connectorStatus && typeof data.connectorStatus === 'object') {
                setConnected(data.connectorStatus);
            }
        }).catch(() => {});
    }, []);

    const handleFieldChange = (connId: string, fieldKey: string, value: string) => {
        setFieldValues(p => ({ ...p, [connId]: { ...(p[connId] || {}), [fieldKey]: value } }));
    };

    const handleSaveConnector = async (conn: ConnectorDef) => {
        const vals = fieldValues[conn.id] || {};
        const hasData = conn.fields.some(f => vals[f.key]?.trim());
        if (!hasData) { addToast('Please fill in at least one field.', 'info'); return; }

        setSaving(conn.id);
        try {
            // Save via settings API — each connector's fields map to setting keys
            const updated: any = await apiService.updateApiKeys(vals);
            if (updated?.connectorStatus) {
                setConnected(updated.connectorStatus);
            } else {
                setConnected(p => ({ ...p, [conn.id]: true }));
            }
            setFieldValues(p => ({ ...p, [conn.id]: {} }));
            addToast(`${conn.name} connected successfully! 🎉`, 'success');
        } catch (e: any) {
            addToast(e.message || 'Connection failed.', 'error');
        } finally { setSaving(null); }
    };

    const handleTest = async (conn: ConnectorDef) => {
        setTesting(conn.id);
        try {
            const res = await apiService.testConnector(conn.id);
            addToast(`✅ ${res?.message || `${conn.name} connection verified!`}`, 'success');
        } catch (e: any) {
            addToast(`❌ ${conn.name} test failed: ${e.message}`, 'error');
        } finally { setTesting(null); }
    };

    return (
        <div className="space-y-8">
            <div className="flex items-center gap-3">
                <div className="p-2 bg-violet-100 dark:bg-violet-900/30 rounded-xl">
                    <Icon name="zap" className="h-6 w-6 text-violet-600 dark:text-violet-400" />
                </div>
                <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">CRM & Channel Connectors</h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400">Connect your AI agents to any CRM, dialer, or communication platform.</p>
                </div>
            </div>

            {categories.map(cat => {
                const catConnectors = CONNECTORS.filter(c => c.category === cat);
                if (!catConnectors.length) return null;
                return (
                    <div key={cat} className="space-y-3">
                        <h4 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest border-b border-slate-200 dark:border-slate-700 pb-2">
                            {CATEGORY_LABELS[cat]}
                        </h4>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            {catConnectors.map(conn => {
                                const isOpen = activeConnector === conn.id;
                                const isSaving = saving === conn.id;
                                const isTesting = testing === conn.id;
                                const isConnected = connected[conn.id];

                                return (
                                    <div key={conn.id}
                                        className={`bg-white dark:bg-brand-secondary rounded-2xl border transition-all duration-200 ${isOpen
                                            ? 'border-violet-400 dark:border-violet-500 shadow-lg shadow-violet-500/10'
                                            : 'border-slate-200 dark:border-slate-700/60 shadow-sm hover:shadow-md'
                                            }`}>

                                        {/* Connector Header */}
                                        <button
                                            onClick={() => setActiveConnector(isOpen ? null : conn.id)}
                                            className="w-full flex items-center justify-between p-4 text-left"
                                            id={`connector-toggle-${conn.id}`}>
                                            <div className="flex items-center gap-3">
                                                <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${conn.accent} flex items-center justify-center text-xl shadow`}>
                                                    {conn.logo}
                                                </div>
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-semibold text-slate-900 dark:text-white text-sm">{conn.name}</span>
                                                        {conn.badge && (
                                                            <span className="text-xs bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400 px-2 py-0.5 rounded-full font-medium">{conn.badge}</span>
                                                        )}
                                                    </div>
                                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">{conn.description}</p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                                                <StatusBadge configured={isConnected} />
                                                <Icon name="chevron-down" className={`h-4 w-4 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                                            </div>
                                        </button>

                                        {/* Expanded Fields */}
                                        {isOpen && (
                                            <div className="px-4 pb-4 space-y-3 border-t border-slate-100 dark:border-slate-700/50 pt-3 animate-fade-in-down">
                                                <p className="text-xs text-slate-500 dark:text-slate-400">{conn.description}</p>

                                                {conn.fields.map(field => (
                                                    <div key={field.key}>
                                                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                                            {field.label}
                                                        </label>
                                                        <div className="relative">
                                                            <input
                                                                id={`${conn.id}-${field.key}`}
                                                                type={field.secret && !revealed[`${conn.id}-${field.key}`] ? 'password' : 'text'}
                                                                value={fieldValues[conn.id]?.[field.key] || ''}
                                                                onChange={e => handleFieldChange(conn.id, field.key, e.target.value)}
                                                                placeholder={field.placeholder}
                                                                autoComplete="off"
                                                                className="w-full pr-10 p-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500 dark:text-slate-200 placeholder-slate-400"
                                                            />
                                                            {field.secret && (
                                                                <button type="button"
                                                                    onClick={() => setRevealed(p => ({ ...p, [`${conn.id}-${field.key}`]: !p[`${conn.id}-${field.key}`] }))}
                                                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-sm">
                                                                    {revealed[`${conn.id}-${field.key}`] ? '🙈' : '👁️'}
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))}

                                                <div className="flex items-center gap-2 pt-1">
                                                    <button onClick={() => handleSaveConnector(conn)} disabled={isSaving}
                                                        className={`flex-1 flex items-center justify-center gap-2 bg-gradient-to-r ${conn.accent} text-white text-sm font-semibold py-2.5 px-4 rounded-lg transition-all disabled:opacity-60 shadow`}>
                                                        {isSaving ? <><span className="animate-spin text-xs">⚙️</span> Connecting...</> : <>🔗 Connect {conn.name}</>}
                                                    </button>
                                                    {isConnected && (
                                                        <button onClick={() => handleTest(conn)} disabled={isTesting}
                                                            className="flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-violet-600 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-violet-400 transition-all">
                                                            {isTesting ? '⏳' : '🧪'} Test
                                                        </button>
                                                    )}
                                                    {conn.docsUrl && (
                                                        <a href={conn.docsUrl} target="_blank" rel="noopener noreferrer"
                                                            className="text-sm text-slate-400 hover:text-violet-500 px-2 py-2.5">
                                                            📖
                                                        </a>
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                );
            })}
        </div>
    );
};

// ──────────────────────────────────────────────────────────────────────────────
// Webhooks Tab — Outbound event delivery configuration
// ──────────────────────────────────────────────────────────────────────────────

const WebhooksTab: React.FC = () => {
    const addToast = useToast();
    const [webhookUrl, setWebhookUrl] = useState('');
    const [secret, setSecret] = useState('');
    const [revealSecret, setRevealSecret] = useState(false);
    const [crmName, setCrmName] = useState('');
    const [selectedEvents, setSelectedEvents] = useState<string[]>(['call.completed', 'dnc.flagged']);
    const [saving, setSaving] = useState(false);
    const [testing, setTesting] = useState(false);
    const [inboundKey, setInboundKey] = useState('');
    const [inboundKeyLoading, setInboundKeyLoading] = useState(false);

    useEffect(() => {
        apiService.getTenantProfile().then((t: any) => {
            if (t?.crmIntegration) {
                if (t.crmIntegration.crmName) setCrmName(t.crmIntegration.crmName);
                if (t.crmIntegration.webhookUrl) setWebhookUrl(t.crmIntegration.webhookUrl);
                if (Array.isArray(t.crmIntegration.subscribedEvents) && t.crmIntegration.subscribedEvents.length > 0) {
                    setSelectedEvents(t.crmIntegration.subscribedEvents);
                }
            }
        }).catch(() => {});
    }, []);

    const toggleEvent = (evt: string) => {
        setSelectedEvents(p => p.includes(evt) ? p.filter(e => e !== evt) : [...p, evt]);
    };

    const handleSave = async () => {
        if (!webhookUrl) { addToast('Please enter a webhook URL.', 'error'); return; }
        setSaving(true);
        try {
            await apiService.patch('/tenant/crm', {
                crmName: crmName || 'Custom',
                webhookUrl,
                webhookSecret: secret || undefined,
                subscribedEvents: selectedEvents,
                isActive: true,
            });
            addToast('Webhook configuration saved! 🎉', 'success');
        } catch (e: any) {
            addToast(e.message || 'Failed to save webhook.', 'error');
        } finally { setSaving(false); }
    };

    const handleTest = async () => {
        if (!webhookUrl) { addToast('Enter a webhook URL first.', 'error'); return; }
        setTesting(true);
        try {
            await apiService.post('/v1/ingest/webhook-test', { webhookUrl });
            addToast('Test payload delivered! Check your endpoint. ✅', 'success');
        } catch (e: any) {
            addToast(`Test failed: ${e.message}`, 'error');
        } finally { setTesting(false); }
    };

    const generateInboundKey = async () => {
        setInboundKeyLoading(true);
        try {
            const result: any = await apiService.post('/tenant/api-key/rotate', {});
            setInboundKey(result.apiKey || '');
            addToast('New inbound API key generated! Save it — it won\'t be shown again.', 'success');
        } catch (e: any) {
            addToast(e.message || 'Failed to generate key.', 'error');
        } finally { setInboundKeyLoading(false); }
    };

    return (
        <div className="space-y-6 max-w-3xl">
            {/* Inbound API Key */}
            <div className="bg-white dark:bg-brand-secondary p-6 rounded-2xl border border-slate-200 dark:border-slate-700/60 shadow-sm">
                <div className="flex items-center gap-3 mb-4">
                    <span className="text-2xl">🔑</span>
                    <div>
                        <h3 className="font-bold text-slate-900 dark:text-white">Inbound API Key</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            External CRMs use this key to push contacts into your campaigns via <code className="text-xs bg-slate-100 dark:bg-slate-800 px-1 rounded">POST /api/v1/ingest/leads</code>
                        </p>
                    </div>
                </div>

                {inboundKey ? (
                    <div className="p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-300 dark:border-amber-700 rounded-lg mb-3">
                        <p className="text-xs font-bold text-amber-700 dark:text-amber-400 mb-1">⚠️ Save this key now — it won't be shown again!</p>
                        <div className="flex items-center gap-2">
                            <code className="flex-1 text-xs font-mono bg-white dark:bg-slate-900 p-2 rounded border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 break-all">
                                {inboundKey}
                            </code>
                            <button onClick={() => { navigator.clipboard.writeText(inboundKey); addToast('Copied!', 'success'); }}
                                className="text-amber-600 hover:text-amber-800 p-1">📋</button>
                        </div>
                    </div>
                ) : null}

                <button onClick={generateInboundKey} disabled={inboundKeyLoading}
                    id="generate-inbound-key-btn"
                    className="flex items-center gap-2 bg-gradient-to-r from-indigo-500 to-violet-600 text-white text-sm font-semibold py-2.5 px-5 rounded-lg shadow hover:shadow-md transition-all disabled:opacity-60">
                    {inboundKeyLoading ? '⏳ Generating...' : '🔄 Generate New Inbound API Key'}
                </button>
            </div>

            {/* Outbound Webhook */}
            <div className="bg-white dark:bg-brand-secondary p-6 rounded-2xl border border-slate-200 dark:border-slate-700/60 shadow-sm space-y-4">
                <div className="flex items-center gap-3 mb-1">
                    <span className="text-2xl">📤</span>
                    <div>
                        <h3 className="font-bold text-slate-900 dark:text-white">Outbound Outcome Webhook</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400">We'll POST signed JSON payloads to your CRM when AI agent events occur.</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">CRM / Platform Name</label>
                        <input id="webhook-crm-name" type="text" value={crmName} onChange={e => setCrmName(e.target.value)}
                            placeholder="e.g. nksny Dialer, GoHighLevel, HubSpot"
                            className="w-full p-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 dark:text-slate-200" />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Webhook URL</label>
                        <input id="webhook-url" type="url" value={webhookUrl} onChange={e => setWebhookUrl(e.target.value)}
                            placeholder="https://your-crm.com/api/ai-outcomes"
                            className="w-full p-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 dark:text-slate-200" />
                    </div>
                </div>

                <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Signing Secret <span className="text-slate-400 font-normal">(optional — we sign payloads with HMAC-SHA256)</span>
                    </label>
                    <div className="relative">
                        <input id="webhook-secret" type={revealSecret ? 'text' : 'password'} value={secret} onChange={e => setSecret(e.target.value)}
                            placeholder="whsec_xxxxxxxxxx"
                            className="w-full pr-10 p-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 dark:text-slate-200" />
                        <button type="button" onClick={() => setRevealSecret(p => !p)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-sm">
                            {revealSecret ? '🙈' : '👁️'}
                        </button>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">Verify payloads: <code className="bg-slate-100 dark:bg-slate-800 px-1 rounded">X-Signature-256: sha256=...</code></p>
                </div>

                {/* Event Subscriptions */}
                <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">Subscribe to Events</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {WEBHOOK_EVENTS.map(({ event, description }) => (
                            <label key={event} className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors ${selectedEvents.includes(event)
                                ? 'border-indigo-400 bg-indigo-50 dark:bg-indigo-900/20'
                                : 'border-slate-200 dark:border-slate-700 hover:border-slate-300'
                                }`}>
                                <input type="checkbox" checked={selectedEvents.includes(event)}
                                    onChange={() => toggleEvent(event)}
                                    className="mt-0.5 accent-indigo-600" />
                                <div>
                                    <p className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-300">{event}</p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">{description}</p>
                                </div>
                            </label>
                        ))}
                    </div>
                </div>

                <div className="flex items-center gap-3 pt-2">
                    <button onClick={handleSave} disabled={saving}
                        id="save-webhook-btn"
                        className="flex items-center gap-2 bg-gradient-to-r from-indigo-500 to-violet-600 text-white text-sm font-semibold py-2.5 px-5 rounded-lg shadow hover:shadow-md transition-all disabled:opacity-60">
                        {saving ? '⏳ Saving...' : '💾 Save Webhook Config'}
                    </button>
                    <button onClick={handleTest} disabled={testing}
                        className="flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300 py-2.5 px-5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-indigo-400 transition-all">
                        {testing ? '⏳ Testing...' : '🧪 Send Test Payload'}
                    </button>
                </div>

                {/* Payload Schema Preview */}
                <div className="mt-2 p-3 bg-slate-900 rounded-xl">
                    <p className="text-xs text-slate-500 mb-2 font-mono">// Example call.completed payload</p>
                    <pre className="text-xs text-emerald-400 font-mono overflow-x-auto">{JSON.stringify({
                        event: 'call.completed',
                        tenantId: 'ten_abc123',
                        timestamp: new Date().toISOString(),
                        data: {
                            contactId: 'cnt_xyz789',
                            externalId: 'CRM_LEAD_001',
                            duration: 182,
                            outcome: 'appointment_booked',
                            summary: 'Contact agreed to a demo on Friday at 2pm.',
                            sentiment: 'positive',
                        }
                    }, null, 2)}</pre>
                </div>
            </div>
        </div>
    );
};

// ──────────────────────────────────────────────────────────────────────────────
// Team Management Tab
// ──────────────────────────────────────────────────────────────────────────────

const TeamTab: React.FC = () => {
    const addToast = useToast();
    const [members, setMembers] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [inviteEmail, setInviteEmail] = useState('');
    const [inviteRole, setInviteRole] = useState('agent');
    const [inviting, setInviting] = useState(false);
    const [inviteUrl, setInviteUrl] = useState('');

    useEffect(() => {
        apiService.get('/tenant/members')
            .then((data: any) => setMembers(data || []))
            .catch(console.error)
            .finally(() => setLoading(false));
    }, []);

    const handleInvite = async () => {
        if (!inviteEmail) { addToast('Enter an email address.', 'error'); return; }
        setInviting(true);
        try {
            const result: any = await apiService.post('/tenant/members/invite', { email: inviteEmail, role: inviteRole });
            addToast(`Invite sent to ${inviteEmail}! 🎉`, 'success');
            if (result.inviteUrl) setInviteUrl(result.inviteUrl);
            setInviteEmail('');
        } catch (e: any) {
            addToast(e.message || 'Invite failed.', 'error');
        } finally { setInviting(false); }
    };

    const ROLE_COLORS: Record<string, string> = {
        owner: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-400',
        admin: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400',
        manager: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-400',
        agent: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400',
        viewer: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-400',
    };

    return (
        <div className="space-y-6 max-w-3xl">
            {/* Invite Panel */}
            <div className="bg-white dark:bg-brand-secondary p-6 rounded-2xl border border-slate-200 dark:border-slate-700/60 shadow-sm">
                <h3 className="font-bold text-slate-900 dark:text-white mb-1">Invite Team Member</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
                    Add sales reps, managers, or viewers to your workspace. They'll receive an email invite.
                </p>
                <div className="flex flex-col sm:flex-row gap-3">
                    <input id="invite-email" type="email" value={inviteEmail}
                        onChange={e => setInviteEmail(e.target.value)}
                        placeholder="colleague@company.com"
                        className="flex-1 p-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 dark:text-slate-200" />
                    <select id="invite-role" value={inviteRole} onChange={e => setInviteRole(e.target.value)}
                        className="p-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 dark:text-slate-200">
                        <option value="admin">Admin</option>
                        <option value="manager">Manager</option>
                        <option value="agent">Agent</option>
                        <option value="viewer">Viewer</option>
                    </select>
                    <button onClick={handleInvite} disabled={inviting} id="send-invite-btn"
                        className="flex items-center gap-2 bg-gradient-to-r from-indigo-500 to-violet-600 text-white text-sm font-semibold py-2.5 px-5 rounded-lg shadow hover:shadow-md transition-all disabled:opacity-60">
                        {inviting ? '⏳ Sending...' : '📨 Send Invite'}
                    </button>
                </div>

                {inviteUrl && (
                    <div className="mt-3 p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-300 dark:border-amber-700 rounded-lg">
                        <p className="text-xs font-bold text-amber-700 dark:text-amber-400 mb-1">📋 Dev Mode — Invite Link:</p>
                        <div className="flex items-center gap-2">
                            <code className="flex-1 text-xs font-mono text-amber-800 dark:text-amber-200 break-all">{inviteUrl}</code>
                            <button onClick={() => { navigator.clipboard.writeText(inviteUrl); addToast('Copied!', 'success'); }}
                                className="text-amber-600 hover:text-amber-800 text-sm">📋</button>
                        </div>
                    </div>
                )}

                {/* Role descriptions */}
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                        { role: 'admin', desc: 'Full workspace access' },
                        { role: 'manager', desc: 'Manage campaigns & contacts' },
                        { role: 'agent', desc: 'View contacts & reports' },
                        { role: 'viewer', desc: 'Read-only access' },
                    ].map(({ role, desc }) => (
                        <div key={role} className="text-center p-2 rounded-lg bg-slate-50 dark:bg-slate-800">
                            <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-full mb-1 ${ROLE_COLORS[role]}`}>{role}</span>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{desc}</p>
                        </div>
                    ))}
                </div>
            </div>

            {/* Members List */}
            <div className="bg-white dark:bg-brand-secondary rounded-2xl border border-slate-200 dark:border-slate-700/60 shadow-sm overflow-hidden">
                <div className="p-4 border-b border-slate-100 dark:border-slate-700">
                    <h3 className="font-bold text-slate-900 dark:text-white">Team Members</h3>
                </div>
                {loading ? (
                    <div className="p-6 space-y-3">
                        {[1, 2, 3].map(i => <div key={i} className="h-12 bg-slate-100 dark:bg-slate-700 rounded-lg animate-pulse" />)}
                    </div>
                ) : members.length === 0 ? (
                    <div className="p-8 text-center text-slate-400 dark:text-slate-500">
                        <p className="text-2xl mb-2">👥</p>
                        <p className="text-sm">No team members yet. Invite your first team member above.</p>
                    </div>
                ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-700">
                        {members.map((m: any) => (
                            <div key={m.id || m._id} className="flex items-center justify-between p-4">
                                <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-400 to-violet-500 flex items-center justify-center text-white font-bold text-sm">
                                        {(m.user?.name || m.user?.email || '?')[0].toUpperCase()}
                                    </div>
                                    <div>
                                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{m.user?.name || '(Pending)'}</p>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">{m.user?.email}</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${ROLE_COLORS[m.role] || ROLE_COLORS.viewer}`}>{m.role}</span>
                                    <span className={`text-xs px-2 py-0.5 rounded-full ${m.status === 'active' ? 'bg-emerald-100 text-emerald-700' :
                                        m.status === 'invited' ? 'bg-amber-100 text-amber-700' :
                                            'bg-slate-100 text-slate-500'
                                        }`}>{m.status}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

// ──────────────────────────────────────────────────────────────────────────────
// Main IntegrationsHub component
// ──────────────────────────────────────────────────────────────────────────────

const IntegrationsHub: React.FC = () => {
    const [activeTab, setActiveTab] = useState<HubTab>('crm_connect');

    const tabs: { key: HubTab; label: string; icon: string; desc: string }[] = [
        { key: 'crm_connect', label: 'CRM Connect', icon: '🔌', desc: 'Connect your CRM & channels' },
        { key: 'api_keys', label: 'API Keys', icon: '🔐', desc: 'BYOK — Your AI service keys' },
        { key: 'webhooks', label: 'Webhooks', icon: '📤', desc: 'Inbound leads & outcome delivery' },
        { key: 'team', label: 'Team', icon: '👥', desc: 'Invite & manage team members' },
    ];

    return (
        <section className="space-y-6 pb-8">
            {/* Page Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Integrations Hub</h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                        Connect your AI agents to any CRM, dialer, SMS, or email platform.
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <a
                        href="/appointments"
                        className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                    >
                        📊 Google Sheets &amp; Appointments
                    </a>
                    <div className="flex items-center gap-2 text-xs bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 px-3 py-1.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        All data encrypted & isolated
                    </div>
                </div>
            </div>

            {/* Tab Bar */}
            <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-700 pb-1">
                {tabs.map(tab => (
                    <button key={tab.key} onClick={() => setActiveTab(tab.key)}
                        id={`integrations-tab-${tab.key}`}
                        className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg text-sm font-medium transition-all ${activeTab === tab.key
                            ? 'bg-white dark:bg-brand-secondary text-indigo-600 dark:text-indigo-400 border-b-2 border-indigo-500 shadow-sm'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}>
                        <span>{tab.icon}</span>
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* Tab Content */}
            <div className="mt-4">
                {activeTab === 'crm_connect' && <CrmConnectTab />}
                {activeTab === 'api_keys' && <ApiKeysTab />}
                {activeTab === 'webhooks' && <WebhooksTab />}
                {activeTab === 'team' && <TeamTab />}
            </div>
        </section>
    );
};

export default IntegrationsHub;
