

import React, { useState, useEffect } from 'react';
import { Icon } from './Icon.tsx';
import { IconName, IntelligenceTab, GoldenScript, BrandingProfile, AIAgentProfile, NegotiationModel, Objection, SmsTemplate, CallReport, Playbook } from '../types.ts';
import PlaybookBuilder from './intelligence/PlaybookBuilder.tsx';
import ObjectionLibrary from './intelligence/ObjectionLibrary.tsx';
import CallReports from './intelligence/CallReports.tsx';
import AiAgentStudio from './analytics/AiAgentStudio.tsx';
import TrainingCenter from './TrainingCenter.tsx';
import Tooltip from './Tooltip.tsx';
import SmsTrainingLibrary from './intelligence/SmsTrainingLibrary.tsx';
import GoldenScriptLibrary from './intelligence/GoldenScriptLibrary.tsx';
import NegotiationModelStudio from './intelligence/NegotiationModelStudio.tsx';
import { apiService } from '../services/apiService.ts';

const IntelligenceCenterSkeleton: React.FC = () => (
     <div className="animate-pulse">
        <div className="h-10 w-1/2 bg-slate-200 dark:bg-brand-secondary rounded-md mb-4"></div>
        <div className="h-12 bg-slate-200 dark:bg-brand-secondary rounded-lg mb-4"></div>
        <div className="h-96 bg-slate-200 dark:bg-brand-secondary rounded-lg"></div>
    </div>
);


const IntelligenceCenter: React.FC = () => {
    const [activeTab, setActiveTab] = useState<IntelligenceTab>('studio');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // State for fetched data
    const [agents, setAgents] = useState<AIAgentProfile[]>([]);
    const [goldenScripts, setGoldenScripts] = useState<GoldenScript[]>([]);
    const [negotiationModels, setNegotiationModels] = useState<NegotiationModel[]>([]);
    const [brandingProfiles, setBrandingProfiles] = useState<BrandingProfile[]>([]);
    const [objections, setObjections] = useState<Objection[]>([]);
    const [smsTemplates, setSmsTemplates] = useState<SmsTemplate[]>([]);
    const [callReports, setCallReports] = useState<CallReport[]>([]);
    const [playbooks, setPlaybooks] = useState<Playbook[]>([]);

    useEffect(() => {
        const loadData = async () => {
            try {
                setLoading(true);
                setError(null);
                // Fetch all data required for all intelligence tabs at once
                const [agentsData, intelligenceData, brandingData, playbooksData] = await Promise.all([
                    apiService.getAgents(),
                    apiService.getIntelligenceData(),
                    apiService.getBrandingProfiles(),
                    apiService.getPlaybooks()
                ]);
                setAgents(agentsData);
                setBrandingProfiles(brandingData);
                setPlaybooks(playbooksData);

                if (intelligenceData) {
                    setGoldenScripts(intelligenceData.goldenScripts || []);
                    setNegotiationModels(intelligenceData.negotiationModels || []);
                    setObjections(intelligenceData.objections || []);
                    setSmsTemplates(intelligenceData.smsTemplates || []);
                    setCallReports(intelligenceData.callReports || []);
                }

            } catch (err: any) {
                setError(err.message || 'Failed to load intelligence data.');
            } finally {
                setLoading(false);
            }
        };
        loadData();
    }, []);


    const renderContent = () => {
        if (loading) return <IntelligenceCenterSkeleton />;
        if (error) return <div className="text-red-500 text-center">{error}</div>;

        switch (activeTab) {
            case 'studio':
                return <AiAgentStudio 
                            agents={agents} 
                            setAgents={setAgents} 
                            onNavigate={setActiveTab} 
                            negotiationModels={negotiationModels}
                            brandingProfiles={brandingProfiles}
                        />;
            case 'playbooks':
                return <PlaybookBuilder />;
            case 'objections':
                return <ObjectionLibrary objections={objections} setObjections={setObjections} playbooks={playbooks} />;
            case 'negotiation':
                // FIX: Corrected prop name from 'setModels' to 'setNegotiationModels' to match the state setter function.
                return <NegotiationModelStudio models={negotiationModels} setModels={setNegotiationModels} />;
            case 'smsTraining':
                return <SmsTrainingLibrary templates={smsTemplates} setTemplates={setSmsTemplates} />;
            case 'reports':
                // FIX: The state setter for callReports is `setCallReports`, not `setReports`.
                return <CallReports reports={callReports} setReports={setCallReports} />;
            case 'training':
                return <TrainingCenter />;
            case 'goldenScripts':
                return <GoldenScriptLibrary scripts={goldenScripts} />;
            default:
                return null;
        }
    };

    const TabButton: React.FC<{ tabName: IntelligenceTab; label: string; icon: IconName; tooltip: string }> = ({ tabName, label, icon, tooltip }) => (
        <Tooltip content={tooltip}>
            <button
                onClick={() => setActiveTab(tabName)}
                className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                    activeTab === tabName
                        ? 'bg-sky-100 text-sky-600 dark:bg-brand-accent/20 dark:text-brand-accent'
                        : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700/50'
                }`}
            >
                <Icon name={icon} className="h-5 w-5" />
                {label}
            </button>
        </Tooltip>
    );

    return (
        <div>
             <div className="flex items-center gap-2 mb-4">
                <Icon name="brain" className="h-7 w-7 text-brand-accent"/>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">AI Agent Intelligence & Strategy Center</h2>
                <Tooltip content="Configure agent personalities, objection responses, qualification criteria, and voice quality assurance.">
                    <Icon name="info" className="h-5 w-5 text-slate-400" />
                </Tooltip>
            </div>

            <div className="border-b border-slate-200 dark:border-slate-700 mb-4">
                <nav className="flex flex-wrap gap-2" aria-label="Tabs">
                    <TabButton tabName="studio" label="Agent Personas" icon="robot" tooltip="Craft and configure the core personality and conversational pacing of your AI agents." />
                    <TabButton tabName="playbooks" label="Campaign Playbooks" icon="drip" tooltip="Review and oversee multi-touch outreach strategies." />
                    <TabButton tabName="negotiation" label="Offer & Strategy Guardrails" icon="gavel" tooltip="Define pricing tiers, payment plans, and offer pacing rules." />
                    <TabButton tabName="objections" label="Objection Library" icon="shield-check" tooltip="Define customer objections and trained AI counter-strategies." />
                    <TabButton tabName="smsTraining" label="SMS Training" icon="sms" tooltip="Provide high-performing templates for the AI SMS outreach." />
                    <TabButton tabName="training" label="AI Training" icon="award" tooltip="Few-shot behavioral tuning and call script examples." />
                    <TabButton tabName="reports" label="Quality Assurance & Audits" icon="reports" tooltip="Audit logs with performance scores and sentiment metrics." />
                    <TabButton tabName="goldenScripts" label="Golden Scripts" icon="clipboard-list" tooltip="Champion playbooks and conversational templates." />
                </nav>
            </div>
            
            <div>
                {renderContent()}
            </div>
        </div>
    );
};

export default IntelligenceCenter;