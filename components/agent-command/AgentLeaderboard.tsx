import React, { useState } from 'react';
// FIX: Corrected import path for types
import { AIAgentProfile } from '../../types';
import Tooltip from '../Tooltip';

interface AgentLeaderboardProps {
    agents: AIAgentProfile[];
}

type SortKey = 'totalCalls' | 'ptpRate' | 'complianceScore' | 'rpcRate' | 'optInRate' | 'optOutRate';

const tooltipContent: Record<SortKey, string> = {
    totalCalls: "Total live calls handled by this AI agent.",
    rpcRate: "Connect Rate. Percentage of calls that connected and established two-way conversation.",
    ptpRate: "Completion Rate. How consistently connected calls reached a clean completed outcome.",
    complianceScore: "Compliance & QA Score (0-100) based on call audits and adherence checks.",
    optInRate: "Positive Opt-In Rate. Percentage of interactions where contacts agreed to follow-ups.",
    optOutRate: "Opt-Out / DNC Rate. Percentage of interactions where contacts requested no further outreach."
};

const AgentLeaderboard: React.FC<AgentLeaderboardProps> = ({ agents }) => {
    const [sortKey, setSortKey] = useState<SortKey>('ptpRate');

    const sortedAgents = [...agents].sort((a, b) => {
        if (sortKey === 'optOutRate') {
            return (a[sortKey as keyof AIAgentProfile] as number ?? 0) - (b[sortKey as keyof AIAgentProfile] as number ?? 0);
        }
        return (b[sortKey as keyof AIAgentProfile] as number ?? 0) - (a[sortKey as keyof AIAgentProfile] as number ?? 0);
    });

    const TabButton: React.FC<{ label: string; sortValue: SortKey }> = ({ label, sortValue }) => (
        <button
            onClick={() => setSortKey(sortValue)}
            className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors ${
                sortKey === sortValue ? 'bg-brand-accent text-white' : 'bg-slate-200 text-slate-600 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-300 dark:hover:bg-slate-600'
            }`}
        >
            {label}
        </button>
    );

    return (
        <div className="">
            <div className="flex justify-center flex-wrap gap-2 mb-3">
                <TabButton label="Completion Rate" sortValue="ptpRate" />
                <TabButton label="Total Calls" sortValue="totalCalls" />
                <TabButton label="Compliance Score" sortValue="complianceScore" />
                <TabButton label="Connect Rate" sortValue="rpcRate" />
            </div>
            <div className="space-y-2">
                {sortedAgents.map((agent, index) => (
                    <div key={agent.id} className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-800/50 rounded-md">
                        <div className="flex items-center gap-3 min-w-0 pr-2">
                            <span className="font-bold text-slate-900 dark:text-white text-sm w-6 flex-shrink-0 text-center">{index + 1}</span>
                            <div className="min-w-0 flex-1">
                                <p className="font-medium text-slate-900 dark:text-white truncate" title={agent.name}>{agent.name}</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">Lvl {agent.level ?? 1}</p>
                            </div>
                        </div>
                        <Tooltip content={tooltipContent[sortKey]}>
                            <span className={`font-bold text-sm cursor-help flex-shrink-0 ${sortKey === 'optOutRate' ? 'text-orange-500 dark:text-orange-400' : 'text-sky-600 dark:text-brand-accent'}`}>
                                {sortKey === 'totalCalls' 
                                    ? (agent.totalCalls ?? 0).toLocaleString()
                                    : `${((agent as any)[sortKey] ?? 0).toFixed(1)}%`
                                }
                            </span>
                        </Tooltip>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default AgentLeaderboard;
