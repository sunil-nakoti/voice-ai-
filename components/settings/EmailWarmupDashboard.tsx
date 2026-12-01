import React, { useState, useEffect } from 'react';
import { apiService } from '../../services/apiService';

const EmailWarmupDashboard = () => {
    const [domains, setDomains] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [showAddModal, setShowAddModal] = useState(false);
    const [newDomain, setNewDomain] = useState({ domain: '', sendingIp: '' });

    useEffect(() => {
        fetchDomains();
    }, []);

    const fetchDomains = async () => {
        setLoading(true);
        try {
            const data = await apiService.get('/email-health');
            setDomains(Array.isArray(data) ? data : []);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleAddDomain = async (e) => {
        e.preventDefault();
        try {
            const data = await apiService.post('/email-health', newDomain);
            setDomains([...domains, data]);
            setShowAddModal(false);
            setNewDomain({ domain: '', sendingIp: '' });
        } catch (err) {
            alert('Failed to add domain');
        }
    };

    const getPhaseColor = (phase) => {
        switch(phase) {
            case 'COLD': return 'bg-blue-100 text-blue-800';
            case 'WARMING': return 'bg-yellow-100 text-yellow-800';
            case 'WARM': return 'bg-green-100 text-green-800';
            case 'HOT': return 'bg-red-100 text-red-800';
            case 'BLOCKED': return 'bg-gray-100 text-gray-800';
            default: return 'bg-gray-100 text-gray-800';
        }
    };

    if (loading) return <div className="p-6 text-center text-slate-500">Loading email health data...</div>;

    return (
        <div className="p-6 max-w-7xl mx-auto space-y-6">
            <div className="flex justify-between items-center bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <div>
                    <h1 className="text-2xl font-bold text-slate-800">Email Warmup & Deliverability</h1>
                    <p className="text-sm text-slate-500 mt-1">Manage IP/Domain warmup to avoid the spam folder.</p>
                </div>
                <button
                    onClick={() => setShowAddModal(true)}
                    className="bg-brand-accent text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-opacity-90 transition-colors"
                >
                    + Add Domain
                </button>
            </div>

            {error && (
                <div className="p-4 bg-red-50 text-red-600 rounded-lg border border-red-100">
                    {error}
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {domains.length === 0 ? (
                    <div className="col-span-full p-12 text-center bg-white rounded-xl border border-slate-200 shadow-sm">
                        <div className="mx-auto w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-4">
                            <svg className="w-8 h-8 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                            </svg>
                        </div>
                        <h3 className="text-lg font-medium text-slate-900">No Domains Configured</h3>
                        <p className="text-slate-500 mt-1">Start by adding your sending domain to track warmup progress.</p>
                    </div>
                ) : (
                    domains.map((domain) => (
                        <div key={domain._id} className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                            <div className="p-6 border-b border-slate-100 flex justify-between items-start">
                                <div>
                                    <h3 className="font-semibold text-slate-900 text-lg">{domain.domain}</h3>
                                    <p className="text-sm text-slate-500 font-mono mt-1">IP: {domain.sendingIp}</p>
                                </div>
                                <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${getPhaseColor(domain.warmupPhase)}`}>
                                    {domain.warmupPhase}
                                </span>
                            </div>
                            
                            <div className="p-6 grid grid-cols-2 gap-4 bg-slate-50">
                                <div>
                                    <p className="text-xs text-slate-500 uppercase tracking-wider">Warmup Day</p>
                                    <p className="text-2xl font-bold text-slate-900 mt-1">{domain.warmupDayNumber}</p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-500 uppercase tracking-wider">Daily Limit</p>
                                    <p className="text-2xl font-bold text-slate-900 mt-1">{domain.dailyVolumeAllowed}</p>
                                </div>
                            </div>
                            
                            <div className="p-6 border-t border-slate-100">
                                <h4 className="text-sm font-medium text-slate-900 mb-4">Authentication Status</h4>
                                <div className="space-y-3">
                                    <div className="flex justify-between items-center text-sm">
                                        <span className="text-slate-600">SPF</span>
                                        <span className={`font-mono text-xs px-2 py-1 rounded ${domain.spfStatus === 'PASS' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                                            {domain.spfStatus}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center text-sm">
                                        <span className="text-slate-600">DKIM</span>
                                        <span className={`font-mono text-xs px-2 py-1 rounded ${domain.dkimStatus === 'PASS' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                                            {domain.dkimStatus}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center text-sm">
                                        <span className="text-slate-600">DMARC</span>
                                        <span className={`font-mono text-xs px-2 py-1 rounded ${domain.dmarcPolicy !== 'NEUTRAL' ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-700'}`}>
                                            {domain.dmarcPolicy}
                                        </span>
                                    </div>
                                </div>
                                
                                <div className="mt-6 pt-6 border-t border-slate-100">
                                    <div className="flex justify-between items-center">
                                        <span className="text-sm font-medium text-slate-900">Spam Folder Rate (24h)</span>
                                        <span className="text-brand-danger font-bold">{domain.spamFolderRate24h}%</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))
                )}
            </div>

            {showAddModal && (
                <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
                        <div className="p-6 border-b border-slate-100">
                            <h3 className="text-lg font-bold text-slate-900">Add Sending Domain</h3>
                        </div>
                        <form onSubmit={handleAddDomain} className="p-6 space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Domain Name</label>
                                <input
                                    type="text"
                                    required
                                    placeholder="e.g. notify.yourbrand.com"
                                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-accent focus:border-transparent outline-none"
                                    value={newDomain.domain}
                                    onChange={e => setNewDomain({...newDomain, domain: e.target.value})}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Dedicated IP Address</label>
                                <input
                                    type="text"
                                    required
                                    placeholder="e.g. 192.168.1.1"
                                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-accent focus:border-transparent outline-none"
                                    value={newDomain.sendingIp}
                                    onChange={e => setNewDomain({...newDomain, sendingIp: e.target.value})}
                                />
                            </div>
                            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setShowAddModal(false)}
                                    className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-4 py-2 bg-brand-accent text-white text-sm font-medium rounded-lg hover:bg-opacity-90"
                                >
                                    Start Warmup
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default EmailWarmupDashboard;
