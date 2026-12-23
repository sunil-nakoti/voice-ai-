import React, { useState } from 'react';
import { Icon } from '../Icon';
import Tooltip from '../Tooltip';
import ActivateCampaignModal from './ActivateCampaignModal';

interface Campaign {
    id: string;
    name: string;
    strategy: string;
    status: 'Draft' | 'Active' | 'Paused' | 'Completed';
    workflowSteps: WorkflowStep[];
    complianceRules: ComplianceRules;
    channelStrategy: ChannelStrategy;
    debtorCount: number;
    activeDebtorCount: number;
    aiReasoning?: string;
}

interface WorkflowStep {
    week: number;
    channel: string;
    messageType: string;
    intensity: string;
    action: string;
    complianceCheck: string;
    automationStatus: string;
}

interface ComplianceRules {
    fdcpaCompliant?: boolean;
    regulationFCompliant?: boolean;
    tcpaCompliant?: boolean;
    stateLaws?: string[];
    industryRegulations?: string[];
    callFrequencyCap?: number;
    timeRestrictions?: {
        startTime?: string;
        endTime?: string;
    };
}

interface ChannelStrategy {
    primaryChannel?: string;
    fallbackChannel?: string;
    bestDay?: string;
    bestWindow?: string;
}

interface Props {
    campaign: Campaign;
    onUpdateStatus: (campaignId: string, status: string, config?: any) => void;
}

const CampaignWorkflowViewer: React.FC<Props> = ({ campaign, onUpdateStatus }) => {
    const [showActivateModal, setShowActivateModal] = useState(false);
    const rules = campaign?.complianceRules || {};
    const strategy = campaign?.channelStrategy || {};
    const steps = Array.isArray(campaign?.workflowSteps) ? campaign.workflowSteps : [];
    const lawsList = Array.isArray(rules.stateLaws) && rules.stateLaws.length > 0
        ? rules.stateLaws
        : (Array.isArray(rules.industryRegulations) && rules.industryRegulations.length > 0 ? rules.industryRegulations : ['TCPA Standard']);
    const startTime = rules.timeRestrictions?.startTime || '08:00';
    const endTime = rules.timeRestrictions?.endTime || '21:00';
    const getChannelIcon = (channel: string): any => {
        switch (channel) {
            case 'SMS': return 'sms';
            case 'Email': return 'email';
            case 'Call': return 'phone';
            case 'Voicemail': return 'voicemail';
            default: return 'message-square';
        }
    };

    const getIntensityColor = (intensity: string) => {
        switch (intensity) {
            case 'Low': return 'bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-300';
            case 'Medium': return 'bg-yellow-100 text-yellow-700 dark:bg-yellow-500/20 dark:text-yellow-300';
            case 'High': return 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300';
            default: return 'bg-slate-100 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300';
        }
    };

    const getComplianceColor = (check: string) => {
        switch (check) {
            case 'Approved': return 'text-green-600 dark:text-green-400';
            case 'Pending': return 'text-yellow-600 dark:text-yellow-400';
            case 'Blocked': return 'text-red-600 dark:text-red-400';
            default: return 'text-slate-600 dark:text-slate-400';
        }
    };

    return (
        <div className="h-full flex flex-col">
            {showActivateModal && (
                <ActivateCampaignModal
                    campaignName={campaign.name}
                    onClose={() => setShowActivateModal(false)}
                    onConfirm={(config) => {
                        setShowActivateModal(false);
                        onUpdateStatus(campaign.id, 'Active', config);
                    }}
                />
            )}
            {/* Header */}
            <div className="p-6 border-b border-slate-200 dark:border-slate-700/50">
                <div className="flex items-start justify-between mb-4">
                    <div>
                        <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-1">
                            {campaign.name}
                        </h2>
                        <p className="text-sm text-slate-600 dark:text-slate-400">
                            {campaign.strategy}
                        </p>
                    </div>
                    <div className="flex gap-2">
                        {campaign.status === 'Draft' && (
                            <button
                                onClick={() => setShowActivateModal(true)}
                                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2"
                            >
                                <Icon name="play" className="h-4 w-4" />
                                Activate
                            </button>
                        )}
                        {campaign.status === 'Active' && (
                            <button
                                onClick={() => onUpdateStatus(campaign.id, 'Paused')}
                                className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors flex items-center gap-2"
                            >
                                <Icon name="pause" className="h-4 w-4" />
                                Pause
                            </button>
                        )}
                        {campaign.status === 'Paused' && (
                            <button
                                onClick={() => setShowActivateModal(true)}
                                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2"
                            >
                                <Icon name="play" className="h-4 w-4" />
                                Resume
                            </button>
                        )}
                    </div>
                </div>

                {/* Stats */}
                <div className="grid grid-cols-4 gap-4">
                    <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-lg">
                        <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Total Contacts</p>
                        <p className="text-xl font-bold text-slate-900 dark:text-white">{campaign.debtorCount ?? (campaign as any).contactCount ?? 0}</p>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-lg">
                        <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Active</p>
                        <p className="text-xl font-bold text-green-600 dark:text-green-400">{campaign.activeDebtorCount ?? (campaign as any).activeContactCount ?? 0}</p>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-lg">
                        <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Primary Channel</p>
                        <p className="text-xl font-bold text-slate-900 dark:text-white">{strategy.primaryChannel || 'Call'}</p>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-lg">
                        <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Workflow Duration</p>
                        <p className="text-xl font-bold text-slate-900 dark:text-white">{steps.length} weeks</p>
                    </div>
                </div>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-6">
                {/* AI Reasoning */}
                {campaign.aiReasoning && (
                    <div className="mb-6 p-4 bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/30 rounded-lg">
                        <div className="flex items-start gap-3">
                            <Icon name="brain" className="h-5 w-5 text-blue-600 dark:text-blue-400 mt-0.5" />
                            <div>
                                <h3 className="font-semibold text-blue-900 dark:text-blue-300 mb-1">AI Strategy Reasoning</h3>
                                <p className="text-sm text-blue-800 dark:text-blue-200">{campaign.aiReasoning}</p>
                            </div>
                        </div>
                    </div>
                )}

                {/* Channel Strategy */}
                <div className="mb-6">
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                        <Icon name="zap" className="h-5 w-5 text-brand-accent" />
                        Channel Strategy
                    </h3>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                            <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Primary Channel</p>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">{strategy.primaryChannel || 'Call'}</p>
                        </div>
                        <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                            <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Fallback Channel</p>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">{strategy.fallbackChannel || 'SMS'}</p>
                        </div>
                        <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                            <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Best Day</p>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">{strategy.bestDay || 'Tuesday-Thursday'}</p>
                        </div>
                        <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                            <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Best Time Window</p>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">{strategy.bestWindow || '10:00 AM - 4:00 PM'}</p>
                        </div>
                    </div>
                </div>

                {/* Compliance Rules */}
                <div className="mb-6">
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                        <Icon name="shield-check" className="h-5 w-5 text-green-600" />
                        Compliance Profile
                    </h3>
                    <div className="grid grid-cols-3 gap-3">
                        <div className={`p-3 rounded-lg ${rules.fdcpaCompliant ? 'bg-green-50 dark:bg-green-500/10' : 'bg-red-50 dark:bg-red-500/10'}`}>
                            <div className="flex items-center gap-2">
                                <Icon name={rules.fdcpaCompliant ? 'check' : 'x'} className={`h-4 w-4 ${rules.fdcpaCompliant ? 'text-green-600' : 'text-red-600'}`} />
                                <span className="text-sm font-semibold text-slate-900 dark:text-white">Communication</span>
                            </div>
                        </div>
                        <div className={`p-3 rounded-lg ${rules.regulationFCompliant ? 'bg-green-50 dark:bg-green-500/10' : 'bg-red-50 dark:bg-red-500/10'}`}>
                            <div className="flex items-center gap-2">
                                <Icon name={rules.regulationFCompliant ? 'check' : 'x'} className={`h-4 w-4 ${rules.regulationFCompliant ? 'text-green-600' : 'text-red-600'}`} />
                                <span className="text-sm font-semibold text-slate-900 dark:text-white">Industry Reg.</span>
                            </div>
                        </div>
                        <div className={`p-3 rounded-lg ${rules.tcpaCompliant ? 'bg-green-50 dark:bg-green-500/10' : 'bg-red-50 dark:bg-red-500/10'}`}>
                            <div className="flex items-center gap-2">
                                <Icon name={rules.tcpaCompliant ? 'check' : 'x'} className={`h-4 w-4 ${rules.tcpaCompliant ? 'text-green-600' : 'text-red-600'}`} />
                                <span className="text-sm font-semibold text-slate-900 dark:text-white">TCPA</span>
                            </div>
                        </div>
                    </div>
                    <div className="mt-3 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg text-sm">
                        <p className="text-slate-600 dark:text-slate-400">
                            <strong>Time Restrictions:</strong> {startTime} - {endTime}
                        </p>
                        <p className="text-slate-600 dark:text-slate-400 mt-1">
                            <strong>Call Frequency Cap:</strong> {rules.callFrequencyCap ?? 3} attempts per week
                        </p>
                        <p className="text-slate-600 dark:text-slate-400 mt-1">
                            <strong>State / Regional Rules:</strong> {lawsList.join(', ')}
                        </p>
                    </div>
                </div>

                {/* Workflow Timeline */}
                <div>
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                        <Icon name="calendar" className="h-5 w-5 text-brand-accent" />
                        Workflow Timeline ({steps.length} Steps)
                    </h3>
                    <div className="space-y-3">
                        {steps.map((step, index) => (
                            <div
                                key={index}
                                className="p-4 bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg hover:border-brand-accent/50 transition-colors"
                            >
                                <div className="flex items-start gap-4">
                                    <div className="flex-shrink-0 w-16 text-center">
                                        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-brand-accent/10 text-brand-accent font-bold">
                                            W{step.week}
                                        </div>
                                    </div>
                                    <div className="flex-1">
                                        <div className="flex items-center gap-3 mb-2">
                                            <Icon name={getChannelIcon(step.channel)} className="h-5 w-5 text-brand-accent" />
                                            <span className="font-semibold text-slate-900 dark:text-white">{step.channel}</span>
                                            <span className="text-sm text-slate-600 dark:text-slate-400">•</span>
                                            <span className="text-sm text-slate-600 dark:text-slate-400">{step.messageType}</span>
                                            <span className={`text-xs font-bold px-2 py-0.5 rounded ${getIntensityColor(step.intensity)}`}>
                                                {step.intensity}
                                            </span>
                                        </div>
                                        <p className="text-sm text-slate-700 dark:text-slate-300 mb-2">{step.action}</p>
                                        <div className="flex items-center gap-4 text-xs">
                                            <Tooltip content="Compliance Status">
                                                <div className="flex items-center gap-1">
                                                    <Icon name="shield-check" className={`h-4 w-4 ${getComplianceColor(step.complianceCheck)}`} />
                                                    <span className={getComplianceColor(step.complianceCheck)}>{step.complianceCheck}</span>
                                                </div>
                                            </Tooltip>
                                            <Tooltip content="Automation Status">
                                                <div className="flex items-center gap-1">
                                                    <Icon name="robot" className="h-4 w-4 text-slate-500" />
                                                    <span className="text-slate-600 dark:text-slate-400">{step.automationStatus}</span>
                                                </div>
                                            </Tooltip>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CampaignWorkflowViewer;
