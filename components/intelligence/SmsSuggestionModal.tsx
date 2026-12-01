
import React, { useState } from 'react';
import { AiSmsSuggestion } from '../../types';
import { Icon } from '../Icon';
import { apiService } from '../../services/apiService';
import { useToast } from '../../hooks/useToast';
import SearchableSelect from '../SearchableSelect';

interface SuggestionCardProps {
    suggestion: AiSmsSuggestion & { tone?: string; targetAudience?: string },
    onCreate: (suggestion: AiSmsSuggestion) => void
}

const SuggestionCard: React.FC<SuggestionCardProps> = ({ suggestion, onCreate }) => (
    <div className="bg-white dark:bg-brand-secondary p-5 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50 transition-all hover:shadow-lg">
        <div className="flex justify-between items-start mb-3">
            <div>
                <h4 className="font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                    <Icon name="brain-circuit" className="h-5 w-5 text-brand-accent" />
                    AI Suggested Template
                </h4>
                {suggestion.tone && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        <span className="font-semibold">Tone:</span> {suggestion.tone} &bull; <span className="font-semibold">Audience:</span> {suggestion.targetAudience}
                    </p>
                )}
            </div>
            <span className="text-xs font-semibold px-2 py-1 rounded-full bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 capitalize">{suggestion.source}</span>
        </div>
        
        <div className="bg-slate-100 dark:bg-slate-700/50 p-4 rounded-md border-l-4 border-brand-accent italic text-slate-700 dark:text-slate-300 mb-4">
            "{suggestion.suggestedMessage}"
        </div>

        <div className="space-y-2 text-sm">
            <div className="flex gap-2">
                <Icon name="info" className="h-5 w-5 text-yellow-500 flex-shrink-0" />
                <div>
                    <p className="font-semibold text-slate-800 dark:text-white">Why this works:</p>
                    <p className="text-slate-600 dark:text-slate-400">{suggestion.reasoning}</p>
                </div>
            </div>
            {suggestion.predictedConversionLift != null && (
                <div className="flex gap-2">
                    <Icon name="trending-up" className="h-5 w-5 text-green-500 flex-shrink-0" />
                    <div>
                        <p className="font-semibold text-slate-800 dark:text-white">Impact Prediction:</p>
                        <p className="text-green-600 dark:text-green-400 font-bold">+{suggestion.predictedConversionLift}% Conversion Rate</p>
                    </div>
                </div>
            )}
        </div>

        <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-700 flex justify-end">
            <button onClick={() => onCreate(suggestion)} className="flex items-center gap-2 bg-brand-accent text-white font-semibold py-2 px-4 rounded-lg text-sm hover:bg-sky-600 transition-colors shadow-md">
                <Icon name="plus-square" className="h-4 w-4" />
                Save to Library
            </button>
        </div>
    </div>
);

interface SmsSuggestionModalProps {
    isOpen: boolean;
    onClose: () => void;
    predefinedSuggestions: AiSmsSuggestion[];
    onCreateFromSuggestion: (suggestion: AiSmsSuggestion) => void;
}

const SmsSuggestionModal: React.FC<SmsSuggestionModalProps> = ({ isOpen, onClose, predefinedSuggestions, onCreateFromSuggestion }) => {
    const [prompt, setPrompt] = useState('');
    const [agentPersona, setAgentPersona] = useState('Professional');
    const [portfolioContext, setPortfolioContext] = useState('General Debt');
    const [isGenerating, setIsGenerating] = useState(false);
    const [generatedSuggestion, setGeneratedSuggestion] = useState<(AiSmsSuggestion & { tone?: string; targetAudience?: string }) | null>(null);
    const addToast = useToast();
    
    if (!isOpen) return null;

    const handleGenerate = async () => {
        if (!prompt.trim()) return;
        setIsGenerating(true);
        setGeneratedSuggestion(null);
        try {
            const suggestion = await apiService.suggestSmsTemplate(prompt, agentPersona, portfolioContext);
            setGeneratedSuggestion({ ...suggestion, id: `sug_${Date.now()}`, source: 'generation' });
        } catch (err: any) {
            addToast(`Suggestion failed: ${err.message}`, 'error');
        } finally {
            setIsGenerating(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-xl w-full max-w-2xl border border-slate-200 dark:border-slate-700 max-h-[90vh] flex flex-col animate-fade-in-down">
                <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-3">
                         <div className="bg-brand-accent/10 p-2 rounded-full">
                            <Icon name="brain-circuit" className="h-6 w-6 text-brand-accent" />
                         </div>
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white">AI SMS Architect</h2>
                    </div>
                    <button onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white"><Icon name="x" className="h-6 w-6" /></button>
                </div>
                <div className="p-6 overflow-y-auto space-y-8">
                    {/* Generation Section */}
                    <div className="bg-slate-50 dark:bg-slate-800/30 p-4 rounded-lg border border-slate-200 dark:border-slate-700 space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                             <div>
                                <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Target Persona</label>
                                <SearchableSelect
                                    value={agentPersona}
                                    onChange={setAgentPersona}
                                    options={[
                                        { value: 'Professional', label: 'Professional' },
                                        { value: 'Empathetic', label: 'Empathetic / Supportive' },
                                        { value: 'Assertive', label: 'Assertive / Direct' },
                                        { value: 'Urgent', label: 'Urgent / High Pressure' }
                                    ]}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Portfolio Context</label>
                                <SearchableSelect
                                    value={portfolioContext}
                                    onChange={setPortfolioContext}
                                    options={[
                                        { value: 'General Debt', label: 'General Debt' },
                                        { value: 'Medical', label: 'Medical / Healthcare' },
                                        { value: 'Credit Card', label: 'Credit Card / Retail' },
                                        { value: 'Utility', label: 'Utility Bill' },
                                        { value: 'Auto Loan', label: 'Auto Loan' },
                                        { value: 'High Balance', label: 'High Balance (> $5k)' },
                                        { value: 'Low Balance', label: 'Low Balance (< $500)' }
                                    ]}
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block text-sm font-semibold text-slate-900 dark:text-white mb-2">What is the goal of this message?</label>
                            <div className="relative">
                                <textarea 
                                    value={prompt} 
                                    onChange={e => setPrompt(e.target.value)} 
                                    placeholder="e.g., A gentle nudge for a broken promise to pay on a medical debt account..." 
                                    rows={3} 
                                    className="w-full p-3 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-brand-accent focus:border-transparent resize-none" 
                                />
                                <button 
                                    onClick={handleGenerate} 
                                    disabled={isGenerating || !prompt} 
                                    className="absolute bottom-3 right-3 flex items-center gap-2 bg-brand-accent text-white font-semibold py-1.5 px-3 rounded-md text-xs hover:bg-sky-600 disabled:opacity-50 shadow-sm"
                                >
                                    <Icon name={isGenerating ? 'spinner' : 'brain-circuit'} className={`h-3 w-3 ${isGenerating ? 'animate-spin' : ''}`} />
                                    {isGenerating ? 'Architecting...' : 'Generate'}
                                </button>
                            </div>
                        </div>
                        
                        {generatedSuggestion && (
                            <div className="mt-6 animate-fade-in-down">
                                <SuggestionCard suggestion={generatedSuggestion} onCreate={onCreateFromSuggestion} />
                            </div>
                        )}
                    </div>

                    {/* Pre-defined Section */}
                    <div>
                        <h3 className="text-md font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-4 text-xs">High-Performing Examples</h3>
                        <div className="space-y-4">
                            {predefinedSuggestions.map((sug) => (
                                <SuggestionCard key={sug.id} suggestion={sug} onCreate={onCreateFromSuggestion} />
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SmsSuggestionModal;
