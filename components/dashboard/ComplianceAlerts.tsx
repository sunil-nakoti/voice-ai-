
import React from 'react';
// FIX: Corrected import path for types.ts
import { ComplianceAlert } from '../../types';
import { Icon } from '../Icon';

interface ComplianceAlertsProps {
    alerts: ComplianceAlert[];
}

const ComplianceAlerts: React.FC<ComplianceAlertsProps> = ({ alerts }) => {
    
    const getSeverityStyles = (severity: 'High' | 'Medium' | 'Low') => {
        switch (severity) {
            case 'High': return {
                bg: 'bg-rose-50 dark:bg-rose-500/5', 
                border: 'border-rose-100 dark:border-rose-500/20', 
                text: 'text-rose-900 dark:text-rose-200',
                icon: 'text-rose-500'
            };
            case 'Medium': return {
                bg: 'bg-amber-50 dark:bg-amber-500/5', 
                border: 'border-amber-100 dark:border-amber-500/20', 
                text: 'text-amber-900 dark:text-amber-200',
                icon: 'text-amber-500'
            };
            case 'Low': return {
                bg: 'bg-sky-50 dark:bg-sky-500/5', 
                border: 'border-sky-100 dark:border-sky-500/20', 
                text: 'text-sky-900 dark:text-sky-200',
                icon: 'text-sky-500'
            };
        }
    };

    return (
        <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700/60 h-full">
            <div className="flex items-center gap-3 mb-5">
                <div className="p-2.5 bg-rose-50 dark:bg-rose-500/10 rounded-xl text-rose-600 dark:text-rose-400">
                    <Icon name="alert-triangle" className="h-5 w-5"/>
                </div>
                <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">Compliance Alerts</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Recent flags & violations</p>
                </div>
            </div>
            <div className="space-y-3 overflow-y-auto pr-1" style={{ maxHeight: '300px' }}>
                {alerts.length === 0 && (
                    <div className="text-center py-8 text-slate-400 dark:text-slate-500 text-sm">
                        All systems compliant. No active alerts.
                    </div>
                )}
                {alerts.map(alert => {
                    const styles = getSeverityStyles(alert.severity);
                    return (
                        <div key={alert.id} className={`p-3 rounded-xl border ${styles.bg} ${styles.border} transition-all hover:scale-[1.01]`}>
                            <div className="flex items-start gap-3">
                                 <div className={`mt-0.5 ${styles.icon}`}>
                                     <Icon name="warning" className="h-5 w-5"/>
                                 </div>
                                 <div className="flex-1">
                                    <div className="flex justify-between items-start mb-1">
                                        <span className={`text-xs font-bold px-2 py-0.5 rounded-md bg-white/60 dark:bg-black/20 ${styles.icon}`}>
                                            {alert.severity} Priority
                                        </span>
                                        <span className="text-xs text-slate-400 dark:text-slate-500 font-mono">
                                            {new Date(alert.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                                        </span>
                                    </div>
                                    <p className={`text-sm font-medium leading-snug ${styles.text}`}>{alert.message}</p>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default ComplianceAlerts;
