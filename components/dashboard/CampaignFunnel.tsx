
import React from 'react';
import { FunnelStage, LoginEvent } from '../../types';
import { Icon } from '../Icon';
import LiveLoginNotifications from '../notifications/LiveLoginNotifications';

interface CampaignFunnelProps {
    data: FunnelStage[];
    loginEvents: LoginEvent[];
}

const CampaignFunnel: React.FC<CampaignFunnelProps> = ({ data, loginEvents }) => {
    
    const calculateConversion = (current: number, previous: number) => {
        if (previous === 0) return 'N/A';
        return `${((current / previous) * 100).toFixed(1)}%`;
    };

    return (
        <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700/60 flex flex-col h-full">
             <div className="flex items-center justify-between gap-3 mb-6">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-indigo-50 dark:bg-indigo-500/10 rounded-xl text-indigo-600 dark:text-indigo-400">
                        <Icon name="funnel" className="h-5 w-5"/>
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white">Conversion Funnel</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Real-time performance flow</p>
                    </div>
                </div>
                <LiveLoginNotifications loginEvents={loginEvents} />
            </div>
            
            <div className="space-y-6 flex-1 flex flex-col justify-center">
                {data.map((stage, index) => {
                    const parentStage = stage.parentStageIndex !== undefined 
                        ? data[stage.parentStageIndex] 
                        : (index > 0 ? data[index - 1] : null);
                    
                    const stageValue = stage.value || 0;
                    const parentValue = parentStage ? (parentStage.value || 0) : stageValue;
                    const conversionRate = parentStage ? calculateConversion(stageValue, parentValue) : null;
                    
                    const firstStageValue = data[0]?.value || 0;
                    const widthPercentage = firstStageValue > 0 ? (stageValue / firstStageValue) * 100 : 0;

                    return (
                        <div key={stage.name} className="relative">
                            <div className="flex justify-between items-end text-sm mb-2">
                                <span className="font-semibold text-slate-700 dark:text-slate-200">{stage.name}</span>
                                <div className="text-right">
                                    <span className="font-bold text-slate-900 dark:text-white text-base block">{stageValue.toLocaleString()}</span>
                                </div>
                            </div>
                            <div className="relative h-3 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                                <div 
                                    className="h-full rounded-full transition-all duration-1000 ease-out relative overflow-hidden" 
                                    style={{ width: `${widthPercentage}%`, backgroundColor: stage.color }}
                                >
                                    <div className="absolute inset-0 bg-white/20 w-full h-full animate-[shimmer_2s_infinite]"></div>
                                </div>
                            </div>
                            {conversionRate && (
                                <div className="absolute right-0 -bottom-5 text-xs font-medium text-slate-400 dark:text-slate-500">
                                    <span className="text-emerald-500 font-bold">{conversionRate}</span> conv.
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default CampaignFunnel;
