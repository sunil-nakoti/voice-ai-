import React from 'react';
import { LiveCall, LiveSms, LoginEvent } from '../../types';
import LiveKpiGrid from './LiveKpiGrid';
import LiveCallFeed from './LiveCallFeed';
import SmartCoach from './SmartCoach';

interface LiveDashboardProps {
    calls: LiveCall[];
    sms: LiveSms[];
    paymentsMade: number;
    logins: number;
    loginEvents: LoginEvent[];
    coachedCallId: string | null;
    setCoachedCallId: (id: string | null) => void;
    coachedCall: LiveCall | null;
}

const LiveDashboard: React.FC<LiveDashboardProps> = (props) => {
    const { calls, sms, paymentsMade, logins, loginEvents, coachedCallId, setCoachedCallId, coachedCall } = props;
    return (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 flex-1 min-h-[800px]">
            <div className="lg:col-span-1 flex flex-col gap-6">
                <LiveKpiGrid calls={calls} sms={sms} paymentsMade={paymentsMade} logins={logins} loginEvents={loginEvents} />
            </div>
            <div className="lg:col-span-2 flex flex-col gap-6 flex-1 min-h-0">
                <div className="flex-1 overflow-hidden min-h-[300px] flex flex-col">
                    <LiveCallFeed calls={calls} coachedCallId={coachedCallId} setCoachedCallId={setCoachedCallId} />
                </div>
                <div className="flex-1 overflow-hidden min-h-[300px] flex flex-col">
                    {/* SMS Feed */}
                    <div className="bg-white dark:bg-brand-secondary p-4 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700/50 flex flex-col h-full overflow-hidden">
                        <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-3">Live SMS Feed</h3>
                        <div className="flex-1 overflow-y-auto pr-2 space-y-2">
                            {sms.length === 0 ? (
                                <div className="flex items-center justify-center h-full text-slate-500 dark:text-slate-400">
                                    <p>Waiting for SMS events...</p>
                                </div>
                            ) : (
                                sms.map(s => (
                                    <div key={s.id} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-700">
                                        <div className="flex justify-between items-center mb-1">
                                            <span className="font-semibold text-sm text-slate-900 dark:text-white">{s.debtorName}</span>
                                            <span className={`text-xs px-2 py-0.5 rounded-full ${s.direction === 'inbound' ? 'bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-300' : 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300'}`}>
                                                {s.direction}
                                            </span>
                                        </div>
                                        <p className="text-sm text-slate-600 dark:text-slate-300 truncate">{s.message}</p>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            </div>
            <div className="lg:col-span-1 flex flex-col flex-1 min-h-0">
                <SmartCoach call={coachedCall} />
            </div>
        </div>
    );
};

export default LiveDashboard;
