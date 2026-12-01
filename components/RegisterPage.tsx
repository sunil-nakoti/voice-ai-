import React, { useState } from 'react';
import { Icon } from './Icon';

interface RegisterPageProps {
    appName: string;
    // [Hydrogen 4] Include company & industry so tenant workspace gets created automatically on signup
    // onRegister: (userData: { name, email, password }) => Promise<void>;
    onRegister: (userData: { name: string; email: string; password: string; company?: string; industry?: string }) => Promise<void>;
    onSwitchToLogin: () => void;
}

const INDUSTRIES = [
    { value: 'real_estate',   label: '🏠 Real Estate'     },
    { value: 'healthcare',    label: '🏥 Healthcare'       },
    { value: 'hr_recruiting', label: '👥 HR & Recruiting'  },
    { value: 'education',     label: '🎓 Education'        },
    { value: 'sales',         label: '📈 Sales'            },
    { value: 'custom',        label: '⚙️ Custom / Other'   },
];

const RegisterPage: React.FC<RegisterPageProps> = ({ appName, onRegister, onSwitchToLogin }) => {
    const [name, setName]                     = useState('');
    const [email, setEmail]                   = useState('');
    const [company, setCompany]               = useState('');
    const [industry, setIndustry]             = useState('');
    const [password, setPassword]             = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPass, setShowPass]             = useState(false);
    const [error, setError]                   = useState('');
    const [isLoading, setIsLoading]           = useState(false);

    const passwordStrength = (): { score: number; label: string; color: string } => {
        const p = password;
        let score = 0;
        if (p.length >= 8)                       score++;
        if (/[A-Z]/.test(p))                     score++;
        if (/[0-9]/.test(p))                     score++;
        if (/[^A-Za-z0-9]/.test(p))             score++;
        const labels = ['', 'Weak', 'Fair', 'Good', 'Strong'];
        const colors = ['', 'bg-red-500', 'bg-amber-500', 'bg-yellow-400', 'bg-emerald-500'];
        return { score, label: labels[score] || '', color: colors[score] || '' };
    };

    const strength = passwordStrength();

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (password !== confirmPassword) { setError('Passwords do not match.'); return; }
        if (password.length < 8) { setError('Password must be at least 8 characters.'); return; }
        setIsLoading(true);
        try {
            // [Hydrogen 4] Original: await onRegister({ name: `${name} (${company || 'Org'})`, email, password });
            await onRegister({ name: `${name} (${company || 'Org'})`, email, password, company: company || 'Org', industry: industry || 'sales' });
        } catch (err: any) {
            setError(err.message || 'Registration failed. Please try again.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex bg-slate-950">
            {/* Left Panel */}
            <div className="hidden lg:flex lg:w-2/5 relative flex-col justify-between p-12 overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-violet-900 via-indigo-900 to-slate-900" />
                <div className="absolute top-0 right-0 w-80 h-80 bg-violet-500/20 rounded-full blur-3xl" />
                <div className="absolute bottom-0 left-0 w-64 h-64 bg-indigo-500/30 rounded-full blur-3xl" />

                {/* Logo */}
                <div className="relative z-10 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-lg">
                        <span className="text-white font-bold text-lg">{appName.charAt(0)}</span>
                    </div>
                    <span className="text-white font-bold text-xl">{appName}</span>
                </div>

                <div className="relative z-10 space-y-6">
                    <h2 className="text-3xl font-bold text-white leading-snug">
                        Your AI agents,<br />
                        <span className="bg-gradient-to-r from-indigo-400 to-violet-400 bg-clip-text text-transparent">
                            ready in minutes.
                        </span>
                    </h2>
                    <p className="text-slate-300 text-base leading-relaxed">
                        Set up your organization, connect your CRM, and deploy trained AI agents across Voice, SMS, and Email — no engineering required.
                    </p>

                    <div className="space-y-3">
                        {[
                            { n: '01', t: 'Create your workspace',   d: 'Set up your organization in 60 seconds' },
                            { n: '02', t: 'Connect your CRM',        d: 'nksny Dialer, GoHighLevel, HubSpot & more' },
                            { n: '03', t: 'Deploy AI agents',        d: 'Voice, SMS, and Email — fully automated' },
                        ].map(s => (
                            <div key={s.n} className="flex gap-4 items-start">
                                <div className="w-7 h-7 rounded-lg bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center flex-shrink-0 mt-0.5">
                                    <span className="text-indigo-400 text-xs font-bold">{s.n}</span>
                                </div>
                                <div>
                                    <p className="text-white text-sm font-semibold">{s.t}</p>
                                    <p className="text-slate-400 text-xs">{s.d}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="relative z-10 text-xs text-slate-500">
                    Encrypted · HIPAA-ready · Multi-tenant · A2P 10DLC compliant
                </div>
            </div>

            {/* Right Panel — Form */}
            <div className="w-full lg:w-3/5 flex items-center justify-center p-6 bg-slate-950 overflow-y-auto">
                <div className="w-full max-w-lg py-8 space-y-6">
                    {/* Mobile logo */}
                    <div className="lg:hidden flex items-center justify-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center">
                            <span className="text-white font-bold">{appName.charAt(0)}</span>
                        </div>
                        <span className="text-white font-bold text-lg">{appName}</span>
                    </div>

                    <div>
                        <h1 className="text-2xl font-bold text-white">Create your workspace</h1>
                        <p className="text-slate-400 mt-1 text-sm">Start your free trial — no credit card required.</p>
                    </div>

                    {error && (
                        <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/30 text-red-400 p-3 rounded-xl text-sm">
                            <span>⚠️</span> {error}
                        </div>
                    )}

                    <form onSubmit={handleRegister} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label htmlFor="reg-name" className="block text-sm font-medium text-slate-300 mb-1.5">Full Name</label>
                                <input id="reg-name" type="text" value={name} onChange={e => setName(e.target.value)}
                                    placeholder="Alex Johnson"
                                    className="w-full p-3 bg-slate-900 border border-slate-700 text-white rounded-xl placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    required autoComplete="name" />
                            </div>
                            <div>
                                <label htmlFor="reg-company" className="block text-sm font-medium text-slate-300 mb-1.5">Company / Organization</label>
                                <input id="reg-company" type="text" value={company} onChange={e => setCompany(e.target.value)}
                                    placeholder="Acme Corp"
                                    className="w-full p-3 bg-slate-900 border border-slate-700 text-white rounded-xl placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    required autoComplete="organization" />
                            </div>
                        </div>

                        <div>
                            <label htmlFor="reg-email" className="block text-sm font-medium text-slate-300 mb-1.5">Work Email</label>
                            <input id="reg-email" type="email" value={email} onChange={e => setEmail(e.target.value)}
                                placeholder="alex@company.com"
                                className="w-full p-3 bg-slate-900 border border-slate-700 text-white rounded-xl placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                required autoComplete="email" />
                        </div>

                        {/* Industry Selector */}
                        <div>
                            <label className="block text-sm font-medium text-slate-300 mb-1.5">Industry</label>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                {INDUSTRIES.map(ind => (
                                    <button key={ind.value} type="button"
                                        id={`industry-${ind.value}`}
                                        onClick={() => setIndustry(ind.value)}
                                        className={`p-2.5 rounded-xl border text-sm font-medium transition-all text-left ${
                                            industry === ind.value
                                                ? 'border-indigo-500 bg-indigo-500/20 text-white'
                                                : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500'
                                        }`}>
                                        {ind.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label htmlFor="reg-password" className="block text-sm font-medium text-slate-300 mb-1.5">Password</label>
                                <div className="relative">
                                    <input id="reg-password" type={showPass ? 'text' : 'password'}
                                        value={password} onChange={e => setPassword(e.target.value)}
                                        placeholder="Min. 8 characters"
                                        className="w-full pr-12 p-3 bg-slate-900 border border-slate-700 text-white rounded-xl placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                        required autoComplete="new-password" />
                                    <button type="button" onClick={() => setShowPass(p => !p)}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 text-sm">
                                        {showPass ? '🙈' : '👁️'}
                                    </button>
                                </div>
                                {password && (
                                    <div className="mt-1.5 flex items-center gap-2">
                                        <div className="flex gap-1 flex-1">
                                            {[1,2,3,4].map(i => (
                                                <div key={i} className={`h-1 flex-1 rounded-full transition-all ${i <= strength.score ? strength.color : 'bg-slate-700'}`} />
                                            ))}
                                        </div>
                                        <span className="text-xs text-slate-400">{strength.label}</span>
                                    </div>
                                )}
                            </div>
                            <div>
                                <label htmlFor="reg-confirm" className="block text-sm font-medium text-slate-300 mb-1.5">Confirm Password</label>
                                <input id="reg-confirm" type={showPass ? 'text' : 'password'}
                                    value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)}
                                    placeholder="Re-enter password"
                                    className={`w-full p-3 bg-slate-900 border text-white rounded-xl placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                                        confirmPassword && confirmPassword !== password
                                            ? 'border-red-500/60'
                                            : 'border-slate-700'
                                    }`}
                                    required autoComplete="new-password" />
                            </div>
                        </div>

                        <button id="register-submit-btn" type="submit" disabled={isLoading}
                            className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold py-3.5 px-4 rounded-xl transition-all shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/40 disabled:opacity-50 disabled:cursor-not-allowed mt-2">
                            {isLoading
                                ? <><Icon name="spinner" className="h-5 w-5 animate-spin" /> Creating workspace...</>
                                : 'Create Workspace →'
                            }
                        </button>
                    </form>

                    <p className="text-center text-sm text-slate-500">
                        Already have an account?{' '}
                        <button onClick={onSwitchToLogin} className="font-semibold text-indigo-400 hover:text-indigo-300 transition-colors">
                            Sign in →
                        </button>
                    </p>

                    <p className="text-center text-xs text-slate-600">
                        By creating a workspace, you agree to our Terms of Service & Privacy Policy.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default RegisterPage;