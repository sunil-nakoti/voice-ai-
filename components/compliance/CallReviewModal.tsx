import React from 'react';
import { CallReport } from '../../types';
import { Icon } from '../Icon';

interface CallReviewModalProps {
    report: CallReport;
    onClose: () => void;
}

const TranscriptItem: React.FC<{ entry: CallReport['transcript'][0] }> = ({ entry }) => {
    const isAI = entry.speaker === 'AI';
    const formatTime = (seconds: number) => new Date(seconds * 1000).toISOString().substr(14, 5);
    return (
        <div className={`flex gap-3 ${isAI ? '' : 'justify-end'}`}>
            <div className={`max-w-md p-3 rounded-lg ${isAI ? 'bg-slate-200 dark:bg-slate-700' : 'bg-sky-500 dark:bg-brand-accent/80'}`}>
                <p className={`text-sm ${isAI ? 'text-slate-800 dark:text-white' : 'text-white'}`}>{entry.text}</p>
                <p className={`text-xs mt-1 ${isAI ? 'text-slate-500 dark:text-slate-400' : 'text-sky-100'}`}>{formatTime(entry.timestamp)}</p>
            </div>
        </div>
    );
};

const CallReviewModal: React.FC<CallReviewModalProps> = ({ report, onClose }) => {
    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-xl w-full max-w-2xl border border-slate-200 dark:border-slate-700 max-h-[90vh] flex flex-col animate-fade-in-down">
                <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-700">
                    <div>
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Full Call Review</h2>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            {report.debtorName} with {report.agentName} on {new Date(report.timestamp).toLocaleString()}
                        </p>
                    </div>
                    <button onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white">
                        <Icon name="x" className="h-6 w-6" />
                    </button>
                </div>

                <div className="p-4 flex-1 overflow-y-auto space-y-3">
                    {report.transcript.map((entry, index) => (
                        <TranscriptItem key={index} entry={entry} />
                    ))}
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

export default CallReviewModal;
