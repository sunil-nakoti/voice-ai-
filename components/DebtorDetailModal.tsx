
import React, { useState } from 'react';
// FIX: Corrected import path for types.ts
import { Debtor } from '../types.ts';
import { Icon } from './Icon.tsx';
import ContactOutlook from './ContactOutlook.tsx';

interface DebtorDetailModalProps {
    debtor: Debtor;
    onClose: () => void;
}

const DetailRow: React.FC<{ label: string; value: string | number | undefined; icon: any }> = ({ label, value, icon }) => (
    <div className="flex items-start gap-3">
        <Icon name={icon} className="h-5 w-5 text-slate-400 mt-1 flex-shrink-0" />
        <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
            <p className="font-medium text-slate-800 dark:text-white">{value || 'N/A'}</p>
        </div>
    </div>
);

const CollapsibleSection: React.FC<{ title: string; children: React.ReactNode; defaultOpen?: boolean; }> = ({ title, children, defaultOpen = false }) => {
    const [isOpen, setIsOpen] = useState(defaultOpen);
    return (
        <div className="border border-slate-200 dark:border-slate-700 rounded-md">
            <button
                className="w-full flex justify-between items-center p-2 bg-slate-100 dark:bg-slate-800/50 hover:bg-slate-200 dark:hover:bg-slate-700/50 transition-colors"
                onClick={() => setIsOpen(!isOpen)}
            >
                <h5 className="font-semibold text-sm text-slate-700 dark:text-slate-200">{title}</h5>
                <Icon name="chevron-down" className={`h-5 w-5 transition-transform text-slate-500 dark:text-slate-400 ${isOpen ? 'rotate-180' : ''}`} />
            </button>
            {isOpen && (
                <div className="p-3 text-sm prose prose-sm dark:prose-invert max-w-none prose-ul:list-disc prose-ul:pl-5">
                    {children}
                </div>
            )}
        </div>
    );
};


const DebtorDetailModal: React.FC<DebtorDetailModalProps> = ({ debtor, onClose }) => {
    const getRiskScoreColor = (score: number) => {
        if (score > 75) return 'text-red-500 dark:text-red-400';
        if (score > 50) return 'text-yellow-500 dark:text-yellow-400';
        return 'text-green-500 dark:text-green-400';
    };

    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-xl w-full sm:max-w-4xl border border-slate-200 dark:border-slate-700 max-h-[90vh] flex flex-col animate-fade-in-down">
                <div className="flex items-center justify-between p-4 sm:p-6 border-b border-slate-200 dark:border-slate-700">
                    <div>
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white">{debtor.fullname}</h2>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Account: {debtor.accountnumber}</p>
                    </div>
                    <button onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white">
                        <svg className="h-6 w-6" fill="none" viewBox="0 0 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                <div className="p-4 sm:p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6">
                    {/* Financial Details */}
                    <div className="space-y-4">
                        {/* [Hydrogen 4] Original labels: Financials / Current Balance / Creditor */}
                        <h3 className="text-md font-semibold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-700 pb-2">Account Summary</h3>
                        <DetailRow label="Reference Value" value={`$${debtor.currentbalance.toLocaleString()}`} icon="dollar" />
                        <DetailRow label="Organization / Source" value={debtor.creditorName} icon="building" />
                        <DetailRow label="DQI Score" value={debtor.dqiScore} icon="trending-up" />
                        <DetailRow label="Status" value={debtor.status} icon="check" />
                    </div>

                    {/* Contact Details */}
                    <div className="space-y-4">
                        <h3 className="text-md font-semibold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-700 pb-2">Contact Information</h3>
                        {Array.from({ length: 10 }, (_, i) => {
                            const phoneKey = `phone${i + 1}` as keyof Debtor;
                            const phoneValue = debtor[phoneKey];
                            return phoneValue ? <DetailRow key={phoneKey} label={`Phone ${i + 1}`} value={phoneValue as string} icon="phone" /> : null;
                        })}
                        <DetailRow label="Email" value={debtor.email} icon="email" />
                        <DetailRow label="Address" value={`${debtor.address || ''}, ${debtor.city || ''}, ${debtor.state || ''} ${debtor.zip || ''}`} icon="map-pin" />
                    </div>

                    {/* Contact Outlook */}
                    {debtor.contactOutlook && (
                        <div className="sm:col-span-2">
                            <ContactOutlook outlook={debtor.contactOutlook} />
                        </div>
                    )}

                    {/* AI Engagement Blueprint */}
                    {debtor.aiRecoveryBlueprint && (
                        <div className="sm:col-span-2">
                            {/* [Hydrogen 4] Original: AI Recovery Blueprint */}
                            <h3 className="text-md font-semibold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-700 pb-2">AI Engagement Blueprint</h3>
                            <div className="mt-2 p-3 bg-sky-50 dark:bg-sky-900/40 rounded-lg border border-sky-200 dark:border-sky-800">
                                <p className="text-sm font-semibold text-sky-800 dark:text-sky-200">Strategy Headline:</p>
                                <p className="text-sm text-sky-700 dark:text-sky-300 italic">"{debtor.aiRecoveryBlueprint.headlineStrategy}"</p>
                            </div>
                            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <h4 className="text-sm font-semibold text-green-600 dark:text-green-400">Positive Key Drivers</h4>
                                    <ul className="mt-1 list-disc list-inside space-y-1 text-sm text-slate-600 dark:text-slate-300">
                                        {debtor.aiRecoveryBlueprint.keyDrivers.positive.map((driver, i) => <li key={i}>{driver.replace(/^- /, '')}</li>)}
                                    </ul>
                                </div>
                                <div>
                                    <h4 className="text-sm font-semibold text-red-600 dark:text-red-400">Negative Key Drivers</h4>
                                    <ul className="mt-1 list-disc list-inside space-y-1 text-sm text-slate-600 dark:text-slate-300">
                                        {debtor.aiRecoveryBlueprint.keyDrivers.negative.map((driver, i) => <li key={i}>{driver.replace(/^- /, '')}</li>)}
                                    </ul>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Organization Intelligence */}
                    {debtor.creditorDetail && (
                        <div className="sm:col-span-2">
                            {/* [Hydrogen 4] Original: Creditor Intelligence / Creditor Risk Score */}
                            <h3 className="text-md font-semibold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-700 pb-2">Organization Intelligence</h3>
                            <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-6">
                                <div className="md:col-span-1 space-y-4">
                                    <div className="text-center p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                                        <p className="text-xs text-slate-500 dark:text-slate-400">Organization Risk Score</p>
                                        <p className={`text-5xl font-bold ${getRiskScoreColor(debtor.creditorDetail.riskScore)}`}>
                                            {debtor.creditorDetail.riskScore}
                                        </p>
                                    </div>
                                    <div>
                                        <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Compliance Summary</h4>
                                        <ul className="list-disc list-inside space-y-1 text-sm text-slate-600 dark:text-slate-300">
                                            {debtor.creditorDetail.summary.map((item, i) => <li key={i}>{item}</li>)}
                                        </ul>
                                    </div>
                                </div>
                                <div className="md:col-span-2 space-y-3">
                                    <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300">Internet Intelligence</h4>
                                    {debtor.creditorDetail.internetIntelligence?.bbbSummary?.length > 0 && (
                                        <CollapsibleSection title="BBB Summary">
                                            <ul>{debtor.creditorDetail.internetIntelligence.bbbSummary.map((item, i) => <li key={i}>{item}</li>)}</ul>
                                        </CollapsibleSection>
                                    )}
                                    {debtor.creditorDetail.internetIntelligence?.consumerForumsSummary?.length > 0 && (
                                        <CollapsibleSection title="Consumer Forums">
                                            <ul>{debtor.creditorDetail.internetIntelligence.consumerForumsSummary.map((item, i) => <li key={i}>{item}</li>)}</ul>
                                        </CollapsibleSection>
                                    )}
                                    {debtor.creditorDetail.internetIntelligence?.newsSummary?.length > 0 && (
                                        <CollapsibleSection title="News Summary">
                                            <ul>{debtor.creditorDetail.internetIntelligence.newsSummary.map((item, i) => <li key={i}>{item}</li>)}</ul>
                                        </CollapsibleSection>
                                    )}
                                    {debtor.creditorDetail.internetIntelligence?.sources?.length > 0 && (
                                        <CollapsibleSection title="Sources">
                                            <div className="flex flex-wrap gap-2">
                                                {debtor.creditorDetail.internetIntelligence.sources.map((source, i) => (
                                                    <a key={i} href={source.uri} target="_blank" rel="noopener noreferrer" className="text-xs bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300 px-2 py-1 rounded-full hover:bg-sky-200">
                                                        {source.title} <Icon name="link" className="h-3 w-3 inline-block" />
                                                    </a>
                                                ))}
                                            </div>
                                        </CollapsibleSection>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Call History */}
                    <div className="sm:col-span-2">
                        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-2 mb-3">
                            <h3 className="text-md font-semibold text-slate-900 dark:text-white">Call History</h3>
                            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-500/20">
                                <Icon name="check" className="h-3.5 w-3.5 text-emerald-500" />
                                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-tighter">All events synced to DC</span>
                            </div>
                        </div>
                        {debtor.callHistory && debtor.callHistory.length > 0 ? (
                            <div className="space-y-2 max-h-64 overflow-y-auto pr-2">
                                {debtor.callHistory.map((call, idx) => (
                                    <div key={idx} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-700/50 relative group">
                                        <div className="flex items-center gap-3">
                                            <div className={`p-2 rounded-full ${call.outcome === 'Completed' ? 'bg-green-100 text-green-600' : 'bg-slate-200 text-slate-500'}`}>
                                                <Icon name="phone" className="h-4 w-4" />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <p className="text-sm font-medium text-slate-900 dark:text-white">{call.outcome || 'Call Attempt'}</p>
                                                    {idx === 0 && (
                                                        <span className="flex items-center gap-1 text-[10px] bg-sky-100 dark:bg-sky-500/20 text-sky-600 dark:text-sky-400 px-1.5 py-0.5 rounded font-bold animate-pulse">
                                                            <div className="w-2 h-2 border-t border-r border-sky-600 dark:border-sky-400 rounded-full animate-spin"></div>
                                                            SYNCING to DC
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xs text-slate-500 dark:text-slate-400">{new Date(call.timestamp).toLocaleString()}</p>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <span className="text-xs font-mono text-slate-600 dark:text-slate-300">{call.duration ? `${call.duration}s` : '0s'}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="mt-2 text-center text-slate-500 dark:text-slate-400 text-sm py-8 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                                <p>No call history available for this debtor.</p>
                            </div>
                        )}
                    </div>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-4">
                    <button onClick={onClose} className="bg-slate-200 text-slate-800 dark:bg-slate-600 dark:text-white font-semibold py-2 px-4 rounded-lg hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors">
                        Close
                    </button>
                    <button className="bg-brand-accent text-white font-semibold py-2 px-4 rounded-lg hover:bg-sky-600 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-sky-500 dark:focus:ring-offset-brand-secondary">
                        Initiate Manual Call
                    </button>
                </div>
            </div>
        </div>
    );
};

export default DebtorDetailModal;
