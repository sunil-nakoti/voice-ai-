import React, { useState, useEffect } from 'react';
import { Icon } from '../Icon';
import { apiService } from '../../services/apiService';

interface Props {
    campaignName: string;
    onClose: () => void;
    onConfirm: (config: {
        playbookId: string;
        agentId: string;
        brandingProfileId: string;
        phoneNumberIds: string[];
    }) => void;
}

const ActivateCampaignModal: React.FC<Props> = ({ campaignName, onClose, onConfirm }) => {
    const [playbooks, setPlaybooks] = useState<any[]>([]);
    const [agents, setAgents] = useState<any[]>([]);
    const [brandingProfiles, setBrandingProfiles] = useState<any[]>([]);
    const [phoneNumbers, setPhoneNumbers] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    const [playbookId, setPlaybookId] = useState('');
    const [agentId, setAgentId] = useState('');
    const [brandingProfileId, setBrandingProfileId] = useState('');
    const [selectedPhoneIds, setSelectedPhoneIds] = useState<Set<string>>(new Set());

    useEffect(() => {
        const load = async () => {
            try {
                const data = await apiService.getLaunchConfig();
                setPlaybooks(data.playbooks || []);
                setAgents(data.aiAgents || []);
                setBrandingProfiles(data.brandingProfiles || []);
                setPhoneNumbers(data.phoneNumbers || []);
                if (data.playbooks?.[0]) setPlaybookId(data.playbooks[0].id);
                if (data.aiAgents?.[0]) setAgentId(data.aiAgents[0].id);
                if (data.brandingProfiles?.[0]) setBrandingProfileId(data.brandingProfiles[0].id);
            } catch (e) {
                console.error('Failed to load launch config', e);
            } finally {
                setIsLoading(false);
            }
        };
        load();
    }, []);

    const togglePhone = (id: string) => {
        setSelectedPhoneIds(prev => {
            const s = new Set(prev);
            s.has(id) ? s.delete(id) : s.add(id);
            return s;
        });
    };

    const isValid = playbookId && agentId && brandingProfileId && selectedPhoneIds.size > 0;

    const selectClass = "w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-brand-accent focus:border-brand-accent";

    return (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-xl shadow-2xl w-full max-w-lg">
                <div className="p-5 border-b border-slate-200 dark:border-slate-700/50 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-green-500/10 rounded-lg">
                            <Icon name="rocket" className="h-5 w-5 text-green-500" />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Activate Campaign</h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs">{campaignName}</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg">
                        <Icon name="x" className="h-5 w-5 text-slate-500" />
                    </button>
                </div>

                {isLoading ? (
                    <div className="p-8 flex items-center justify-center gap-3 text-slate-500">
                        <Icon name="spinner" className="h-5 w-5 animate-spin" />
                        Loading configuration...
                    </div>
                ) : (
                    <div className="p-5 space-y-4">
                        <div className="p-3 bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/30 rounded-lg text-xs text-blue-800 dark:text-blue-200">
                            <strong>Note:</strong> These settings will be assigned to the portfolio and the campaign runner will begin processing debtors immediately.
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                                AI Playbook <span className="text-red-500">*</span>
                            </label>
                            {playbooks.length === 0 ? (
                                <p className="text-xs text-red-500 p-2 bg-red-50 dark:bg-red-500/10 rounded-lg">No playbooks found. Create one in Intelligence → Playbooks first.</p>
                            ) : (
                                <select value={playbookId} onChange={e => setPlaybookId(e.target.value)} className={selectClass}>
                                    <option value="">Select playbook...</option>
                                    {playbooks.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                </select>
                            )}
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                                AI Agent <span className="text-red-500">*</span>
                            </label>
                            {agents.length === 0 ? (
                                <p className="text-xs text-red-500 p-2 bg-red-50 dark:bg-red-500/10 rounded-lg">No agents found. Create one in Agent Command first.</p>
                            ) : (
                                <select value={agentId} onChange={e => setAgentId(e.target.value)} className={selectClass}>
                                    <option value="">Select agent...</option>
                                    {agents.map(a => <option key={a.id} value={a.id}>{a.name} ({a.configuration?.basePersona})</option>)}
                                </select>
                            )}
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                                Branding Profile <span className="text-red-500">*</span>
                            </label>
                            {brandingProfiles.length === 0 ? (
                                <p className="text-xs text-red-500 p-2 bg-red-50 dark:bg-red-500/10 rounded-lg">No branding profiles found. Create one in Compliance → Branding first.</p>
                            ) : (
                                <select value={brandingProfileId} onChange={e => setBrandingProfileId(e.target.value)} className={selectClass}>
                                    <option value="">Select branding...</option>
                                    {brandingProfiles.map(b => <option key={b.id} value={b.id}>{b.companyName}</option>)}
                                </select>
                            )}
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                                Phone Numbers <span className="text-red-500">*</span>
                            </label>
                            {phoneNumbers.length === 0 ? (
                                <p className="text-xs text-red-500 p-2 bg-red-50 dark:bg-red-500/10 rounded-lg">No active phone numbers found. Add numbers in Compliance → Phone Numbers first.</p>
                            ) : (
                                <div className="border border-slate-300 dark:border-slate-600 rounded-lg max-h-36 overflow-y-auto">
                                    {phoneNumbers.map(p => (
                                        <label key={p.id} className="flex items-center gap-3 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-700/50 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={selectedPhoneIds.has(p.id)}
                                                onChange={() => togglePhone(p.id)}
                                                className="rounded border-slate-300 text-brand-accent focus:ring-brand-accent"
                                            />
                                            <span className="text-sm text-slate-800 dark:text-white font-mono">{p.number}</span>
                                            {p.poolId && <span className="text-xs text-slate-400 ml-auto">Pooled</span>}
                                        </label>
                                    ))}
                                </div>
                            )}
                            {selectedPhoneIds.size > 0 && (
                                <p className="text-xs text-green-600 dark:text-green-400 mt-1">{selectedPhoneIds.size} number(s) selected</p>
                            )}
                        </div>
                    </div>
                )}

                <div className="p-5 border-t border-slate-200 dark:border-slate-700/50 flex justify-end gap-3">
                    <button onClick={onClose} className="px-4 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors">
                        Cancel
                    </button>
                    <button
                        onClick={() => onConfirm({ playbookId, agentId, brandingProfileId, phoneNumberIds: Array.from(selectedPhoneIds) })}
                        disabled={!isValid || isLoading}
                        className="px-5 py-2 bg-green-600 text-white text-sm font-semibold rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
                    >
                        <Icon name="rocket" className="h-4 w-4" />
                        Activate & Launch
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ActivateCampaignModal;
