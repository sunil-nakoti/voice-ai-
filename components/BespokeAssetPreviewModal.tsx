
import React from 'react';
import { Icon } from './Icon';
import { AIAgentProfile, Playbook, CanvasNodeData } from '../types';

interface BespokeAssetPreviewModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    proposal: {
        agent: Partial<AIAgentProfile>;
        playbook: {
            name: string;
            reasoning: string;
            nodes: CanvasNodeData[];
            edges: any[];
        };
    } | null;
    isCreating: boolean;
}

const BespokeAssetPreviewModal: React.FC<BespokeAssetPreviewModalProps> = ({ isOpen, onClose, onConfirm, proposal, isCreating }) => {
    if (!isOpen || !proposal) return null;

    const { agent, playbook } = proposal;

    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-xl w-full max-w-4xl border border-slate-200 dark:border-slate-700 flex flex-col animate-fade-in-down max-h-[90vh]">
                <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-700 bg-gradient-to-r from-indigo-500/10 to-sky-500/10">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-white dark:bg-slate-800 rounded-full shadow-sm text-brand-accent">
                            <Icon name="brain-circuit" className="h-6 w-6" />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Bespoke Strategy Proposal</h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400">AI-Generated Assets Tailored to Your Portfolio</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white">
                        <Icon name="x" className="h-6 w-6" />
                    </button>
                </div>

                <div className="p-6 overflow-y-auto flex-1 grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Agent Card */}
                    <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col">
                        <div className="p-4 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center gap-3">
                            <Icon name="robot" className="h-5 w-5 text-purple-500" />
                            <h3 className="font-bold text-slate-900 dark:text-white">Proposed Agent</h3>
                        </div>
                        <div className="p-5 space-y-4 flex-1">
                            <div>
                                <label className="text-xs uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">Name</label>
                                <p className="text-lg font-bold text-slate-800 dark:text-white">{agent.name}</p>
                            </div>
                            <div>
                                <label className="text-xs uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">Persona</label>
                                <div className="mt-1 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300 capitalize">
                                    {agent.configuration?.basePersona}
                                </div>
                            </div>
                            <div>
                                <label className="text-xs uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">System Prompt Strategy</label>
                                <div className="mt-1 p-3 bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-600 text-sm text-slate-600 dark:text-slate-300 italic max-h-32 overflow-y-auto">
                                    "{agent.configuration?.systemPrompt}"
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4 pt-2">
                                <div>
                                    <label className="text-xs text-slate-500">Voice</label>
                                    <p className="text-sm font-medium truncate">{agent.configuration?.defaultVoice}</p>
                                </div>
                                <div>
                                    <label className="text-xs text-slate-500">Latency</label>
                                    <p className="text-sm font-medium">{agent.configuration?.responseLatency}ms</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Playbook Card */}
                    <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col">
                        <div className="p-4 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center gap-3">
                            <Icon name="drip" className="h-5 w-5 text-sky-500" />
                            <h3 className="font-bold text-slate-900 dark:text-white">Proposed Playbook</h3>
                        </div>
                        <div className="p-5 space-y-4 flex-1">
                            <div>
                                <label className="text-xs uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">Playbook Name</label>
                                <p className="text-lg font-bold text-slate-800 dark:text-white">{playbook.name}</p>
                            </div>
                            <div>
                                <label className="text-xs uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">AI Strategy Reasoning</label>
                                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                                    {playbook.reasoning}
                                </p>
                            </div>
                            <div className="pt-2">
                                <label className="text-xs uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">Workflow Structure</label>
                                <div className="mt-2 flex flex-wrap gap-2">
                                    {playbook.nodes.slice(0, 6).map((node, i) => (
                                        <div key={i} className="flex items-center gap-1 px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 rounded text-xs text-slate-600 dark:text-slate-300">
                                            <Icon name={node.data.icon} className="h-3 w-3 text-sky-500" />
                                            {node.data.label}
                                        </div>
                                    ))}
                                    {playbook.nodes.length > 6 && (
                                        <span className="text-xs text-slate-400 self-center">+{playbook.nodes.length - 6} more steps...</span>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-4">
                    <button onClick={onClose} className="bg-slate-200 text-slate-800 dark:bg-slate-600 dark:text-white font-semibold py-2 px-4 rounded-lg hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors">
                        Discard
                    </button>
                    <button 
                        onClick={onConfirm} 
                        disabled={isCreating}
                        className="flex items-center gap-2 bg-brand-accent text-white font-semibold py-2 px-6 rounded-lg hover:bg-sky-600 transition-colors shadow-md shadow-sky-500/20 disabled:opacity-50"
                    >
                        {isCreating ? <Icon name="spinner" className="h-5 w-5 animate-spin" /> : <Icon name="check" className="h-5 w-5" />}
                        {isCreating ? 'Creating Assets...' : 'Confirm & Create Assets'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default BespokeAssetPreviewModal;
