import React, { useState, useEffect } from 'react';
import { Icon } from './Icon';
import { CampaignSimulationResult } from '../types';
import { apiService } from '../services/apiService';

interface CampaignSimulationModalProps {
    isOpen: boolean;
    onClose: () => void;
    portfolioId?: string;
}

const emptyResult: CampaignSimulationResult = {
    predictedPtpRate: 0,
    predictedTotalCollections: 0,
    mostCommonObjection: {
        name: 'No historical objections recorded yet.',
        percentage: 0
    },
    predictedComplianceFlags: 0,
    basedOnCalls: 0,
    contactsInScope: 0,
};


const SimulationResultDisplay: React.FC<{ result: CampaignSimulationResult }> = ({ result }) => (
    <div className="space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
            <div className="bg-slate-100 dark:bg-slate-800/50 p-3 rounded-md">
                <p className="text-xs text-sky-600 dark:text-brand-accent">Projected Conv. Rate</p>
                <p className="text-3xl font-bold text-slate-900 dark:text-white">{result.predictedPtpRate}%</p>
            </div>
            <div className="bg-slate-100 dark:bg-slate-800/50 p-3 rounded-md">
                <p className="text-xs text-green-600 dark:text-green-400">Projected Value</p>
                <p className="text-3xl font-bold text-slate-900 dark:text-white">${result.predictedTotalCollections.toLocaleString()}</p>
            </div>
            <div className="bg-slate-100 dark:bg-slate-800/50 p-3 rounded-md">
                <p className="text-xs text-yellow-600 dark:text-yellow-400">Compliance Flags</p>
                <p className="text-3xl font-bold text-slate-900 dark:text-white">{result.predictedComplianceFlags}</p>
            </div>
             <div className="bg-slate-100 dark:bg-slate-800/50 p-3 rounded-md">
                <p className="text-xs text-orange-600 dark:text-orange-400">Connect Baseline</p>
                <p className="text-3xl font-bold text-slate-900 dark:text-white">{result.mostCommonObjection.percentage}%</p>
            </div>
        </div>
        <div className="p-3 bg-orange-50 dark:bg-orange-900/30 rounded-md">
            <p className="text-sm font-semibold text-orange-700 dark:text-orange-300 mb-1">
                Primary Objection / Baseline ({result.basedOnCalls ?? 0} historical calls · {result.contactsInScope ?? 0} list contacts):
            </p>
            <p className="text-sm text-orange-800 dark:text-orange-200">{result.mostCommonObjection.name}</p>
        </div>
    </div>
);


const CampaignSimulationModal: React.FC<CampaignSimulationModalProps> = ({ isOpen, onClose, portfolioId }) => {
    const [status, setStatus] = useState<'running' | 'complete' | 'error'>('running');
    const [progress, setProgress] = useState(0);
    const [result, setResult] = useState<CampaignSimulationResult>(emptyResult);

    useEffect(() => {
        if (!isOpen) {
            setStatus('running');
            setProgress(0);
            return;
        }

        let cancelled = false;
        setProgress(35);
        apiService.simulateCampaignForecast(portfolioId)
            .then((data) => {
                if (cancelled) return;
                setResult(data || emptyResult);
                setProgress(100);
                setStatus('complete');
            })
            .catch(() => {
                if (cancelled) return;
                setResult(emptyResult);
                setProgress(100);
                setStatus('complete');
            });

        return () => { cancelled = true; };
    }, [isOpen, portfolioId]);

    if (!isOpen) return null;
    
    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-xl w-full max-w-2xl border border-slate-200 dark:border-slate-700 flex flex-col">
                <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-3">
                        <Icon name="flask-conical" className="h-6 w-6 text-brand-accent"/>
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Campaign Forecast</h2>
                    </div>
                    <button onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white"><Icon name="x" className="h-6 w-6" /></button>
                </div>
                
                <div className="p-6">
                    {status === 'running' && (
                        <div className="text-center">
                            <Icon name="spinner" className="h-12 w-12 mx-auto text-brand-accent animate-spin mb-4" />
                            <h3 className="text-lg font-semibold text-slate-800 dark:text-white">Calculating Historical Campaign Forecast...</h3>
                            <p className="text-sm text-slate-500 dark:text-slate-400">Aggregating real tenant call reports, compliance flags, and contact baseline.</p>
                            <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-2.5 mt-4">
                                <div className="bg-brand-accent h-2.5 rounded-full transition-all duration-300" style={{ width: `${progress}%` }}></div>
                            </div>
                        </div>
                    )}
                    {status === 'complete' && <SimulationResultDisplay result={result} />}
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-4">
                    <button onClick={onClose} className="bg-slate-200 text-slate-800 dark:bg-slate-600 dark:text-white font-semibold py-2 px-4 rounded-lg">
                        Close
                    </button>
                    <button onClick={onClose} disabled={status !== 'complete'} className="bg-brand-accent text-white font-semibold py-2 px-4 rounded-lg disabled:opacity-50">
                        Use Settings
                    </button>
                </div>
            </div>
        </div>
    );
};

export default CampaignSimulationModal;