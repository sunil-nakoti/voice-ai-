import React, { useState, useEffect } from 'react';
import { apiService } from '../../services/apiService';
import { Icon } from '../Icon';
import { useToast } from '../../hooks/useToast';

const A2PDashboard = () => {
    const [campaigns, setCampaigns] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [showRegisterModal, setShowRegisterModal] = useState(false);
    const addToast = useToast();

    const [formData, setFormData] = useState({
        brandId: '',
        useCase: 'CUSTOMER_CARE',
        companyName: ''
    });

    useEffect(() => {
        fetchCampaigns();
    }, []);

    const fetchCampaigns = async () => {
        try {
            const res = await fetch('/api/trusthub/a2p', {
                headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
            }).then(r => r.json());
            if (res.success) setCampaigns(res.data);
        } catch (e) {
            console.error('Failed to fetch A2P campaigns', e);
        } finally {
            setLoading(false);
        }
    };

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const res = await fetch('/api/trusthub/a2p', {
                method: 'POST',
                headers: { 
                    'Authorization': `Bearer ${localStorage.getItem('token')}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(formData)
            }).then(r => r.json());

            if (res.success) {
                addToast('A2P 10DLC successfully registered with TrustHub', 'success');
                setCampaigns(prev => [...prev, res.data]);
                setShowRegisterModal(false);
                setFormData({ brandId: '', useCase: 'CUSTOMER_CARE', companyName: '' });
            } else {
                addToast(res.msg || 'Registration failed', 'error');
            }
        } catch (e) {
            addToast('Error communicating with server', 'error');
        }
    };

    if (loading) return <div className="p-6">Loading A2P 10DLC data...</div>;

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center bg-white dark:bg-slate-800 p-6 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
                <div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Icon name="shield-check" className="h-6 w-6 text-brand-accent" />
                        A2P 10DLC Registration
                    </h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Manage your Twilio TrustHub 10DLC Brands and Campaigns</p>
                </div>
                <button
                    onClick={() => setShowRegisterModal(true)}
                    className="bg-brand-accent text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-opacity-90"
                >
                    + Register Brand
                </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {campaigns.length === 0 ? (
                    <div className="col-span-full text-center p-12 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                        <Icon name="info" className="h-10 w-10 text-slate-400 mx-auto mb-4" />
                        <h3 className="text-lg font-medium text-slate-900 dark:text-white">No Brands Registered</h3>
                        <p className="text-slate-500 mt-1">You must register A2P 10DLC to send SMS messages to US numbers.</p>
                    </div>
                ) : (
                    campaigns.map(c => (
                        <div key={c._id} className="bg-white dark:bg-slate-800 rounded-xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm">
                            <div className="flex justify-between items-start mb-4">
                                <h3 className="font-semibold text-slate-900 dark:text-white text-lg">Twilio Brand ID: {c.brandId}</h3>
                                <span className={`px-2 py-1 rounded-full text-xs font-bold ${
                                    c.registrationStatus === 'APPROVED' ? 'bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-400' :
                                    c.registrationStatus === 'REJECTED' ? 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-400' :
                                    'bg-yellow-100 text-yellow-700 dark:bg-yellow-500/20 dark:text-yellow-400'
                                }`}>
                                    {c.registrationStatus}
                                </span>
                            </div>
                            <div className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
                                <p><span className="font-medium">Campaign SID:</span> {c.campaignId}</p>
                                <p><span className="font-medium">Use Case:</span> {c.useCase}</p>
                                <p><span className="font-medium">Trust Score:</span> {c.vettingScore}/100</p>
                                <p><span className="font-medium">Monthly Cap:</span> {c.monthlyVolumeCap?.toLocaleString() || 'Unlimited'} msgs</p>
                            </div>
                        </div>
                    ))
                )}
            </div>

            {showRegisterModal && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white dark:bg-slate-800 rounded-xl shadow-xl w-full max-w-md overflow-hidden">
                        <div className="p-6 border-b border-slate-100 dark:border-slate-700">
                            <h3 className="text-xl font-bold dark:text-white">Register Twilio A2P Campaign</h3>
                        </div>
                        <form onSubmit={handleRegister} className="p-6 space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Brand SID (Twilio)</label>
                                <input
                                    required
                                    type="text"
                                    placeholder="BN..."
                                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg dark:bg-slate-700 dark:text-white"
                                    value={formData.brandId}
                                    onChange={e => setFormData({...formData, brandId: e.target.value})}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Company Name</label>
                                <input
                                    required
                                    type="text"
                                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg dark:bg-slate-700 dark:text-white"
                                    value={formData.companyName}
                                    onChange={e => setFormData({...formData, companyName: e.target.value})}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Use Case</label>
                                <select 
                                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg dark:bg-slate-700 dark:text-white"
                                    value={formData.useCase}
                                    onChange={e => setFormData({...formData, useCase: e.target.value})}
                                >
                                    <option value="CUSTOMER_CARE">Customer Care / Support</option>
                                    <option value="MARKETING">Marketing & Promotions</option>
                                    <option value="APPOINTMENT_REMINDER">Appointment Reminders</option>
                                    <option value="LEAD_NURTURING">Lead Nurturing</option>
                                    <option value="HIRING_RECRUITING">Hiring & Recruiting</option>
                                    <option value="REAL_ESTATE">Real Estate</option>
                                    <option value="HEALTHCARE">Healthcare</option>
                                    <option value="EDUCATION">Education</option>
                                    <option value="MIXED">Mixed / Other</option>
                                </select>
                            </div>

                            <div className="flex justify-end gap-3 pt-4">
                                <button
                                    type="button"
                                    className="px-4 py-2 text-slate-600 hover:text-slate-900 dark:text-slate-300"
                                    onClick={() => setShowRegisterModal(false)}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-4 py-2 bg-brand-accent text-white rounded-lg hover:bg-opacity-90"
                                >
                                    Submit
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default A2PDashboard;
