/**
 * SuperAdminPanel.tsx
 *
 * Platform-owner (superadmin) dashboard.
 * Shows all client tenants, usage stats, VoIP billing, and allows
 * setting agent/seat limits per client.
 *
 * Access: Only users with User.role === 'admin' can use these endpoints.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Icon } from './Icon';
import { useToast } from '../hooks/useToast';
import SuperAdminPortalView from './SuperAdminPortalView.tsx'; // [Hydrogen 4]

interface TenantSummary {
    id: string;
    companyName: string;
    industry: string;
    plan: string;
    status: string;
    agentLimit: number;
    agentCount: number;
    seatLimit: number;
    voipMinutes: number;
    voipCost: number;
    billableAmt: number;
    callCount: number;
    smsCount: number;
    apiKeyPrefix: string | null;
    createdAt: string;
}

interface PlatformStats {
    tenants: { total: number; active: number; trial: number; suspended: number };
    agents: { total: number };
    revenue: {
        totalVoipMinutes: number;
        totalWholesaleCost: string;
        totalClientBillable: string;
        estimatedProfit: string;
    };
}

const API_BASE = '/api/tenant';

const statusColors: Record<string, string> = {
    active: 'bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-300',
    trial: 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300',
    suspended: 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300',
    cancelled: 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400',
};

const planColors: Record<string, string> = {
    starter: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300',
    growth: 'bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300',
    enterprise: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
};

const industryEmoji: Record<string, string> = {
    real_estate: '🏠',
    healthcare: '🏥',
    sales: '💼',
    legal: '⚖️',
    automotive: '🚗',
    hr_recruiting: '👥',
    education: '🎓',
    custom: '⚙️',
};

const SuperAdminPanel: React.FC = () => {
    const [tenants, setTenants] = useState<TenantSummary[]>([]);
    const [stats, setStats] = useState<PlatformStats | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [selectedTenant, setSelectedTenant] = useState<TenantSummary | null>(null);
    const [editLimits, setEditLimits] = useState({ agentLimit: 3, seatLimit: 3, plan: 'starter' });
    const [isSaving, setIsSaving] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [filterStatus, setFilterStatus] = useState('all');
    // [Hydrogen 4] SuperAdmin API key rotation state
    const [generatedApiKey, setGeneratedApiKey] = useState<string>('');
    const [rotatingKey, setRotatingKey] = useState(false);
    const addToast = useToast();

    const getAuthHeader = () => {
        const token = localStorage.getItem('token');
        return token ? { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' } : {};
    };

    const loadData = useCallback(async () => {
        setIsLoading(true);
        try {
            const [tenantsRes, statsRes] = await Promise.all([
                fetch(`${API_BASE}/admin/tenants`, { headers: getAuthHeader() }),
                fetch(`${API_BASE}/admin/stats`, { headers: getAuthHeader() }),
            ]);
            if (!tenantsRes.ok) throw new Error(`${tenantsRes.status}: Access denied or not superadmin`);
            const tenantsData = await tenantsRes.json();
            const statsData = await statsRes.json();
            if (tenantsData.success) setTenants(tenantsData.tenants || []);
            if (statsData.success) setStats(statsData);
        } catch (err: any) {
            addToast(`Failed to load admin data: ${err.message}`, 'error');
        } finally {
            setIsLoading(false);
        }
    }, [addToast]);

    useEffect(() => { loadData(); }, [loadData]);

    const handleSelectTenant = (t: TenantSummary) => {
        setSelectedTenant(t);
        setEditLimits({ agentLimit: t.agentLimit, seatLimit: t.seatLimit, plan: t.plan });
        // [Hydrogen 4] Clear previously generated plaintext key when switching tenant
        setGeneratedApiKey('');
    };

    // [Hydrogen 4] Allow SuperAdmin to generate/rotate the selected client's Dialer API key
    const handleRotateTenantKey = async () => {
        if (!selectedTenant) return;
        setRotatingKey(true);
        try {
            const res = await fetch(`${API_BASE}/admin/tenants/${selectedTenant.id}/api-key/rotate`, {
                method: 'POST',
                headers: getAuthHeader(),
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error || 'Failed to rotate API key');
            setGeneratedApiKey(data.apiKey);
            setTenants(prev => prev.map(t => t.id === selectedTenant.id ? { ...t, apiKeyPrefix: data.apiKeyPrefix } : t));
            setSelectedTenant(prev => prev ? { ...prev, apiKeyPrefix: data.apiKeyPrefix } : null);
            addToast('New Tenant API key generated! Copy it now.', 'success');
        } catch (err: any) {
            addToast(err.message || 'Failed to generate key', 'error');
        } finally {
            setRotatingKey(false);
        }
    };

    const handleSaveLimits = async () => {
        if (!selectedTenant) return;
        setIsSaving(true);
        try {
            const res = await fetch(`${API_BASE}/admin/tenants/${selectedTenant.id}`, {
                method: 'PATCH',
                headers: getAuthHeader(),
                body: JSON.stringify(editLimits),
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error);
            addToast(`Updated limits for ${selectedTenant.companyName}`, 'success');
            setTenants(prev => prev.map(t =>
                t.id === selectedTenant.id ? { ...t, ...editLimits } : t
            ));
            setSelectedTenant(prev => prev ? { ...prev, ...editLimits } : null);
        } catch (err: any) {
            addToast(`Save failed: ${err.message}`, 'error');
        } finally {
            setIsSaving(false);
        }
    };

    const handleToggleStatus = async (tenant: TenantSummary) => {
        const action = tenant.status === 'suspended' ? 'activate' : 'suspend';
        const confirm = window.confirm(`${action === 'suspend' ? 'Suspend' : 'Re-activate'} "${tenant.companyName}"?`);
        if (!confirm) return;
        try {
            const res = await fetch(`${API_BASE}/admin/tenants/${tenant.id}/${action}`, {
                method: 'PATCH',
                headers: getAuthHeader(),
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error);
            addToast(data.msg, 'success');
            const newStatus = action === 'suspend' ? 'suspended' : 'active';
            setTenants(prev => prev.map(t => t.id === tenant.id ? { ...t, status: newStatus } : t));
            if (selectedTenant?.id === tenant.id) setSelectedTenant(prev => prev ? { ...prev, status: newStatus } : null);
        } catch (err: any) {
            addToast(`Action failed: ${err.message}`, 'error');
        }
    };

    const filtered = tenants.filter(t => {
        const matchSearch = t.companyName.toLowerCase().includes(searchTerm.toLowerCase()) ||
            t.industry.toLowerCase().includes(searchTerm.toLowerCase());
        const matchStatus = filterStatus === 'all' || t.status === filterStatus;
        return matchSearch && matchStatus;
    });

    return (
        <div className="p-6 max-w-7xl mx-auto">
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Icon name="shield-check" className="h-6 w-6 text-brand-accent" />
                        SuperAdmin Panel
                    </h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                        Platform owner dashboard — manage all client tenants & AI agent quotas
                    </p>
                </div>
                <button
                    onClick={loadData}
                    className="flex items-center gap-2 px-3 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-sm font-medium transition-colors"
                >
                    <Icon name="refresh" className="h-4 w-4" />
                    Refresh
                </button>
            </div>

            {/* Platform Stats */}
            {stats && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                    {[
                        { label: 'Total Clients', value: stats.tenants.total, sub: `${stats.tenants.active} active`, color: 'text-brand-accent' },
                        { label: 'Trial Accounts', value: stats.tenants.trial, sub: `${stats.tenants.suspended} suspended`, color: 'text-blue-500' },
                        { label: 'Total AI Agents', value: stats.agents.total, sub: 'across all clients', color: 'text-purple-500' },
                        { label: 'Platform Profit', value: stats.revenue.estimatedProfit, sub: `${stats.revenue.totalVoipMinutes} VoIP mins`, color: 'text-green-500' },
                    ].map(s => (
                        <div key={s.label} className="bg-white dark:bg-brand-secondary rounded-xl p-4 border border-slate-200 dark:border-slate-700/50 shadow-sm">
                            <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">{s.label}</p>
                            <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
                            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">{s.sub}</p>
                        </div>
                    ))}
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Tenant List */}
                <div className="lg:col-span-2">
                    <div className="bg-white dark:bg-brand-secondary rounded-2xl border border-slate-200 dark:border-slate-700/50 shadow-sm overflow-hidden">
                        {/* Search + Filter */}
                        <div className="p-4 border-b border-slate-200 dark:border-slate-700/50 flex flex-col sm:flex-row gap-3">
                            <div className="relative flex-1">
                                <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                <input
                                    type="text"
                                    placeholder="Search clients..."
                                    value={searchTerm}
                                    onChange={e => setSearchTerm(e.target.value)}
                                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg py-2 pl-9 pr-3 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-brand-accent"
                                />
                            </div>
                            <select
                                value={filterStatus}
                                onChange={e => setFilterStatus(e.target.value)}
                                className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-brand-accent"
                            >
                                <option value="all">All Status</option>
                                <option value="active">Active</option>
                                <option value="trial">Trial</option>
                                <option value="suspended">Suspended</option>
                            </select>
                        </div>

                        {/* Table */}
                        <div className="overflow-x-auto">
                            {isLoading ? (
                                <div className="p-8 text-center">
                                    <Icon name="spinner" className="h-8 w-8 mx-auto text-brand-accent animate-spin mb-2" />
                                    <p className="text-sm text-slate-500">Loading client data...</p>
                                </div>
                            ) : filtered.length === 0 ? (
                                <div className="p-8 text-center text-slate-500 dark:text-slate-400">
                                    No clients found
                                </div>
                            ) : (
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="border-b border-slate-200 dark:border-slate-700/50">
                                            <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Client</th>
                                            <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Status</th>
                                            <th className="text-center px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Agents</th>
                                            <th className="text-right px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Billable</th>
                                            <th className="text-center px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700/30">
                                        {filtered.map(t => (
                                            <tr
                                                key={t.id}
                                                onClick={() => handleSelectTenant(t)}
                                                className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${selectedTenant?.id === t.id ? 'bg-brand-accent/5 dark:bg-brand-accent/10' : ''}`}
                                            >
                                                <td className="px-4 py-3">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-lg">{industryEmoji[t.industry] || '🏢'}</span>
                                                        <div>
                                                            <p className="font-semibold text-slate-900 dark:text-white">{t.companyName}</p>
                                                            <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">{t.industry.replace('_', ' ')}</p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="flex flex-col gap-1">
                                                        <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${statusColors[t.status] || statusColors.cancelled}`}>
                                                            {t.status}
                                                        </span>
                                                        <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${planColors[t.plan] || planColors.starter}`}>
                                                            {t.plan}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    <span className={`font-bold ${t.agentCount >= t.agentLimit ? 'text-red-500' : 'text-slate-900 dark:text-white'}`}>
                                                        {t.agentCount}
                                                    </span>
                                                    <span className="text-slate-400">/{t.agentLimit}</span>
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <p className="font-semibold text-green-600 dark:text-green-400">${t.billableAmt.toFixed(2)}</p>
                                                    <p className="text-xs text-slate-400">{t.voipMinutes} min</p>
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    <button
                                                        onClick={e => { e.stopPropagation(); handleToggleStatus(t); }}
                                                        className={`text-xs px-2 py-1 rounded font-medium transition-colors ${t.status === 'suspended'
                                                            ? 'bg-green-100 text-green-700 hover:bg-green-200 dark:bg-green-500/20 dark:text-green-300'
                                                            : 'bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-500/20 dark:text-red-300'
                                                            }`}
                                                    >
                                                        {t.status === 'suspended' ? 'Activate' : 'Suspend'}
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </div>
                </div>

                {/* Detail Panel */}
                <div className="lg:col-span-1">
                    <div className="bg-white dark:bg-brand-secondary rounded-2xl border border-slate-200 dark:border-slate-700/50 shadow-sm overflow-hidden sticky top-6">
                        {selectedTenant ? (
                            <>
                                <div className="p-4 border-b border-slate-200 dark:border-slate-700/50 bg-brand-accent/5">
                                    <div className="flex items-center gap-2">
                                        <span className="text-2xl">{industryEmoji[selectedTenant.industry] || '🏢'}</span>
                                        <div>
                                            <h3 className="font-bold text-slate-900 dark:text-white">{selectedTenant.companyName}</h3>
                                            <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">{selectedTenant.industry.replace('_', ' ')}</p>
                                        </div>
                                    </div>
                                </div>

                                <div className="p-4 space-y-4">
                                    {/* Usage Stats */}
                                    <div>
                                        <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Usage This Period</h4>
                                        <div className="grid grid-cols-3 gap-2 text-center">
                                            {[
                                                { label: 'Calls', value: selectedTenant.callCount },
                                                { label: 'SMS', value: selectedTenant.smsCount },
                                                { label: 'VoIP Min', value: selectedTenant.voipMinutes },
                                            ].map(s => (
                                                <div key={s.label} className="bg-slate-50 dark:bg-slate-800 rounded-lg p-2">
                                                    <p className="text-lg font-bold text-slate-900 dark:text-white">{s.value}</p>
                                                    <p className="text-[10px] text-slate-500">{s.label}</p>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Billing */}
                                    <div>
                                        <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Billing</h4>
                                        <div className="space-y-1.5 text-sm">
                                            <div className="flex justify-between">
                                                <span className="text-slate-500">Your Cost</span>
                                                <span className="font-semibold text-slate-900 dark:text-white">${selectedTenant.voipCost.toFixed(2)}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-slate-500">Client Billable</span>
                                                <span className="font-bold text-green-600 dark:text-green-400">${selectedTenant.billableAmt.toFixed(2)}</span>
                                            </div>
                                            <div className="flex justify-between border-t border-slate-100 dark:border-slate-700 pt-1.5">
                                                <span className="text-slate-500">Your Profit</span>
                                                <span className="font-bold text-brand-accent">${(selectedTenant.billableAmt - selectedTenant.voipCost).toFixed(2)}</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Edit Limits */}
                                    <div>
                                        <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Edit Limits & Plan</h4>
                                        <div className="space-y-3">
                                            <div>
                                                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">AI Agent Limit</label>
                                                <input
                                                    type="number"
                                                    min={1}
                                                    max={500}
                                                    value={editLimits.agentLimit}
                                                    onChange={e => setEditLimits(prev => ({ ...prev, agentLimit: +e.target.value }))}
                                                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-brand-accent"
                                                />
                                                <p className="text-[11px] text-slate-400 mt-0.5">Currently using {selectedTenant.agentCount} agents</p>
                                            </div>
                                            <div>
                                                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Seat Limit (Human Users)</label>
                                                <input
                                                    type="number"
                                                    min={1}
                                                    max={100}
                                                    value={editLimits.seatLimit}
                                                    onChange={e => setEditLimits(prev => ({ ...prev, seatLimit: +e.target.value }))}
                                                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-brand-accent"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Plan</label>
                                                <select
                                                    value={editLimits.plan}
                                                    onChange={e => setEditLimits(prev => ({ ...prev, plan: e.target.value }))}
                                                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-brand-accent"
                                                >
                                                    <option value="starter">Starter</option>
                                                    <option value="growth">Growth</option>
                                                    <option value="enterprise">Enterprise</option>
                                                </select>
                                            </div>
                                            <button
                                                onClick={handleSaveLimits}
                                                disabled={isSaving}
                                                className="w-full py-2.5 bg-brand-accent text-white rounded-lg font-semibold text-sm hover:bg-sky-600 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                                            >
                                                {isSaving ? (
                                                    <><Icon name="spinner" className="h-4 w-4 animate-spin" /> Saving...</>
                                                ) : (
                                                    <><Icon name="check" className="h-4 w-4" /> Save Changes</>
                                                )}
                                            </button>
                                        </div>
                                    </div>

                                    {/* API Key Info */}
                                    {/* [Hydrogen 4] Always show API key section with Generate/Rotate button even if prefix is null:
                                    {selectedTenant.apiKeyPrefix && (
                                        <div>
                                            <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">API Key</h4>
                                            <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800 rounded-lg p-2">
                                                <Icon name="lock" className="h-4 w-4 text-slate-400" />
                                                <code className="text-xs text-slate-700 dark:text-slate-300">{selectedTenant.apiKeyPrefix}••••••••</code>
                                            </div>
                                        </div>
                                    )}
                                    */}
                                    <div className="pt-2 border-t border-slate-100 dark:border-slate-700/50 space-y-2">
                                        <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Dialer API Key</h4>
                                        {selectedTenant.apiKeyPrefix && (
                                            <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800 rounded-lg p-2">
                                                <Icon name="lock" className="h-4 w-4 text-slate-400" />
                                                <code className="text-xs text-slate-700 dark:text-slate-300">{selectedTenant.apiKeyPrefix}••••••••</code>
                                            </div>
                                        )}
                                        {generatedApiKey && (
                                            <div className="p-2.5 bg-amber-50 dark:bg-amber-900/20 border border-amber-300 dark:border-amber-700 rounded-lg space-y-1.5">
                                                <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300">Copy now (shown once):</p>
                                                <div className="flex items-center gap-1.5">
                                                    <code className="flex-1 text-[11px] font-mono bg-white dark:bg-slate-900 p-1.5 rounded border border-amber-200 dark:border-amber-800 break-all">{generatedApiKey}</code>
                                                    <button
                                                        type="button"
                                                        onClick={() => { navigator.clipboard.writeText(generatedApiKey); addToast('Copied!', 'success'); }}
                                                        className="px-2 py-1 bg-amber-600 text-white text-xs rounded font-semibold"
                                                    >
                                                        Copy
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                        <button
                                            type="button"
                                            onClick={handleRotateTenantKey}
                                            disabled={rotatingKey}
                                            className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
                                        >
                                            {rotatingKey ? 'Generating...' : '🔄 Generate / Rotate API Key'}
                                        </button>
                                    </div>
                                </div>
                            </>
                        ) : (
                            <div className="p-8 text-center">
                                <Icon name="users" className="h-10 w-10 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
                                <p className="text-sm text-slate-500 dark:text-slate-400">Select a client to view details and edit limits</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

// [Hydrogen 4] Original: export default SuperAdminPanel;
export default SuperAdminPortalView;
