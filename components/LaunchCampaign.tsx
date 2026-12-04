
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Portfolio, SavedPlaybook, AvailablePhoneNumber, AIAgentProfile, BrandingProfile, NumberPool, Playbook, NodeData, CanvasNodeData } from '../types';
import { Icon } from './Icon';
import Tooltip from './Tooltip';
import { checkPhoneNumberReputation } from '../services/geminiService';
import CampaignSimulationModal from './CampaignSimulationModal';
import ConfirmationModal from './ConfirmationModal';
import { useToast } from '../hooks/useToast';
import { apiService } from '../services/apiService';
import BespokeAssetPreviewModal from './BespokeAssetPreviewModal';
import SearchableSelect from './SearchableSelect';

interface LaunchCampaignProps {
    portfolios: Portfolio[];
    playbooks: SavedPlaybook[];
    phoneNumbers: AvailablePhoneNumber[];
    aiAgents: AIAgentProfile[];
    brandingProfiles: BrandingProfile[];
    numberPools: NumberPool[];
    onLaunch: (config: { portfolioId: string; playbookId: string; agentId: string; brandingProfileId: string; phoneNumberIds: string[] }) => void;
    onAgentCreated: (agent: AIAgentProfile) => void;
    onPlaybookCreated: (playbook: Playbook) => void;
}

const ReputationStatusBadge: React.FC<{ phone: AvailablePhoneNumber }> = ({ phone }) => {
    switch (phone.reputationStatus) {
        case 'checking':
            return (
                <Tooltip content="Checking reputation...">
                    <Icon name="spinner" className="h-4 w-4 text-slate-400 animate-spin" />
                </Tooltip>
            );
        case 'error':
            return (
                 <Tooltip content="Reputation check failed.">
                    <Icon name="warning" className="h-4 w-4 text-red-400" />
                </Tooltip>
            );
        case 'checked':
            if (!phone.reputationResult) return null;
            const { risk_level } = phone.reputationResult;
            const config = {
                High: { color: 'text-red-500 dark:text-red-400', icon: 'warning' as const, label: 'High Risk' },
                Medium: { color: 'text-yellow-500 dark:text-yellow-400', icon: 'alert-triangle' as const, label: 'Medium Risk' },
                Safe: { color: 'text-green-500 dark:text-green-400', icon: 'check' as const, label: 'Safe' },
            }[risk_level];

            return (
                <Tooltip content={phone.reputationResult.summary_insight}>
                    <div className={`flex items-center gap-1 text-xs font-semibold ${config.color}`}>
                        <Icon name={config.icon} className="h-4 w-4" />
                        <span>{config.label}</span>
                    </div>
                </Tooltip>
            );
        default:
            return null;
    }
};


const LaunchCampaign: React.FC<LaunchCampaignProps> = ({ portfolios, playbooks, phoneNumbers, aiAgents, brandingProfiles, numberPools, onLaunch, onAgentCreated, onPlaybookCreated }) => {
    const [selectedPortfolioId, setSelectedPortfolioId] = useState<string>('');
    const [selectedPlaybookId, setSelectedPlaybookId] = useState<string>('');
    const [selectedAgentId, setSelectedAgentId] = useState<string>('');
    const [selectedBrandingProfileId, setSelectedBrandingProfileId] = useState<string>('');
    const [selectedPhoneNumberIds, setSelectedPhoneNumberIds] = useState<Set<string>>(new Set());
    const [isPhoneDropdownOpen, setIsPhoneDropdownOpen] = useState(false);
    const [localPhoneNumbers, setLocalPhoneNumbers] = useState<AvailablePhoneNumber[]>([]);
    const [isSimulationModalOpen, setIsSimulationModalOpen] = useState(false);
    const [isLaunchConfirmOpen, setIsLaunchConfirmOpen] = useState(false);
    
    // AI Strategy & Bespoke States
    const [isAnalyzingStrategy, setIsAnalyzingStrategy] = useState(false);
    const [aiRecommendation, setAiRecommendation] = useState<{ strategyType: string; reasoning: string; balance: number; dqi: number } | null>(null);

    const [isGeneratingAssets, setIsGeneratingAssets] = useState(false);
    const [bespokeProposal, setBespokeProposal] = useState<{
        agent: Partial<AIAgentProfile>;
        playbook: { name: string; reasoning: string; nodes: CanvasNodeData[]; edges: any[] };
    } | null>(null);
    const [isBespokeModalOpen, setIsBespokeModalOpen] = useState(false);
    const [isCreatingBespoke, setIsCreatingBespoke] = useState(false);

    const addToast = useToast();
    
    const phoneDropdownRef = useRef<HTMLDivElement>(null);
    const idlePortfolios = portfolios.filter(p => p.numberOfAccounts > 0);

    // Set defaults when data loads
    useEffect(() => {
        if (playbooks.length > 0 && !selectedPlaybookId) setSelectedPlaybookId(playbooks[0].id);
        if (aiAgents.length > 0 && !selectedAgentId) setSelectedAgentId(aiAgents[0].id);
        if (brandingProfiles.length > 0 && !selectedBrandingProfileId) setSelectedBrandingProfileId(brandingProfiles[0].id);
    }, [playbooks, aiAgents, brandingProfiles]);

    useEffect(() => {
        setLocalPhoneNumbers(phoneNumbers.map(p => ({
            ...p,
            reputationStatus: p.reputationStatus || 'idle',
            reputationResult: p.reputationResult || null
        })));
    }, [phoneNumbers]);

    useEffect(() => {
        if (!isPhoneDropdownOpen) return;
        
        const runChecks = async () => {
            let numbersToCheck: AvailablePhoneNumber[] = [];

            setLocalPhoneNumbers(currentNumbers => {
                numbersToCheck = currentNumbers.filter(p => p.reputationStatus === 'idle');
                if (numbersToCheck.length > 0) {
                    const idsToCheck = new Set(numbersToCheck.map(n => n.id));
                    return currentNumbers.map(p =>
                        idsToCheck.has(p.id) ? { ...p, reputationStatus: 'checking' } : p
                    );
                }
                return currentNumbers;
            });

            if (numbersToCheck.length === 0) return;

            const results = await Promise.all(
                numbersToCheck.map(async (phone) => {
                    try {
                        const result = await checkPhoneNumberReputation(phone.number);
                        return { id: phone.id, status: 'checked' as const, result };
                    } catch (error) {
                        console.error(`Reputation check failed for ${phone.number}:`, error);
                        return { id: phone.id, status: 'error' as const, result: null };
                    }
                })
            );

            setLocalPhoneNumbers(currentNumbers => {
                const resultsById = new Map(results.map(r => [r.id, r]));
                return currentNumbers.map(p => {
                    if (resultsById.has(p.id)) {
                        const res = resultsById.get(p.id)!;
                        return { ...p, reputationStatus: res.status, reputationResult: res.result };
                    }
                    return p;
                });
            });
        };

        runChecks();
    }, [isPhoneDropdownOpen]);

     useEffect(() => {
        const highRiskIds = localPhoneNumbers
            .filter(p => p.reputationStatus === 'checked' && p.reputationResult?.risk_level === 'High')
            .map(p => p.id);

        if (highRiskIds.length > 0) {
            setSelectedPhoneNumberIds(prev => {
                const newSet = new Set(prev);
                let changed = false;
                highRiskIds.forEach(id => {
                    if (newSet.has(id)) {
                        newSet.delete(id);
                        changed = true;
                    }
                });
                return changed ? newSet : prev;
            });
        }
    }, [localPhoneNumbers]);

    // Automatically select phone numbers based on portfolio's branding profile
    useEffect(() => {
        if (!selectedPortfolioId || !numberPools.length || !phoneNumbers.length) {
            return;
        }

        const portfolio = portfolios.find(p => p.id === selectedPortfolioId);
        
        // If portfolio has a branding profile, select it in the dropdown
        if (portfolio && portfolio.brandingProfileId) {
            setSelectedBrandingProfileId(portfolio.brandingProfileId);
        
            const associatedPools = numberPools.filter(pool => pool.brandingProfileId === portfolio.brandingProfileId);
            const associatedPoolIds = new Set(associatedPools.map(p => p.id));
            
            if (associatedPoolIds.size > 0) {
                const phoneIdsToSelect = phoneNumbers
                    .filter(phone => phone.poolId && associatedPoolIds.has(phone.poolId))
                    .map(phone => phone.id);

                setSelectedPhoneNumberIds(new Set(phoneIdsToSelect));
            }
        }
    }, [selectedPortfolioId, portfolios, numberPools, phoneNumbers]);

    // Auto-configure voice language when AI Agent is selected
    useEffect(() => {
        if (!selectedAgentId) return;
        
        const selectedAgent = aiAgents.find(a => a.id === selectedAgentId);
        if (selectedAgent?.configuration?.voiceLanguage) {
            // Store the agent's language for runtime campaign configuration
            const campaignLanguage = selectedAgent.configuration.voiceLanguage;
            
            // Show notification about language auto-configuration
            addToast(`Campaign language set to ${getCampaignLanguageLabel(campaignLanguage)} based on selected agent`, 'success');
            
            // Store in session for campaign runtime
            sessionStorage.setItem('campaignLanguage', campaignLanguage);
            sessionStorage.setItem('campaignAgentVoice', selectedAgent.configuration.defaultVoice || '');
            sessionStorage.setItem('campaignAccentMatching', selectedAgent.configuration.accentMatchingEnabled?.toString() || 'false');
        }
    }, [selectedAgentId, aiAgents, addToast]);

    const getCampaignLanguageLabel = (languageCode: string): string => {
        const languageMap: Record<string, string> = {
            'en-US': 'English (US)',
            'en-GB': 'English (UK)',
            'es-US': 'Spanish (US)',
            'es-ES': 'Spanish (Spain)',
            'fr-FR': 'French (France)',
            'de-DE': 'German (Germany)',
            'it-IT': 'Italian (Italy)',
            'pt-BR': 'Portuguese (Brazil)',
            'hi-IN': 'Hindi (India)',
            'zh-CN': 'Chinese (Mandarin)',
            'ja-JP': 'Japanese (Japan)',
            'ko-KR': 'Korean (Korea)',
            'ar-SA': 'Arabic (Saudi Arabia)',
            'ru-RU': 'Russian (Russia)'
        };
        return languageMap[languageCode] || languageCode;
    };
    
    // TRIGGER AI ANALYSIS WHEN PORTFOLIO CHANGES
    useEffect(() => {
        const analyzePortfolio = async () => {
            if (!selectedPortfolioId) {
                setAiRecommendation(null);
                return;
            }
            const portfolio = portfolios.find(p => p.id === selectedPortfolioId);
            if (!portfolio) return;

            setIsAnalyzingStrategy(true);
            try {
                const result = await apiService.suggestCampaignStrategy(portfolio, aiAgents, playbooks, brandingProfiles);
                
                setAiRecommendation({
                    strategyType: result.strategyType,
                    reasoning: result.reasoning,
                    balance: portfolio.averageBalance,
                    dqi: portfolio.averageDqiScore || 50
                });

                // Auto-select recommended values if they exist in our lists
                if (result.recommendedAgentId && aiAgents.some(a => a.id === result.recommendedAgentId)) {
                    setSelectedAgentId(result.recommendedAgentId);
                }
                if (result.recommendedPlaybookId && playbooks.some(p => p.id === result.recommendedPlaybookId)) {
                    setSelectedPlaybookId(result.recommendedPlaybookId);
                }
                if (result.recommendedBrandingProfileId && brandingProfiles.some(b => b.id === result.recommendedBrandingProfileId)) {
                    setSelectedBrandingProfileId(result.recommendedBrandingProfileId);
                }

            } catch (error) {
                console.error("AI Strategy Analysis failed:", error);
                addToast("Failed to load AI strategy recommendation.", "error");
            } finally {
                setIsAnalyzingStrategy(false);
            }
        };

        analyzePortfolio();
    }, [selectedPortfolioId, portfolios, aiAgents, playbooks, brandingProfiles, addToast]);

    const confirmLaunch = () => {
        if (selectedPortfolioId) {
            const selectedAgent = aiAgents.find(a => a.id === selectedAgentId);
            
            // Store agent voice configuration for campaign runtime
            if (selectedAgent?.configuration) {
                sessionStorage.setItem('campaignVoiceConfig', JSON.stringify({
                    defaultVoice: selectedAgent.configuration.defaultVoice,
                    voiceLanguage: selectedAgent.configuration.voiceLanguage || 'en-US',
                    voiceLibraryId: selectedAgent.configuration.voiceLibraryId,
                    accentMatchingEnabled: selectedAgent.configuration.accentMatchingEnabled || false
                }));
            }
            
            onLaunch({
                portfolioId: selectedPortfolioId,
                playbookId: selectedPlaybookId,
                agentId: selectedAgentId,
                brandingProfileId: selectedBrandingProfileId,
                phoneNumberIds: Array.from(selectedPhoneNumberIds)
            });
            setSelectedPortfolioId(''); 
            setSelectedPhoneNumberIds(new Set());
        }
        setIsLaunchConfirmOpen(false);
    };
    
    const handleRunSimulation = () => {
        if (selectedPortfolioId) {
            setIsSimulationModalOpen(true);
        }
    };

    const togglePhoneNumber = (id: string) => {
        setSelectedPhoneNumberIds(prev => {
            const newSet = new Set(prev);
            if (newSet.has(id)) {
                newSet.delete(id);
            } else {
                newSet.add(id);
            }
            return newSet;
        });
    };
    
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (phoneDropdownRef.current && !phoneDropdownRef.current.contains(event.target as Node)) {
                setIsPhoneDropdownOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const inputClasses = "w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md disabled:opacity-50 text-slate-900 dark:text-white";
    const selectedPortfolio = portfolios.find(p => p.id === selectedPortfolioId);

    const handleGenerateBespokeStrategy = async () => {
        if (!selectedPortfolio || !aiRecommendation) return;
        setIsGeneratingAssets(true);
        setBespokeProposal(null);
        
        try {
            // 1. Define the Node Sources for the Playbook Generation
            const nodeSources: NodeData[] = [
                { type: 'start-call', label: 'Start Call', icon: 'call', settings: { openingMessage: "Hello {contact.fullname}, this is {agent.name} from {branding.companyName}." } },
                { type: 'end', label: 'End', icon: 'check', settings: {} },
                { type: 'sms', label: 'SMS', icon: 'sms', settings: { message: "Please call us back at {branding.phoneNumber}." } },
                { type: 'decision', label: 'Decision', icon: 'git-branch', settings: { condition: "value > 500" } },
                { type: 'payment-negotiation', label: 'Negotiation', icon: 'gavel', settings: {} },
                { type: 'handle-objection', label: 'Objection', icon: 'shield-check', settings: {} },
                { type: 'wait', label: 'Wait', icon: 'wait', settings: { duration: '1', unit: 'days' } }
            ];

            // 2. Generate Playbook Structure via AI
            const playbookPrompt = `Create a comprehensive AI outreach workflow designed for a ${aiRecommendation.strategyType} strategy. 
            The contact list has an Avg Value of $${aiRecommendation.balance} and an Engagement Score of ${aiRecommendation.dqi}.
            Reasoning: ${aiRecommendation.reasoning}
            The workflow should handle key objections and guide the contact towards a successful outcome.`;
            
            const workflowResult = await apiService.generatePlaybookWorkflow(playbookPrompt, nodeSources);

            // 3. Construct Agent Draft
            // Naming convention: Portfolio Name (first 2 words) + "Specialist"
            const portfolioWords = selectedPortfolio.name.split(' ');
            const agentName = `${portfolioWords.slice(0, 2).join(' ')} Specialist`;
            
            const recommendedPersona = aiRecommendation.strategyType.includes('Hardship') ? 'empathetic' : 'professional';
            
            const agentDraft: Partial<AIAgentProfile> = {
                name: agentName,
                role: 'Specialist',
                configuration: {
                    basePersona: recommendedPersona as any,
                    // AI-generated system prompt
                    systemPrompt: `You are ${agentName}, a specialist agent for the '${selectedPortfolio.name}' contact list. 
                    Your goal is to execute a ${aiRecommendation.strategyType} strategy. 
                    Be ${recommendedPersona} in your tone. 
                    Focus on: ${aiRecommendation.reasoning}.
                    Always greet the contact professionally before proceeding.`,
                    responseLatency: recommendedPersona === 'empathetic' ? 600 : 300,
                    interruptionSensitivity: recommendedPersona === 'empathetic' ? 9 : 5,
                    negotiationModelId: undefined, // Will be handled by backend default
                    defaultVoice: recommendedPersona === 'empathetic' ? 'Zephyr (Warm, Empathetic)' : 'Kore (Professional, Clear)',
                    naturalPauses: true,
                    varyPitch: true,
                    accentMatchingEnabled: false,
                    tacticUrgency: 0,
                    tacticEmpathy: 0,
                    tacticAuthority: 0,
                    tacticSocialProof: 0
                }
            };

            setBespokeProposal({
                agent: agentDraft,
                playbook: {
                    name: `${selectedPortfolio.name} Workflow`,
                    reasoning: workflowResult.reasoning,
                    nodes: workflowResult.newNodes,
                    edges: workflowResult.newEdges
                }
            });
            
            setIsBespokeModalOpen(true);

        } catch (error: any) {
            addToast(`Generation failed: ${error.message}`, 'error');
        } finally {
            setIsGeneratingAssets(false);
        }
    };

    const handleConfirmBespokeCreation = async () => {
        if (!bespokeProposal) return;
        setIsCreatingBespoke(true);

        try {
            // 1. Create Agent
            const agentPayload = {
                ...bespokeProposal.agent,
                configuration: {
                    ...bespokeProposal.agent.configuration,
                    negotiationModelId: bespokeProposal.agent.configuration?.negotiationModelId || null
                }
            };
            
            const newAgent = await apiService.createAgent(agentPayload);
            onAgentCreated(newAgent);
            setSelectedAgentId(newAgent.id);

            // 2. Create Playbook linked to new Agent
            const newPlaybook = await apiService.createPlaybook({
                name: bespokeProposal.playbook.name,
                nodes: bespokeProposal.playbook.nodes,
                edges: bespokeProposal.playbook.edges,
                status: 'published',
                agentId: newAgent.id
            });
            onPlaybookCreated(newPlaybook);
            setSelectedPlaybookId(newPlaybook.id);

            addToast('Bespoke Strategy successfully created and applied!', 'success');
            setIsBespokeModalOpen(false);
            setBespokeProposal(null);

        } catch (error: any) {
            addToast(`Creation failed: ${error.message}`, 'error');
        } finally {
            setIsCreatingBespoke(false);
        }
    };

    // Ensure button is enabled if everything is selected
    const isLaunchDisabled = !selectedPortfolioId || selectedPhoneNumberIds.size === 0 || !selectedPlaybookId || !selectedAgentId || !selectedBrandingProfileId;

    return (
        <section className="bg-white dark:bg-brand-secondary p-6 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50">
            <div className="flex items-center gap-2 mb-4">
                <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Launch New Campaign</h2>
                <Tooltip content="Configure and launch a new AI campaign by selecting a contact list, playbook, phone number(s), and agent.">                    <Icon name="rocket" className="h-5 w-5 text-sky-500 dark:text-brand-accent" />
                </Tooltip>
            </div>
            
            {/* Selection Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
                <div>
                    <label htmlFor="portfolio-select" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">1. Select Contact List</label>
                    <SearchableSelect
                        value={selectedPortfolioId}
                        onChange={setSelectedPortfolioId}
                        options={idlePortfolios.map(p => ({ value: p.id, label: `${p.name} (${p.numberOfAccounts} contacts) [${p.status}]` }))}
                        placeholder={idlePortfolios.length > 0 ? 'Choose a contact list...' : 'No contact lists available'}
                        disabled={idlePortfolios.length === 0}
                    />
                </div>
                
                <div className="relative" ref={phoneDropdownRef}>
                    <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">2. Assign Phone Number(s)</label>
                    <button
                        type="button"
                        onClick={() => setIsPhoneDropdownOpen(!isPhoneDropdownOpen)}
                        className={`${inputClasses} flex items-center justify-between text-left text-sm`}
                    >
                        <span>
                            {selectedPhoneNumberIds.size > 0 ? `${selectedPhoneNumberIds.size} number(s) selected` : 'Select numbers...'}
                        </span>
                        <Icon name="chevron-down" className={`h-5 w-5 text-slate-400 transition-transform ${isPhoneDropdownOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {isPhoneDropdownOpen && (
                        <div className="absolute z-10 w-full mt-1 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md shadow-lg max-h-48 overflow-y-auto">
                            {localPhoneNumbers.map(phone => {
                                const isHighRisk = phone.reputationStatus === 'checked' && phone.reputationResult?.risk_level === 'High';
                                return (
                                    <label key={phone.id} className={`flex items-center gap-3 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 ${isHighRisk ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
                                        <input 
                                            type="checkbox"
                                            checked={selectedPhoneNumberIds.has(phone.id)}
                                            onChange={() => togglePhoneNumber(phone.id)}
                                            disabled={isHighRisk}
                                            className="w-4 h-4 text-brand-accent bg-slate-200 dark:bg-slate-700 border-slate-400 dark:border-slate-500 rounded focus:ring-brand-accent disabled:cursor-not-allowed"
                                        />
                                        <span className="text-sm text-slate-800 dark:text-white">{phone.number}</span>
                                        <div className="ml-auto">
                                            <ReputationStatusBadge phone={phone} />
                                        </div>
                                    </label>
                                );
                            })}
                        </div>
                    )}
                </div>
                
                <div>
                    <label htmlFor="playbook-select" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">3. Assign AI Playbook</label>
                    <SearchableSelect
                        value={selectedPlaybookId}
                        onChange={setSelectedPlaybookId}
                        options={playbooks.map(p => ({ value: p.id, label: p.name }))}
                        placeholder="Choose a playbook..."
                    />
                </div>
                
                <div>
                    <label htmlFor="branding-select" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">4. Select Branding</label>
                    <SearchableSelect
                        value={selectedBrandingProfileId}
                        onChange={setSelectedBrandingProfileId}
                        options={brandingProfiles.map(p => ({ value: p.id, label: p.companyName }))}
                        placeholder="Choose branding..."
                        disabled={brandingProfiles.length === 0}
                    />
                </div>

                <div>
                     <label htmlFor="agent-select" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">5. Select AI Agent</label>
                    <SearchableSelect
                        value={selectedAgentId}
                        onChange={setSelectedAgentId}
                        options={aiAgents.map(a => ({ 
                            value: a.id, 
                            label: `${a.name} (${a.configuration.basePersona}${a.configuration.voiceLanguage ? ` - ${getCampaignLanguageLabel(a.configuration.voiceLanguage)}` : ''})` 
                        }))}
                        placeholder="Choose an agent..."
                    />
                    {selectedAgentId && (() => {
                        const agent = aiAgents.find(a => a.id === selectedAgentId);
                        return agent?.configuration?.voiceLanguage ? (
                            <div className="mt-1 text-xs text-green-600 dark:text-green-400 flex items-center gap-1">
                                <Icon name="globe" className="h-3 w-3" />
                                Campaign will use {getCampaignLanguageLabel(agent.configuration.voiceLanguage)}
                            </div>
                        ) : null;
                    })()}
                </div>
            </div>

            {/* AI Strategy Analysis & Recommendation */}
            {selectedPortfolio && (
            <div className="mt-6 p-5 bg-sky-50 dark:bg-sky-900/20 rounded-xl border border-sky-100 dark:border-sky-800 animate-fade-in-down relative overflow-hidden">
                {/* Background decoration */}
                <div className="absolute top-0 right-0 p-4 opacity-10 pointer-events-none">
                    <Icon name="brain-circuit" className="h-32 w-32 text-sky-500" />
                </div>

                <div className="relative z-10">
                    <div className="flex items-center gap-2 mb-3 text-sky-700 dark:text-sky-400 border-b border-sky-200 dark:border-sky-800 pb-2">
                        <Icon name="brain-circuit" className="h-5 w-5" />
                        <h3 className="text-sm font-bold uppercase tracking-wider">AI Strategy Recommendation Engine</h3>                    </div>
                    
                    {isAnalyzingStrategy ? (
                        <div className="flex items-center gap-3 p-4">
                            <Icon name="spinner" className="h-6 w-6 animate-spin text-brand-accent" />
                            <span className="text-slate-600 dark:text-slate-300">Analyzing contact list and selecting optimal strategy...</span>
                        </div>
                    ) : aiRecommendation ? (
                    <div className="flex flex-col md:flex-row gap-6">
                        <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                                <span className="text-xs font-bold bg-sky-100 text-sky-800 dark:bg-sky-800 dark:text-sky-200 px-2 py-0.5 rounded uppercase">Detected Strategy</span>
                                <h4 className="text-lg font-bold text-slate-900 dark:text-white">{aiRecommendation.strategyType}</h4>
                            </div>
                            
                            <p className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed mb-3">
                                {aiRecommendation.reasoning}
                            </p>
                            
                            <div className="flex flex-wrap gap-4 mt-2 text-sm">
                                <div className="flex items-center gap-2 bg-white dark:bg-slate-800 px-3 py-1.5 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700">
                                    <span className="text-slate-500 dark:text-slate-400">Avg. Value:</span>
                                    <span className="font-bold text-slate-800 dark:text-white">${(aiRecommendation.balance || 0).toFixed(0)}</span>
                                </div>
                                <div className="flex items-center gap-2 bg-white dark:bg-slate-800 px-3 py-1.5 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700">
                                    <span className="text-slate-500 dark:text-slate-400">Engagement Score:</span>
                                    <span className={`font-bold ${aiRecommendation.dqi > 60 ? 'text-green-600' : aiRecommendation.dqi < 40 ? 'text-red-500' : 'text-yellow-500'}`}>{aiRecommendation.dqi}</span>
                                </div>
                            </div>
                        </div>

                        <div className="flex-1 flex flex-col justify-center space-y-4 border-l border-sky-200 dark:border-sky-800 pl-0 md:pl-6">
                            <div className="p-3 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm">
                                <div className="flex items-center gap-2 text-green-600 dark:text-green-400 mb-1">
                                    <Icon name="check" className="h-4 w-4" />
                                    <span className="text-xs font-bold uppercase">Optimization Applied</span>
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    The AI has automatically selected the best available Agent, Playbook, and Branding Profile for this strategy. You can override these selections above if needed.
                                </p>
                            </div>
                            
                            <Tooltip content="Creates a brand new, specialized agent and playbook tailored exactly to this contact list's data.">
                                <button 
                                    onClick={handleGenerateBespokeStrategy}
                                    disabled={isGeneratingAssets}
                                    className="w-full px-4 py-2 bg-brand-accent text-white font-semibold rounded-lg text-xs hover:bg-sky-500 transition-colors shadow-md flex items-center justify-center gap-2 disabled:opacity-70"
                                >
                                    {isGeneratingAssets ? (
                                        <>
                                            <Icon name="spinner" className="h-3 w-3 animate-spin" />
                                            Generating Assets...
                                        </>
                                    ) : (
                                        <>
                                            <Icon name="plus-square" className="h-3 w-3" />
                                            Generate Bespoke Strategy Assets
                                        </>
                                    )}
                                </button>
                            </Tooltip>
                        </div>
                    </div>
                    ) : (
                        <div className="text-center text-slate-500 dark:text-slate-400 py-4">
                            Select a contact list to view AI recommendations.
                        </div>
                    )}
                </div>
            </div>
            )}

             <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700/50 flex justify-end gap-2">
                <button
                    onClick={handleRunSimulation}
                    disabled={isLaunchDisabled}
                    className="flex items-center justify-center gap-2 bg-slate-100 dark:bg-slate-700/80 text-slate-700 dark:text-slate-200 font-semibold py-3 px-4 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors disabled:opacity-50"
                >
                    <Icon name="flask-conical" className="h-5 w-5" />
                    Run Simulation
                </button>
                <button
                    onClick={() => setIsLaunchConfirmOpen(true)}
                    disabled={isLaunchDisabled}
                    className="flex items-center justify-center gap-2 bg-brand-accent text-white font-bold py-3 px-4 rounded-lg hover:bg-sky-500 transition-colors disabled:bg-slate-400 dark:disabled:bg-slate-600 disabled:cursor-not-allowed shadow-lg shadow-brand-accent/20"
                >
                    <Icon name="rocket" className="h-5 w-5" />
                    Launch Campaign
                </button>
            </div>
            <CampaignSimulationModal
                isOpen={isSimulationModalOpen}
                onClose={() => setIsSimulationModalOpen(false)}
                portfolioId={selectedPortfolioId}
            />
            {selectedPortfolio && (
                <ConfirmationModal
                    isOpen={isLaunchConfirmOpen}
                    onClose={() => setIsLaunchConfirmOpen(false)}
                    onConfirm={confirmLaunch}
                    title="Confirm Campaign Launch"
                    confirmText="Launch Campaign"
                    icon="rocket"
                >
                    <p>You are about to launch the campaign <strong className="text-slate-900 dark:text-white">"{selectedPortfolio.name}"</strong>.</p>
                    <p className="mt-2">This will activate the AI agents and begin outreach to {(selectedPortfolio.numberOfAccounts || 0).toLocaleString()} contacts. Are you sure you want to proceed?</p>
                </ConfirmationModal>
            )}
            
            <BespokeAssetPreviewModal
                isOpen={isBespokeModalOpen}
                onClose={() => setIsBespokeModalOpen(false)}
                onConfirm={handleConfirmBespokeCreation}
                proposal={bespokeProposal}
                isCreating={isCreatingBespoke}
            />
        </section>
    );
};

export default LaunchCampaign;
