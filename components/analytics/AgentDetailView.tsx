import React from 'react';
import { AIAgentProfile, Achievement, Mission } from '../../types';
import { Icon } from '../Icon';
import Tooltip from '../Tooltip';

// --- Reusable Sub-components (from AgentCard) ---

const AchievementIcon: React.FC<{ achievement: Achievement }> = ({ achievement }) => (
    <Tooltip content={`${achievement.name}: ${achievement.description}`}>
        <Icon name={achievement.icon} className={`h-6 w-6 ${achievement.color}`} />
    </Tooltip>
);

const CollectorStats: React.FC<{ agent: AIAgentProfile }> = ({ agent }) => (
    <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700/50 grid grid-cols-3 gap-y-4 gap-x-2 text-center">
        <Tooltip content="Right-Party Contact Rate."><p className="text-xs text-slate-500 dark:text-slate-400">RPC Rate</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.rpcRate?.toFixed(1)}%</p></Tooltip>
        <Tooltip content="Promise-to-Pay Rate."><p className="text-xs text-slate-500 dark:text-slate-400">PTP Rate</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.ptpRate?.toFixed(1)}%</p></Tooltip>
        <Tooltip content="Total payments collected."><p className="text-xs text-slate-500 dark:text-slate-400">Payments</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.paymentsMade}</p></Tooltip>
        <Tooltip content="Double Opt-In Rate."><p className="text-xs text-slate-500 dark:text-slate-400">Opt-In Rate</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.optInRate?.toFixed(1)}%</p></Tooltip>
        <Tooltip content="Compliance adherence score."><p className="text-xs text-slate-500 dark:text-slate-400">Compliance</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.complianceScore.toFixed(1)}%</p></Tooltip>
        <Tooltip content="Payment portal logins attributed."><p className="text-xs text-slate-500 dark:text-slate-400">Logins</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.logins?.toLocaleString()}</p></Tooltip>
    </div>
);

const SupervisorStats: React.FC<{ agent: AIAgentProfile }> = ({ agent }) => (
    <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700/50 grid grid-cols-2 gap-y-4 gap-x-2 text-center">
        <Tooltip content="Coaching interventions initiated."><div><p className="text-xs text-slate-500 dark:text-slate-400">Coaching Sessions</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.coachingSessions?.toLocaleString()}</p></div></Tooltip>
        <Tooltip content="Aggregate PTP rate increase across coached agents."><div><p className="text-xs text-slate-500 dark:text-slate-400">Team PTP Lift</p><p className="text-lg font-bold text-slate-900 dark:text-white">+{agent.teamPtpLift?.toFixed(1)}%</p></div></Tooltip>
        <Tooltip content="Average call handling time reduction."><div><p className="text-xs text-slate-500 dark:text-slate-400">Efficiency Gain</p><p className="text-lg font-bold text-slate-900 dark:text-white">-{agent.efficiencyGain?.toFixed(1)}%</p></div></Tooltip>
        <Tooltip content="Escalated calls successfully handled."><div><p className="text-xs text-slate-500 dark:text-slate-400">Escalations Handled</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.escalationsHandled?.toLocaleString()}</p></div></Tooltip>
    </div>
);

const ComplianceStats: React.FC<{ agent: AIAgentProfile }> = ({ agent }) => (
    <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700/50 grid grid-cols-2 gap-y-4 gap-x-2 text-center">
         <Tooltip content="Call transcripts/recordings audited."><div><p className="text-xs text-slate-500 dark:text-slate-400">Audits Completed</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.auditsCompleted?.toLocaleString()}</p></div></Tooltip>
        <Tooltip content="Potential compliance violations detected."><div><p className="text-xs text-slate-500 dark:text-slate-400">Violations Detected</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.violationsDetected?.toLocaleString()}</p></div></Tooltip>
        <Tooltip content="Debtor disputes analyzed."><div><p className="text-xs text-slate-500 dark:text-slate-400">Disputes Resolved</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.disputesResolved?.toLocaleString()}</p></div></Tooltip>
        <Tooltip content="New compliance rules suggested."><div><p className="text-xs text-slate-500 dark:text-slate-400">Policy Updates</p><p className="text-lg font-bold text-slate-900 dark:text-white">{agent.policyUpdates?.toLocaleString()}</p></div></Tooltip>
    </div>
);

const AssignedMissions: React.FC<{ missions: Mission[] }> = ({ missions }) => {
    if (!missions || missions.length === 0) return null;
    return (
        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700/50">
            <h5 className="text-sm font-semibold text-slate-800 dark:text-white mb-2">Assigned Missions</h5>
            <div className="space-y-2">
                {missions.map((mission, index) => (
                    <div key={mission.id || index} className="p-2 bg-slate-100 dark:bg-slate-800/50 rounded-md">
                        <p className="text-sm font-semibold text-slate-800 dark:text-white truncate" title={mission.title}>{mission.title}</p>
                        <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-1.5 mt-1"><div className="bg-green-500 h-1.5 rounded-full" style={{ width: `${(mission.progress / mission.goal) * 100}%` }} /></div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 text-right mt-1">{mission.progress}/{mission.goal} {mission.goalType}</p>
                    </div>
                ))}
            </div>
        </div>
    );
};

const PrometheusStatus: React.FC<{ agent: AIAgentProfile; onPromote: (agentId: string) => void; }> = ({ agent, onPromote }) => {
    if (!agent.isPrometheusEnabled || !agent.prometheusStatus) return null;
    const { challengerName, performanceLift } = agent.prometheusStatus;
    return (
        <div className="mt-6 p-4 bg-gradient-to-r from-orange-400/20 to-amber-400/20 dark:from-orange-900/50 dark:to-amber-900/50 rounded-lg border border-orange-400/30">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <Icon name="flame" className="h-8 w-8 text-orange-500" />
                    <div>
                        <h4 className="font-bold text-orange-800 dark:text-orange-300">Prometheus Mode Active</h4>
                        <p className="text-sm text-slate-600 dark:text-slate-300">Challenger <span className="font-semibold">{challengerName}</span> is live testing with a <span className="font-semibold text-green-600 dark:text-green-400">+{performanceLift}%</span> PTP rate lift.</p>
                    </div>
                </div>
                <button onClick={() => onPromote(agent.id)} className="bg-green-600 text-white font-bold py-2 px-4 rounded-lg hover:bg-green-700 transition-colors">Promote to Champion</button>
            </div>
        </div>
    );
};


const InfoRow: React.FC<{ label: string; value: React.ReactNode; isBlock?: boolean }> = ({ label, value, isBlock }) => (
    <div className={`py-2 border-b border-slate-200 dark:border-slate-700/50 last:border-b-0 ${isBlock ? 'flex flex-col' : 'flex justify-between items-start'}`}>
        <p className={`text-sm text-slate-500 dark:text-slate-400 ${isBlock ? 'mb-1' : ''}`}>{label}</p>
        <div className={`text-sm font-semibold text-slate-800 dark:text-white ${isBlock ? '' : 'text-right max-w-xs'}`}>{value}</div>
    </div>
);

// --- Main Component ---

interface AgentDetailViewProps {
    agent: AIAgentProfile;
    onPromote: (agentId: string) => void;
}

const AgentDetailView: React.FC<AgentDetailViewProps> = ({ agent, onPromote }) => {
    const xpPercentage = (agent.currentXp / agent.xpToNextLevel) * 100;

    const renderStats = () => {
        switch (agent.role) {
            case 'Supervisor': return <SupervisorStats agent={agent} />;
            case 'ComplianceOfficer': return <ComplianceStats agent={agent} />;
            default: return <CollectorStats agent={agent} />;
        }
    };

    return (
        <div className="bg-white dark:bg-brand-secondary p-6 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50">
            <div className="flex justify-between items-start">
                <div>
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{agent.name}</h2>
                    <p className="text-md font-semibold text-sky-600 dark:text-brand-accent">{agent.rankTitle}</p>
                </div>
                <div className="text-right">
                    <p className="text-sm text-slate-500 dark:text-slate-400">Level</p>
                    <p className="text-4xl font-bold text-slate-900 dark:text-white">{agent.level}</p>
                </div>
            </div>

            <div className="mt-4">
                <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1"><span>XP</span><span>{agent.currentXp.toLocaleString()} / {agent.xpToNextLevel.toLocaleString()}</span></div>
                <div className="w-full bg-slate-200 dark:bg-slate-700/50 rounded-full h-2.5"><div className="bg-brand-accent h-2.5 rounded-full" style={{ width: `${xpPercentage}%` }} /></div>
            </div>

            {renderStats()}
            <AssignedMissions missions={agent.assignedMissions || []} />

            <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700/50">
                <h5 className="text-sm font-semibold text-slate-800 dark:text-white mb-2">Achievements</h5>
                {agent.achievements.length > 0 ? (<div className="flex items-center gap-3">{agent.achievements.map((ach, index) => (<AchievementIcon key={ach.name || index} achievement={ach} />))}</div>) : (<p className="text-sm text-slate-500">No achievements yet.</p>)}
            </div>
            
            <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-700/50 space-y-2">
                <h4 className="font-semibold text-slate-800 dark:text-white mb-2">Configuration Details</h4>
                <InfoRow label="Base Persona" value={agent.configuration.basePersona} />
                <InfoRow label="System Prompt" value={<p className="text-xs italic bg-slate-100 dark:bg-slate-800 p-2 rounded-md">{agent.configuration.systemPrompt}</p>} isBlock />
                <InfoRow label="Response Latency" value={`${agent.configuration.responseLatency}ms`} />
                <InfoRow label="Interruption Sensitivity" value={agent.configuration.interruptionSensitivity} />
                <InfoRow label="Default Voice" value={agent.configuration.defaultVoice} />
            </div>

            {agent.role === 'Collector' && <PrometheusStatus agent={agent} onPromote={onPromote} />}
        </div>
    );
};

export default AgentDetailView;
