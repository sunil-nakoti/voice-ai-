// [Hydrogen 4] Separated Platform SuperAdmin Portal (mirrors CloudDialer SuperAdmin architecture)
// Accessible ONLY to users with `role === 'superadmin'` via `/api/super-admin/*`.
import React, { useState, useEffect, useCallback } from 'react';
import { apiService } from '../services/apiService.ts';
import { Icon } from './Icon.tsx';
import { useToast } from '../hooks/useToast.ts';
import LlmEngineSelect from './settings/LlmEngineSelect.tsx';

type SATab = 'tenants' | 'payments' | 'plans' | 'gateways';

const STATUS_BADGES: Record<string, string> = {
    active:   'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
    past_due: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
    canceled: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
    inactive: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
};

const VOICE_BADGES: Record<string, { label: string; cls: string }> = {
    minimum_cost: { label: 'Min-Cost ($0 Vapi)', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' },
    balanced:     { label: 'Balanced ★',         cls: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300' },
    premium:      { label: 'Premium Studio',     cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' },
};

const SuperAdminPortalView: React.FC = () => {
    const addToast = useToast();
    const [activeTab, setActiveTab] = useState<SATab>('tenants');
    const [loading, setLoading] = useState(true);

    const [metrics, setMetrics] = useState<any>(null);
    const [tenants, setTenants] = useState<any[]>([]);
    const [payments, setPayments] = useState<any[]>([]);
    const [plans, setPlans] = useState<any[]>([]);
    const [voicePresets, setVoicePresets] = useState<Record<string, any>>({});
    const [gateways, setGateways] = useState<{ stripe: any; paypal: any }>({ stripe: null, paypal: null });

    // One-time secret banners (temp password & generated API key)
    const [credentialBanner, setCredentialBanner] = useState<{
        title: string;
        email?: string;
        tempPassword?: string;
        apiKey?: string;
    } | null>(null);

    // Create Client Admin Modal
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [creating, setCreating] = useState(false);
    const [createForm, setCreateForm] = useState({
        name: '',
        email: '',
        password: '',
        company: '',
        industry: 'sales',
        planTier: 'growth',
        agentLimit: 10,
        seatLimit: 10,
        voiceTier: 'balanced',
        llmProvider: 'google',
        llmModel: 'gemini-3.5-flash-lite', // [Hydrogen 4] Original: 'gemini-2.5-flash'
        ttsProvider: 'azure',
        ttsVoiceId: 'en-US-JennyNeural',
        gateway: 'manual',
        amountPaid: '',
        paymentNote: '',
    });

    // Edit Plan & Voice Tier Modal
    const [editTarget, setEditTarget] = useState<any | null>(null);
    const [editForm, setEditForm] = useState({
        planTier: 'starter',
        agentLimit: 3,
        seatLimit: 3,
        subscriptionStatus: 'active',
        voiceTier: 'balanced',
        llmProvider: 'google',
        llmModel: 'gemini-3.5-flash-lite', // [Hydrogen 4] Original: 'gemini-2.5-flash'
        ttsProvider: 'azure',
        ttsVoiceId: 'en-US-JennyNeural',
    });

    // Record Payment / Manual Billing Modal
    const [billingTarget, setBillingTarget] = useState<any | null>(null);
    const [billingForm, setBillingForm] = useState({
        gateway: 'manual',
        status: 'active',
        planTier: 'growth',
        amountPaid: '',
        addInvoice: true,
        paymentNote: '',
    });

    // Gateway Settings state
    const [stripeForm, setStripeForm] = useState({
        secretKey: '', publishableKey: '', webhookSecret: '',
        sandboxMode: true, planStarter: '', planGrowth: '', planEnterprise: '',
    });
    const [paypalForm, setPaypalForm] = useState({
        clientId: '', clientSecret: '', sandboxMode: true,
        baseUrl: 'https://api-m.sandbox.paypal.com',
        planStarter: '', planGrowth: '', planEnterprise: '',
    });
    const [savingGateway, setSavingGateway] = useState(false);

    const loadAll = useCallback(async () => {
        setLoading(true);
        try {
            const [m, t, p, pl, vp, gw]: any[] = await Promise.all([
                apiService.saGetMetrics().catch(() => null),
                apiService.saListTenants().catch(() => ({ tenants: [] })),
                apiService.saGetPayments().catch(() => ({ payments: [] })),
                apiService.saGetPlans().catch(() => ({ plans: [] })),
                apiService.saGetVoicePresets().catch(() => ({ presets: {} })),
                apiService.saGetGateways().catch(() => ({ stripe: null, paypal: null })),
            ]);
            setMetrics(m);
            setTenants(t?.tenants || []);
            setPayments(p?.payments || []);
            setPlans(pl?.plans || []);
            setVoicePresets(vp?.presets || {});
            setGateways({ stripe: gw?.stripe || null, paypal: gw?.paypal || null });
            if (gw?.stripe) {
                setStripeForm({
                    secretKey: gw.stripe.secretKey || '',
                    publishableKey: gw.stripe.publishableKey || '',
                    webhookSecret: gw.stripe.webhookSecret || '',
                    sandboxMode: gw.stripe.sandboxMode ?? true,
                    planStarter: gw.stripe.planIds?.starter || '',
                    planGrowth: gw.stripe.planIds?.growth || '',
                    planEnterprise: gw.stripe.planIds?.enterprise || '',
                });
            }
            if (gw?.paypal) {
                setPaypalForm({
                    clientId: gw.paypal.clientId || '',
                    clientSecret: gw.paypal.clientSecret || '',
                    sandboxMode: gw.paypal.sandboxMode ?? true,
                    baseUrl: gw.paypal.baseUrl || 'https://api-m.sandbox.paypal.com',
                    planStarter: gw.paypal.planIds?.starter || '',
                    planGrowth: gw.paypal.planIds?.growth || '',
                    planEnterprise: gw.paypal.planIds?.enterprise || '',
                });
            }
        } catch (err: any) {
            addToast(err.message || 'Failed to load SuperAdmin data.', 'error');
        } finally {
            setLoading(false);
        }
    }, [addToast]);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    const applyPresetToForm = (tier: string, setter: any) => {
        const preset = voicePresets[tier];
        if (!preset) {
            setter((prev: any) => ({ ...prev, voiceTier: tier }));
            return;
        }
        setter((prev: any) => ({
            ...prev,
            voiceTier: tier,
            llmProvider: preset.llmProvider,
            llmModel: preset.llmModel,
            ttsProvider: preset.ttsProvider,
            ttsVoiceId: preset.ttsVoiceId,
        }));
    };

    const handleCreateTenant = async (e: React.FormEvent) => {
        e.preventDefault();
        setCreating(true);
        try {
            const res: any = await apiService.saCreateTenant(createForm);
            addToast(res.message || 'Client Admin created!', 'success');
            setShowCreateModal(false);
            setCredentialBanner({
                title: `New Client Admin Provisioned (${res.user?.name})`,
                email: res.user?.email,
                tempPassword: res.tempPassword,
                apiKey: res.apiKey,
            });
            setCreateForm(prev => ({ ...prev, name: '', email: '', password: '', company: '', amountPaid: '', paymentNote: '' }));
            loadAll();
        } catch (err: any) {
            addToast(err.message || 'Failed to create client admin.', 'error');
        } finally {
            setCreating(false);
        }
    };

    const handleToggleSuspend = async (t: any) => {
        try {
            const next = !t.isSuspended;
            const res: any = await apiService.saToggleSuspend(t.userId, next);
            addToast(res.message || 'Status updated.', next ? 'info' : 'success');
            loadAll();
        } catch (err: any) {
            addToast(err.message || 'Action failed.', 'error');
        }
    };

    const handleHoldService = async (t: any, hold: boolean) => {
        try {
            const res: any = await apiService.saHoldService(t.userId, hold);
            addToast(res.message || 'Service hold updated.', 'info');
            loadAll();
        } catch (err: any) {
            addToast(err.message || 'Hold action failed.', 'error');
        }
    };

    const handleResetPassword = async (t: any) => {
        if (!window.confirm(`Reset password for ${t.email}? A new temporary password will be generated.`)) return;
        try {
            const res: any = await apiService.saResetPassword(t.userId);
            setCredentialBanner({
                title: `Password Reset for ${t.name}`,
                email: res.email,
                tempPassword: res.newPassword,
            });
            addToast('Password reset successfully.', 'success');
        } catch (err: any) {
            addToast(err.message || 'Reset failed.', 'error');
        }
    };

    const handleRotateKey = async (t: any) => {
        try {
            const res: any = await apiService.saRotateApiKey(t.userId);
            setCredentialBanner({
                title: `New Dialer Integration API Key for ${t.company}`,
                email: t.email,
                apiKey: res.apiKey,
            });
            addToast('API key rotated.', 'success');
            loadAll();
        } catch (err: any) {
            addToast(err.message || 'Rotation failed.', 'error');
        }
    };

    const handleDeleteTenant = async (t: any) => {
        if (!window.confirm(`PERMANENTLY DELETE "${t.company}" (${t.email}) and all its AI agents, contacts, and billing records? This cannot be undone.`)) return;
        try {
            const res: any = await apiService.saDeleteTenant(t.userId);
            addToast(res.message || 'Client deleted.', 'success');
            loadAll();
        } catch (err: any) {
            addToast(err.message || 'Delete failed.', 'error');
        }
    };

    const openEditModal = (t: any) => {
        setEditTarget(t);
        setEditForm({
            planTier: t.planTier || 'starter',
            agentLimit: t.agentLimit ?? 3,
            seatLimit: t.seatLimit ?? 3,
            subscriptionStatus: t.subscriptionStatus || 'active',
            voiceTier: t.voiceProfile?.voiceTier || 'balanced',
            llmProvider: t.voiceProfile?.llmProvider || 'google',
            // [Hydrogen 4] Original: llmModel: t.voiceProfile?.llmModel || 'gemini-2.5-flash',
            llmModel: t.voiceProfile?.llmModel || 'gemini-3.5-flash-lite',
            ttsProvider: t.voiceProfile?.ttsProvider || 'azure',
            ttsVoiceId: t.voiceProfile?.ttsVoiceId || 'en-US-JennyNeural',
        });
    };

    const handleSaveEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editTarget) return;
        try {
            await apiService.saUpdatePlan(editTarget.userId, editForm);
            addToast('Client limits & AI Voice Stack saved!', 'success');
            setEditTarget(null);
            loadAll();
        } catch (err: any) {
            addToast(err.message || 'Update failed.', 'error');
        }
    };

    const openBillingModal = (t: any) => {
        setBillingTarget(t);
        setBillingForm({
            gateway: t.paymentGateway || 'manual',
            status: 'active',
            planTier: t.planTier || 'growth',
            amountPaid: '',
            addInvoice: true,
            paymentNote: t.subscription?.paymentNote || '',
        });
    };

    const handleSaveBilling = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!billingTarget) return;
        try {
            await apiService.saUpdateBilling(billingTarget.userId, billingForm);
            addToast('Billing & invoice recorded!', 'success');
            setBillingTarget(null);
            loadAll();
        } catch (err: any) {
            addToast(err.message || 'Billing update failed.', 'error');
        }
    };

    const handleSavePlanConfig = async (plan: any) => {
        try {
            await apiService.saUpdatePlanConfig(plan.tier, plan);
            addToast(`${plan.label} plan saved & synced to tenants.`, 'success');
            loadAll();
        } catch (err: any) {
            addToast(err.message || 'Failed to update plan.', 'error');
        }
    };

    const handleSaveGateway = async (provider: 'stripe' | 'paypal') => {
        setSavingGateway(true);
        try {
            const payload = provider === 'stripe'
                ? {
                    secretKey: stripeForm.secretKey,
                    publishableKey: stripeForm.publishableKey,
                    webhookSecret: stripeForm.webhookSecret,
                    sandboxMode: stripeForm.sandboxMode,
                    planIds: { starter: stripeForm.planStarter, growth: stripeForm.planGrowth, enterprise: stripeForm.planEnterprise },
                }
                : {
                    clientId: paypalForm.clientId,
                    clientSecret: paypalForm.clientSecret,
                    sandboxMode: paypalForm.sandboxMode,
                    baseUrl: paypalForm.baseUrl,
                    planIds: { starter: paypalForm.planStarter, growth: paypalForm.planGrowth, enterprise: paypalForm.planEnterprise },
                };
            await apiService.saSaveGateway(provider, payload);
            addToast(`${provider.toUpperCase()} gateway settings encrypted & saved!`, 'success');
            loadAll();
        } catch (err: any) {
            addToast(err.message || 'Failed to save gateway.', 'error');
        } finally {
            setSavingGateway(false);
        }
    };

    const handleTestGateway = async (provider: 'stripe' | 'paypal') => {
        try {
            const res: any = await apiService.saTestGateway(provider);
            addToast(res.message || `${provider} verified!`, 'success');
            loadAll();
        } catch (err: any) {
            addToast(err.message || `${provider} connection test failed.`, 'error');
        }
    };

    return (
        <section className="space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider rounded-full bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">
                            SuperAdmin Only
                        </span>
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Platform Control Center</h2>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Create &amp; manage Client Admin workspaces, enforce suspend/billing locks, configure Stripe/PayPal gateways, and choose AI voice cost tiers per client.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={loadAll}
                        className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                        Refresh
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowCreateModal(true)}
                        className="px-4 py-2 text-xs font-bold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow flex items-center gap-1.5"
                    >
                        <Icon name="plus-square" className="h-4 w-4" /> Create Client Admin
                    </button>
                </div>
            </div>

            {/* One-Time Credentials Banner */}
            {credentialBanner && (
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-900/20 border-2 border-amber-400/70 space-y-2">
                    <div className="flex items-center justify-between">
                        <h4 className="text-sm font-bold text-amber-900 dark:text-amber-200">🔑 {credentialBanner.title}</h4>
                        <button type="button" onClick={() => setCredentialBanner(null)} className="text-xs text-amber-700 dark:text-amber-300 font-bold">✕ Dismiss</button>
                    </div>
                    {credentialBanner.email && (
                        <p className="text-xs text-amber-900 dark:text-amber-100">
                            Login Email: <code className="bg-white/80 dark:bg-slate-900 px-2 py-0.5 rounded font-mono">{credentialBanner.email}</code>
                        </p>
                    )}
                    {credentialBanner.tempPassword && (
                        <div className="flex items-center gap-2 text-xs">
                            <span className="text-amber-900 dark:text-amber-100">Password:</span>
                            <code className="bg-white/80 dark:bg-slate-900 px-2 py-0.5 rounded font-mono">{credentialBanner.tempPassword}</code>
                            <button type="button" onClick={() => { navigator.clipboard.writeText(credentialBanner.tempPassword!); addToast('Password copied!', 'success'); }} className="px-2 py-0.5 bg-amber-600 text-white rounded text-[11px]">Copy</button>
                        </div>
                    )}
                    {credentialBanner.apiKey && (
                        <div className="flex items-center gap-2 text-xs">
                            <span className="text-amber-900 dark:text-amber-100">Dialer X-Api-Key:</span>
                            <code className="bg-white/80 dark:bg-slate-900 px-2 py-0.5 rounded font-mono break-all">{credentialBanner.apiKey}</code>
                            <button type="button" onClick={() => { navigator.clipboard.writeText(credentialBanner.apiKey!); addToast('API Key copied!', 'success'); }} className="px-2 py-0.5 bg-amber-600 text-white rounded text-[11px]">Copy</button>
                        </div>
                    )}
                </div>
            )}

            {/* KPI Cards */}
            {metrics && (
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                    <div className="bg-white dark:bg-brand-secondary p-4 rounded-xl border border-slate-200 dark:border-slate-700/60">
                        <p className="text-xs text-slate-500">Client Admins</p>
                        <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{metrics.totalAdmins}</p>
                        <p className="text-[11px] text-emerald-500">{metrics.activeAdmins} active</p>
                    </div>
                    <div className="bg-white dark:bg-brand-secondary p-4 rounded-xl border border-slate-200 dark:border-slate-700/60">
                        <p className="text-xs text-slate-500">Monthly Recurring (MRR)</p>
                        <p className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">${metrics.mrr}</p>
                        <p className="text-[11px] text-slate-400">Active plans</p>
                    </div>
                    <div className="bg-white dark:bg-brand-secondary p-4 rounded-xl border border-slate-200 dark:border-slate-700/60">
                        <p className="text-xs text-slate-500">Suspended / Past Due</p>
                        <p className="text-2xl font-bold text-red-500 mt-1">{metrics.suspendedAdmins}</p>
                        <p className="text-[11px] text-amber-500">{metrics.pastDueAdmins} past due</p>
                    </div>
                    <div className="bg-white dark:bg-brand-secondary p-4 rounded-xl border border-slate-200 dark:border-slate-700/60">
                        <p className="text-xs text-slate-500">Total AI Agents</p>
                        <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{metrics.totalAgents}</p>
                        <p className="text-[11px] text-slate-400">{metrics.totalVoipMinutes} VoIP mins</p>
                    </div>
                    <div className="bg-white dark:bg-brand-secondary p-4 rounded-xl border border-slate-200 dark:border-slate-700/60">
                        <p className="text-xs text-slate-500">Voice Tiers Mix</p>
                        <div className="text-[11px] mt-1.5 space-y-0.5 text-slate-600 dark:text-slate-300">
                            <div>Min-Cost: <strong>{metrics.voiceTierCounts?.minimum_cost || 0}</strong></div>
                            <div>Balanced: <strong>{metrics.voiceTierCounts?.balanced || 0}</strong></div>
                            <div>Premium: <strong>{metrics.voiceTierCounts?.premium || 0}</strong></div>
                        </div>
                    </div>
                </div>
            )}

            {/* Navigation Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-700 pb-2">
                {([
                    ['tenants', 'Client Workspaces & Voice Tiers'],
                    ['payments', 'Payments & Invoices'],
                    ['plans', 'Plans & Pricing'],
                    ['gateways', 'Stripe & PayPal Gateways'],
                ] as [SATab, string][]).map(([id, label]) => (
                    <button
                        key={id}
                        type="button"
                        onClick={() => setActiveTab(id)}
                        className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors ${
                            activeTab === id
                                ? 'bg-indigo-600 text-white'
                                : 'bg-white dark:bg-brand-secondary text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {loading ? (
                <div className="h-64 rounded-xl bg-white dark:bg-brand-secondary animate-pulse" />
            ) : activeTab === 'tenants' ? (
                <div className="bg-white dark:bg-brand-secondary rounded-xl border border-slate-200 dark:border-slate-700/60 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 uppercase text-[11px]">
                            <tr>
                                <th className="p-3">Client / Workspace</th>
                                <th className="p-3">Plan &amp; Quota</th>
                                <th className="p-3">AI Voice Stack Tier</th>
                                <th className="p-3">Billing &amp; Status</th>
                                <th className="p-3">API Key</th>
                                <th className="p-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                            {tenants.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="p-8 text-center text-slate-400">
                                        No client admin workspaces yet. Click <strong>Create Client Admin</strong> above to provision one.
                                    </td>
                                </tr>
                            ) : tenants.map((t) => {
                                const vt = t.voiceProfile?.voiceTier || 'balanced';
                                const vBadge = VOICE_BADGES[vt] || VOICE_BADGES.balanced;
                                return (
                                    <tr key={t.userId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                        <td className="p-3">
                                            <div className="font-bold text-slate-900 dark:text-white">{t.company}</div>
                                            <div className="text-slate-500">{t.name} · {t.email}</div>
                                        </td>
                                        <td className="p-3">
                                            <span className="font-bold uppercase text-indigo-600 dark:text-indigo-400">{t.planTier}</span>
                                            <div className="text-slate-500">{t.agentCount} / {t.agentLimit === -1 ? '∞' : t.agentLimit} agents</div>
                                        </td>
                                        <td className="p-3">
                                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${vBadge.cls}`}>
                                                {vBadge.label}
                                            </span>
                                            <div className="text-[11px] text-slate-400 mt-0.5">
                                                {t.voiceProfile?.llmProvider}/{t.voiceProfile?.llmModel} · {t.voiceProfile?.ttsProvider}
                                            </div>
                                        </td>
                                        <td className="p-3">
                                            <div className="flex flex-wrap gap-1">
                                                <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${STATUS_BADGES[t.subscriptionStatus] || STATUS_BADGES.inactive}`}>
                                                    {t.subscriptionStatus} ({t.paymentGateway})
                                                </span>
                                                {t.isSuspended && (
                                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-600 text-white">SUSPENDED</span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="p-3 font-mono text-[11px] text-slate-500">
                                            {t.apiKeyPrefix ? `${t.apiKeyPrefix}...` : 'Not set'}
                                        </td>
                                        <td className="p-3 text-right">
                                            <div className="flex flex-wrap justify-end gap-1.5">
                                                <button type="button" onClick={() => openEditModal(t)} className="px-2 py-1 rounded bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300 font-semibold">Edit/Voice</button>
                                                <button type="button" onClick={() => openBillingModal(t)} className="px-2 py-1 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 font-semibold">Billing</button>
                                                <button type="button" onClick={() => handleRotateKey(t)} className="px-2 py-1 rounded bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 font-semibold">Rotate Key</button>
                                                <button type="button" onClick={() => handleResetPassword(t)} className="px-2 py-1 rounded bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200 font-semibold">Reset PW</button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleToggleSuspend(t)}
                                                    className={`px-2 py-1 rounded font-semibold ${t.isSuspended ? 'bg-emerald-600 text-white' : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'}`}
                                                >
                                                    {t.isSuspended ? 'Reactivate' : 'Suspend'}
                                                </button>
                                                <button type="button" onClick={() => handleDeleteTenant(t)} className="px-2 py-1 rounded bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300 font-semibold">Delete</button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            ) : activeTab === 'payments' ? (
                <div className="bg-white dark:bg-brand-secondary rounded-xl border border-slate-200 dark:border-slate-700/60 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 uppercase text-[11px]">
                            <tr>
                                <th className="p-3">Client</th>
                                <th className="p-3">Plan / Gateway</th>
                                <th className="p-3">Status</th>
                                <th className="p-3">Last Paid</th>
                                <th className="p-3">Note</th>
                                <th className="p-3 text-right">Billing Controls</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                            {payments.map((p) => (
                                <tr key={p._id}>
                                    <td className="p-3">
                                        <div className="font-bold text-slate-900 dark:text-white">{p.company || p.name}</div>
                                        <div className="text-slate-500">{p.email}</div>
                                    </td>
                                    <td className="p-3">
                                        <span className="uppercase font-bold">{p.planTier}</span> · {p.paymentGateway}
                                    </td>
                                    <td className="p-3">
                                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${STATUS_BADGES[p.subscriptionStatus] || STATUS_BADGES.inactive}`}>
                                            {p.subscriptionStatus}
                                        </span>
                                        {p.overduedays > 0 && <span className="ml-1 text-red-500 font-bold">({p.overduedays}d overdue)</span>}
                                    </td>
                                    <td className="p-3">
                                        {p.lastAmount != null ? `$${(p.lastAmount / 100).toFixed(2)}` : '—'}
                                        {p.lastPaidAt && <div className="text-[11px] text-slate-400">{new Date(p.lastPaidAt).toLocaleDateString()}</div>}
                                    </td>
                                    <td className="p-3 text-slate-500">{p.subscription?.paymentNote || '—'}</td>
                                    <td className="p-3 text-right space-x-1.5">
                                        <button type="button" onClick={() => openBillingModal({ ...p, userId: p._id })} className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold">Record Payment</button>
                                        <button
                                            type="button"
                                            onClick={() => handleHoldService({ userId: p._id }, !p.isSuspended)}
                                            className="px-2.5 py-1 rounded bg-amber-600 text-white font-semibold"
                                        >
                                            {p.isSuspended ? 'Release Hold' : 'Hold Service'}
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : activeTab === 'plans' ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {plans.map((plan, idx) => (
                        <div key={plan.tier} className="bg-white dark:bg-brand-secondary p-5 rounded-xl border border-slate-200 dark:border-slate-700/60 space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold uppercase text-indigo-500">{plan.tier}</span>
                                <button type="button" onClick={() => handleSavePlanConfig(plan)} className="px-3 py-1 bg-indigo-600 text-white text-xs font-bold rounded-lg">Save Plan</button>
                            </div>
                            <div>
                                <label className="text-[11px] text-slate-400">Display Label</label>
                                <input
                                    type="text"
                                    value={plan.label}
                                    onChange={(e) => {
                                        const next = [...plans];
                                        next[idx] = { ...plan, label: e.target.value };
                                        setPlans(next);
                                    }}
                                    className="w-full p-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className="text-[11px] text-slate-400">Monthly Price ($)</label>
                                    <input
                                        type="number"
                                        value={plan.price}
                                        onChange={(e) => {
                                            const next = [...plans];
                                            next[idx] = { ...plan, price: Number(e.target.value) };
                                            setPlans(next);
                                        }}
                                        className="w-full p-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600"
                                    />
                                </div>
                                <div>
                                    <label className="text-[11px] text-slate-400">Max AI Agents</label>
                                    <input
                                        type="number"
                                        value={plan.maxAgents}
                                        onChange={(e) => {
                                            const val = Number(e.target.value);
                                            const next = [...plans];
                                            const nextFeatures = Array.isArray(plan.features)
                                                ? plan.features.map((f: any) => {
                                                    const txt = String(f?.text || '');
                                                    if (/\bagents?\b/i.test(txt) && !/\bminutes?\b/i.test(txt) && /\d+/.test(txt)) {
                                                        return { ...f, text: txt.replace(/\d+/, String(val)) };
                                                    }
                                                    return f;
                                                })
                                                : [];
                                            next[idx] = { ...plan, maxAgents: val, features: nextFeatures };
                                            setPlans(next);
                                        }}
                                        className="w-full p-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="text-[11px] text-slate-400">Default AI Voice Stack</label>
                                <select
                                    value={plan.defaultVoiceTier || 'balanced'}
                                    onChange={(e) => {
                                        const next = [...plans];
                                        next[idx] = { ...plan, defaultVoiceTier: e.target.value };
                                        setPlans(next);
                                    }}
                                    className="w-full p-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600"
                                >
                                    <option value="minimum_cost">Minimum-Cost ($0 Vapi / Gemini + Polly)</option>
                                    {/* [Hydrogen 4] Original: Balanced ★ (Vapi + Gemini 2.5 Flash + Azure/Deepgram) */}
                                    <option value="balanced">Balanced ★ (Vapi + Gemini 3.5 Flash-Lite + Azure/Deepgram)</option>
                                    <option value="premium">Premium (Vapi + GPT-4o + ElevenLabs)</option>
                                </select>
                            </div>
                            <div>
                                <label className="text-[11px] text-slate-400">Tagline</label>
                                <input
                                    type="text"
                                    value={plan.tagline || ''}
                                    onChange={(e) => {
                                        const next = [...plans];
                                        next[idx] = { ...plan, tagline: e.target.value };
                                        setPlans(next);
                                    }}
                                    className="w-full p-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600"
                                />
                            </div>
                            <div className="space-y-1.5 pt-1 border-t border-slate-200 dark:border-slate-700/60">
                                <div className="flex items-center justify-between">
                                    <label className="text-[11px] font-semibold text-slate-400">Plan Card Feature Bullets</label>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const next = [...plans];
                                            next[idx] = {
                                                ...plan,
                                                features: [...(plan.features || []), { text: 'New Feature', included: true }],
                                            };
                                            setPlans(next);
                                        }}
                                        className="text-[11px] font-bold text-indigo-500 hover:underline"
                                    >
                                        + Add
                                    </button>
                                </div>
                                <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                                    {(plan.features || []).map((feat: any, fIdx: number) => (
                                        <div key={fIdx} className="flex items-center gap-1.5">
                                            <input
                                                type="checkbox"
                                                checked={feat.included !== false}
                                                onChange={(e) => {
                                                    const next = [...plans];
                                                    const nextF = [...(plan.features || [])];
                                                    nextF[fIdx] = { ...feat, included: e.target.checked };
                                                    next[idx] = { ...plan, features: nextF };
                                                    setPlans(next);
                                                }}
                                                title="Included on plan"
                                            />
                                            <input
                                                type="text"
                                                value={feat.text || ''}
                                                onChange={(e) => {
                                                    const next = [...plans];
                                                    const nextF = [...(plan.features || [])];
                                                    nextF[fIdx] = { ...feat, text: e.target.value };
                                                    next[idx] = { ...plan, features: nextF };
                                                    setPlans(next);
                                                }}
                                                className="flex-1 p-1.5 text-[11px] rounded bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const next = [...plans];
                                                    next[idx] = {
                                                        ...plan,
                                                        features: (plan.features || []).filter((_: any, i: number) => i !== fIdx),
                                                    };
                                                    setPlans(next);
                                                }}
                                                className="text-xs text-rose-500 px-1"
                                                title="Remove bullet"
                                            >
                                                ✕
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Stripe Config */}
                    <div className="bg-white dark:bg-brand-secondary p-5 rounded-xl border border-slate-200 dark:border-slate-700/60 space-y-3">
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="text-base font-bold text-slate-900 dark:text-white">💳 Stripe Gateway</h3>
                                <p className="text-[11px] text-slate-500">
                                    Webhook URL: <code className="bg-slate-100 dark:bg-slate-800 px-1 rounded">/api/saas-payments/webhook/stripe</code>
                                </p>
                            </div>
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${gateways.stripe?.configured ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                {gateways.stripe?.configured ? 'Configured' : 'Not Configured'}
                            </span>
                        </div>
                        <input type="password" value={stripeForm.secretKey} onChange={e => setStripeForm(p => ({ ...p, secretKey: e.target.value }))} placeholder="Stripe Secret Key (sk_test_... / sk_live_...)" className="w-full p-2.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
                        <input type="text" value={stripeForm.publishableKey} onChange={e => setStripeForm(p => ({ ...p, publishableKey: e.target.value }))} placeholder="Publishable Key (pk_test_...)" className="w-full p-2.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
                        <input type="password" value={stripeForm.webhookSecret} onChange={e => setStripeForm(p => ({ ...p, webhookSecret: e.target.value }))} placeholder="Webhook Signing Secret (whsec_...)" className="w-full p-2.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
                        <div className="grid grid-cols-3 gap-2">
                            <input type="text" value={stripeForm.planStarter} onChange={e => setStripeForm(p => ({ ...p, planStarter: e.target.value }))} placeholder="Starter price_id (opt)" className="p-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
                            <input type="text" value={stripeForm.planGrowth} onChange={e => setStripeForm(p => ({ ...p, planGrowth: e.target.value }))} placeholder="Growth price_id (opt)" className="p-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
                            <input type="text" value={stripeForm.planEnterprise} onChange={e => setStripeForm(p => ({ ...p, planEnterprise: e.target.value }))} placeholder="Enterprise price_id" className="p-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
                        </div>
                        <div className="flex gap-2">
                            <button type="button" disabled={savingGateway} onClick={() => handleSaveGateway('stripe')} className="px-4 py-2 bg-indigo-600 text-white text-xs font-bold rounded-lg">Save Stripe</button>
                            <button type="button" onClick={() => handleTestGateway('stripe')} className="px-4 py-2 bg-slate-200 dark:bg-slate-700 text-xs font-bold rounded-lg">Test Connection</button>
                        </div>
                    </div>

                    {/* PayPal Config */}
                    <div className="bg-white dark:bg-brand-secondary p-5 rounded-xl border border-slate-200 dark:border-slate-700/60 space-y-3">
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="text-base font-bold text-slate-900 dark:text-white">🅿️ PayPal Subscriptions</h3>
                                <p className="text-[11px] text-slate-500">Encrypted Client ID &amp; Secret stored safely in MongoDB</p>
                            </div>
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${gateways.paypal?.configured ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                {gateways.paypal?.configured ? 'Configured' : 'Not Configured'}
                            </span>
                        </div>
                        <input type="password" value={paypalForm.clientId} onChange={e => setPaypalForm(p => ({ ...p, clientId: e.target.value }))} placeholder="PayPal Client ID" className="w-full p-2.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
                        <input type="password" value={paypalForm.clientSecret} onChange={e => setPaypalForm(p => ({ ...p, clientSecret: e.target.value }))} placeholder="PayPal Client Secret" className="w-full p-2.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
                        <input type="text" value={paypalForm.baseUrl} onChange={e => setPaypalForm(p => ({ ...p, baseUrl: e.target.value }))} placeholder="PayPal API Base URL" className="w-full p-2.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
                        <div className="flex gap-2">
                            <button type="button" disabled={savingGateway} onClick={() => handleSaveGateway('paypal')} className="px-4 py-2 bg-indigo-600 text-white text-xs font-bold rounded-lg">Save PayPal</button>
                            <button type="button" onClick={() => handleTestGateway('paypal')} className="px-4 py-2 bg-slate-200 dark:bg-slate-700 text-xs font-bold rounded-lg">Test Connection</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Create Client Admin Modal */}
            {showCreateModal && (
                <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
                    <form onSubmit={handleCreateTenant} className="bg-white dark:bg-brand-secondary w-full max-w-xl rounded-2xl p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-700 max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Create Client Admin Workspace</h3>
                            <button type="button" onClick={() => setShowCreateModal(false)} className="text-slate-400 font-bold">✕</button>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <input type="text" required value={createForm.name} onChange={e => setCreateForm(p => ({ ...p, name: e.target.value }))} placeholder="Admin Name" className="p-2.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
                            <input type="text" value={createForm.company} onChange={e => setCreateForm(p => ({ ...p, company: e.target.value }))} placeholder="Company Name" className="p-2.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <input type="email" required value={createForm.email} onChange={e => setCreateForm(p => ({ ...p, email: e.target.value }))} placeholder="Admin Email" className="p-2.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
                            <input type="text" value={createForm.password} onChange={e => setCreateForm(p => ({ ...p, password: e.target.value }))} placeholder="Password (leave empty to auto-generate)" className="p-2.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                            <div>
                                <label className="text-[11px] text-slate-400">Plan Tier</label>
                                <select value={createForm.planTier} onChange={e => setCreateForm(p => ({ ...p, planTier: e.target.value }))} className="w-full p-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600">
                                    <option value="starter">Starter</option>
                                    <option value="growth">Growth</option>
                                    <option value="enterprise">Enterprise</option>
                                </select>
                            </div>
                            <div>
                                <label className="text-[11px] text-slate-400">Agent Limit (-1 = ∞)</label>
                                <input type="number" value={createForm.agentLimit} onChange={e => setCreateForm(p => ({ ...p, agentLimit: Number(e.target.value) }))} className="w-full p-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
                            </div>
                            <div>
                                <label className="text-[11px] text-slate-400">Payment Gateway</label>
                                <select value={createForm.gateway} onChange={e => setCreateForm(p => ({ ...p, gateway: e.target.value }))} className="w-full p-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600">
                                    <option value="manual">Manual / Invoice</option>
                                    <option value="cash">Cash</option>
                                    <option value="bank_transfer">Bank Transfer</option>
                                    <option value="crypto">Crypto</option>
                                    <option value="stripe">Stripe</option>
                                    <option value="paypal">PayPal</option>
                                </select>
                            </div>
                        </div>

                        {/* Voice Stack Tier */}
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">AI Voice Stack Tier for this Client</label>
                            <div className="grid grid-cols-3 gap-2">
                                {[
                                    ['balanced', 'Balanced ★ (~75% off)'],
                                    ['minimum_cost', 'Min-Cost ($0 Vapi)'],
                                    ['premium', 'Premium (11Labs/GPT-4o)'],
                                ].map(([vt, label]) => (
                                    <button
                                        key={vt}
                                        type="button"
                                        onClick={() => applyPresetToForm(vt, setCreateForm)}
                                        className={`p-2 rounded-lg text-[11px] font-bold border ${createForm.voiceTier === vt ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-200' : 'border-slate-300 dark:border-slate-600'}`}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                            <div className="pt-1">
                                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">LLM Engine / Gemini Model</label>
                                <LlmEngineSelect
                                    llmProvider={createForm.llmProvider}
                                    llmModel={createForm.llmModel}
                                    onChange={(llmProvider, llmModel) => setCreateForm(p => ({ ...p, llmProvider, llmModel }))}
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <input type="number" step="0.01" value={createForm.amountPaid} onChange={e => setCreateForm(p => ({ ...p, amountPaid: e.target.value }))} placeholder="Initial Payment Received ($) (optional)" className="p-2.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
                            <input type="text" value={createForm.paymentNote} onChange={e => setCreateForm(p => ({ ...p, paymentNote: e.target.value }))} placeholder="Receipt / Payment Note (optional)" className="p-2.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={() => setShowCreateModal(false)} className="px-4 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-600">Cancel</button>
                            <button type="submit" disabled={creating} className="px-5 py-2 text-xs font-bold rounded-lg bg-indigo-600 text-white">{creating ? 'Provisioning...' : 'Provision Admin & API Key'}</button>
                        </div>
                    </form>
                </div>
            )}

            {/* Edit Plan & Voice Tier Modal */}
            {editTarget && (
                <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
                    <form onSubmit={handleSaveEdit} className="bg-white dark:bg-brand-secondary w-full max-w-lg rounded-2xl p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-700">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Edit Plan &amp; Voice Stack — {editTarget.company}</h3>
                            <button type="button" onClick={() => setEditTarget(null)} className="text-slate-400 font-bold">✕</button>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                            <div>
                                <label className="text-[11px] text-slate-400">Plan Tier</label>
                                <select value={editForm.planTier} onChange={e => setEditForm(p => ({ ...p, planTier: e.target.value }))} className="w-full p-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600">
                                    <option value="starter">Starter</option>
                                    <option value="growth">Growth</option>
                                    <option value="enterprise">Enterprise</option>
                                </select>
                            </div>
                            <div>
                                <label className="text-[11px] text-slate-400">Agent Limit</label>
                                <input type="number" value={editForm.agentLimit} onChange={e => setEditForm(p => ({ ...p, agentLimit: Number(e.target.value) }))} className="w-full p-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
                            </div>
                            <div>
                                <label className="text-[11px] text-slate-400">Seat Limit</label>
                                <input type="number" value={editForm.seatLimit} onChange={e => setEditForm(p => ({ ...p, seatLimit: Number(e.target.value) }))} className="w-full p-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">AI Voice Cost Stack</label>
                            <div className="grid grid-cols-3 gap-2">
                                {(['balanced', 'minimum_cost', 'premium'] as const).map(vt => (
                                    <button
                                        key={vt}
                                        type="button"
                                        onClick={() => applyPresetToForm(vt, setEditForm)}
                                        className={`p-2 rounded-lg text-xs font-bold border ${editForm.voiceTier === vt ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-200' : 'border-slate-300 dark:border-slate-600'}`}
                                    >
                                        {vt === 'balanced' ? 'Balanced ★' : vt === 'minimum_cost' ? 'Min-Cost ($0 Vapi)' : 'Premium'}
                                    </button>
                                ))}
                            </div>
                            <div className="grid grid-cols-2 gap-2 pt-1">
                                {/* [Hydrogen 4] Replaced static select with shared LlmEngineSelect */}
                                <LlmEngineSelect
                                    llmProvider={editForm.llmProvider}
                                    llmModel={editForm.llmModel}
                                    onChange={(llmProvider, llmModel) => setEditForm(p => ({ ...p, llmProvider, llmModel }))}
                                />
                                <select value={editForm.ttsProvider} onChange={e => setEditForm(p => ({ ...p, ttsProvider: e.target.value }))} className="p-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 self-start">
                                    <option value="azure">Azure Neural TTS</option>
                                    <option value="deepgram">Deepgram Aura TTS</option>
                                    <option value="playht">PlayHT TTS</option>
                                    <option value="twilio_polly">Twilio Polly ($0 Vapi)</option>
                                    <option value="11labs">ElevenLabs Studio</option>
                                </select>
                            </div>
                        </div>

                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setEditTarget(null)} className="px-4 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-600">Cancel</button>
                            <button type="submit" className="px-4 py-2 text-xs font-bold rounded-lg bg-indigo-600 text-white">Save Changes</button>
                        </div>
                    </form>
                </div>
            )}

            {/* Billing / Manual Payment Modal */}
            {billingTarget && (
                <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
                    <form onSubmit={handleSaveBilling} className="bg-white dark:bg-brand-secondary w-full max-w-md rounded-2xl p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-700">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Record Payment — {billingTarget.company || billingTarget.name}</h3>
                            <button type="button" onClick={() => setBillingTarget(null)} className="text-slate-400 font-bold">✕</button>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <select value={billingForm.gateway} onChange={e => setBillingForm(p => ({ ...p, gateway: e.target.value }))} className="p-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600">
                                <option value="manual">Manual</option>
                                <option value="cash">Cash</option>
                                <option value="bank_transfer">Bank Transfer</option>
                                <option value="crypto">Crypto</option>
                                <option value="stripe">Stripe</option>
                                <option value="paypal">PayPal</option>
                            </select>
                            <select value={billingForm.status} onChange={e => setBillingForm(p => ({ ...p, status: e.target.value }))} className="p-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600">
                                <option value="active">Active (Unlock Access)</option>
                                <option value="past_due">Past Due</option>
                                <option value="canceled">Canceled</option>
                                <option value="inactive">Inactive</option>
                            </select>
                        </div>
                        <input type="number" step="0.01" value={billingForm.amountPaid} onChange={e => setBillingForm(p => ({ ...p, amountPaid: e.target.value }))} placeholder="Amount Paid (USD)" className="w-full p-2.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
                        <input type="text" value={billingForm.paymentNote} onChange={e => setBillingForm(p => ({ ...p, paymentNote: e.target.value }))} placeholder="Invoice reference / transaction note" className="w-full p-2.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600" />
                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setBillingTarget(null)} className="px-4 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-600">Cancel</button>
                            <button type="submit" className="px-4 py-2 text-xs font-bold rounded-lg bg-emerald-600 text-white">Save Billing</button>
                        </div>
                    </form>
                </div>
            )}
        </section>
    );
};

export default SuperAdminPortalView;
