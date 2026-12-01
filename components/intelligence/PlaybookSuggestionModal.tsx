
import React from 'react';
import { Icon } from '../Icon';
import { PlaybookSuggestion } from '../../services/geminiService';

interface PlaybookSuggestionModalProps {
    isOpen: boolean;
    onClose: () => void;
    onApply: (suggestion: PlaybookSuggestion & { name: string }) => void;
    suggestion: (PlaybookSuggestion & { name: string }) | null;
}

const PlaybookSuggestionModal: React.FC<PlaybookSuggestionModalProps> = ({ isOpen, onClose, onApply, suggestion }) => {
    if (!isOpen || !suggestion) return null;

    const handleApply = () => {
        onApply(suggestion);
    };

    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-xl w-full max-w-5xl border border-slate-200 dark:border-slate-700 flex flex-col animate-fade-in-down max-h-[90vh]">
                <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-700 flex-shrink-0">
                    <div className="flex items-center gap-3">
                        <Icon name="brain-circuit" className="h-6 w-6 text-brand-accent" />
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white">AI Playbook Suggestion</h2>
                    </div>
                    <button onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white">
                        <Icon name="x" className="h-6 w-6" />
                    </button>
                </div>
                
                <div className="p-6 space-y-6 overflow-y-auto flex-1">
                     <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                         <div className="md:col-span-1">
                            <h3 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Playbook Name</h3>
                             <p className="p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-md text-md font-bold text-slate-800 dark:text-white">
                               {suggestion.name}
                            </p>
                        </div>
                        <div className="md:col-span-2">
                            <h3 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">AI Reasoning</h3>
                            <p className="p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-md text-sm text-slate-700 dark:text-slate-300 italic leading-relaxed">
                                "{suggestion.reasoning}"
                            </p>
                        </div>
                    </div>

                    <div>
                        <h3 className="text-md font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                            Generated Workflow 
                            <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300 text-xs">
                                {suggestion.newNodes.length} steps
                            </span>
                        </h3>
                        {suggestion.newNodes.length > 0 ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {suggestion.newNodes.map((node, index) => (
                                    <div key={index} className="flex items-center p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-sm">
                                        <div className={`p-2 rounded-md mr-3 bg-slate-100 dark:bg-slate-700 flex-shrink-0`}>
                                            <Icon name={node.data?.icon!} className="h-5 w-5 text-sky-600 dark:text-brand-accent" />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-slate-800 dark:text-white truncate">{node.data?.label}</p>
                                            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">{node.type}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="p-8 text-center border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-lg">
                                <p className="text-sm text-slate-500 dark:text-slate-400">The AI did not suggest any new nodes for this playbook.</p>
                            </div>
                        )}
                    </div>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-4 flex-shrink-0">
                    <button onClick={onClose} className="bg-slate-200 text-slate-800 dark:bg-slate-600 dark:text-white font-semibold py-2 px-4 rounded-lg hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors">
                        Cancel
                    </button>
                    <button onClick={handleApply} className="bg-brand-accent text-white font-semibold py-2 px-4 rounded-lg hover:bg-sky-500 transition-colors shadow-md">
                        Apply to Canvas
                    </button>
                </div>
            </div>
        </div>
    );
};

export default PlaybookSuggestionModal;
