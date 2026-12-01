
import React from 'react';
import { GoldenScript } from '../../types';
import { Icon } from '../Icon';

// Extended type for the enhanced suggestion
interface EnhancedGoldenScript extends GoldenScript {
    winningTactics?: string[];
    keyPhrases?: string[];
}

interface GoldenScriptSuggestionModalProps {
    isOpen: boolean;
    onClose: () => void;
    suggestion: EnhancedGoldenScript | null;
    onConfirm: (suggestion: GoldenScript) => void;
}

const StatDisplay: React.FC<{ label: string, value: string, color: string }> = ({ label, value, color }) => (
    <div className="bg-slate-100 dark:bg-slate-800/50 p-3 rounded-md text-center">
        <p className={`text-2xl font-bold ${color}`}>{value}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
    </div>
);

const GoldenScriptSuggestionModal: React.FC<GoldenScriptSuggestionModalProps> = ({ isOpen, onClose, suggestion, onConfirm }) => {
    if (!isOpen || !suggestion) return null;

    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-2xl w-full max-w-2xl border border-slate-200 dark:border-slate-700 flex flex-col animate-fade-in-down max-h-[90vh]">
                <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-700 bg-gradient-to-r from-yellow-50/50 to-transparent dark:from-yellow-900/10">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-yellow-100 dark:bg-yellow-500/20 rounded-full">
                            <Icon name="trophy" className="h-6 w-6 text-yellow-600 dark:text-yellow-400" />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-slate-900 dark:text-white">New Golden Script Found</h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400">AI Analyst Report</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white">
                        <Icon name="x" className="h-6 w-6" />
                    </button>
                </div>
                
                <div className="p-6 space-y-6 overflow-y-auto">
                    <div>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white">{suggestion.playbookName}</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Recommended Persona: <span className="font-semibold text-sky-600 dark:text-sky-400">{suggestion.persona}</span></p>
                    </div>

                    <div className="grid grid-cols-3 gap-4">
                        <StatDisplay label="PTP Rate" value={`${suggestion.ptpRate.toFixed(1)}%`} color="text-green-600 dark:text-green-400" />
                        <StatDisplay label="Avg. Sentiment" value={`${suggestion.avgSentiment.toFixed(1)}`} color="text-sky-600 dark:text-sky-400" />
                        <StatDisplay label="Compliance Score" value={`${suggestion.complianceScore.toFixed(1)}%`} color="text-slate-800 dark:text-white" />
                    </div>

                    <div className="p-4 bg-slate-50 dark:bg-slate-800/30 rounded-lg border border-slate-100 dark:border-slate-700">
                        <h4 className="text-sm font-semibold text-slate-800 dark:text-white mb-2 flex items-center gap-2">
                             <Icon name="brain" className="h-4 w-4 text-purple-500"/> The Strategy
                        </h4>
                        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">"{suggestion.description}"</p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {suggestion.winningTactics && (
                            <div>
                                <h4 className="text-sm font-semibold text-slate-800 dark:text-white mb-2 flex items-center gap-2">
                                    <Icon name="check" className="h-4 w-4 text-green-500"/> Winning Tactics
                                </h4>
                                <ul className="space-y-2">
                                    {suggestion.winningTactics.map((tactic, i) => (
                                        <li key={i} className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2">
                                            <span className="mt-1 w-1.5 h-1.5 rounded-full bg-green-400 flex-shrink-0"></span>
                                            {tactic}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                         {suggestion.keyPhrases && (
                            <div>
                                <h4 className="text-sm font-semibold text-slate-800 dark:text-white mb-2 flex items-center gap-2">
                                    <Icon name="message-square" className="h-4 w-4 text-sky-500"/> Key Phrases
                                </h4>
                                <ul className="space-y-2">
                                    {suggestion.keyPhrases.map((phrase, i) => (
                                        <li key={i} className="text-xs italic text-slate-600 dark:text-slate-300 flex items-start gap-2">
                                            <span className="mt-1 w-1.5 h-1.5 rounded-full bg-sky-400 flex-shrink-0"></span>
                                            "{phrase}"
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-3">
                    <button onClick={onClose} className="bg-slate-200 text-slate-800 dark:bg-slate-600 dark:text-white font-semibold py-2 px-4 rounded-lg hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors">
                        Dismiss
                    </button>
                    <button onClick={() => onConfirm(suggestion)} className="flex items-center gap-2 bg-brand-accent text-white font-semibold py-2 px-4 rounded-lg hover:bg-sky-500 transition-colors shadow-lg shadow-sky-500/20">
                        <Icon name="award" className="h-5 w-5"/>
                        Archive as Golden Script
                    </button>
                </div>
            </div>
        </div>
    );
};

export default GoldenScriptSuggestionModal;
