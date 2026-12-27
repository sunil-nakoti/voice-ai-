// [Hydrogen 4] Public Paid Checkout & Provisioning Page (replaces insecure open self-registration)
import React, { useState, useEffect } from 'react';
import { apiService } from '../services/apiService.ts';
import { Icon } from './Icon.tsx';

interface PricingCheckoutPageProps {
    appName: string;
    onSwitchToLogin: () => void;
}

const PricingCheckoutPage: React.FC<PricingCheckoutPageProps> = ({ appName, onSwitchToLogin }) => {
    const [plans, setPlans] = useState<any[]>([]);
    const [voicePresets, setVoicePresets] = useState<Record<string, any>>({});
    const [stripeEnabled, setStripeEnabled] = useState(false);
    const [loading, setLoading] = useState(true);

    const [selectedTier, setSelectedTier] = useState('growth');
    const [selectedVoiceTier, setSelectedVoiceTier] = useState('balanced');
    const [name, setName] = useState('');
    const [company, setCompany] = useState('');
    const [email, setEmail] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [provisionedInfo, setProvisionedInfo] = useState<{ email: string; tempPassword?: string } | null>(null);

    useEffect(() => {
        // Check returning Stripe checkout session
        const hashQuery = window.location.hash.includes('?') ? window.location.hash.split('?')[1] : window.location.search.slice(1);
        const params = new URLSearchParams(hashQuery);
        const sessionId = params.get('session_id');
        if (params.get('checkout') === 'success' && sessionId) {
            apiService.verifySaasCheckoutSession(sessionId)
                .then((res: any) => {
                    if (res?.email) {
                        setProvisionedInfo({ email: res.email, tempPassword: res.tempPassword });
                    }
                })
                .catch((err: any) => setError(err.message || 'Could not verify payment session.'));
        }

        apiService.getPublicPlans()
            .then((res: any) => {
                setPlans(res?.plans || []);
                setVoicePresets(res?.voicePresets || {});
                setStripeEnabled(!!res?.gateways?.stripe?.enabled);
            })
            .catch(() => { })
            .finally(() => setLoading(false));
    }, []);

    const handleSubscribe = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setSubmitting(true);
        try {
            const res: any = await apiService.createSaasCheckoutSession({
                planTier: selectedTier,
                voiceTier: selectedVoiceTier,
                name,
                company,
                email,
            });
            if (res?.url) {
                window.location.href = res.url;
            } else {
                setError('Checkout URL unavailable. Contact Super Admin.');
            }
        } catch (err: any) {
            setError(err.message || 'Checkout initialization failed.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-950 text-white py-10 px-4">
            <div className="max-w-5xl mx-auto space-y-8">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-indigo-500/20 rounded-xl border border-indigo-500/40">
                            <Icon name="robot" className="h-7 w-7 text-indigo-400" />
                        </div>
                        <div>
                            {/* [Hydrogen 4] Original: <h1 className="text-2xl font-bold">{appName || 'Agent Simulator'}</h1> */}
                            <h1 className="text-2xl font-bold">{appName || 'VoiceAgent'}</h1>
                            <p className="text-xs text-slate-400">Enterprise AI Voice &amp; NovaDial Automation</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onSwitchToLogin}
                        className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold border border-slate-700"
                    >
                        ← Back to Sign In
                    </button>
                </div>

                {provisionedInfo && (
                    <div className="p-5 rounded-2xl bg-emerald-900/30 border border-emerald-500/50 space-y-2">
                        <h2 className="text-lg font-bold text-emerald-300">Workspace Provisioned Successfully!</h2>
                        <p className="text-sm text-slate-200">
                            Email: <code className="bg-slate-900 px-2 py-0.5 rounded">{provisionedInfo.email}</code>
                            {provisionedInfo.tempPassword && (
                                <> · Temporary Password: <code className="bg-slate-900 px-2 py-0.5 rounded">{provisionedInfo.tempPassword}</code></>
                            )}
                        </p>
                        <button
                            type="button"
                            onClick={onSwitchToLogin}
                            className="mt-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-sm font-bold"
                        >
                            Sign In Now →
                        </button>
                    </div>
                )}

                <div className="text-center space-y-2">
                    <h2 className="text-3xl font-extrabold">Choose Your Plan &amp; AI Voice Stack</h2>
                    <p className="text-sm text-slate-400">
                        Open free registration is disabled for platform security. Subscribe via Stripe or request provisioning from the Platform Super Admin.
                    </p>
                </div>

                {loading ? (
                    <div className="h-64 rounded-2xl bg-slate-900 animate-pulse" />
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        {plans.map((p) => {
                            const selected = selectedTier === p.tier;
                            return (
                                <button
                                    key={p.tier}
                                    type="button"
                                    onClick={() => {
                                        setSelectedTier(p.tier);
                                        if (p.defaultVoiceTier) setSelectedVoiceTier(p.defaultVoiceTier);
                                    }}
                                    className={`text-left p-6 rounded-2xl border-2 transition-all flex flex-col justify-between ${selected
                                        ? 'border-indigo-500 bg-indigo-950/40 shadow-xl shadow-indigo-500/10'
                                        : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
                                        }`}
                                >
                                    <div>
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-lg font-bold">{p.label}</span>
                                            {p.featured && (
                                                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-600 text-white">
                                                    Popular
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex items-baseline gap-1 my-3">
                                            <span className="text-3xl font-extrabold">${p.price}</span>
                                            <span className="text-xs text-slate-400">/month</span>
                                        </div>
                                        <p className="text-xs text-slate-400 mb-4">{p.tagline}</p>
                                        <ul className="space-y-2 text-xs">
                                            {(p.features || []).map((f: any, idx: number) => {
                                                const rawText = String(f.text || '');
                                                const displayText = (p.maxAgents && /\bagents?\b/i.test(rawText) && !/\bminutes?\b/i.test(rawText) && /\d+/.test(rawText))
                                                    ? rawText.replace(/\d+/, String(p.maxAgents))
                                                    : rawText;
                                                return (
                                                    <li key={idx} className={f.included ? 'text-slate-200' : 'text-slate-500 line-through'}>
                                                        {f.included ? '✓' : '✕'} {displayText}
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </div>
                                    <div className={`mt-5 py-2 text-center rounded-xl text-xs font-bold ${selected ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'
                                        }`}>
                                        {selected ? 'Selected Plan ✓' : 'Select Plan'}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                )}

                <form onSubmit={handleSubscribe} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-2xl mx-auto space-y-4">
                    <h3 className="text-lg font-bold">Workspace Details &amp; Preferred Voice Stack</h3>

                    {error && (
                        <div className="p-3 rounded-xl bg-red-900/30 border border-red-500/40 text-red-300 text-xs">{error}</div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                            type="text"
                            required
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Your Full Name"
                            className="p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                        />
                        <input
                            type="text"
                            required
                            value={company}
                            onChange={(e) => setCompany(e.target.value)}
                            placeholder="Company / Agency Name"
                            className="p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                        />
                    </div>
                    <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Work Email (receives admin login)"
                        className="w-full p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                    />

                    <div>
                        <label className="block text-xs font-semibold text-slate-400 mb-1.5">Default AI Voice Cost Tier</label>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {Object.entries(voicePresets).map(([key, preset]: any) => (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => setSelectedVoiceTier(key)}
                                    className={`p-3 rounded-xl border text-left text-xs ${selectedVoiceTier === key
                                        ? 'border-emerald-500 bg-emerald-950/30 text-white'
                                        : 'border-slate-700 bg-slate-950 text-slate-400'
                                        }`}
                                >
                                    <div className="font-bold">{preset.label}</div>
                                    <div className="text-[11px] text-emerald-400 mt-0.5">{preset.estimatedCostPerMin}</div>
                                </button>
                            ))}
                        </div>
                    </div>

                    {stripeEnabled ? (
                        <button
                            type="submit"
                            disabled={submitting}
                            className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold text-sm disabled:opacity-50"
                        >
                            {submitting ? 'Redirecting to Stripe Checkout...' : 'Continue to Stripe Checkout →'}
                        </button>
                    ) : (
                        <div className="p-3.5 rounded-xl bg-amber-950/40 border border-amber-700/50 text-xs text-amber-200">
                            Online Stripe Checkout is not active yet. Please ask your Platform Super Admin to provision your Client Admin workspace directly from the SuperAdmin Portal.
                        </div>
                    )}
                </form>
            </div>
        </div>
    );
};

export default PricingCheckoutPage;
