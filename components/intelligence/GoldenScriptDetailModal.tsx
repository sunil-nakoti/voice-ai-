
import React from 'react';
import { GoldenScript } from '../../types';
import { Icon } from '../Icon';

interface GoldenScriptDetailModalProps {
    isOpen: boolean;
    onClose: () => void;
    script: GoldenScript | null;
}

const DetailRow: React.FC<{ label: string, value: string | number | React.ReactNode, icon?: any }> = ({ label, value, icon }) => (
    <div className="flex justify-between items-start py-3 border-b border-slate-200 dark:border-slate-700/50 last:border-0">
        <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
            {icon && <Icon name={icon} className="h-4 w-4" />}
            {label}
        </div>
        <div className="text-sm font-semibold text-slate-900 dark:text-white text-right max-w-md">
            {value}
        </div>
    </div>
);

const GoldenScriptDetailModal: React.FC<GoldenScriptDetailModalProps> = ({ isOpen, onClose, script }) => {
    if (!isOpen || !script) return null;

    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-xl w-full max-w-2xl border border-slate-200 dark:border-slate-700 flex flex-col animate-fade-in-down max-h-[90vh]">
                <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-700 bg-gradient-to-r from-yellow-50/50 to-transparent dark:from-yellow-900/10">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-yellow-100 dark:bg-yellow-500/20 rounded-full">
                            <Icon name="trophy" className="h-6 w-6 text-yellow-600 dark:text-yellow-400" />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Golden Script Details</h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Archived Champion Strategy</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white">
                        <Icon name="x" className="h-6 w-6" />
                    </button>
                </div>

                <div className="p-6 space-y-6 overflow-y-auto">
                    <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-lg border border-slate-200 dark:border-slate-700 flex justify-between items-start">
                        <div>
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1">{script.playbookName}</h3>
                            <div className="text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2">
                                <Icon name="robot" className="h-4 w-4" />
                                Target Persona: <span className="font-medium text-sky-600 dark:text-sky-400">{script.persona}</span>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-3 gap-4 text-center py-2">
                        <div className="p-3 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800">
                            <p className="text-2xl font-bold text-green-600 dark:text-green-400">{script.ptpRate.toFixed(1)}%</p>
                            <p className="text-xs text-green-700 dark:text-green-300">PTP Rate</p>
                        </div>
                        <div className="p-3 bg-sky-50 dark:bg-sky-900/20 rounded-lg border border-sky-200 dark:border-sky-800">
                            <p className="text-2xl font-bold text-sky-600 dark:text-sky-400">{script.avgSentiment.toFixed(1)}</p>
                            <p className="text-xs text-sky-700 dark:text-sky-300">Avg. Sentiment</p>
                        </div>
                        <div className="p-3 bg-slate-100 dark:bg-slate-700/50 rounded-lg border border-slate-200 dark:border-slate-600">
                            <p className="text-2xl font-bold text-slate-800 dark:text-white">{script.complianceScore.toFixed(1)}%</p>
                            <p className="text-xs text-slate-600 dark:text-slate-300">Compliance</p>
                        </div>
                    </div>

                    <div>
                        <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Strategy Analysis</h4>
                        <div className="p-4 bg-slate-50 dark:bg-slate-800/30 rounded-lg border border-slate-200 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-300 italic leading-relaxed">
                            "{script.description}"
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="bg-white dark:bg-slate-800 p-4 rounded-lg border border-slate-200 dark:border-slate-700">
                            <h4 className="text-sm font-semibold text-slate-800 dark:text-white mb-3 flex items-center gap-2 border-b border-slate-100 dark:border-slate-600 pb-2">
                                <Icon name="check" className="h-4 w-4 text-green-500"/> Winning Tactics
                            </h4>
                            {script.winningTactics && script.winningTactics.length > 0 ? (
                                <ul className="space-y-2">
                                    {script.winningTactics.map((tactic, i) => (
                                        <li key={i} className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2">
                                            <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-green-400 flex-shrink-0"></span>
                                            {tactic}
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="text-xs text-slate-400 italic">No tactics recorded.</p>}
                        </div>
                        
                        <div className="bg-white dark:bg-slate-800 p-4 rounded-lg border border-slate-200 dark:border-slate-700">
                            <h4 className="text-sm font-semibold text-slate-800 dark:text-white mb-3 flex items-center gap-2 border-b border-slate-100 dark:border-slate-600 pb-2">
                                <Icon name="message-square" className="h-4 w-4 text-sky-500"/> Key Phrases
                            </h4>
                            {script.keyPhrases && script.keyPhrases.length > 0 ? (
                                <ul className="space-y-2">
                                    {script.keyPhrases.map((phrase, i) => (
                                        <li key={i} className="text-xs italic text-slate-600 dark:text-slate-300 flex items-start gap-2">
                                            <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-sky-400 flex-shrink-0"></span>
                                            "{phrase}"
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="text-xs text-slate-400 italic">No key phrases recorded.</p>}
                        </div>
                    </div>

                    <div className="pt-2">
                        <DetailRow label="Date Archived" value={new Date(script.dateArchived).toLocaleDateString()} icon="calendar" />
                        <DetailRow label="Script ID" value={<span className="font-mono text-xs">{script.id}</span>} icon="tag" />
                        {script.generatedPlaybookId && (
                             <DetailRow label="Playbook Status" value={<span className="text-green-500 flex items-center justify-end gap-1"><Icon name="check" className="h-3 w-3"/> Generated</span>} icon="drip" />
                        )}
                    </div>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-end">
                    <button onClick={onClose} className="bg-slate-200 text-slate-800 dark:bg-slate-600 dark:text-white font-semibold py-2 px-4 rounded-lg hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors">
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
};

export default GoldenScriptDetailModal;
