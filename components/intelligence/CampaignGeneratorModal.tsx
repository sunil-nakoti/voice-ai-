import React, { useState, useEffect } from 'react';
import { apiService } from '../../services/apiService';
import { Icon } from '../Icon';

interface AgentOption {
    id: string;
    name: string;
    role?: string;
    industry?: string;
}

interface GenerateParams {
    name: string;
    clientName: string;
    industry: string;
    goal: string;
    personaId?: string;
    primaryChannel: string;
    channels: string[];
}

interface Props {
    onClose: () => void;
    onGenerate: (data: GenerateParams) => Promise<void> | void;
}

const INDUSTRIES = [
    { id: 'healthcare', label: 'Dental & Healthcare', desc: 'Appointment bookings, patient intake, clinic hours, FAQs' },
    { id: 'real_estate', label: 'Real Estate', desc: 'Buyer/seller qualification, showings, budget & timeline checks' },
    { id: 'sales', label: 'Sales & Inbound Leads', desc: 'Lead qualification, discovery calls, demo booking' },
    { id: 'automotive', label: 'Automotive & Dealership', desc: 'Test drive scheduling, service reminders, trade-in inquiries' },
    { id: 'legal', label: 'Legal & Professional', desc: 'Client intake, consultation booking, basic case triage' },
    { id: 'custom', label: 'Custom Business', desc: 'General inbound reception and outbound follow-up' },
];

const GOALS = [
    { id: 'appointment_booking', label: 'Appointment Booking', desc: 'Fill calendar slots and confirm appointments' },
    { id: 'lead_qualification', label: 'Lead Qualification', desc: 'Filter high-intent buyers with custom questions' },
    { id: 'follow_up', label: 'Follow-Up & Nurturing', desc: 'Check in on past inquiries and quotes' },
    { id: 'customer_care', label: 'Customer Care & Inquiries', desc: 'Answer questions, provide hours/pricing, log requests' },
    { id: 'reactivation', label: 'Re-engagement & Promotions', desc: 'Win back inactive customers with timely offers' },
];

const CampaignGeneratorModal: React.FC<Props> = ({ onClose, onGenerate }) => {
    const [name, setName] = useState('');
    const [clientName, setClientName] = useState('');
    const [industry, setIndustry] = useState('healthcare');
    const [goal, setGoal] = useState('appointment_booking');
    const [selectedAgent, setSelectedAgent] = useState('');
    const [agents, setAgents] = useState<AgentOption[]>([]);
    const [selectedChannels, setSelectedChannels] = useState<string[]>(['Call', 'SMS']);
    const [isLoading, setIsLoading] = useState(false);
    const [isLoadingAgents, setIsLoadingAgents] = useState(true);

    useEffect(() => {
        const loadAgents = async () => {
            try {
                const data = await apiService.getAgents();
                if (Array.isArray(data)) {
                    setAgents(data.map((a: any) => ({
                        id: a.id || a._id,
                        name: a.name,
                        role: a.role || a.configuration?.role,
                        industry: a.industry || a.configuration?.industry
                    })));
                }
            } catch (error) {
                console.warn('Could not fetch agents:', error);
            } finally {
                setIsLoadingAgents(false);
            }
        };
        loadAgents();
    }, []);

    const toggleChannel = (channel: string) => {
        if (selectedChannels.includes(channel)) {
            if (selectedChannels.length > 1) {
                setSelectedChannels(selectedChannels.filter(c => c !== channel));
            }
        } else {
            setSelectedChannels([...selectedChannels, channel]);
        }
    };

    const handleGenerate = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        try {
            await onGenerate({
                name: name.trim() || `${clientName || 'Client'} - ${industry.toUpperCase()} Campaign`,
                clientName: clientName.trim() || 'Client Business',
                industry,
                goal,
                personaId: selectedAgent || undefined,
                primaryChannel: selectedChannels.includes('Call') ? 'Call' : selectedChannels[0],
                channels: selectedChannels
            });
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 overflow-y-auto">
            <div className="bg-white dark:bg-brand-secondary rounded-2xl shadow-2xl max-w-2xl w-full my-8 border border-slate-200 dark:border-slate-700/60 overflow-hidden">
                {/* Header */}
                <div className="p-6 border-b border-slate-200 dark:border-slate-700/50 bg-slate-50/50 dark:bg-brand-secondary">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 bg-brand-accent/10 rounded-xl text-brand-accent">
                                <Icon name="rocket" className="h-6 w-6 text-brand-accent" />
                            </div>
                            <div>
                                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                                    Generate Campaign Workflow
                                </h2>
                                <p className="text-sm text-slate-600 dark:text-slate-400">
                                    AI Strategist creates a customized multi-channel outreach workflow for your client.
                                </p>
                            </div>
                        </div>
                        <button
                            onClick={onClose}
                            className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors text-slate-500"
                        >
                            <Icon name="x" className="h-5 w-5" />
                        </button>
                    </div>
                </div>

                {/* Form */}
                <form onSubmit={handleGenerate} className="p-6 space-y-6 max-h-[calc(85vh-160px)] overflow-y-auto">
                    {/* Strategy Engine Highlight */}
                    <div className="p-4 bg-gradient-to-r from-brand-accent/10 to-indigo-500/10 border border-brand-accent/20 rounded-xl">
                        <div className="flex items-start gap-3">
                            <Icon name="brain" className="h-5 w-5 text-brand-accent mt-0.5 flex-shrink-0" />
                            <div className="text-sm">
                                <h4 className="font-semibold text-slate-900 dark:text-white mb-0.5">
                                    Client-Centric AI Campaign Engine
                                </h4>
                                <p className="text-slate-600 dark:text-slate-300">
                                    Generates automated AI voice calls, smart SMS, and email touchpoints designed for your client's specific business and customers.
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Campaign Identity */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                                Campaign Name
                            </label>
                            <input
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="e.g. Dr. Smile - New Patient Welcome"
                                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                                Client / Business Name <span className="text-red-500">*</span>
                            </label>
                            <input
                                type="text"
                                required
                                value={clientName}
                                onChange={(e) => setClientName(e.target.value)}
                                placeholder="e.g. Dr. Smile Dental Clinic"
                                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
                            />
                        </div>
                    </div>

                    {/* Industry & Goal Selection */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                                Client Industry
                            </label>
                            <select
                                value={industry}
                                onChange={(e) => setIndustry(e.target.value)}
                                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-brand-accent"
                            >
                                {INDUSTRIES.map(ind => (
                                    <option key={ind.id} value={ind.id}>{ind.label}</option>
                                ))}
                            </select>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                {INDUSTRIES.find(i => i.id === industry)?.desc}
                            </p>
                        </div>

                        <div>
                            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                                Campaign Goal
                            </label>
                            <select
                                value={goal}
                                onChange={(e) => setGoal(e.target.value)}
                                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-brand-accent"
                            >
                                {GOALS.map(g => (
                                    <option key={g.id} value={g.id}>{g.label}</option>
                                ))}
                            </select>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                {GOALS.find(g => g.id === goal)?.desc}
                            </p>
                        </div>
                    </div>

                    {/* Assign AI Agent */}
                    <div>
                        <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                            Assigned AI Agent Persona (Optional)
                        </label>
                        {isLoadingAgents ? (
                            <div className="h-10 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse"></div>
                        ) : (
                            <select
                                value={selectedAgent}
                                onChange={(e) => setSelectedAgent(e.target.value)}
                                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-brand-accent"
                            >
                                <option value="">Auto-generate dedicated agent for this campaign</option>
                                {agents.map(agent => (
                                    <option key={agent.id} value={agent.id}>
                                        {agent.name} {agent.role ? `(${agent.role})` : ''}
                                    </option>
                                ))}
                            </select>
                        )}
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            Choose an existing trained agent or let the campaign generator create an optimal persona.
                        </p>
                    </div>

                    {/* Channels */}
                    <div>
                        <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-2">
                            Active Channels
                        </label>
                        <div className="grid grid-cols-3 gap-3">
                            {[
                                { id: 'Call', label: 'AI Voice Calls', icon: 'zap', desc: 'Direct 2-way conversation' },
                                { id: 'SMS', label: 'Smart SMS', icon: 'drip', desc: 'Short text touchpoints' },
                                { id: 'Email', label: 'Email Outreach', icon: 'upload', desc: 'Information & booking links' },
                            ].map(ch => {
                                const isChecked = selectedChannels.includes(ch.id);
                                return (
                                    <div
                                        key={ch.id}
                                        onClick={() => toggleChannel(ch.id)}
                                        className={`cursor-pointer p-3 rounded-xl border text-left transition-all ${
                                            isChecked
                                                ? 'border-brand-accent bg-brand-accent/10 dark:bg-brand-accent/20'
                                                : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between mb-1">
                                            <span className="font-semibold text-xs text-slate-900 dark:text-white">{ch.label}</span>
                                            <div className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                                                isChecked ? 'bg-brand-accent border-brand-accent text-white' : 'border-slate-300 dark:border-slate-600'
                                            }`}>
                                                {isChecked && <span className="text-[10px]">✓</span>}
                                            </div>
                                        </div>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{ch.desc}</p>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Compliance & Deliverability Rules */}
                    <div className="p-4 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 rounded-xl">
                        <div className="flex items-center gap-2 font-semibold text-xs text-emerald-800 dark:text-emerald-300 mb-2">
                            <Icon name="verified" className="h-4 w-4" />
                            Standard Compliance & Outreach Standards
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[12px] text-emerald-700 dark:text-emerald-300">
                            <div>✓ TCPA Contact Window: 8:00 AM - 9:00 PM local time</div>
                            <div>✓ Immediate opt-out & DNC list verification</div>
                            <div>✓ Daily frequency capping (Max 3 touches/day)</div>
                            <div>✓ Secure, CRM-synced call logs and outcomes</div>
                        </div>
                    </div>

                    {/* Footer Actions */}
                    <div className="pt-2 flex justify-end gap-3 border-t border-slate-200 dark:border-slate-700/50">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={isLoading || !clientName.trim()}
                            className="px-6 py-2.5 bg-brand-accent hover:bg-brand-accent/90 text-white text-sm font-semibold rounded-lg shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
                        >
                            {isLoading ? (
                                <>
                                    <Icon name="spinner" className="h-4 w-4 animate-spin" />
                                    <span>Generating Strategy...</span>
                                </>
                            ) : (
                                <>
                                    <Icon name="rocket" className="h-4 w-4" />
                                    <span>Generate Workflow</span>
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default CampaignGeneratorModal;
