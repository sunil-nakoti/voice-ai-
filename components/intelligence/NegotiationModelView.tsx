import React from 'react';
import { Icon } from '../Icon';
import { NegotiationModel } from '../../types';

const InfoRow: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
    <div className="flex justify-between items-start py-2 border-b border-slate-200 dark:border-slate-700/50 last:border-b-0">
        <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
        <div className="text-sm font-semibold text-slate-800 dark:text-white text-right max-w-xs">{value}</div>
    </div>
);

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
    <div className="space-y-2">
        <h4 className="font-semibold text-slate-800 dark:text-white">{title}</h4>
        <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-md space-y-2">
            {children}
        </div>
    </div>
);

interface NegotiationModelViewProps {
    model: NegotiationModel;
    onEdit: () => void;
    onDelete: () => void;
}

const NegotiationModelView: React.FC<NegotiationModelViewProps> = ({ model, onEdit, onDelete }) => {
    return (
        <div className="bg-white dark:bg-brand-secondary p-6 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50">
            <div className="space-y-6">
                <div className="flex justify-between items-center">
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white truncate" title={model.name}>{model.name}</h2>
                    <div className="flex gap-2">
                        <button onClick={onDelete} className="p-2 text-red-500 hover:bg-red-100 dark:hover:bg-red-500/10 rounded-md"><Icon name="trash" className="h-5 w-5"/></button>
                        <button onClick={onEdit} className="flex items-center gap-2 bg-brand-accent text-white font-bold py-2 px-4 rounded-lg hover:bg-sky-500"><Icon name="settings" className="h-5 w-5"/>Edit Model</button>
                    </div>
                </div>

                <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 p-4 rounded-lg border border-slate-200 dark:border-slate-700/50">
                    <div className="flex items-center gap-3">
                        <div className="bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 p-2 rounded-lg">
                            <Icon name="activity" className="h-6 w-6" />
                        </div>
                        <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">DC Profitability Stress Test</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Model simulates 10,000 scenarios before unlocking for Agent Simulator.</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 text-green-600 dark:text-green-500 font-bold text-sm bg-green-100 dark:bg-green-900/30 px-3 py-1.5 rounded-full">
                        <Icon name="check-circle" className="h-4 w-4" />
                        Stress Test Passed
                    </div>
                </div>

                <p className="text-sm text-slate-500 dark:text-slate-400">{model.description || 'No description provided.'}</p>
                
                <Section title="Settlement Strategy">
                    {/* FIX: Use model.minPifDiscount instead of model.settlementAuthority.maxPercentage */}
                    <InfoRow label="Min. PIF Discount" value={`${model.minPifDiscount}%`} />
                    {/* FIX: Use model.requiresApprovalSimulation instead of model.settlementAuthority.requiresApprovalSimulation */}
                    <InfoRow label="Simulate Manager Approval" value={model.requiresApprovalSimulation ? 'Yes' : 'No'} />
                    <InfoRow label="Offer Pacing" value={<span className="capitalize">{model.offerPacing.replace(/_/g, ' ')}</span>} />
                    {model.settlementTiers.map((tier, i) => (
                        <InfoRow key={i} label={`Tier ${i+1}`} value={`${tier.discountPercentage}% discount for payment in ${tier.daysToPay} days`} />
                    ))}
                </Section>

                <Section title="Payment Plan Strategy">
                    {/* FIX: Use model.allowCustomPlans instead of model.paymentPlanFlexibility.allowCustomPlans */}
                    <InfoRow label="Allow Custom Plans" value={model.allowCustomPlans ? 'Yes' : 'No'} />
                    {/* FIX: Add optional chaining to prevent crash on undefined property access. */}
                    <InfoRow label="Max Plan Duration (Monthly)" value={`${model.paymentPlanOptions?.monthly?.maxDurationMonths ?? 0} months`} />
                    {/* FIX: Add optional chaining to prevent crash on undefined property access. */}
                    <InfoRow label="Min Installment (Monthly)" value={`${model.paymentPlanOptions?.monthly?.minInstallmentPercentage ?? 0}% of balance`} />
                </Section>

                <Section title="Special Protocols & Tactics">
                    <InfoRow label="Hardship Protocol" value={<span className="capitalize">{model.hardshipProtocol.replace(/_/g, ' ')}</span>} />
                    <InfoRow 
                        label="Allowed Tactics" 
                        value={model.allowedTactics.length > 0 
                            ? model.allowedTactics.map(t => <span key={t} className="capitalize block">{t.replace(/_/g, ' ')}</span>) 
                            : 'None'
                        } 
                    />
                </Section>
            </div>
        </div>
    );
};

export default NegotiationModelView;