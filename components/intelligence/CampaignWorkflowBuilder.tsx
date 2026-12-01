import React, { useState, useEffect, useCallback } from 'react';
import { apiService } from '../../services/apiService';
import { useToast } from '../../hooks/useToast';
import { Icon } from '../Icon';
import Tooltip from '../Tooltip';
import ConfirmationModal from '../ConfirmationModal';
import CampaignGeneratorModal from './CampaignGeneratorModal';
import CampaignWorkflowViewer from './CampaignWorkflowViewer';

interface Campaign {
    id: string;
    name: string;
    strategy: string;
    status: 'Draft' | 'Active' | 'Paused' | 'Completed';
    workflowSteps: WorkflowStep[];
    complianceRules: ComplianceRules;
    channelStrategy: ChannelStrategy;
    contactCount?: number;
    debtorCount?: number;
    activeContactCount?: number;
    activeDebtorCount?: number;
    portfolio?: { id: string; name: string; numberOfAccounts: number; };
    createdAt: string;
}

interface WorkflowStep {
    week: number; channel: string; messageType: string;
    intensity: string; action: string; complianceCheck: string; automationStatus: string;
}

interface ComplianceRules {
    fdcpaCompliant: boolean; regulationFCompliant: boolean; tcpaCompliant: boolean;
    stateLaws: string[]; callFrequencyCap: number;
    timeRestrictions: { startTime: string; endTime: string; };
}

interface ChannelStrategy {
    primaryChannel: string; fallbackChannel: string; bestDay: string; bestWindow: string;
}

const statusConfig: Record<string, { color: string; dot: string }> = {
    Active:    { color: 'text-green-600 bg-green-100 dark:text-green-300 dark:bg-green-500/20',   dot: 'bg-green-500' },
    Draft:     { color: 'text-yellow-600 bg-yellow-100 dark:text-yellow-300 dark:bg-yellow-500/20', dot: 'bg-yellow-500' },
    Paused:    { color: 'text-orange-600 bg-orange-100 dark:text-orange-300 dark:bg-orange-500/20', dot: 'bg-orange-500' },
    Completed: { color: 'text-blue-600 bg-blue-100 dark:text-blue-300 dark:bg-blue-500/20',       dot: 'bg-blue-500' },
};

const CampaignWorkflowBuilder: React.FC = () => {
    const [campaigns, setCampaigns] = useState<Campaign[]>([]);
    const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [showGeneratorModal, setShowGeneratorModal] = useState(false);
    const [campaignToDelete, setCampaignToDelete] = useState<Campaign | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [filterStatus, setFilterStatus] = useState<'all' | 'Draft' | 'Active' | 'Paused' | 'Completed'>('all');
    const [groupBy, setGroupBy] = useState<'client' | 'status'>('client');
    const addToast = useToast();

    const loadCampaigns = useCallback(async () => {
        try {
            setIsLoading(true);
            const data = await apiService.get('/campaigns');
            setCampaigns(Array.isArray(data) ? data.filter(Boolean) : []);
        } catch (error: any) {
            addToast(`Failed to load campaigns: ${error.message}`, 'error');
        } finally {
            setIsLoading(false);
        }
    }, [addToast]);

    useEffect(() => { loadCampaigns(); }, [loadCampaigns]);

    const handleGenerateCampaign = async (config: any) => {
        try {
            const response = await apiService.post('/campaigns/generate', config);
            const newCampaign = response?.data || response;
            setCampaigns(prev => [newCampaign, ...prev]);
            setSelectedCampaign(newCampaign);
            addToast('Campaign generated successfully!', 'success');
            setShowGeneratorModal(false);
        } catch (error: any) {
            addToast(`Failed to generate campaign: ${error.message}`, 'error');
        }
    };

    const handleUpdateStatus = async (campaignId: string, status: string, config?: any) => {
        try {
            const response = await apiService.patch(`/campaigns/${campaignId}/status`, { status, ...config });
            const updated = response?.data || response;
            setCampaigns(prev => prev.map(c => c.id === campaignId ? updated : c));
            if (selectedCampaign?.id === campaignId) setSelectedCampaign(updated);
            addToast(`Campaign ${status.toLowerCase()}d successfully!`, 'success');
        } catch (error: any) {
            addToast(`Failed to update campaign: ${error.message}`, 'error');
        }
    };

    const confirmDelete = async () => {
        if (!campaignToDelete) return;
        try {
            await apiService.delete(`/campaigns/${campaignToDelete.id}`);
            setCampaigns(prev => prev.filter(c => c.id !== campaignToDelete.id));
            if (selectedCampaign?.id === campaignToDelete.id) setSelectedCampaign(null);
            addToast('Campaign deleted', 'success');
        } catch (error: any) {
            addToast(`Failed to delete: ${error.message}`, 'error');
        } finally {
            setCampaignToDelete(null);
        }
    };

    const filtered = campaigns.filter(c => {
        if (!c?.name) return false;
        const matchSearch = c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                           (c.portfolio?.name || '').toLowerCase().includes(searchTerm.toLowerCase());
        const matchFilter = filterStatus === 'all' || c.status === filterStatus;
        return matchSearch && matchFilter;
    });

    const grouped = filtered.reduce((acc, c) => {
        const key = groupBy === 'client' ? (c.portfolio?.name || 'No Client') : c.status;
        if (!acc[key]) acc[key] = [];
        acc[key].push(c);
        return acc;
    }, {} as Record<string, Campaign[]>);

    const counts = { all: campaigns.length, Active: 0, Draft: 0, Paused: 0, Completed: 0 };
    campaigns.forEach(c => { if (c?.status && counts[c.status] !== undefined) counts[c.status]++; });

    return (
        <div className="p-6">
            {/* Page Header */}
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Icon name="drip" className="h-6 w-6 text-brand-accent" />
                        Campaign Workflows
                    </h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                        AI-generated multi-channel outreach strategies
                    </p>
                </div>
                <button
                    onClick={() => setShowGeneratorModal(true)}
                    className="flex items-center gap-2 px-4 py-2.5 bg-brand-accent text-white rounded-xl font-semibold text-sm hover:bg-sky-600 transition-colors shadow-lg shadow-brand-accent/20"
                >
                    <Icon name="plus-square" className="h-4 w-4" />
                    Generate Campaign
                </button>
            </div>

            {/* Stats Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
                {(['all', 'Active', 'Draft', 'Paused'] as const).map(s => (
                    <button
                        key={s}
                        onClick={() => setFilterStatus(s)}
                        className={`p-3 rounded-xl border-2 text-left transition-all ${
                            filterStatus === s
                                ? 'border-brand-accent bg-brand-accent/5'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-brand-secondary hover:border-brand-accent/50'
                        }`}
                    >
                        <p className="text-2xl font-bold text-slate-900 dark:text-white">{counts[s]}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 capitalize">{s === 'all' ? 'Total' : s}</p>
                    </button>
                ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left Sidebar */}
                <div className="lg:col-span-1">
                    <div className="bg-white dark:bg-brand-secondary rounded-2xl border border-slate-200 dark:border-slate-700/50 shadow-sm overflow-hidden">
                        {/* Search & Filters */}
                        <div className="p-4 border-b border-slate-200 dark:border-slate-700/50 space-y-3">
                            <div className="relative">
                                <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                <input
                                    type="text"
                                    placeholder="Search campaigns..."
                                    value={searchTerm}
                                    onChange={e => setSearchTerm(e.target.value)}
                                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl py-2 pl-9 pr-3 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
                                />
                            </div>
                            <div className="flex gap-1.5">
                                <button onClick={() => setGroupBy('client')} className={`flex-1 py-1.5 text-xs font-medium rounded-lg transition-colors ${groupBy === 'client' ? 'bg-brand-accent text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'}`}>
                                    By Client
                                </button>
                                <button onClick={() => setGroupBy('status')} className={`flex-1 py-1.5 text-xs font-medium rounded-lg transition-colors ${groupBy === 'status' ? 'bg-brand-accent text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'}`}>
                                    By Status
                                </button>
                            </div>
                        </div>

                        {/* Campaign List */}
                        <div className="overflow-y-auto max-h-[600px]">
                            {isLoading ? (
                                <div className="p-4 space-y-3 animate-pulse">
                                    {[...Array(4)].map((_, i) => <div key={i} className="h-20 bg-slate-100 dark:bg-slate-800 rounded-xl" />)}
                                </div>
                            ) : Object.keys(grouped).length === 0 ? (
                                <div className="p-8 text-center">
                                    <Icon name="drip" className="h-12 w-12 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
                                    <p className="text-sm font-medium text-slate-500 dark:text-slate-400">No campaigns found</p>
                                    <button onClick={() => setShowGeneratorModal(true)} className="mt-3 text-sm text-brand-accent hover:underline">
                                        Generate your first campaign
                                    </button>
                                </div>
                            ) : (
                                <div className="p-3 space-y-4">
                                    {Object.entries(grouped).map(([groupName, groupCampaigns]) => (
                                        <div key={groupName}>
                                            <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest px-2 mb-2">
                                                {groupName} ({groupCampaigns.length})
                                            </p>
                                            <div className="space-y-1.5">
                                                {groupCampaigns.map(campaign => {
                                                    const cfg = statusConfig[campaign.status] || statusConfig.Draft;
                                                    const isSelected = selectedCampaign?.id === campaign.id;
                                                    return (
                                                        <div
                                                            key={campaign.id}
                                                            onClick={() => setSelectedCampaign(campaign)}
                                                            className={`group relative p-3 rounded-xl cursor-pointer transition-all ${
                                                                isSelected
                                                                    ? 'bg-brand-accent/10 ring-2 ring-brand-accent/50'
                                                                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                                                            }`}
                                                        >
                                                            <div className="flex items-start justify-between gap-2">
                                                                <div className="flex-1 min-w-0">
                                                                    <div className="flex items-center gap-1.5 mb-0.5">
                                                                        <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${cfg.dot}`} />
                                                                        <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                                                                            {campaign.name}
                                                                        </p>
                                                                    </div>
                                                                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate pl-3">
                                                                        {campaign.portfolio?.name || 'No Portfolio'}
                                                                    </p>
                                                                </div>
                                                                <button
                                                                    onClick={e => { e.stopPropagation(); setCampaignToDelete(campaign); }}
                                                                    className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-red-500 transition-all rounded-lg hover:bg-red-50 dark:hover:bg-red-500/10 flex-shrink-0"
                                                                >
                                                                    <Icon name="trash" className="h-3.5 w-3.5" />
                                                                </button>
                                                            </div>
                                                            <div className="flex items-center justify-between mt-2 pl-3">
                                                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${cfg.color}`}>
                                                                    {campaign.status}
                                                                </span>
                                                                <span className="text-[10px] text-slate-400">
                                                                    {campaign.workflowSteps?.length || 0}w · {campaign.contactCount || campaign.debtorCount || 0} contacts
                                                                </span>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Right - Viewer */}
                <div className="lg:col-span-2">
                    <div className="bg-white dark:bg-brand-secondary rounded-2xl border border-slate-200 dark:border-slate-700/50 shadow-sm overflow-hidden min-h-[500px]">
                        {selectedCampaign ? (
                            <CampaignWorkflowViewer
                                campaign={selectedCampaign}
                                onUpdateStatus={handleUpdateStatus}
                            />
                        ) : (
                            <div className="flex items-center justify-center h-full min-h-[500px]">
                                <div className="text-center p-8">
                                    <div className="w-20 h-20 bg-brand-accent/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
                                        <Icon name="drip" className="h-10 w-10 text-brand-accent" />
                                    </div>
                                    <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
                                        No Campaign Selected
                                    </h3>
                                    <p className="text-sm text-slate-500 dark:text-slate-400 mb-6 max-w-xs">
                                        Select a campaign from the sidebar to view its AI-powered workflow strategy
                                    </p>
                                    <button
                                        onClick={() => setShowGeneratorModal(true)}
                                        className="px-5 py-2.5 bg-brand-accent text-white rounded-xl font-semibold text-sm hover:bg-sky-600 transition-colors"
                                    >
                                        Generate New Campaign
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {showGeneratorModal && (
                <CampaignGeneratorModal
                    onClose={() => setShowGeneratorModal(false)}
                    onGenerate={handleGenerateCampaign}
                />
            )}

            {campaignToDelete && (
                <ConfirmationModal
                    isOpen={!!campaignToDelete}
                    onClose={() => setCampaignToDelete(null)}
                    onConfirm={confirmDelete}
                    title="Delete Campaign"
                    confirmText="Delete"
                    confirmVariant="danger"
                    icon="trash"
                >
                    <p>Are you sure you want to delete <strong className="text-slate-900 dark:text-white">"{campaignToDelete.name}"</strong>?</p>
                </ConfirmationModal>
            )}
        </div>
    );
};

export default CampaignWorkflowBuilder;
