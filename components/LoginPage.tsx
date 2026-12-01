import React, { useState } from 'react';
import { Icon } from './Icon';

interface LoginPageProps {
    appName: string;
    onLogin: (credentials: { email, password }) => Promise<void>;
    onSwitchToRegister: () => void;
}

const LoginPage: React.FC<LoginPageProps> = ({ appName, onLogin, onSwitchToRegister }) => {
    const [email, setEmail]       = useState('');
    const [password, setPassword] = useState('');
    const [showPass, setShowPass] = useState(false);
    const [error, setError]       = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);
        try {
            await onLogin({ email, password });
        } catch (err: any) {
            setError(err.message || 'Login failed. Please try again.');
        } finally {
            setIsLoading(false);
        }
    };

    const features = [
        { icon: '🎙️', label: 'AI Voice Agents'  },
        { icon: '💬', label: 'SMS Automation'   },
        { icon: '📧', label: 'Email Sequences'  },
        { icon: '🔌', label: 'CRM Integrations' },
    ];

    return (
        <div className="min-h-screen flex bg-slate-950">
            {/* Left Panel — Branding */}
            <div className="hidden lg:flex lg:w-1/2 relative flex-col justify-between p-12 overflow-hidden">
                {/* Gradient mesh background */}
                <div className="absolute inset-0 bg-gradient-to-br from-indigo-900 via-violet-900 to-slate-900" />
                <div className="absolute top-0 right-0 w-96 h-96 bg-violet-600/20 rounded-full blur-3xl" />
                <div className="absolute bottom-0 left-0 w-80 h-80 bg-indigo-600/30 rounded-full blur-3xl" />
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-purple-500/10 rounded-full blur-2xl" />

                {/* Logo */}
                <div className="relative z-10 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-lg">
                        <span className="text-white font-bold text-lg">{appName.charAt(0)}</span>
                    </div>
                    <span className="text-white font-bold text-xl tracking-tight">{appName}</span>
                </div>

                {/* Hero copy */}
                <div className="relative z-10 space-y-6">
                    <div>
                        <h2 className="text-4xl font-bold text-white leading-tight">
                            AI Agents that<br />
                            <span className="bg-gradient-to-r from-indigo-400 to-violet-400 bg-clip-text text-transparent">
                                work while you sleep.
                            </span>
                        </h2>
                        <p className="text-slate-300 mt-3 text-lg leading-relaxed">
                            Deploy trained AI agents across Voice, SMS, and Email — connected to your CRM in minutes.
                        </p>
                    </div>

                    {/* Feature pills */}
                    <div className="grid grid-cols-2 gap-3">
                        {features.map(f => (
                            <div key={f.label}
                                className="flex items-center gap-2.5 bg-white/10 backdrop-blur-sm border border-white/20 rounded-xl px-4 py-2.5">
                                <span className="text-lg">{f.icon}</span>
                                <span className="text-sm font-medium text-white">{f.label}</span>
                            </div>
                        ))}
                    </div>

                    {/* Industry badges */}
                    <div>
                        <p className="text-xs text-slate-400 mb-2 uppercase tracking-wider font-medium">Industries Served</p>
                        <div className="flex flex-wrap gap-2">
                            {['Real Estate', 'Healthcare', 'HR & Recruiting', 'Education', 'Sales'].map(ind => (
                                <span key={ind}
                                    className="text-xs bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 px-3 py-1 rounded-full">
                                    {ind}
                                </span>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Bottom stat bar */}
                <div className="relative z-10 grid grid-cols-3 gap-4 p-4 bg-white/5 backdrop-blur-sm rounded-2xl border border-white/10">
                    {[
                        { v: '99.9%', l: 'Uptime SLA'        },
                        { v: 'AES-256', l: 'Encryption'      },
                        { v: 'HIPAA', l: 'Compliance Ready'  },
                    ].map(s => (
                        <div key={s.l} className="text-center">
                            <p className="text-white font-bold text-sm">{s.v}</p>
                            <p className="text-slate-400 text-xs mt-0.5">{s.l}</p>
                        </div>
                    ))}
                </div>
            </div>

            {/* Right Panel — Login Form */}
            <div className="w-full lg:w-1/2 flex items-center justify-center p-6 bg-slate-950">
                <div className="w-full max-w-md space-y-8">
                    {/* Mobile logo */}
                    <div className="lg:hidden flex items-center justify-center gap-3 mb-2">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center">
                            <span className="text-white font-bold text-lg">{appName.charAt(0)}</span>
                        </div>
                        <span className="text-white font-bold text-xl">{appName}</span>
                    </div>

                    <div>
                        <h1 className="text-2xl font-bold text-white">Welcome back</h1>
                        <p className="text-slate-400 mt-1 text-sm">Sign in to your workspace</p>
                    </div>

                    {error && (
                        <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/30 text-red-400 p-3 rounded-xl text-sm">
                            <span>⚠️</span> {error}
                        </div>
                    )}

                    <form onSubmit={handleLogin} className="space-y-5">
                        {/* Email */}
                        <div>
                            <label htmlFor="email" className="block text-sm font-medium text-slate-300 mb-1.5">
                                Email Address
                            </label>
                            <div className="relative">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm">📧</span>
                                <input
                                    id="email"
                                    type="email"
                                    value={email}
                                    onChange={e => setEmail(e.target.value)}
                                    placeholder="you@company.com"
                                    className="w-full pl-10 pr-4 py-3 bg-slate-900 border border-slate-700 text-white rounded-xl placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                                    required
                                    autoComplete="email"
                                />
                            </div>
                        </div>

                        {/* Password */}
                        <div>
                            <label htmlFor="password" className="block text-sm font-medium text-slate-300 mb-1.5">
                                Password
                            </label>
                            <div className="relative">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm">🔐</span>
                                <input
                                    id="password"
                                    type={showPass ? 'text' : 'password'}
                                    value={password}
                                    onChange={e => setPassword(e.target.value)}
                                    placeholder="Enter your password"
                                    className="w-full pl-10 pr-12 py-3 bg-slate-900 border border-slate-700 text-white rounded-xl placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                                    required
                                    autoComplete="current-password"
                                />
                                <button type="button" onClick={() => setShowPass(p => !p)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors text-sm">
                                    {showPass ? '🙈' : '👁️'}
                                </button>
                            </div>
                        </div>

                        {/* Sign In Button */}
                        <button
                            id="login-submit-btn"
                            type="submit"
                            disabled={isLoading}
                            className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold py-3.5 px-4 rounded-xl transition-all shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/40 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {isLoading
                                ? <><Icon name="spinner" className="h-5 w-5 animate-spin" /> Signing in...</>
                                : 'Sign In →'
                            }
                        </button>
                    </form>

                    {/* [Hydrogen 4] Direct clients to paid subscription plans or SuperAdmin provisioning (open registration locked)
                    Original:
                    <p className="text-center text-sm text-slate-500">
                        Don't have an account?{' '}
                        <button onClick={onSwitchToRegister}
                            className="font-semibold text-indigo-400 hover:text-indigo-300 transition-colors">
                            Create workspace →
                        </button>
                    </p> */}
                    <p className="text-center text-sm text-slate-400">
                        Need a client workspace?{' '}
                        <button type="button" onClick={onSwitchToRegister}
                            className="font-semibold text-indigo-400 hover:text-indigo-300 transition-colors">
                            View Plans &amp; Subscribe →
                        </button>
                    </p>
                    <p className="text-center text-xs text-slate-500">
                        Client accounts are provisioned via checkout or by the Platform Super Admin.
                    </p>

                    <p className="text-center text-xs text-slate-600">
                        All data encrypted with AES-256-GCM · HIPAA-ready infrastructure
                    </p>
                </div>
            </div>
        </div>
    );
};

export default LoginPage;