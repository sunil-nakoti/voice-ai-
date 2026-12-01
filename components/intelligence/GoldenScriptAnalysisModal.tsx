
import React from 'react';
import { Icon } from '../Icon';

interface GoldenScriptAnalysisModalProps {
    isOpen: boolean;
    onClose: () => void;
    analysis: string | null;
    isLoading: boolean;
}

const GoldenScriptAnalysisModal: React.FC<GoldenScriptAnalysisModalProps> = ({ isOpen, onClose, analysis, isLoading }) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-xl w-full max-w-lg border border-slate-200 dark:border-slate-700 flex flex-col animate-fade-in-down">
                <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-3">
                        <Icon name="brain-circuit" className="h-6 w-6 text-brand-accent" />
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white">AI Script Analysis</h2>
                    </div>
                    <button onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white">
                        <Icon name="x" className="h-6 w-6" />
                    </button>
                </div>

                <div className="p-6">
                    {isLoading ? (
                        <div className="flex items-center justify-center h-32">
                            <Icon name="spinner" className="h-8 w-8 text-brand-accent animate-spin" />
                            <p className="ml-3 text-slate-500 dark:text-slate-400">Analyzing performance data...</p>
                        </div>
                    ) : (
                        <div className="p-4 bg-slate-100 dark:bg-slate-800/50 rounded-md text-slate-700 dark:text-slate-300 italic">
                            <p>{analysis}</p>
                        </div>
                    )}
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

export default GoldenScriptAnalysisModal;
