
import React, { useState, useEffect } from 'react';
import { CanvasNodeData, NegotiationModel, AiSmsSuggestion } from '../../types';
import { Icon } from '../Icon';
import { apiService } from '../../services/apiService';
import SmsSuggestionModal from '../intelligence/SmsSuggestionModal';

type Node<T = any> = any;

interface SettingsPanelProps {
    selectedNode: Node<CanvasNodeData['data']> | null;
    updateNodeSettings: (nodeId: string, newSettings: any) => void;
    onDelete: () => void;
    negotiationModels: NegotiationModel[];
}

const SettingsPanel: React.FC<SettingsPanelProps> = ({ selectedNode, updateNodeSettings, onDelete, negotiationModels }) => {
    if (!selectedNode) {
        return (
            <div className="bg-white dark:bg-brand-secondary p-4 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50 h-full flex flex-col items-center justify-center text-center">
                <Icon name="settings" className="h-12 w-12 text-slate-400 dark:text-slate-500 mb-4" />
                <h4 className="text-lg font-semibold text-slate-900 dark:text-white">Node Settings</h4>
                <p className="text-sm text-slate-500 dark:text-slate-400">Select a node to edit its properties.</p>
            </div>
        );
    }

    const { id, data, type } = selectedNode;
    const [localSettings, setLocalSettings] = useState(data.settings || {});
    const [isSuggesting, setIsSuggesting] = useState(false);
    const [suggestions, setSuggestions] = useState<string[]>([]);
    const [isSmsModalOpen, setIsSmsModalOpen] = useState(false);
    
    useEffect(() => {
        setLocalSettings(data.settings || {});
    }, [data.settings]);

    const handleSettingChange = (key: string, value: string | number | boolean) => {
        const newSettings = { ...localSettings, [key]: value };
        setLocalSettings(newSettings);
        updateNodeSettings(id, newSettings);
    };
    
    const handleSuggestSubjects = async () => {
        setIsSuggesting(true);
        setSuggestions([]);
        try {
            const result = await apiService.suggestEmailSubject(localSettings.body, localSettings.campaignGoal);
            setSuggestions(result.subjects);
        } catch (error) {
            console.error(error);
        } finally {
            setIsSuggesting(false);
        }
    };
    
    const handleSmsSuggestion = (suggestion: AiSmsSuggestion) => {
        handleSettingChange('message', suggestion.suggestedMessage);
        setIsSmsModalOpen(false);
    };

    const renderSettings = () => {
        if (!localSettings || Object.keys(localSettings).length === 0) {
            return <p className="text-sm text-slate-500 dark:text-slate-400">This node has no configurable settings.</p>;
        }
        
        if (type === 'email') {
            return (
                <div className="space-y-4">
                     <div>
                        <label className="block text-sm font-medium text-slate-600 dark:text-slate-300">Campaign Goal</label>
                        <input type="text" value={localSettings.campaignGoal || ''} onChange={e => handleSettingChange('campaignGoal', e.target.value)} className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md"/>
                    </div>
                     <div>
                        <label className="block text-sm font-medium text-slate-600 dark:text-slate-300">Subject</label>
                         <div className="flex items-center gap-2">
                            <input type="text" value={localSettings.subject || ''} onChange={e => handleSettingChange('subject', e.target.value)} className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md"/>
                             <button onClick={handleSuggestSubjects} disabled={isSuggesting} className="p-2 bg-slate-200 dark:bg-slate-700 rounded-md text-brand-accent disabled:opacity-50">
                                 <Icon name={isSuggesting ? "spinner" : "brain-circuit"} className={`h-5 w-5 ${isSuggesting ? 'animate-spin' : ''}`} />
                            </button>
                        </div>
                    </div>
                    {suggestions.length > 0 && (
                        <div className="space-y-2">
                             {suggestions.map((s, i) => (
                                <button key={i} onClick={() => handleSettingChange('subject', s)} className="w-full text-left p-2 bg-sky-50 dark:bg-sky-900/40 rounded-md text-sm text-sky-800 dark:text-sky-200 hover:bg-sky-100">
                                    {s}
                                </button>
                            ))}
                        </div>
                    )}
                    <div>
                        <label className="block text-sm font-medium text-slate-600 dark:text-slate-300">Body</label>
                        <textarea rows={6} value={localSettings.body || ''} onChange={e => handleSettingChange('body', e.target.value)} className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md"/>
                    </div>
                </div>
            );
        }
        
        if (type === 'sms' || type === 'follow-up-sms') {
            return (
                <div className="space-y-4">
                    <div>
                        <div className="flex justify-between items-center mb-1">
                            <label className="block text-sm font-medium text-slate-600 dark:text-slate-300">Message</label>
                             <button onClick={() => setIsSmsModalOpen(true)} className="flex items-center gap-1 text-xs text-brand-accent font-semibold hover:text-sky-400">
                                <Icon name="brain-circuit" className="h-3 w-3" /> Generate
                            </button>
                        </div>
                        <textarea rows={4} value={localSettings.message || ''} onChange={e => handleSettingChange('message', e.target.value)} className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md"/>
                    </div>
                     <div>
                        <label className="block text-sm font-medium text-slate-600 dark:text-slate-300">Reply Keywords for Branching</label>
                        <textarea rows={2} value={localSettings.replyKeywords || ''} onChange={e => handleSettingChange('replyKeywords', e.target.value)} className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md" placeholder="e.g., help, can't pay, assistance"/>
                         <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Comma-separated. If a debtor's reply contains any of these, the 'Match' path is taken.</p>
                    </div>
                </div>
            );
        }

        if (type === 'tag-crm') {
            return (
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-slate-600 dark:text-slate-300">CRM Field Name</label>
                        <input type="text" value={localSettings.crmField || ''} onChange={e => handleSettingChange('crmField', e.target.value)} className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md" placeholder="e.g., customer_status"/>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-slate-600 dark:text-slate-300">Value to Set</label>
                        <input type="text" value={localSettings.crmValue || ''} onChange={e => handleSettingChange('crmValue', e.target.value)} className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md" placeholder="e.g., payment_plan_offered"/>
                    </div>
                </div>
            );
        }

        if (type === 'payment-negotiation') {
            const selectedModel = negotiationModels.find(m => m.id === localSettings.negotiationModelId);
            return (
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-slate-600 dark:text-slate-300">Negotiation Model</label>
                        <select
                            value={localSettings.negotiationModelId || ''}
                            onChange={e => handleSettingChange('negotiationModelId', e.target.value)}
                            className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md mt-1"
                        >
                            <option value="">-- Use Agent Default --</option>
                            {negotiationModels.map(model => (
                                <option key={model.id} value={model.id}>{model.name}</option>
                            ))}
                        </select>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Select a model to override the agent's default negotiation strategy for this step.</p>
                    </div>
                    
                    {selectedModel && (
                        <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-md">
                            <h5 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Model Details</h5>
                            <div className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                                <p><span className="font-medium">Description:</span> {selectedModel.description}</p>
                                <p><span className="font-medium">Pacing:</span> {selectedModel.offerPacing || 'Standard'}</p>
                                <p><span className="font-medium">Hardship Protocol:</span> {selectedModel.hardshipProtocol || 'Standard'}</p>
                                {selectedModel.settlementTiers && selectedModel.settlementTiers.length > 0 && (
                                    <p><span className="font-medium">Settlement Range:</span> {Math.min(...selectedModel.settlementTiers.map(t => t.discountPercentage))}% - {Math.max(...selectedModel.settlementTiers.map(t => t.discountPercentage))}% discount</p>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            );
        }

        if (type === 'decision') {
            return (
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-slate-600 dark:text-slate-300">Condition</label>
                        <textarea 
                            rows={3} 
                            value={localSettings.condition || ''} 
                            onChange={e => handleSettingChange('condition', e.target.value)} 
                            className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md" 
                            placeholder="e.g., balance > 1000, replied == true, state == GJ"
                        />
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Enter condition to evaluate. Use 'yes' and 'no' handles on edges.</p>
                    </div>
                </div>
            );
        }

        if (type === 'schedule') {
             return (
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-slate-600 dark:text-slate-300">Schedule Time</label>
                        <input type="text" value={localSettings.scheduleTime || ''} onChange={e => handleSettingChange('scheduleTime', e.target.value)} className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md" placeholder="e.g., in 5 seconds, tomorrow at 9am"/>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Use relative (e.g., "in 2 hours") or absolute times.</p>
                    </div>
                     <div>
                        <label className="block text-sm font-medium text-slate-600 dark:text-slate-300">Action to Schedule</label>
                        <select
                            value={localSettings.action || 'call'}
                            onChange={e => handleSettingChange('action', e.target.value)}
                            className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md mt-1"
                        >
                            <option value="call">Make a Call</option>
                            <option value="sms">Send an SMS</option>
                        </select>
                    </div>
                </div>
            );
        }

        if (type === 'webhook') {
            return (
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-slate-600 dark:text-slate-300">Webhook URL</label>
                        <input 
                            type="url" 
                            value={localSettings.url || ''} 
                            onChange={e => handleSettingChange('url', e.target.value)} 
                            className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md" 
                            placeholder="https://your-api.com/webhook"
                        />
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">POST request will be sent with debtor data</p>
                    </div>
                </div>
            );
        }

        if (type === 'missed-payment') {
            return (
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-slate-600 dark:text-slate-300">Actions</label>
                        <textarea 
                            rows={3} 
                            value={Array.isArray(localSettings.actions) ? localSettings.actions.join('\n') : ''} 
                            onChange={e => {
                                const actions = e.target.value.split('\n').filter(action => action.trim() !== '');
                                handleSettingChange('actions', actions);
                            }} 
                            className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md" 
                            placeholder="Enter actions (one per line)\ne.g.\nLog missed payment\nUpdate status\nTrigger campaign"
                        />
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Actions to perform when payment is missed (one per line)</p>
                    </div>
                </div>
            );
        }

        return Object.entries(localSettings).map(([key, value]) => (
            <div key={key} className="space-y-1">
                <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 capitalize">{key.replace(/([A-Z])/g, ' $1')}</label>
                {typeof value === 'boolean' ? (
                     <input type="checkbox" checked={value} onChange={e => handleSettingChange(key, e.target.checked)} className="h-4 w-4 rounded text-brand-accent focus:ring-brand-accent"/>
                ) : typeof value === 'number' ? (
                    <input type="number" value={value} onChange={e => handleSettingChange(key, Number(e.target.value))} className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md text-slate-900 dark:text-white"/>
                ) : (
                    <textarea
                        rows={key === 'message' || key === 'script' ? 4 : 2}
                        value={String(value)}
                        onChange={e => handleSettingChange(key, e.target.value)}
                        className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md text-slate-900 dark:text-white"
                    />
                )}
            </div>
        ));
    };

    return (
        <>
            <div className="bg-white dark:bg-brand-secondary p-4 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50 h-full flex flex-col">
                <div className="flex-shrink-0">
                    <div className="flex items-center gap-3">
                        <Icon name={data.icon || 'settings'} className="h-6 w-6 text-sky-600 dark:text-brand-accent" />
                        <h4 className="text-lg font-semibold text-slate-900 dark:text-white">{data.label}</h4>
                    </div>
                    <p className="text-xs text-slate-400 font-mono mt-1">ID: {id}</p>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700 flex-1 overflow-y-auto pr-2 space-y-4">
                    {renderSettings()}
                </div>
                
                <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700 flex-shrink-0">
                    <button onClick={onDelete} className="w-full flex items-center justify-center gap-2 text-sm font-semibold bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-300 py-2 px-4 rounded-lg hover:bg-red-200 dark:hover:bg-red-500/30">
                        <Icon name="trash" className="h-4 w-4" />
                        Delete Node
                    </button>
                </div>
            </div>
            
            <SmsSuggestionModal
                isOpen={isSmsModalOpen}
                onClose={() => setIsSmsModalOpen(false)}
                predefinedSuggestions={[]}
                onCreateFromSuggestion={handleSmsSuggestion}
            />
        </>
    );
};

export default SettingsPanel;
