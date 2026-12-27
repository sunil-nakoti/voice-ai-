
import React, { useState, useEffect } from 'react';
import { Icon } from '../Icon';
import { AIAgentConfiguration, NegotiationModel, AIAgentProfile } from '../../types';
import Tooltip from '../Tooltip';
import { useToast } from '../../hooks/useToast';
import { apiService } from '../../services/apiService';
import PersonalityForge from '../intelligence/PersonalityForge';
import PerformanceTuning from '../intelligence/PerformanceTuning';
import HumanizationSettings from '../intelligence/HumanizationSettings';
import LlmEngineSelect from '../settings/LlmEngineSelect';
import UsageGuideBanner from '../UsageGuideBanner';


interface AgentEditorModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (agentData: Partial<AIAgentProfile>) => Promise<any>;
    agentToEdit: AIAgentProfile | null;
    suggestionData: Partial<AIAgentProfile> | null;
    negotiationModels: NegotiationModel[];
    agents: AIAgentProfile[];
}

const AgentEditorModal: React.FC<AgentEditorModalProps> = ({ isOpen, onClose, onSave, agentToEdit, suggestionData, negotiationModels, agents }) => {
    const isNew = !agentToEdit;

    const getDefaultState = (): Partial<AIAgentProfile> => ({
        name: '',
        role: 'AI Voice Representative',
        configuration: {
            basePersona: 'empathetic',
            systemPrompt: 'You are a helpful, friendly, and professional AI voice representative.',
            responseLatency: 400,
            interruptionSensitivity: 8,
            ...(negotiationModels[0]?.id ? { negotiationModelId: negotiationModels[0].id } : {}),
            defaultVoice: 'Zephyr (Warm, Empathetic)',
            naturalPauses: true,
            varyPitch: true,
            accentMatchingEnabled: false,
            tacticUrgency: 0,
            tacticEmpathy: 0,
            tacticSocialProof: 0,
            tacticAuthority: 0,
        },
        escalationConfig: {
            enabled: true,
            humanTransferNumber: '',
            backupNumbers: [],
            adminGuidance: 'Stay calm and respectful. Transfer heated disputes to a supervisor when available; if no human is available, de-escalate respectfully under the law and offer a manager callback.',
            autoTransferOnDispute: true,
            legalRespectfulFallback: true,
            shiftHoursEnabled: false,
            shiftStart: '09:00',
            shiftEnd: '18:00',
            shiftTimezone: 'UTC',
        },
    });

    const [formData, setFormData] = useState<Partial<AIAgentProfile>>(getDefaultState());
    const [isSaving, setIsSaving] = useState(false);
    const [isSuggesting, setIsSuggesting] = useState(false);
    const [appointmentTables, setAppointmentTables] = useState<any[]>([]);
    const [assignedTableId, setAssignedTableId] = useState<string>('');
    const addToast = useToast();

    useEffect(() => {
        if (isOpen) {
            if (isNew) {
                // If there's suggestion data, use it for the new agent form
                if (suggestionData) {
                    setFormData(prev => ({
                        ...prev,
                        ...suggestionData,
                        configuration: {
                            ...(prev.configuration!),
                            ...(suggestionData.configuration!),
                        }
                    }));
                } else {
                    setFormData(getDefaultState());
                }
                setAssignedTableId('');
            } else {
                setFormData({ ...agentToEdit });
            }

            apiService.getAppointmentTables()
                .then((res: any) => {
                    const list = Array.isArray(res?.tables) ? res.tables : [];
                    setAppointmentTables(list);
                    if (agentToEdit?.id) {
                        const matched = list.find((t: any) =>
                            Array.isArray(t.assignedAgentIds) && t.assignedAgentIds.includes(String(agentToEdit.id))
                        );
                        setAssignedTableId(matched ? (matched.id || matched._id) : '');
                    }
                })
                .catch(() => { });
        }
    }, [isOpen, agentToEdit, isNew, negotiationModels, suggestionData]);

    if (!isOpen || !formData.configuration) return null;

    const handleConfigChange = (field: keyof AIAgentConfiguration | 'isPrometheusEnabled', value: any) => {
        setFormData(prev => {
            if (field === 'isPrometheusEnabled') {
                return { ...prev, isPrometheusEnabled: value };
            }
            return {
                ...prev,
                configuration: { ...(prev.configuration!), [field]: value },
            };
        });
    };

    const handleSave = async () => {
        if (!formData.name || !formData.name.trim()) {
            addToast("Agent name is required.", 'error');
            return;
        }
        setIsSaving(true);
        try {
            const savedAgent: any = await onSave(formData);
            const savedId = String(savedAgent?.id || savedAgent?._id || agentToEdit?.id || '');
            if (savedId && assignedTableId) {
                try {
                    if (assignedTableId === '__create_dedicated__') {
                        await apiService.createAppointmentTable({
                            name: `${formData.name!.trim()} Appointments`,
                            description: `Dedicated calendar for ${formData.name!.trim()}`,
                            assignedAgentIds: [savedId],
                        });
                    } else {
                        const target = appointmentTables.find(t => (t.id || t._id) === assignedTableId);
                        if (target) {
                            const nextAgents = Array.from(new Set([...(target.assignedAgentIds || []), savedId]));
                            await apiService.updateAppointmentTable(assignedTableId, { assignedAgentIds: nextAgents });
                        }
                    }
                } catch (tableErr: any) {
                    console.warn('Appointment table link warning:', tableErr?.message);
                }
            }
            // Parent handles closing
        } catch (error) {
            // Error is handled in parent, this catch prevents modal from closing on failure
        } finally {
            setIsSaving(false);
        }
    };

    const handleRefineWithAI = async () => {
        if (!formData.configuration) return;
        setIsSuggesting(true);
        addToast('AI is refining the configuration...', 'info');
        try {
            const result = await apiService.refineAgentConfiguration(formData.configuration);
            setFormData(prev => ({ ...prev, configuration: result.configuration }));
            addToast(`AI Suggestion: ${result.reasoning}`, 'success', 8000);
        } catch (error: any) {
            addToast(error.message || "Failed to get suggestion.", 'error');
        } finally {
            setIsSuggesting(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-slate-100 dark:bg-brand-primary z-50 animate-fade-in-down">
            <div className="flex flex-col h-full">
                <header className="flex-shrink-0 bg-white dark:bg-brand-secondary p-3 border-b border-slate-200 dark:border-slate-700/50 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4 flex-1 min-w-0">
                            <input
                                type="text"
                                value={formData.name || ''}
                                onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                                placeholder="Enter agent name..."
                                className="text-lg font-bold bg-transparent border-b-2 border-transparent focus:border-brand-accent text-slate-900 dark:text-white outline-none"
                            />
                            {/* [Hydrogen 4] Allow selecting agent role cleanly during creation/editing */}
                            <select
                                value={(formData as any).role || 'Collector'}
                                onChange={(e) => setFormData(prev => ({ ...prev, role: e.target.value as any }))}
                                className="text-xs font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-brand-accent"
                                title="Agent Role"
                            >
                                <option value="Collector">AI Voice Agent (Collector)</option>
                                <option value="Sales Representative">Sales Representative</option>
                                <option value="Appointment Setter">Appointment Setter</option>
                                <option value="Support Agent">Support Agent</option>
                                <option value="Supervisor">Supervisor</option>
                                <option value="ComplianceOfficer">Compliance Officer</option>
                            </select>
                        </div>
                        <div className="flex items-center gap-2">
                            <Tooltip content="Ask AI to analyze and improve the current configuration.">
                                <button onClick={handleRefineWithAI} disabled={isSuggesting} className="flex items-center gap-1.5 text-sm font-semibold text-sky-600 dark:text-brand-accent hover:text-sky-500 disabled:opacity-50">
                                    <Icon name={isSuggesting ? 'spinner' : 'brain-circuit'} className={`h-5 w-5 ${isSuggesting ? 'animate-spin' : ''}`} />
                                    {isSuggesting ? 'Refining...' : 'Refine with AI'}
                                </button>
                            </Tooltip>
                            <button onClick={handleSave} disabled={isSaving} className="flex items-center gap-2 font-semibold text-sm bg-brand-accent text-white py-2 px-4 rounded-lg hover:bg-sky-500 disabled:opacity-50">
                                <Icon name={isSaving ? "spinner" : "check"} className={`h-5 w-5 ${isSaving ? 'animate-spin' : ''}`} />
                                {isSaving ? 'Saving...' : 'Save & Close'}
                            </button>
                            <button onClick={onClose} className="p-2 text-slate-500 dark:text-slate-400 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">
                                <Icon name="x" className="h-5 w-5" />
                            </button>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 px-1">
                        <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-1 rounded-full bg-brand-accent/20 text-brand-accent flex items-center gap-1 w-fit">
                            <Icon name="lock" className="h-3 w-3" /> Regulated by Omni-Channel Compliance Rules
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">Agent Simulator strictly manages personality, tone, and empathy pacing.</span>
                    </div>
                </header>
                <main className="p-4 overflow-y-auto flex-1">
                    <div className="max-w-7xl mx-auto space-y-6">
                        <UsageGuideBanner
                            title="Agent Setup Checklist"
                            subtitle="Follow these steps so callers hear the right business name and bookings succeed on every call"
                            steps={[
                                'State your exact business or clinic name, services offered, hours, and booking goal in the Prompt box.',
                                'Assign an Appointment Table below (dedicated to this agent or shared across multiple agents).',
                                'Add a Human Agent Phone number and shift hours if you want angry or complex calls transferred live.',
                                'For instant natural voice with sub-second response times on live phone calls, choose Balanced Stack.',
                            ]}
                            example="You are Sarah, appointment coordinator for Apex Dental Care (Mon–Sat 9 AM–6 PM). Ask for the caller's full name, preferred day and time, and email if available, confirm clearly, and book their visit."
                        />
                        {/* [Hydrogen 4] Selectable AI Voice Stack & Cost Optimization Tier per Agent */}
                        <div className="bg-white dark:bg-brand-secondary p-4 rounded-xl border border-slate-200 dark:border-slate-700/60 shadow-sm">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                                <div>
                                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                        <span>💸</span> AI Voice Stack &amp; Cost Optimization Tier
                                    </h3>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Choose how this agent runs live voice calls — inherit client tenant settings or pick a cost stack for this client agent.
                                    </p>
                                </div>
                                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
                                    Active: {(formData.configuration.voiceTier || 'inherit').replace('_', ' ').toUpperCase()}
                                </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                                {[
                                    {
                                        id: 'inherit',
                                        title: 'Workspace Default',
                                        cost: 'Follows Client Plan',
                                        desc: 'Uses the Voice Stack assigned to this client tenant in Settings / SuperAdmin.',
                                    },
                                    {
                                        id: 'balanced',
                                        title: 'Balanced Stack ★',
                                        cost: '~$0.06–0.09/min',
                                        // [Hydrogen 4] Original: 'Vapi + Gemini 2.5 Flash ...'
                                        desc: 'Vapi + Gemini 3.5 Flash-Lite (or GPT-4o-mini / Groq) + Azure/Deepgram (~75% savings).',
                                    },
                                    {
                                        id: 'minimum_cost',
                                        title: 'Minimum-Cost ($0 Vapi)',
                                        cost: '~$0.008–0.015/min',
                                        // [Hydrogen 4] Original: 'Gemini 2.5 Flash + Twilio <Gather> ...'
                                        desc: 'Gemini 3.5 Flash-Lite + Twilio <Gather> + Polly Neural. $0 Vapi & $0 ElevenLabs fee.',
                                    },
                                    {
                                        id: 'premium',
                                        title: 'Premium Studio',
                                        cost: '~$0.18–0.30/min',
                                        desc: 'Vapi + OpenAI GPT-4o / GPT-4 + ElevenLabs Neural Voice for VIP calls.',
                                    },
                                ].map((tierOpt) => {
                                    const active = (formData.configuration?.voiceTier || 'inherit') === tierOpt.id;
                                    return (
                                        <button
                                            key={tierOpt.id}
                                            type="button"
                                            onClick={() => {
                                                const defaults: Record<string, Partial<AIAgentConfiguration>> = {
                                                    // [Hydrogen 4] Updated default Google model from gemini-2.5-flash to gemini-3.5-flash-lite
                                                    inherit: { voiceTier: 'inherit', llmProvider: 'inherit', llmModel: '', ttsProvider: 'inherit', ttsVoiceId: '' },
                                                    balanced: { voiceTier: 'balanced', llmProvider: 'google', llmModel: 'gemini-3.5-flash-lite', ttsProvider: 'azure', ttsVoiceId: 'en-US-JennyNeural' },
                                                    minimum_cost: { voiceTier: 'minimum_cost', llmProvider: 'google', llmModel: 'gemini-3.5-flash-lite', ttsProvider: 'twilio_polly', ttsVoiceId: 'Polly.Joanna-Neural' },
                                                    premium: { voiceTier: 'premium', llmProvider: 'openai', llmModel: 'gpt-4o', ttsProvider: '11labs', ttsVoiceId: '21m00Tcm4TlvDq8ikWAM' },
                                                };
                                                setFormData(prev => ({
                                                    ...prev,
                                                    configuration: {
                                                        ...(prev.configuration!),
                                                        ...(defaults[tierOpt.id] || {}),
                                                    },
                                                }));
                                            }}
                                            className={`text-left p-3 rounded-xl border-2 transition-all ${active
                                                ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-900/25 shadow-sm'
                                                : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                                                }`}
                                        >
                                            <div className="flex items-center justify-between mb-1">
                                                <span className="text-xs font-bold text-slate-900 dark:text-white">{tierOpt.title}</span>
                                                <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">{tierOpt.cost}</span>
                                            </div>
                                            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">{tierOpt.desc}</p>
                                        </button>
                                    );
                                })}
                            </div>

                            {(formData.configuration?.voiceTier && formData.configuration.voiceTier !== 'inherit') && (
                                <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700/60 grid grid-cols-1 md:grid-cols-3 gap-3">
                                    <div>
                                        <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">LLM Engine</label>
                                        {/* [Hydrogen 4] Replaced fixed 2-Gemini select with shared LlmEngineSelect (all Gemini models + custom) */}
                                        <LlmEngineSelect
                                            llmProvider={formData.configuration.llmProvider || 'google'}
                                            llmModel={formData.configuration.llmModel || 'gemini-3.5-flash-lite'}
                                            onChange={(prov, mod) => {
                                                setFormData(prev => ({
                                                    ...prev,
                                                    configuration: { ...(prev.configuration!), llmProvider: prov as any, llmModel: mod },
                                                }));
                                            }}
                                            className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-2.5 py-2 text-slate-800 dark:text-white"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Voice / TTS Provider</label>
                                        <select
                                            value={formData.configuration.ttsProvider || 'azure'}
                                            onChange={(e) => {
                                                const prov = e.target.value as any;
                                                const defaultVoices: Record<string, string> = {
                                                    twilio_polly: 'Polly.Joanna-Neural',
                                                    azure: 'en-US-JennyNeural',
                                                    deepgram: 'aura-asteria-en',
                                                    playht: 'jennifer',
                                                    '11labs': '21m00Tcm4TlvDq8ikWAM',
                                                };
                                                setFormData(prev => ({
                                                    ...prev,
                                                    configuration: {
                                                        ...(prev.configuration!),
                                                        ttsProvider: prov,
                                                        ttsVoiceId: defaultVoices[prov] || 'en-US-JennyNeural',
                                                    },
                                                }));
                                            }}
                                            className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-2.5 py-2 text-slate-800 dark:text-white"
                                        >
                                            <option value="azure">Azure Neural (Vapi Cost-Optimized)</option>
                                            <option value="deepgram">Deepgram Aura (Fast &amp; Low Cost)</option>
                                            <option value="playht">PlayHT (Natural Low Cost)</option>
                                            <option value="twilio_polly">Twilio Polly Neural ($0 Vapi / $0 ElevenLabs)</option>
                                            <option value="11labs">ElevenLabs Studio (Premium)</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Voice ID Override</label>
                                        <input
                                            type="text"
                                            value={formData.configuration.ttsVoiceId || ''}
                                            onChange={(e) => handleConfigChange('ttsVoiceId', e.target.value)}
                                            placeholder="e.g. en-US-JennyNeural"
                                            className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-2.5 py-2 text-slate-800 dark:text-white"
                                        />
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                            <PersonalityForge agentName={formData.name || ''} config={formData.configuration} onConfigChange={handleConfigChange} />
                            <PerformanceTuning config={formData.configuration} onConfigChange={handleConfigChange} negotiationModels={negotiationModels} isPrometheusEnabled={formData.isPrometheusEnabled} />
                            <HumanizationSettings config={formData.configuration} onConfigChange={handleConfigChange} />
                        </div>

                        {/* Admin-Guided Escalation, Human Transfer & Legal Guardrails */}
                        <div className="bg-white dark:bg-brand-secondary p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">Escalation, Human Transfer &amp; Legal Guardrails</h3>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Pass heated arguments or requests to your human agent; if no human is available, the AI de-escalates respectfully within the law.
                                    </p>
                                </div>
                                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={formData.escalationConfig?.enabled !== false}
                                        onChange={(e) => setFormData(p => ({ ...p, escalationConfig: { ...(p.escalationConfig || {}), enabled: e.target.checked } }))}
                                    />
                                    Enable Live Human Transfer
                                </label>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Human Agent Phone (E.164)</label>
                                    <input
                                        type="text"
                                        value={formData.escalationConfig?.humanTransferNumber || ''}
                                        onChange={(e) => setFormData(p => ({ ...p, escalationConfig: { ...(p.escalationConfig || {}), humanTransferNumber: e.target.value } }))}
                                        placeholder="+15551234567"
                                        className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-2.5 py-2 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Human Shift Hours (Optional)</label>
                                    <div className="flex items-center gap-1.5">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(formData.escalationConfig?.shiftHoursEnabled)}
                                            onChange={(e) => setFormData(p => ({ ...p, escalationConfig: { ...(p.escalationConfig || {}), shiftHoursEnabled: e.target.checked } }))}
                                        />
                                        <input
                                            type="time"
                                            value={formData.escalationConfig?.shiftStart || '09:00'}
                                            onChange={(e) => setFormData(p => ({ ...p, escalationConfig: { ...(p.escalationConfig || {}), shiftStart: e.target.value } }))}
                                            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded px-2 py-1.5 dark:text-white"
                                        />
                                        <span className="text-xs text-slate-400">–</span>
                                        <input
                                            type="time"
                                            value={formData.escalationConfig?.shiftEnd || '18:00'}
                                            onChange={(e) => setFormData(p => ({ ...p, escalationConfig: { ...(p.escalationConfig || {}), shiftEnd: e.target.value } }))}
                                            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded px-2 py-1.5 dark:text-white"
                                        />
                                    </div>
                                </div>
                                <div className="flex items-end">
                                    <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer pb-2">
                                        <input
                                            type="checkbox"
                                            checked={formData.escalationConfig?.legalRespectfulFallback !== false}
                                            onChange={(e) => setFormData(p => ({ ...p, escalationConfig: { ...(p.escalationConfig || {}), legalRespectfulFallback: e.target.checked } }))}
                                        />
                                        Respectful Legal Fallback if No Human
                                    </label>
                                </div>
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Assigned Appointment Table / Calendar</label>
                                <select
                                    value={assignedTableId}
                                    onChange={(e) => setAssignedTableId(e.target.value)}
                                    className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-2.5 py-2 dark:text-white"
                                >
                                    <option value="">Auto (create dedicated table for {formData.name || 'this agent'} on first booking)</option>
                                    <option value="__create_dedicated__">+ Create Dedicated Table Now ({formData.name || 'Agent'} Appointments)</option>
                                    {appointmentTables.map((t: any) => (
                                        <option key={t.id || t._id} value={t.id || t._id}>
                                            {t.name} ({(t.assignedAgentIds || []).length} agent{(t.assignedAgentIds || []).length === 1 ? '' : 's'})
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Admin Guidance for Disputes &amp; Lawful Handling</label>
                                <textarea
                                    rows={2}
                                    value={formData.escalationConfig?.adminGuidance || ''}
                                    onChange={(e) => setFormData(p => ({ ...p, escalationConfig: { ...(p.escalationConfig || {}), adminGuidance: e.target.value } }))}
                                    placeholder="e.g. Never argue or promise refunds beyond policy. Escalate billing disputes to manager; if unavailable, offer next-day manager callback."
                                    className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-2.5 py-2 dark:text-white"
                                />
                            </div>
                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
};

export default AgentEditorModal;
