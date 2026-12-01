
import React, { useState, useEffect, useMemo } from 'react';
import { Icon } from '../Icon';

interface AIGenerateModalProps {
    isOpen: boolean;
    onClose: () => void;
    onGenerate: (prompt: string) => void;
    isLoading: boolean;
}

// [Hydrogen 4] Replaced debt-collection prompt suggestions with multi-industry AI outreach suggestions
/* Original:
const allPromptSuggestions = [
    "Handle 'can't afford' and 'already paid' objections...",
    ...
    "Zombie Debt revival: ..."
]; */
const allPromptSuggestions = [
    "Handle 'too busy' and 'already working with someone' objections, then offer a quick demo booking.",
    "A simple call-to-SMS follow-up sequence for warm inbound leads.",
    "A workflow for a missed appointment that sends a reminder SMS, waits 2 days, then makes a follow-up call.",
    "A high-converting promotional campaign that starts with a text message offering an exclusive consultation.",
    "Compliance-focused workflow: Start with recording disclosure, handle 'Stop Calling' immediately, then proceed.",
    "VIP lead routing: Transfer to a live specialist immediately for enterprise inquiries, otherwise qualify via AI.",
    "Re-engagement sequence for quiet prospects using alternating email and voicemail drops.",
    "Customer onboarding enrollment flow: Confirm contact info, schedule kickoff call, and send SMS checklist.",
    "Soft touch campaign: Send friendly check-in email, wait 3 days, then polite follow-up SMS.",
    "Appointment no-show recovery: Immediate SMS reschedule link followed by a courteous call 4 hours later.",
    "Region-aware outreach flow: Check timezone and business hours, apply disclosure rules, then connect.",
    "Dormant lead reactivation: Low-pressure inquiry to verify interest, then offer a 15-minute discovery slot."
];

const AIGenerateModal: React.FC<AIGenerateModalProps> = ({ isOpen, onClose, onGenerate, isLoading }) => {
    const [prompt, setPrompt] = useState('');
    const [displayedSuggestions, setDisplayedSuggestions] = useState<string[]>([]);

    const refreshSuggestions = () => {
        const shuffled = [...allPromptSuggestions].sort(() => 0.5 - Math.random());
        setDisplayedSuggestions(shuffled.slice(0, 4));
    };

    useEffect(() => {
        if (isOpen) {
            refreshSuggestions();
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const handleGenerate = () => {
        if (!prompt.trim()) return;
        onGenerate(prompt);
    };

    const useSuggestion = (suggestion: string) => {
        setPrompt(suggestion);
        // Optional: Auto-submit or let user edit? Let's let user edit.
    }

    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-xl w-full max-w-lg border border-slate-200 dark:border-slate-700 flex flex-col animate-fade-in-down">
                <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-3">
                        <Icon name="brain-circuit" className="h-6 w-6 text-brand-accent" />
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Generate Playbook with AI</h2>
                    </div>
                    <button onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white">
                        <Icon name="x" className="h-6 w-6" />
                    </button>
                </div>

                <div className="p-6 space-y-4">
                    <div>
                        <label htmlFor="ai-prompt" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-2">Describe the workflow you want to create:</label>
                        <textarea
                            id="ai-prompt"
                            rows={4}
                            value={prompt}
                            onChange={(e) => setPrompt(e.target.value)}
                            className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md text-slate-900 dark:text-white focus:ring-2 focus:ring-brand-accent focus:border-transparent"
                            placeholder="e.g., 'A call workflow that handles the cant afford objection and then tries to negotiate.'"
                        />
                    </div>
                    <div>
                        <div className="flex justify-between items-center mb-2">
                            <h4 className="text-sm font-semibold text-slate-600 dark:text-slate-300">Try one of these suggestions:</h4>
                            <button onClick={refreshSuggestions} className="text-xs flex items-center gap-1 text-brand-accent hover:underline">
                                <Icon name="refresh" className="h-3 w-3" /> Refresh
                            </button>
                        </div>
                        <div className="space-y-2">
                            {displayedSuggestions.map((suggestion, i) => (
                                <button key={i} onClick={() => useSuggestion(suggestion)} className="w-full text-left text-sm p-2 bg-slate-100 dark:bg-slate-800/50 rounded-md text-sky-600 dark:text-sky-400 font-medium hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                                    {suggestion}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-4">
                    <button onClick={onClose} className="bg-slate-200 text-slate-800 dark:bg-slate-600 dark:text-white font-semibold py-2 px-4 rounded-lg hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors">
                        Cancel
                    </button>
                    <button onClick={handleGenerate} disabled={!prompt.trim() || isLoading} className="bg-brand-accent text-white font-semibold py-2 px-4 rounded-lg hover:bg-sky-500 transition-colors disabled:opacity-50 flex items-center gap-2">
                        {isLoading && <Icon name="spinner" className="h-4 w-4 animate-spin" />}
                        {isLoading ? 'Generating...' : 'Generate'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AIGenerateModal;
