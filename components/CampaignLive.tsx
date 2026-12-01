
import React, { useState, useEffect, useCallback } from 'react';
import { LoginEvent, LiveCall, LiveSms, IconName } from '../types';
import { Icon } from './Icon';
import { apiService } from '../services/apiService';
import SmartCoach from './campaign-live/SmartCoach';
import InteractionLog from './campaign-live/InteractionLog';

const useLiveData = () => {
    const [calls, setCalls] = useState<LiveCall[]>([]);
    const [sms, setSms] = useState<LiveSms[]>([]);
    const [paymentsMade, setPaymentsMade] = useState(0);
    const [logins, setLogins] = useState(0);
    const [loginEvents, setLoginEvents] = useState<LoginEvent[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

    const fetchData = useCallback(async () => {
        try {
            const data = await apiService.getLiveUpdates();
            setCalls(data.calls || []);
            setSms(data.sms || []);
            setPaymentsMade(data.paymentsMade || 0);
            setLogins(data.logins || 0);
            setLoginEvents(data.loginEvents || []);
            setLastUpdated(new Date());
        } catch (err) {
            console.error('Live update fetch failed:', err);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
        const interval = setInterval(fetchData, 10000); // refresh every 10s
        return () => clearInterval(interval);
    }, [fetchData]);

    return { calls, sms, paymentsMade, logins, loginEvents, isLoading, lastUpdated, refresh: fetchData };
};

const StatusDot: React.FC<{ status: LiveCall['status'] }> = ({ status }) => {
    const colors: Record<string, string> = {
        Ringing: 'bg-sky-400 animate-pulse',
        Connected: 'bg-green-400 animate-pulse',
        Completed: 'bg-slate-400',
        Voicemail: 'bg-yellow-400',
        Failed: 'bg-red-400',
    };
    return <span className={`inline-block w-2 h-2 rounded-full ${colors[status] || 'bg-slate-400'}`} />;
};

const KpiCard: React.FC<{ icon: IconName; label: string; value: number | string; color: string; bg: string }> = ({ icon, label, value, color, bg }) => (
    <div className={`${bg} rounded-2xl p-4 flex items-center gap-3`}>
        <div className={`p-2.5 rounded-xl bg-white/20`}>
            <Icon name={icon} className={`h-5 w-5 ${color}`} />
        </div>
        <div>
            <p className={`text-2xl font-bold ${color}`}>{value}</p>
            <p className={`text-xs ${color} opacity-80`}>{label}</p>
        </div>
    </div>
);

const CallCard: React.FC<{ call: LiveCall; isCoached: boolean; onToggle: () => void }> = ({ call, isCoached, onToggle }) => {
    const statusLabel: Record<string, string> = {
        Ringing: 'Ringing...', Connected: 'Connected', Completed: 'Completed',
        Voicemail: 'Voicemail', Failed: 'Failed',
    };
    const fmt = (s: number) => `${Math.floor(s/60).toString().padStart(2,'0')}:${(s%60).toString().padStart(2,'0')}`;

    return (
        <div className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${
            isCoached ? 'bg-brand-accent/10 border-brand-accent' : 'bg-white dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/50 hover:border-brand-accent/30'
        }`}>
            <StatusDot status={call.status} />
            <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">{call.debtorName || call.contactName || 'Unknown Contact'}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{call.agent}</p>
            </div>
            <div className="flex items-center gap-2 text-xs">
                {call.sentiment && call.status === 'Connected' && (
                    <span>{call.sentiment === 'Positive' ? '🙂' : call.sentiment === 'Negative' ? '😠' : '😐'}</span>
                )}
                <span className="font-mono text-slate-500 dark:text-slate-400">{fmt(call.duration || 0)}</span>
                <span className={`font-medium ${
                    call.status === 'Connected' ? 'text-green-500' :
                    call.status === 'Ringing' ? 'text-sky-500' :
                    call.status === 'Completed' ? 'text-slate-400' :
                    call.status === 'Failed' ? 'text-red-500' : 'text-yellow-500'
                }`}>{statusLabel[call.status]}</span>
                {call.status === 'Connected' && (
                    <button onClick={onToggle} className={`p-1 rounded-lg transition-colors ${isCoached ? 'bg-brand-accent/20 text-brand-accent' : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700'}`}>
                        <Icon name="message-circle-heart" className="h-3.5 w-3.5" />
                    </button>
                )}
            </div>
        </div>
    );
};

const DonutChart: React.FC<{ data: { name: string; value: number; color: string }[] }> = ({ data }) => {
    const total = data.reduce((a, d) => a + d.value, 0);
    if (total === 0) return (
        <div className="flex flex-col items-center justify-center h-32 text-slate-400 dark:text-slate-500">
            <Icon name="phone" className="h-8 w-8 mb-2 opacity-30" />
            <p className="text-sm">No activity yet</p>
        </div>
    );
    const r = 50; const c = 2 * Math.PI * r; let offset = 0;
    return (
        <div className="flex items-center gap-4">
            <svg width="120" height="120" viewBox="0 0 120 120">
                <g transform="rotate(-90 60 60)">
                    {data.filter(d => d.value > 0).map((d, i) => {
                        const da = (d.value / total) * c;
                        const el = <circle key={i} r={r} cx="60" cy="60" fill="transparent" stroke={d.color} strokeWidth="18" strokeDasharray={`${da} ${c}`} strokeDashoffset={-offset} />;
                        offset += da; return el;
                    })}
                </g>
                <text x="60" y="64" textAnchor="middle" className="fill-slate-900 dark:fill-white" fontSize="18" fontWeight="bold">{total}</text>
            </svg>
            <div className="space-y-1.5">
                {data.map((d, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs">
                        <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: d.color }} />
                        <span className="text-slate-600 dark:text-slate-300">{d.name}</span>
                        <span className="font-bold text-slate-800 dark:text-white ml-auto">{d.value}</span>
                    </div>
                ))}
            </div>
        </div>
    );
};

const CampaignLive: React.FC = () => {
    const [activeTab, setActiveTab] = useState<'dashboard' | 'log'>('dashboard');
    const { calls, sms, paymentsMade, logins, loginEvents, isLoading, lastUpdated, refresh } = useLiveData();
    const [coachedCallId, setCoachedCallId] = useState<string | null>(null);
    const coachedCall = calls.find(c => c.id === coachedCallId) || null;

    const inProgress = calls.filter(c => c.status === 'Ringing' || c.status === 'Connected').length;
    const completed = calls.filter(c => c.status === 'Completed').length;
    const smsSent = sms.filter(s => s.direction === 'outbound').length;

    const outcomes = [
        { name: 'Completed', value: completed, color: '#22C55E' },
        { name: 'In Progress', value: inProgress, color: '#38BDF8' },
        { name: 'Voicemail', value: calls.filter(c => c.status === 'Voicemail').length, color: '#F59E0B' },
        { name: 'Failed', value: calls.filter(c => c.status === 'Failed').length, color: '#EF4444' },
    ];

    const TabBtn: React.FC<{ tab: 'dashboard' | 'log'; label: string; icon: IconName }> = ({ tab, label, icon }) => (
        <button onClick={() => setActiveTab(tab)} className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            activeTab === tab ? 'border-brand-accent text-brand-accent' : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
        }`}>
            <Icon name={icon} className="h-4 w-4" />{label}
        </button>
    );

    return (
        <div className="p-4 md:p-6 space-y-4">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="p-2 bg-green-500/10 rounded-xl">
                        <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Live Operations</h1>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString()}` : 'Loading...'}
                        </p>
                    </div>
                </div>
                <button onClick={refresh} className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-600 dark:text-slate-300">
                    <Icon name="refresh" className="h-3.5 w-3.5" />
                    Refresh
                </button>
            </div>

            {/* Tabs */}
            <div className="border-b border-slate-200 dark:border-slate-700">
                <nav className="flex gap-1">
                    <TabBtn tab="dashboard" label="Live Dashboard" icon="dashboard" />
                    <TabBtn tab="log" label="Interaction Log" icon="clipboard-list" />
                </nav>
            </div>

            {isLoading ? (
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3 animate-pulse">
                    {[...Array(5)].map((_, i) => <div key={i} className="h-20 bg-slate-200 dark:bg-slate-700 rounded-2xl" />)}
                </div>
            ) : activeTab === 'dashboard' ? (
                <>
                    {/* KPI Row */}
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                        <KpiCard icon="phone" label="In Progress" value={inProgress} color="text-sky-600 dark:text-sky-300" bg="bg-sky-50 dark:bg-sky-500/10" />
                        <KpiCard icon="check" label="Completed" value={completed} color="text-green-600 dark:text-green-300" bg="bg-green-50 dark:bg-green-500/10" />
                        <KpiCard icon="dollar" label="Payments" value={paymentsMade} color="text-emerald-600 dark:text-emerald-300" bg="bg-emerald-50 dark:bg-emerald-500/10" />
                        <KpiCard icon="sms" label="SMS Sent" value={smsSent} color="text-purple-600 dark:text-purple-300" bg="bg-purple-50 dark:bg-purple-500/10" />
                        <KpiCard icon="user-check" label="Logins" value={logins} color="text-orange-600 dark:text-orange-300" bg="bg-orange-50 dark:bg-orange-500/10" />
                    </div>

                    {/* Main Grid */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                        {/* Active Calls */}
                        <div className="lg:col-span-1 bg-white dark:bg-brand-secondary rounded-2xl border border-slate-200 dark:border-slate-700/50 shadow-sm overflow-hidden">
                            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-700/50">
                                <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                                    <Icon name="robot" className="h-4 w-4 text-brand-accent" />
                                    Active Operations
                                </h3>
                                <span className="text-xs bg-brand-accent/10 text-brand-accent px-2 py-0.5 rounded-full font-medium">{inProgress} live</span>
                            </div>
                            <div className="p-3 space-y-2 max-h-80 overflow-y-auto">
                                {calls.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-8 text-slate-400">
                                        <Icon name="phone" className="h-8 w-8 mb-2 opacity-30" />
                                        <p className="text-sm">No active calls</p>
                                    </div>
                                ) : calls.map(call => (
                                    <CallCard
                                        key={call.id} call={call}
                                        isCoached={coachedCallId === call.id}
                                        onToggle={() => setCoachedCallId(prev => prev === call.id ? null : call.id)}
                                    />
                                ))}
                            </div>
                        </div>

                        {/* SMS Feed */}
                        <div className="lg:col-span-1 bg-white dark:bg-brand-secondary rounded-2xl border border-slate-200 dark:border-slate-700/50 shadow-sm overflow-hidden">
                            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-700/50">
                                <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                                    <Icon name="sms" className="h-4 w-4 text-purple-500" />
                                    Live SMS Feed
                                </h3>
                                <span className="text-xs bg-purple-500/10 text-purple-500 px-2 py-0.5 rounded-full font-medium">{smsSent} sent</span>
                            </div>
                            <div className="p-3 space-y-2 max-h-80 overflow-y-auto">
                                {sms.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-8 text-slate-400">
                                        <Icon name="sms" className="h-8 w-8 mb-2 opacity-30" />
                                        <p className="text-sm">No SMS activity</p>
                                    </div>
                                ) : sms.map(s => (
                                    <div key={s.id} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-700/50">
                                        <div className="flex items-center justify-between mb-1">
                                            <span className="font-medium text-sm text-slate-900 dark:text-white">{s.debtorName || s.contactName || 'Unknown'}</span>
                                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${s.direction === 'inbound' ? 'bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-300' : 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300'}`}>
                                                {s.direction}
                                            </span>
                                        </div>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{s.message}</p>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Outcomes + Smart Coach */}
                        <div className="lg:col-span-1 space-y-4">
                            <div className="bg-white dark:bg-brand-secondary rounded-2xl border border-slate-200 dark:border-slate-700/50 shadow-sm p-4">
                                <h3 className="font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                                    <Icon name="activity" className="h-4 w-4 text-brand-accent" />
                                    Live Outcomes
                                </h3>
                                <DonutChart data={outcomes} />
                            </div>
                            <div className="bg-white dark:bg-brand-secondary rounded-2xl border border-slate-200 dark:border-slate-700/50 shadow-sm overflow-hidden">
                                <SmartCoach call={coachedCall} />
                            </div>
                        </div>
                    </div>
                </>
            ) : (
                <InteractionLog calls={calls} sms={sms} loginEvents={loginEvents} />
            )}
        </div>
    );
};

export default CampaignLive;
