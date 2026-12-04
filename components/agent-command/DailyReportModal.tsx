
import React from 'react';
import { AIAgentProfile } from '../../types';
import { Icon } from '../Icon';

interface DailyReportModalProps {
    isOpen: boolean;
    onClose: () => void;
    data: {
        agent: AIAgentProfile;
        metrics?: {
            totalCalls: number;
            connectedCalls: number;
            completedCalls: number;
            avgDurationSec: number;
            connectRate: number;
            completionRate: number;
            complianceScore: number;
            flaggedCalls: number;
            positiveFeedback: number;
            negativeFeedback: number;
        };
        profile?: {
            industry: string;
            basePersona: string;
            voiceTier: string;
            llmProvider: string;
            llmModel: string;
            ttsProvider: string;
            ttsVoice: string;
            responseLatency: number;
            interruptionSensitivity: number;
        };
        outcomes: {
            'PTPs': number;
            'Payments Made': number;
            'RPCs': number;
            'Opt-Ins': number;
            'Opt-Outs': number;
        };
        events: { type: string; message: string }[];
        xpEarned: number;
    } | null;
}

const StatBox: React.FC<{ label: string; value: number | string; icon: any; color: string }> = ({ label, value, icon, color }) => (
    <div className="flex flex-col items-center p-3 bg-slate-50 dark:bg-slate-700/50 rounded-lg border border-slate-100 dark:border-slate-600">
        <div className={`p-2 rounded-full mb-1 ${color.replace('text-', 'bg-').replace('500', '100').replace('600', '100')} dark:bg-opacity-20`}>
            <Icon name={icon} className={`h-5 w-5 ${color}`} />
        </div>
        <span className="text-xl font-bold text-slate-900 dark:text-white">{value}</span>
        <span className="text-xs text-slate-500 dark:text-slate-400">{label}</span>
    </div>
);

const DailyReportModal: React.FC<DailyReportModalProps> = ({ isOpen, onClose, data }) => {
    if (!isOpen || !data) return null;

    const { agent, metrics, profile, outcomes, events } = data;
    const totalCalls = metrics?.totalCalls ?? outcomes?.['RPCs'] ?? 0;
    const connectedCalls = metrics?.connectedCalls ?? outcomes?.['RPCs'] ?? 0;
    const avgDurationSec = metrics?.avgDurationSec ?? 0;
    const flaggedCalls = metrics?.flaggedCalls ?? 0;
    const complianceScore = metrics?.complianceScore ?? agent.complianceScore ?? 100;

    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-xl shadow-2xl w-full max-w-4xl border border-slate-200 dark:border-slate-700 flex flex-col md:flex-row animate-fade-in-down overflow-hidden max-h-[90vh]">
                
                {/* Agent Live Runtime Configuration Sidebar */}
                <div className="w-full md:w-1/3 bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-700 p-6 flex flex-col justify-between">
                    <div>
                        <div className="flex items-center gap-2 mb-4">
                            <Icon name="settings" className="h-5 w-5 text-sky-500" />
                            <h3 className="font-bold text-slate-800 dark:text-white uppercase tracking-wider text-sm">Active Agent Profile</h3>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">Live voice stack, LLM brain, and runtime behavior configured for this agent.</p>
                        
                        <div className="space-y-3">
                            <div className="p-3 bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                                <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase mb-1">Voice Stack Tier</span>
                                <span className="text-sm font-semibold text-sky-600 dark:text-sky-400 capitalize">{(profile?.voiceTier || 'balanced').replace('_', ' ')}</span>
                            </div>
                            <div className="p-3 bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                                <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase mb-1">LLM Engine</span>
                                <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">{profile?.llmModel || 'gemini-3.5-flash-lite'}</span>
                            </div>
                            <div className="p-3 bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                                <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase mb-1">Voice / TTS</span>
                                <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">{profile?.ttsVoice || agent.configuration?.defaultVoice || 'Default'}</span>
                            </div>
                            <div className="p-3 bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                                <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase mb-1">Persona &amp; Pacing</span>
                                <span className="text-sm font-semibold text-slate-800 dark:text-slate-200 capitalize">{profile?.basePersona || agent.configuration?.basePersona || 'professional'} · {profile?.responseLatency ?? 500}ms</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="w-full md:w-2/3 flex flex-col">
                    {/* Header */}
                    <div className="bg-gradient-to-r from-sky-500 to-indigo-600 p-6 text-white text-center relative flex-shrink-0">
                        <button onClick={onClose} className="absolute top-4 right-4 text-white/80 hover:text-white">
                            <Icon name="x" className="h-6 w-6" />
                        </button>
                        <div className="inline-flex items-center justify-center p-3 bg-white/20 rounded-full mb-3 backdrop-blur-sm">
                            <Icon name="activity" className="h-8 w-8 text-white" />
                        </div>
                        <h2 className="text-2xl font-bold">Live Agent Performance Report</h2>
                        <p className="text-sky-100 text-sm">{agent.name} - {agent.role || 'AI Voice Representative'}</p>
                    </div>

                    <div className="p-6 space-y-6 flex-1 overflow-y-auto">
                        {/* Total Calls Handled */}
                        <div className="text-center">
                            <p className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Live Calls Handled</p>
                            <div className="text-4xl font-black text-brand-accent mt-1 drop-shadow-sm">
                                {totalCalls.toLocaleString()}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                Compliance Score: <span className="font-bold text-slate-700 dark:text-slate-200">{complianceScore.toFixed(1)}%</span>
                            </p>
                        </div>

                        {/* Stats Grid */}
                        <div className="grid grid-cols-3 gap-3">
                            <StatBox label="Connected Calls" value={connectedCalls} icon="phone" color="text-sky-500" />
                            <StatBox label="Avg Duration" value={`${avgDurationSec}s`} icon="clock" color="text-green-500" />
                            <StatBox label="Flagged Calls" value={flaggedCalls} icon="warning" color="text-red-500" />
                        </div>

                        {/* Recent Live Call History */}
                        <div className="bg-slate-100 dark:bg-slate-800 rounded-lg p-4">
                            <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-3">Recent Call Activity</h4>
                            {events.length > 0 ? (
                                <ul className="space-y-2">
                                    {events.map((event, i) => (
                                        <li key={i} className="flex items-start gap-2 text-sm">
                                            <Icon 
                                                name={event.type === 'warning' ? 'warning' : 'phone'} 
                                                className={`h-5 w-5 flex-shrink-0 ${event.type === 'warning' ? 'text-amber-500' : 'text-sky-500'}`} 
                                            />
                                            <span className="text-slate-700 dark:text-slate-300">{event.message}</span>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    No calls handled yet. Assign this agent to a campaign or dialer line to record live telemetry.
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex-shrink-0 flex justify-center">
                        <button onClick={onClose} className="w-full bg-brand-accent text-white font-bold py-3 px-6 rounded-lg hover:bg-sky-600 transition-colors shadow-lg shadow-brand-accent/20">
                            Close Report
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default DailyReportModal;
