
import React from 'react';
import { AIAgentProfile } from '../../types';
import { Icon } from '../Icon';

interface DailyReportModalProps {
    isOpen: boolean;
    onClose: () => void;
    data: {
        agent: AIAgentProfile;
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

const StatBox: React.FC<{ label: string; value: number; icon: any; color: string }> = ({ label, value, icon, color }) => (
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

    const { agent, outcomes, events, xpEarned } = data;

    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-xl shadow-2xl w-full max-w-4xl border border-slate-200 dark:border-slate-700 flex flex-col md:flex-row animate-fade-in-down overflow-hidden">
                
                {/* Visualizing the Data Handoff - AIP Sidebar */}
                <div className="w-full md:w-1/3 bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-700 p-6 flex flex-col justify-between">
                    <div>
                        <div className="flex items-center gap-2 mb-4">
                            <Icon name="database" className="h-5 w-5 text-sky-500" />
                            <h3 className="font-bold text-slate-800 dark:text-white uppercase tracking-wider text-sm">Strategy Intelligence Package</h3>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">Execution boundaries and strategy parameters configured for AI engagement.</p>
                        
                        <div className="space-y-4">
                            <div className="p-3 bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                                <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase mb-1">Litigation Risk</span>
                                <span className="text-sm font-semibold text-green-600 dark:text-green-500">Scrubbed: LOW</span>
                            </div>
                            <div className="p-3 bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                                <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase mb-1">Settlement Parameters</span>
                                <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                                    <p>Target: 75% | Floor: 40%</p>
                                </div>
                            </div>
                            <div className="p-3 bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                                <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase mb-1">Contact Strategy</span>
                                <span className="text-sm font-semibold text-orange-600 dark:text-orange-500">Reg F: 2 Calls Remaining</span>
                            </div>
                            <div className="p-3 bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                                <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase mb-1">Behavioral Cohort</span>
                                <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">Refund Season Target (M10)</span>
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
                            <Icon name="robot" className="h-8 w-8 text-white" />
                        </div>
                        <h2 className="text-2xl font-bold">Agent Simulator Execution Complete</h2>
                        <p className="text-sky-100 text-sm">{agent.name} - {agent.role}</p>
                    </div>

                    <div className="p-6 space-y-6 flex-1 overflow-y-auto">
                        {/* XP Gain Animation */}
                        <div className="text-center">
                            <p className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Bayesian Update Volume (XP)</p>
                            <div className="text-4xl font-black text-brand-accent mt-1 drop-shadow-sm">
                                +{xpEarned.toLocaleString()}
                            </div>
                        </div>

                        {/* Stats Grid */}
                        <div className="grid grid-cols-3 gap-3">
                            <StatBox label="Contacts (RPC)" value={outcomes['RPCs']} icon="phone" color="text-sky-500" />
                            <StatBox label="Optimal Adherence" value={outcomes['PTPs']} icon="check" color="text-green-500" />
                            <StatBox label="Floor Breaches" value={0} icon="warning" color="text-red-500" />
                        </div>

                        {/* Events List */}
                        {events.length > 0 && (
                            <div className="bg-slate-100 dark:bg-slate-800 rounded-lg p-4">
                                <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-3">Live Execution Logs</h4>
                                <ul className="space-y-2">
                                    {events.map((event, i) => (
                                        <li key={i} className="flex items-start gap-2 text-sm">
                                            <Icon 
                                                name={event.type === 'levelup' ? 'trending-up' : event.type === 'achievement' ? 'shield-check' : 'star'} 
                                                className={`h-5 w-5 flex-shrink-0 ${event.type === 'levelup' ? 'text-green-500' : event.type === 'achievement' ? 'text-purple-500' : 'text-sky-500'}`} 
                                            />
                                            <span className="text-slate-700 dark:text-slate-300">{event.message}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>

                    <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex-shrink-0 flex justify-center">
                        <button onClick={onClose} className="w-full bg-brand-accent text-white font-bold py-3 px-6 rounded-lg hover:bg-sky-600 transition-colors shadow-lg shadow-brand-accent/20">
                            Acknowledge Execution
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default DailyReportModal;
