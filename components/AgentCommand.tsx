
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { AIAgentProfile, Mission, Kpi } from '../types';
import AgentCard from './agent-command/AgentCard';
import MissionsBoard from './agent-command/MissionsBoard';
import AgentLeaderboard from './agent-command/AgentLeaderboard';
import { Icon } from './Icon';
import Tooltip from './Tooltip';
import MissionCreatorModal from './agent-command/MissionCreatorModal';
import { apiService } from '../services/apiService';
import ConfirmationModal from './ConfirmationModal';
import { useToast } from '../hooks/useToast';
import KpiCard from './KpiCard';
import DailyReportModal from './agent-command/DailyReportModal';
// [Hydrogen 4] Allow creating & editing AI agents directly from AI Agents page
import { NegotiationModel } from '../types';
import AgentEditorModal from './analytics/AgentEditorModal';

const AgentCommandSkeleton: React.FC = () => (
    <div className="animate-pulse">
        <div className="h-8 w-64 bg-slate-200 dark:bg-brand-secondary rounded-md mb-6"></div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <div className="bg-slate-200 dark:bg-brand-secondary h-28 rounded-lg"></div>
            <div className="bg-slate-200 dark:bg-brand-secondary h-28 rounded-lg"></div>
            <div className="bg-slate-200 dark:bg-brand-secondary h-28 rounded-lg"></div>
            <div className="bg-slate-200 dark:bg-brand-secondary h-28 rounded-lg"></div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-8">
                <div className="h-64 bg-slate-200 dark:bg-brand-secondary rounded-lg"></div>
                <div className="h-96 bg-slate-200 dark:bg-brand-secondary rounded-lg"></div>
            </div>
            <div className="space-y-6">
                <div className="h-64 bg-slate-200 dark:bg-brand-secondary rounded-lg"></div>
                <div className="h-96 bg-slate-200 dark:bg-brand-secondary rounded-lg"></div>
            </div>
        </div>
    </div>
);


const AgentCommand: React.FC = () => {
    const [agents, setAgents] = useState<AIAgentProfile[]>([]);
    const [missions, setMissions] = useState<Mission[]>([]);
    const [isMissionModalOpen, setIsMissionModalOpen] = useState(false);
    const [editingMission, setEditingMission] = useState<Mission | null>(null);
    const [missionToDelete, setMissionToDelete] = useState<Mission | null>(null);
    const [simulatingAgentId, setSimulatingAgentId] = useState<string | null>(null);

    // [Hydrogen 4] State for creating/editing AI agents right inside AI Agents hub
    const [negotiationModels, setNegotiationModels] = useState<NegotiationModel[]>([]);
    const [isAgentModalOpen, setIsAgentModalOpen] = useState(false);
    const [editingAgent, setEditingAgent] = useState<AIAgentProfile | null>(null);
    
    // Daily Report State
    const [dailyReportData, setDailyReportData] = useState<any>(null);
    const [isReportModalOpen, setIsReportModalOpen] = useState(false);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    
    const navigate = useNavigate();
    const addToast = useToast();

    const loadData = async () => {
        try {
            setLoading(true);
            setError(null);
            // [Hydrogen 4] Original:
            // const [agentsData, missionsData] = await Promise.all([
            //     apiService.getAgents(),
            //     apiService.getMissions(),
            // ]);
            const [agentsData, missionsData, modelsData] = await Promise.all([
                apiService.getAgents(),
                apiService.getMissions(),
                apiService.getNegotiationModels().catch(() => []),
            ]);
            setAgents(agentsData);
            setMissions(missionsData);
            setNegotiationModels(modelsData);
        } catch (err: any) {
            setError(err.message || "Failed to load agent data.");
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    // [Hydrogen 4] Create/Update AI Agent handler directly on AgentCommand
    const handleSaveAgent = async (agentData: Partial<AIAgentProfile>): Promise<AIAgentProfile> => {
        const isNew = !agentData.id;
        try {
            let result: AIAgentProfile;
            if (isNew) {
                const newAgent = await apiService.createAgent(agentData);
                setAgents(prev => [...prev, newAgent]);
                addToast(`AI Agent "${newAgent.name}" created successfully!`, 'success');
                result = newAgent;
            } else {
                const updatedAgent = await apiService.updateAgent(agentData.id!, agentData);
                setAgents(prev => prev.map(a => a.id === updatedAgent.id ? updatedAgent : a));
                addToast(`AI Agent "${updatedAgent.name}" updated successfully!`, 'success');
                result = updatedAgent;
            }
            setIsAgentModalOpen(false);
            setEditingAgent(null);
            return result;
        } catch (err: any) {
            addToast(err.message || 'Failed to save AI agent.', 'error');
            throw err;
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const agentsWithMissions = useMemo(() => {
        const missionsByAgentId = new Map<string, Mission[]>();
        const generalMissions = missions.filter(m => !m.agentId);

        missions.forEach(mission => {
            if (mission.agentId) {
                if (!missionsByAgentId.has(mission.agentId)) {
                    missionsByAgentId.set(mission.agentId, []);
                }
                missionsByAgentId.get(mission.agentId)!.push(mission);
            }
        });

        return agents.map(agent => ({
            ...agent,
            // Agents should see their own missions AND general missions
            assignedMissions: [...(missionsByAgentId.get(agent.id) || []), ...generalMissions],
        }));
    }, [agents, missions]);

    const managementAis = agentsWithMissions.filter(a => a.role === 'Supervisor' || a.role === 'ComplianceOfficer');
    // [Hydrogen 4] Original hid any custom-role agents (like 'AI Representative' / 'Sales Representative'):
    // const collectorAis = agentsWithMissions.filter(a => a.role === 'Collector');
    const collectorAis = agentsWithMissions.filter(a => a.role !== 'Supervisor' && a.role !== 'ComplianceOfficer');

    const aggregateKpis: Kpi[] = useMemo(() => {
        if (collectorAis.length === 0) return [];
    
        const totalPtpRate = collectorAis.reduce((sum, agent) => sum + (agent.ptpRate || 0), 0);
        const totalRpcRate = collectorAis.reduce((sum, agent) => sum + (agent.rpcRate || 0), 0);
        const totalComplianceScore = collectorAis.reduce((sum, agent) => sum + (agent.complianceScore || 0), 0);
    
        return [
            {
                label: 'Avg. Completion Rate',
                value: `${(totalPtpRate / collectorAis.length).toFixed(1)}%`,
                description: 'Average call completion rate across all active AI agents.',
                icon: 'check',
                color: 'success',
            },
            {
                label: 'Avg. Connect Rate',
                value: `${(totalRpcRate / collectorAis.length).toFixed(1)}%`,
                description: 'Average call connect rate for all active agents.',
                icon: 'phone',
                color: 'accent',
            },
            {
                label: 'Avg. Compliance Score',
                value: `${(totalComplianceScore / collectorAis.length).toFixed(1)}%`,
                description: 'Average compliance score across the AI workforce.',
                icon: 'shield-check',
                color: 'success',
            },
            {
                label: 'Total Active Agents',
                value: collectorAis.length.toString(),
                description: 'Total number of active AI voice agents.',
                icon: 'robot',
            },
        ];
    }, [collectorAis]);

    const handleOpenCreateModal = () => {
        setEditingMission(null);
        setIsMissionModalOpen(true);
    };

    const handleOpenEditModal = (mission: Mission) => {
        setEditingMission(mission);
        setIsMissionModalOpen(true);
    };

    const handleDeleteMission = async () => {
        if (!missionToDelete) return;

        try {
            await apiService.deleteMission(missionToDelete.id);
            setMissions(prev => prev.filter(m => m.id !== missionToDelete.id));
            addToast(`Mission "${missionToDelete.title}" deleted.`, 'success');
            setMissionToDelete(null);
        } catch (err: any) {
            addToast(err.message || 'Failed to delete mission.', 'error');
            setMissionToDelete(null);
        }
    };

    const handleSaveMission = async (missionData: Omit<Mission, 'id' | 'progress'> & { id?: string; progress?: number }) => {
        try {
            const savedMission = await apiService.saveMission(missionData);
            if (missionData.id) {
                setMissions(prev => prev.map(m => m.id === savedMission.id ? savedMission : m));
                addToast(`Mission "${savedMission.title}" updated successfully.`, 'success');
            } else {
                setMissions(prev => [savedMission, ...prev]);
                addToast(`Mission "${savedMission.title}" created successfully.`, 'success');
            }
            setIsMissionModalOpen(false);
        } catch (err: any) {
            addToast(err.message || 'Failed to save mission.', 'error');
        }
    };

    const handleSimulateWorkday = async (agentId: string) => {
        setSimulatingAgentId(agentId);
        try {
            const result = await apiService.getAgentPerformanceReport(agentId);
            const { agent: updatedAgent } = result;
            
            setAgents(prev => prev.map(a => a.id === updatedAgent.id ? updatedAgent : a));
            setDailyReportData(result);
            setIsReportModalOpen(true);

        } catch (err: any) {
            addToast(err.message || 'Failed to load performance report.', 'error');
        } finally {
            setSimulatingAgentId(null);
        }
    };
    
    if (loading) return <AgentCommandSkeleton />;
    if (error) return <div className="text-red-500 text-center">{error}</div>;
    
    return (
        <section>
             {/* Data Telemetry / Integration Health Banner */}
             {/* [Hydrogen 4] Updated legacy DC/ARC branding (original kept commented):
                DC ➔ ARC Link Active | 1. DC AIP | 2. ARC Routing | 3. Live Execution | 4. DC Outcome
             */}
             <div className="bg-slate-900 dark:bg-slate-950 rounded-xl p-4 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-slate-800 shadow-lg">
                <div className="flex items-center gap-3">
                    <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse shadow-[0_0_8px_rgba(34,197,94,0.6)]"></div>
                    <span className="text-slate-300 font-mono text-sm tracking-widest uppercase">Agent Simulator Engine Active</span>
                </div>
                <div className="flex-1 flex items-center justify-center gap-2 md:gap-4 flex-wrap text-sm font-mono text-slate-400">
                    <div className="flex items-center gap-2 bg-slate-800/50 px-3 py-1.5 rounded-md border border-slate-700/50">
                        <Icon name="database" className="h-4 w-4 text-sky-400" />
                        <span className="hidden sm:inline">1. Contact Sync</span>
                        <span className="sm:hidden">1. Contacts</span>
                    </div>
                    <Icon name="chevron-right" className="h-4 w-4 text-slate-600" />
                    <div className="flex items-center gap-2 bg-slate-800/50 px-3 py-1.5 rounded-md border border-slate-700/50">
                        <Icon name="share-2" className="h-4 w-4 text-brand-accent" />
                        <span className="hidden sm:inline">2. AI Agent Routing</span>
                        <span className="sm:hidden">2. Route</span>
                    </div>
                    <Icon name="chevron-right" className="h-4 w-4 text-slate-600" />
                    <div className="flex items-center gap-2 bg-slate-800/50 px-3 py-1.5 rounded-md border border-slate-700/50">
                        <Icon name="shield-check" className="h-4 w-4 text-purple-400" />
                        <span className="hidden sm:inline">3. Live Execution</span>
                        <span className="sm:hidden">3. Exec</span>
                    </div>
                    <Icon name="chevron-right" className="h-4 w-4 text-slate-600" />
                    <div className="flex items-center gap-2 bg-slate-800/50 px-3 py-1.5 rounded-md border border-slate-700/50">
                        <Icon name="activity" className="h-4 w-4 text-green-400" />
                        <span className="hidden sm:inline">4. Dialer Outcome</span>
                        <span className="sm:hidden">4. Outcome</span>
                    </div>
                </div>
             </div>

             {/* [Hydrogen 4] Added prominent Create AI Agent button directly in hub header */}
             <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                <div className="flex items-center gap-2">
                    <Icon name="robot" className="h-7 w-7 text-brand-accent"/>
                    <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">Agent Simulator Hub</h2>
                    <Tooltip content="Agent Simulator manages personality, tone, and empathy pacing.">
                        <Icon name="info" className="h-5 w-5 text-slate-400 cursor-help" />
                    </Tooltip>
                </div>
                <button
                    id="create-ai-agent-btn"
                    onClick={() => { setEditingAgent(null); setIsAgentModalOpen(true); }}
                    className="flex items-center gap-2 bg-brand-accent hover:bg-sky-600 text-white px-4 py-2.5 rounded-lg text-sm font-semibold shadow-sm transition-colors"
                >
                    <Icon name="plus-square" className="h-4 w-4" />
                    Create AI Agent
                </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
                {aggregateKpis.map(kpi => (
                    <KpiCard key={kpi.label} {...kpi} />
                ))}
            </div>
            
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Main Content Area */}
                <div className="lg:col-span-2 space-y-8">
                    {/* Management & Oversight Section */}
                    <div className="bg-white dark:bg-brand-secondary rounded-xl border border-slate-200 dark:border-slate-700/50 shadow-sm overflow-hidden relative">
                        <div className="absolute top-0 right-0 w-64 h-64 bg-purple-500/5 rounded-full blur-3xl -mr-10 -mt-10 pointer-events-none"></div>
                        <div className="bg-slate-50 dark:bg-slate-800/50 p-5 border-b border-slate-200 dark:border-slate-700/50 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="bg-purple-100 dark:bg-purple-900/30 p-2 rounded-lg">
                                    <Icon name="brain-circuit" className="h-6 w-6 text-purple-600 dark:text-purple-400"/>
                                </div>
                                <div>
                                    <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                        Active Guardrails & Compliance
                                        <Tooltip content="Operational compliance rules enforced during live calls (TCPA, opt-out handling, and quality monitoring).">
                                            <Icon name="info" className="h-4 w-4 text-slate-400 cursor-help" />
                                        </Tooltip>
                                    </h3>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">TCPA, Opt-Out &amp; QA Compliance Guardrails</p>
                                </div>
                            </div>
                        </div>
                        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6 relative z-10">
                            {managementAis.map(agent => (
                                <AgentCard key={agent.id} agent={agent} onSimulate={handleSimulateWorkday} isSimulating={simulatingAgentId === agent.id} />
                            ))}
                        </div>
                    </div>

                    {/* Collector Agent Barracks */}
                    <div className="bg-white dark:bg-brand-secondary rounded-xl border border-slate-200 dark:border-slate-700/50 shadow-sm overflow-hidden relative">
                        <div className="absolute top-0 right-0 w-64 h-64 bg-sky-500/5 rounded-full blur-3xl -mr-10 -mt-10 pointer-events-none"></div>
                        <div className="bg-slate-50 dark:bg-slate-800/50 p-5 border-b border-slate-200 dark:border-slate-700/50 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                 <div className="bg-sky-100 dark:bg-brand-accent/20 p-2 rounded-lg">
                                    <Icon name="robot" className="h-6 w-6 text-sky-600 dark:text-brand-accent"/>
                                </div>
                                <div>
                                    <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                        AI Agent Workforce
                                        {/* [Hydrogen 4] Original title: Collector Agent Barracks */}
                                        <Tooltip content="View and create your AI voice/outreach agents. All agents created here automatically sync with your Dialer.">
                                            <Icon name="info" className="h-4 w-4 text-slate-400 cursor-help" />
                                        </Tooltip>
                                    </h3>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">Front-line AI agents handling inbound and outbound communications</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                {/* [Hydrogen 4] Direct Create Agent button & Studio link */}
                                <button onClick={() => { setEditingAgent(null); setIsAgentModalOpen(true); }} className="flex items-center gap-1.5 bg-brand-accent text-white px-3.5 py-2 rounded-lg text-sm font-semibold hover:bg-sky-600 transition-colors shadow-sm">
                                    <Icon name="plus-square" className="h-4 w-4" />
                                    New Agent
                                </button>
                                <button onClick={() => navigate('/intelligence')} className="flex items-center gap-2 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-300 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-600 transition-colors shadow-sm">
                                    <Icon name="settings" className="h-4 w-4" />
                                    Manage in AI Studio
                                </button>
                            </div>
                        </div>
                        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6 relative z-10">
                            {/* [Hydrogen 4] Helpful empty state CTA when tenant has no AI agents yet */}
                            {collectorAis.length === 0 ? (
                                <div className="md:col-span-2 text-center py-10 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
                                    <Icon name="robot" className="h-12 w-12 mx-auto text-slate-400 mb-3" />
                                    <h4 className="font-semibold text-slate-800 dark:text-white mb-1">No AI Agents Created Yet</h4>
                                    <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">Create your first AI agent here — it will immediately appear in your CloudDialer campaigns & inbound routing.</p>
                                    <button
                                        onClick={() => { setEditingAgent(null); setIsAgentModalOpen(true); }}
                                        className="inline-flex items-center gap-2 bg-brand-accent hover:bg-sky-600 text-white px-4 py-2 rounded-lg text-sm font-semibold shadow-sm"
                                    >
                                        <Icon name="plus-square" className="h-4 w-4" />
                                        Create First AI Agent
                                    </button>
                                </div>
                            ) : (
                                collectorAis.map(agent => (
                                    <AgentCard key={agent.id} agent={agent} onSimulate={handleSimulateWorkday} isSimulating={simulatingAgentId === agent.id} />
                                ))
                            )}
                        </div>
                    </div>
                </div>

                {/* Right Column */}
                <div className="space-y-8">
                     <div className="bg-white dark:bg-brand-secondary rounded-xl border border-slate-200 dark:border-slate-700/50 shadow-sm overflow-hidden relative">
                        <div className="bg-slate-50 dark:bg-slate-800/50 p-5 border-b border-slate-200 dark:border-slate-700/50 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                             <div className="flex items-center gap-3">
                                <div className="bg-green-100 dark:bg-green-900/30 p-2 rounded-lg">
                                    <Icon name="brain" className="h-6 w-6 text-green-600 dark:text-green-400"/>
                                </div>
                                <div>
                                    <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                        AIP Deployment Queue
                                        <Tooltip content="AI-generated strategy packages tailored per client contact list.">
                                            <Icon name="info" className="h-4 w-4 text-slate-400 cursor-help" />
                                        </Tooltip>
                                    </h3>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">Batches containing floor/ceiling models</p>
                                </div>
                            </div>
                            <button onClick={handleOpenCreateModal} className="flex items-center gap-2 bg-brand-accent text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-sky-600 transition-colors shadow-sm whitespace-nowrap">
                                <Icon name="plus-square" className="h-4 w-4" />
                                Queue AIP Batch
                            </button>
                        </div>
                        <div className="p-4">
                            <MissionsBoard 
                                missions={missions}
                                onEdit={handleOpenEditModal}
                                onDelete={(missionId) => {
                                    const mission = missions.find(m => m.id === missionId);
                                    if (mission) setMissionToDelete(mission);
                                }}
                            />
                        </div>
                    </div>
                    <div className="bg-white dark:bg-brand-secondary rounded-xl border border-slate-200 dark:border-slate-700/50 shadow-sm overflow-hidden relative">
                         <div className="bg-slate-50 dark:bg-slate-800/50 p-5 border-b border-slate-200 dark:border-slate-700/50 flex items-center gap-3">
                             <div className="bg-orange-100 dark:bg-orange-900/30 p-2 rounded-lg">
                                <Icon name="leaderboard" className="h-6 w-6 text-orange-600 dark:text-orange-400"/>
                             </div>
                             <div>
                                <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    Agent Leaderboard
                                    <Tooltip content="Ranks all AI agents based on key performance metrics. Use the tabs to sort by different KPIs.">
                                        <Icon name="info" className="h-4 w-4 text-slate-400 cursor-help" />
                                    </Tooltip>
                                </h3>
                                <p className="text-sm text-slate-500 dark:text-slate-400">Competitive ranking across key metrics</p>
                            </div>
                        </div>
                        <div className="p-4">
                            <AgentLeaderboard agents={agents} />
                        </div>
                    </div>
                </div>
            </div>
            <MissionCreatorModal 
                isOpen={isMissionModalOpen}
                onClose={() => setIsMissionModalOpen(false)}
                onSave={handleSaveMission}
                missionToEdit={editingMission}
                agents={agents}
                missions={missions}
            />
            {missionToDelete && (
                <ConfirmationModal
                    isOpen={!!missionToDelete}
                    onClose={() => setMissionToDelete(null)}
                    onConfirm={handleDeleteMission}
                    title="Delete Mission"
                    confirmText="Delete"
                    confirmVariant="danger"
                    icon="trash"
                >
                    <p>Are you sure you want to delete the mission <strong className="text-slate-900 dark:text-white">"{missionToDelete.title}"</strong>? All agent progress towards this mission will be lost.</p>
                </ConfirmationModal>
            )}
            
            <DailyReportModal 
                isOpen={isReportModalOpen}
                onClose={() => setIsReportModalOpen(false)}
                data={dailyReportData}
            />

            {/* [Hydrogen 4] Direct Agent Creator/Editor modal right inside AgentCommand */}
            {isAgentModalOpen && (
                <AgentEditorModal
                    isOpen={isAgentModalOpen}
                    onClose={() => { setIsAgentModalOpen(false); setEditingAgent(null); }}
                    onSave={handleSaveAgent}
                    agentToEdit={editingAgent}
                    suggestionData={null}
                    negotiationModels={negotiationModels}
                    agents={agents}
                />
            )}
        </section>
    );
};

export default AgentCommand;
