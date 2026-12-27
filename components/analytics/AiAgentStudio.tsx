
import React, { useState, useEffect, useMemo } from 'react';
import { Icon } from '../Icon';
import { IntelligenceTab, AIAgentProfile, NegotiationModel, BrandingProfile } from '../../types';
import LiveTestCall from '../intelligence/LiveTestCall';
import { apiService } from '../../services/apiService';
import { useToast } from '../../hooks/useToast';
import ConfirmationModal from '../ConfirmationModal';
import AgentEditorModal from './AgentEditorModal';
import AgentDetailView from './AgentDetailView';
import Tooltip from '../Tooltip';

interface AiAgentStudioProps {
    onNavigate: (tab: IntelligenceTab) => void;
}

const AgentStudioSkeleton = () => (
    <div className="animate-pulse">
        <div className="h-6 w-64 bg-slate-200 dark:bg-brand-secondary rounded mb-6"></div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-1 h-[500px] bg-slate-200 dark:bg-brand-secondary rounded-lg"></div>
            <div className="lg:col-span-2 space-y-6">
                <div className="h-64 bg-slate-200 dark:bg-brand-secondary rounded-lg"></div>
                <div className="h-64 bg-slate-200 dark:bg-brand-secondary rounded-lg"></div>
            </div>
        </div>
    </div>
);

const AiAgentStudio: React.FC<AiAgentStudioProps> = ({ onNavigate }) => {
    const [agents, setAgents] = useState<AIAgentProfile[]>([]);
    const [negotiationModels, setNegotiationModels] = useState<NegotiationModel[]>([]);
    const [brandingProfiles, setBrandingProfiles] = useState<BrandingProfile[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    const [selectedAgentId, setSelectedAgentId] = useState<string>('');
    const [agentToEdit, setAgentToEdit] = useState<AIAgentProfile | 'new' | null>(null);
    const [agentToDelete, setAgentToDelete] = useState<AIAgentProfile | null>(null);
    const [isSuggesting, setIsSuggesting] = useState(false);
    const [suggestionData, setSuggestionData] = useState<Partial<AIAgentProfile> | null>(null);
    const [searchTerm, setSearchTerm] = useState('');

    const addToast = useToast();

    useEffect(() => {
        const loadStudioData = async () => {
            try {
                setIsLoading(true);
                const [agentsData, modelsData, brandsData] = await Promise.all([
                    apiService.getAgents(),
                    apiService.getNegotiationModels(),
                    apiService.getBrandingProfiles(),
                ]);
                setAgents(agentsData);
                setNegotiationModels(modelsData);
                setBrandingProfiles(brandsData);
                if (agentsData.length > 0) {
                    setSelectedAgentId(agentsData[0].id);
                }
            } catch (err) {
                addToast('Failed to load AI Studio data.', 'error');
            } finally {
                setIsLoading(false);
            }
        };
        loadStudioData();
    }, [addToast]);

    const filteredAgents = useMemo(() => {
        return agents.filter(a => 
            // [Hydrogen 4] Safe guard in case role is missing on legacy agents: a.role.toLowerCase()
            (a.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (a.role || '').toLowerCase().includes(searchTerm.toLowerCase())
        );
    }, [agents, searchTerm]);

    const selectedAgent = useMemo(() => agents.find(a => a.id === selectedAgentId), [agents, selectedAgentId]);

    useEffect(() => {
        if (!agents.find(a => a.id === selectedAgentId)) {
            setSelectedAgentId(agents[0]?.id || '');
        }
    }, [agents, selectedAgentId]);

    const handleSaveAgent = async (agentData: Partial<AIAgentProfile>): Promise<AIAgentProfile> => {
        const isNew = !agentData.id;
        try {
            let result: AIAgentProfile;
            if (isNew) {
                const newAgent = await apiService.createAgent(agentData);
                setAgents(prev => [...prev, newAgent]);
                setSelectedAgentId(newAgent.id);
                addToast(`Agent "${newAgent.name}" created successfully!`, 'success');
                result = newAgent;
            } else {
                const updatedAgent = await apiService.updateAgent(agentData.id!, agentData);
                setAgents(prev => prev.map(a => a.id === updatedAgent.id ? updatedAgent : a));
                addToast(`Agent "${updatedAgent.name}" updated successfully!`, 'success');
                result = updatedAgent;
            }
            setAgentToEdit(null); // Close modal on success
            setSuggestionData(null);
            return result;
        } catch (err: any) {
            addToast(err.message || 'Failed to save agent.', 'error');
            throw err; // Re-throw to keep modal open
        }
    };
    
    const confirmDeleteAgent = async () => {
        if (!agentToDelete) return;
        try {
            await apiService.deleteAgent(agentToDelete.id);
            const remainingAgents = agents.filter(a => a.id !== agentToDelete.id);
            setAgents(remainingAgents);
            // If the deleted agent was selected, select the first of the remaining
            if (selectedAgentId === agentToDelete.id) {
                setSelectedAgentId(remainingAgents[0]?.id || '');
            }
            addToast(`Agent "${agentToDelete.name}" deleted.`, 'success');
        } catch (err: any) {
            addToast(`Failed to delete agent: ${err.message}`, 'error');
        } finally {
            setAgentToDelete(null);
        }
    };

    const handlePromoteChallenger = async (agentId: string) => {
        const champion = agents.find(a => a.id === agentId);
        if (!champion || !champion.prometheusStatus) return;

        const promotedConfig = {
            ...champion.configuration,
            systemPrompt: `(Champion V2): ${champion.configuration.systemPrompt}`,
            tacticEmpathy: (champion.configuration.tacticEmpathy || 0) + (champion.prometheusStatus.performanceLift > 0 ? 1 : -1),
        };

        const updatedAgentData: any = {
            name: champion.prometheusStatus.challengerName,
            configuration: promotedConfig,
            isPrometheusEnabled: false,
            prometheusStatus: null,
            ptpRate: (champion.ptpRate || 0) + (champion.prometheusStatus.performanceLift || 0),
        };
        
        try {
            const updatedAgent = await apiService.updateAgent(agentId, updatedAgentData);
            setAgents(prev => prev.map(a => a.id === agentId ? updatedAgent : a));
            addToast(`'${updatedAgent.name}' has been promoted to champion!`, 'success');
        } catch (err: any) {
            addToast(`Failed to promote agent: ${err.message}`, 'error');
        }
    };
    
    const handleSuggestNewAgent = async () => {
        setIsSuggesting(true);
        addToast('AI is analyzing your agents...', 'info');
        try {
            const suggestion = await apiService.suggestAgent(agents);
            setSuggestionData(suggestion);
            setAgentToEdit('new');
        } catch (err: any) {
            addToast(err.message || 'Failed to get suggestion.', 'error');
        } finally {
            setIsSuggesting(false);
        }
    };

    const roleColors: Record<string, string> = {
        Collector: 'border-slate-200 dark:border-slate-700/50',
        Supervisor: 'border-purple-500/50 dark:border-purple-400/50',
        ComplianceOfficer: 'border-blue-500/50 dark:border-blue-400/50'
    };
    
    if (isLoading) {
        return <AgentStudioSkeleton />;
    }
    
    return (
        <div>
            <div>
                <div className="flex items-center justify-between mb-2">
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Agent Performance & Behavior Tuning Center</h3>
                </div>
                <p className="text-sm text-slate-500 dark:text-slate-400">Configure your autonomous AI agents. Create new challengers to compete against your champion models.</p>
            </div>
            
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
                {/* Agent List */}
                <div className="lg:col-span-1 bg-white dark:bg-brand-secondary p-4 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50 flex flex-col">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-semibold text-slate-900 dark:text-white">AI Agents ({agents.length})</h3>
                         <div className="flex items-center gap-2">
                             <Tooltip content="Suggest New Agent with AI">
                                <button onClick={handleSuggestNewAgent} disabled={isSuggesting} className="p-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 text-brand-accent disabled:opacity-50">
                                    <Icon name={isSuggesting ? 'spinner' : 'brain-circuit'} className={`h-5 w-5 ${isSuggesting ? 'animate-spin' : ''}`} />
                                </button>
                            </Tooltip>
                            <Tooltip content="Create New Agent">
                                {/* [Hydrogen 4] Original icon-only button was hard to notice:
                                <button onClick={() => { setSuggestionData(null); setAgentToEdit('new'); }} className="p-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 text-brand-accent">
                                    <Icon name="plus-square" className="h-5 w-5" />
                                </button>
                                */}
                                <button
                                    onClick={() => { setSuggestionData(null); setAgentToEdit('new'); }}
                                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-brand-accent hover:bg-sky-600 text-white text-xs font-semibold shadow-sm transition-colors"
                                >
                                    <Icon name="plus-square" className="h-4 w-4" />
                                    New Agent
                                </button>
                            </Tooltip>
                         </div>
                    </div>
                    
                    <div className="mb-4 relative">
                        <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input 
                            type="text" 
                            placeholder="Search agents..." 
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md py-1.5 pl-9 pr-3 text-sm text-slate-900 dark:text-white focus:ring-1 focus:ring-brand-accent focus:border-brand-accent" 
                        />
                    </div>

                    <div className="space-y-2 overflow-y-auto flex-1 pr-2">
                        {filteredAgents.length === 0 && <p className="text-sm text-slate-500 text-center py-4">No agents match.</p>}
                        {filteredAgents.map(agent => (
                             <div
                                key={agent.id}
                                className={`group w-full text-left p-3 rounded-lg border-l-4 transition-colors flex justify-between items-center cursor-pointer ${
                                    selectedAgentId === agent.id 
                                        ? 'bg-sky-100 dark:bg-brand-accent/20 border-brand-accent' 
                                        : `${roleColors[agent.role]} hover:bg-slate-50 dark:hover:bg-slate-800/50`
                                }`}
                            >
                                <button onClick={() => setSelectedAgentId(agent.id)} className="flex-1 text-left min-w-0">
                                    <p className={`font-semibold truncate ${selectedAgentId === agent.id ? 'text-sky-700 dark:text-brand-accent' : 'text-slate-800 dark:text-white'}`}>{agent.name}</p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">{agent.role} - Lvl {agent.level}</p>
                                </button>
                                 <div className="flex items-center flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <Tooltip content="Edit Agent">
                                        <button onClick={() => { setSuggestionData(null); setAgentToEdit(agent); }} className="p-1 text-slate-400 hover:text-brand-accent">
                                            <Icon name="settings" className="h-4 w-4" />
                                        </button>
                                    </Tooltip>
                                    <Tooltip content="Delete Agent">
                                        <button onClick={() => setAgentToDelete(agent)} disabled={agents.length <= 1} className="p-1 text-slate-400 hover:text-red-500 disabled:opacity-30 disabled:cursor-not-allowed">
                                            <Icon name="trash" className="h-4 w-4" />
                                        </button>
                                    </Tooltip>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Agent Details */}
                <div className="lg:col-span-2 space-y-6">
                    {!selectedAgent ? (
                         <div className="flex items-center justify-center h-96 bg-slate-50 dark:bg-brand-secondary/50 rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-700">
                            <div className="text-center">
                                <Icon name="robot" className="h-12 w-12 mx-auto text-slate-400 mb-3" />
                                <p className="text-slate-500 dark:text-slate-400">Select an agent to view their details or create a new one.</p>
                            </div>
                        </div>
                    ) : (
                        <>
                            <AgentDetailView agent={selectedAgent} onPromote={handlePromoteChallenger} />
                            <LiveTestCall 
                                agents={agents} 
                                selectedAgentId={selectedAgentId} 
                                brandingProfiles={brandingProfiles} 
                            />
                        </>
                    )}
                </div>
            </div>

            {agentToEdit && (
                <AgentEditorModal 
                    isOpen={!!agentToEdit}
                    onClose={() => { setAgentToEdit(null); setSuggestionData(null); }}
                    onSave={handleSaveAgent}
                    agentToEdit={agentToEdit === 'new' ? null : agentToEdit}
                    suggestionData={suggestionData}
                    negotiationModels={negotiationModels}
                    agents={agents}
                />
            )}

            {agentToDelete && (
                <ConfirmationModal
                    isOpen={!!agentToDelete}
                    onClose={() => setAgentToDelete(null)}
                    onConfirm={confirmDeleteAgent}
                    title="Delete Agent"
                    confirmText="Delete"
                    confirmVariant="danger"
                    icon="trash"
                >
                    <p>Are you sure you want to delete the agent <strong className="text-slate-900 dark:text-white">"{agentToDelete.name}"</strong>? This action cannot be undone.</p>
                </ConfirmationModal>
            )}
        </div>
    );
};

export default AiAgentStudio;
