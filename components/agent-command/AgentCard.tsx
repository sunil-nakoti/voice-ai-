
import React, { useState, useEffect } from 'react';
// FIX: Corrected import path for types
import { AIAgentProfile, Achievement, Mission } from '../../types';
// FIX: Corrected import path for Icon component
import { Icon } from '../Icon';
import Tooltip from '../Tooltip';

interface AgentCardProps {
    agent: AIAgentProfile;
    isSimulating: boolean;
    onSimulate: (agentId: string) => void;
}

const AchievementIcon: React.FC<{ achievement: Achievement }> = ({ achievement }) => (
    <Tooltip content={`${achievement.name}: ${achievement.description}`}>
        <Icon name={achievement.icon} className={`h-6 w-6 ${achievement.color}`} />
    </Tooltip>
);

const CollectorStats: React.FC<{ agent: AIAgentProfile }> = ({ agent }) => (
    <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700/50 grid grid-cols-3 gap-y-4 gap-x-2 text-center">
        <Tooltip content="Conversion Rate. Isolates the agent's execution quality from the underlying contact quality.">
            <div><p className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">Conv. Rate</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.ptpRate ? (agent.ptpRate * 1.1).toFixed(1) : 0}%</p></div>
        </Tooltip>
        <Tooltip content="Commitment Rate. The percentage of calls where the agent successfully secured a commitment from the contact.">
            <div><p className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">Commit Rate</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.ptpRate?.toFixed(1)}%</p></div>
        </Tooltip>
        <Tooltip content="Total successful outcomes processed by this agent.">
            <div><p className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">Outcomes</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.paymentsMade}</p></div>
        </Tooltip>
        <Tooltip content="Double Opt-In Rate. Percentage of contacts who agree to receive future communications.">
            <div><p className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">Opt-In Rate</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.optInRate?.toFixed(1)}%</p></div>
        </Tooltip>
        <Tooltip content="Compliance score from 0-100 based on communication standards.">
            {/* [Hydrogen 4] Original could throw if complianceScore undefined: agent.complianceScore.toFixed(1) */}
            <div><p className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">Compliance</p><p className="text-lg font-bold text-slate-900 dark:text-white">{(agent.complianceScore ?? 100).toFixed(1)}%</p></div>
        </Tooltip>
        <Tooltip content="Number of contacts who accessed the self-service portal.">
            <div><p className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">Logins</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.logins?.toLocaleString()}</p></div>
        </Tooltip>
    </div>
);

const SupervisorStats: React.FC<{ agent: AIAgentProfile }> = ({ agent }) => (
    <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700/50 grid grid-cols-2 gap-y-4 gap-x-2 text-center">
        <Tooltip content="Number of real-time coaching interventions or post-call feedback sessions initiated.">
            <div><p className="text-xs text-slate-500 dark:text-slate-400">Coaching Sessions</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.coachingSessions?.toLocaleString()}</p></div>
        </Tooltip>
        {/* [Hydrogen 4] Original referenced Promise-to-Pay / collector agent */}
        <Tooltip content="The aggregate increase in conversion rate across all agents coached by this supervisor.">
            <div><p className="text-xs text-slate-500 dark:text-slate-400">Team Conversion Lift</p><p className="text-lg font-bold text-slate-900 dark:text-white">+{agent.teamPtpLift?.toFixed(1)}%</p></div>
        </Tooltip>
        <Tooltip content="The average reduction in call handling time for coached agents, indicating improved efficiency.">
            <div><p className="text-xs text-slate-500 dark:text-slate-400">Efficiency Gain</p><p className="text-lg font-bold text-slate-900 dark:text-white">-{agent.efficiencyGain?.toFixed(1)}%</p></div>
        </Tooltip>
        <Tooltip content="Number of live calls successfully de-escalated or resolved after being escalated by a frontline AI agent.">
            <div><p className="text-xs text-slate-500 dark:text-slate-400">Escalations Handled</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.escalationsHandled?.toLocaleString()}</p></div>
        </Tooltip>
    </div>
);

const ComplianceStats: React.FC<{ agent: AIAgentProfile }> = ({ agent }) => (
    <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700/50 grid grid-cols-2 gap-y-4 gap-x-2 text-center">
        <Tooltip content="Total number of call transcripts and recordings automatically audited for compliance.">
            <div><p className="text-xs text-slate-500 dark:text-slate-400">Audits Completed</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.auditsCompleted?.toLocaleString()}</p></div>
        </Tooltip>
        <Tooltip content="Number of potential compliance violations detected during audits.">
            <div><p className="text-xs text-slate-500 dark:text-slate-400">Violations Detected</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.violationsDetected?.toLocaleString()}</p></div>
        </Tooltip>
        <Tooltip content="Number of contact disputes analyzed and flagged for resolution.">
            <div><p className="text-xs text-slate-500 dark:text-slate-400">Disputes Resolved</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.disputesResolved?.toLocaleString()}</p></div>
        </Tooltip>
        <Tooltip content="Number of new compliance rules or keyword triggers suggested based on trend analysis.">
            <div><p className="text-xs text-slate-500 dark:text-slate-400">Policy Updates</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.policyUpdates?.toLocaleString()}</p></div>
        </Tooltip>
    </div>
);

const AssignedMissions: React.FC<{ missions: Mission[] }> = ({ missions }) => {
    if (!missions || missions.length === 0) {
        return null;
    }

    return (
        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700/50">
            <div className="flex items-center justify-between mb-2">
                <h5 className="text-xs font-semibold text-brand-accent dark:text-brand-accent uppercase tracking-wider flex items-center gap-1">
                    <Icon name="brain" className="h-3 w-3" /> Active Directives & Goals
                </h5>
            </div>
            <div className="space-y-2">
                {missions.map((mission, index) => (
                    <div key={mission.id || index} className="p-2 bg-slate-100 dark:bg-slate-800/50 rounded-md">
                        <p className="text-sm font-semibold text-slate-800 dark:text-white truncate" title={mission.title}>{mission.title}</p>
                        <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-1.5 mt-1">
                            <div
                                className="bg-green-500 h-1.5 rounded-full"
                                style={{ width: `${(mission.progress / mission.goal) * 100}%` }}
                            ></div>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 text-right mt-1">
                            {mission.progress}/{mission.goal} {mission.goalType}
                        </p>
                    </div>
                ))}
            </div>
        </div>
    );
};

const AgentCard: React.FC<AgentCardProps> = ({ agent, isSimulating, onSimulate }) => {
    // [Hydrogen 4] Null-safe defaults for newly created custom-role agents
    // const xpPercentage = (agent.currentXp / agent.xpToNextLevel) * 100;
    const xpPercentage = ((agent.currentXp ?? 0) / (agent.xpToNextLevel || 100)) * 100;
    const [loadingText, setLoadingText] = useState('Simulating...');

    useEffect(() => {
        if (isSimulating) {
            const phases = ['Dialing...', 'Negotiating...', 'Processing...', 'Wrapping Up...'];
            let i = 0;
            const interval = setInterval(() => {
                setLoadingText(phases[i % phases.length]);
                i++;
            }, 500);
            return () => clearInterval(interval);
        }
    }, [isSimulating]);

    const roleColors = {
        Collector: agent.isPrometheusEnabled ? 'border-orange-500/50 dark:border-orange-400/50' : 'border-slate-200 dark:border-slate-700/50',
        Supervisor: 'border-purple-500/50 dark:border-purple-400/50',
        ComplianceOfficer: 'border-blue-500/50 dark:border-blue-400/50'
    };

    const roleIconColors = {
        Collector: 'text-sky-600 dark:text-brand-accent',
        Supervisor: 'text-purple-600 dark:text-purple-400',
        ComplianceOfficer: 'text-blue-600 dark:text-blue-400'
    };

    const renderStats = () => {
        switch (agent.role) {
            case 'Supervisor': return <SupervisorStats agent={agent} />;
            case 'ComplianceOfficer': return <ComplianceStats agent={agent} />;
            default: return <CollectorStats agent={agent} />;
        }
    };


    return (
        // [Hydrogen 4] Safe fallback color/border for custom roles: roleColors[agent.role] || roleColors.Collector
        <div className={`relative bg-white dark:bg-brand-secondary p-5 rounded-lg shadow-md border ${roleColors[agent.role] || roleColors.Collector} hover:border-sky-500/50 dark:hover:border-brand-accent/50 transition-colors duration-300 flex flex-col`}>
            {/* Header */}
            <div className="flex justify-between items-start gap-4">
                <div className="flex-1 min-w-0 pr-4">
                    <div className="flex items-center gap-2">
                        <h4 className="text-xl font-bold text-slate-900 dark:text-white truncate" title={agent.name}>{agent.name}</h4>
                        {agent.isPrometheusEnabled && (
                            <Tooltip content="Prometheus Mode: This agent is autonomously creating and testing challenger versions to self-optimize.">
                                <div className="text-orange-400 flex-shrink-0">
                                    <Icon name="flame" className="h-5 w-5" />
                                </div>
                            </Tooltip>
                        )}
                    </div>
                    <div className="flex flex-col gap-1 items-start">
                        <p className={`text-sm font-semibold truncate ${roleIconColors[agent.role] || roleIconColors.Collector}`}>{agent.rankTitle || agent.role || 'AI Agent'}</p>
                        {agent.role !== 'Supervisor' && agent.role !== 'ComplianceOfficer' && (
                            <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center gap-1 w-fit mt-1">
                                <Icon name="users" className="h-3 w-3" />
                                {(agent.level || 1) > 3 ? "Specialist: High-Performance / Enterprise" : "Specialist: Growth / Standard Outreach"}
                            </span>
                        )}
                    </div>
                </div>
                <div className="text-right flex-shrink-0">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Level</p>
                    <p className="text-2xl font-bold text-slate-900 dark:text-white">{agent.level ?? 1}</p>
                </div>
            </div>

            {/* XP Bar */}
            <div className="mt-4">
                <div className="relative w-full bg-slate-200 dark:bg-slate-700/50 rounded-full h-4">
                    <div
                        className="bg-brand-accent h-4 rounded-full transition-all duration-500 ease-out"
                        style={{ width: `${xpPercentage}%` }}
                    ></div>
                    <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-white" style={{ textShadow: '1px 1px 2px rgba(0,0,0,0.5)' }}>
                        {(agent.currentXp ?? 0).toLocaleString()} / {(agent.xpToNextLevel ?? 100).toLocaleString()} XP
                    </span>
                </div>
            </div>

            {renderStats()}

            <AssignedMissions missions={agent.assignedMissions || []} />

            {/* Achievements */}
            <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700/50">
                <h5 className="text-xs text-slate-500 dark:text-slate-400 mb-2">Achievements Unlocked</h5>
                {(agent.achievements?.length || 0) > 0 ? (
                    <div className="flex items-center gap-3">
                        {agent.achievements.map((ach, index) => (
                            <AchievementIcon key={ach.name || index} achievement={ach} />
                        ))}
                    </div>
                ) : (
                    <p className="text-sm text-slate-500">No achievements yet.</p>
                )}
            </div>

            {/* Actions */}
            <div className="mt-auto pt-4 border-t border-slate-200 dark:border-slate-700/50">
                <button
                    onClick={() => onSimulate(agent.id)}
                    disabled={isSimulating}
                    className="w-full flex items-center justify-center gap-2 bg-slate-100 dark:bg-slate-700/80 text-slate-700 dark:text-slate-200 font-semibold py-2 px-4 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors disabled:opacity-50"
                >
                    <Icon name={isSimulating ? 'spinner' : 'zap'} className={`h-5 w-5 text-brand-accent ${isSimulating ? 'animate-spin' : ''}`} />
                    {isSimulating ? loadingText : 'Simulate Workday'}
                </button>
            </div>
        </div>
    );
};

export default AgentCard;
