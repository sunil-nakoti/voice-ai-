
import React from 'react';
// FIX: Corrected import path for types.ts
import { PtpEntry } from '../../types';
import { Icon } from '../Icon';

interface TodaysPtpsProps {
    ptps: PtpEntry[];
}

const TodaysPtps: React.FC<TodaysPtpsProps> = ({ ptps }) => {

    const getStatusClass = (status: 'Paid' | 'Unpaid') => {
        return status === 'Paid' 
            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20' 
            : 'bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20';
    };

    return (
        <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700/60 h-full">
            <div className="flex items-center gap-3 mb-5">
                <div className="p-2.5 bg-emerald-50 dark:bg-emerald-500/10 rounded-xl text-emerald-600 dark:text-emerald-400">
                    <Icon name="dollar" className="h-5 w-5"/>
                </div>
                <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">Commitments &amp; Conversions</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Recent scheduled commitments &amp; conversions</p>
                </div>
            </div>
            <div className="space-y-3 overflow-y-auto pr-1" style={{ maxHeight: '300px' }}>
                {ptps.length === 0 && (
                    <div className="text-center py-8 text-slate-400 dark:text-slate-500 text-sm">
                        No commitments or conversions recorded yet.
                    </div>
                )}
                {ptps.map(ptp => (
                    <div key={ptp.id} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                        <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400 font-bold text-xs">
                                {ptp.debtorName.charAt(0)}
                            </div>
                            <div>
                                <p className="font-semibold text-sm text-slate-900 dark:text-white">{ptp.debtorName}</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">${ptp.amount.toFixed(2)}</p>
                            </div>
                        </div>
                        <span className={`px-2.5 py-1 text-xs font-semibold rounded-lg ${getStatusClass(ptp.status)}`}>
                            {ptp.status}
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default TodaysPtps;
