
import React, { useState, useEffect } from 'react';
import { Icon } from '../Icon';
import { NegotiationModel, PaymentPlanConfig } from '../../types';
import Tooltip from '../Tooltip';
import { useToast } from '../../hooks/useToast';

interface SliderControlProps {
    label: string;
    tooltip: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    unit?: string;
    onChange: (value: number) => void;
}

const SliderControl: React.FC<SliderControlProps> = ({ label, tooltip, value, min, max, step = 1, unit = '', onChange }) => (
    <div>
        <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-slate-600 dark:text-slate-300">{label}</label>
                <Tooltip content={tooltip}><Icon name="info" className="h-4 w-4 text-slate-400" /></Tooltip>
            </div>
            <span className="text-sm font-semibold text-slate-900 dark:text-white">{value}{unit}</span>
        </div>
        <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-brand-accent" />
    </div>
);

interface ToggleSwitchProps {
    label: string;
    tooltip: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({ label, tooltip, checked, onChange }) => (
    <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/50 rounded-md">
        <div className="flex items-center gap-2">
            <label htmlFor={label} className="text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer">{label}</label>
            <Tooltip content={tooltip}><Icon name="info" className="h-4 w-4 text-slate-400" /></Tooltip>
        </div>
        <button type="button" onClick={() => onChange(!checked)} className={`relative inline-flex items-center h-6 rounded-full w-11 transition-colors flex-shrink-0 ${checked ? 'bg-brand-success' : 'bg-slate-300 dark:bg-slate-600'}`}>
            <span className={`inline-block w-4 h-4 transform bg-white rounded-full transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
        </button>
    </div>
);

interface NegotiationModelModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (model: NegotiationModel) => Promise<void>;
    modelToEdit: NegotiationModel | 'new' | null;
}

const NegotiationModelModal: React.FC<NegotiationModelModalProps> = ({ isOpen, onClose, onSave, modelToEdit }) => {
    const isNew = modelToEdit === 'new';
    const [formData, setFormData] = useState<Partial<NegotiationModel>>({});
    const [isSaving, setIsSaving] = useState(false);
    const addToast = useToast();

    useEffect(() => {
        if (isOpen) {
            if (isNew) {
                setFormData({
                    name: 'New Negotiation Model',
                    description: '',
                    settlementTiers: [{ discountPercentage: 30, daysToPay: 10 }],
                    minPifDiscount: 40,
                    requiresApprovalSimulation: false,
                    offerPacing: 'gradual',
                    paymentPlanOptions: {
                        weekly: { maxDurationMonths: 6, minInstallmentPercentage: 10, downPaymentRequiredPercentage: 0 },
                        'bi-weekly': { maxDurationMonths: 6, minInstallmentPercentage: 10, downPaymentRequiredPercentage: 0 },
                        monthly: { maxDurationMonths: 6, minInstallmentPercentage: 10, downPaymentRequiredPercentage: 0 },
                    },
                    allowCustomPlans: false,
                    hardshipProtocol: 'link_to_hardship_playbook',
                    allowedTactics: [],
                    deescalationStrategy: 'restate_facts_calmly',
                });
            } else if (modelToEdit) {
                setFormData({ ...(modelToEdit as NegotiationModel) });
            }
        }
    }, [modelToEdit, isOpen, isNew]);

    if (!isOpen) return null;

    const handleFieldChange = (field: keyof NegotiationModel, value: any) => {
        setFormData(prev => ({ ...prev, [field]: value }));
    };
    
    const handlePaymentPlanOptionChange = (field: keyof Omit<PaymentPlanConfig, 'downPaymentRequiredPercentage'>, value: any) => {
        setFormData(prev => {
            if (!prev.paymentPlanOptions) return prev;
            return {
                ...prev,
                paymentPlanOptions: {
                    weekly: { downPaymentRequiredPercentage: 0, ...prev.paymentPlanOptions.weekly, [field]: value },
                    'bi-weekly': { downPaymentRequiredPercentage: 0, ...prev.paymentPlanOptions['bi-weekly'], [field]: value },
                    monthly: { downPaymentRequiredPercentage: 0, ...prev.paymentPlanOptions.monthly, [field]: value },
                }
            }
        });
    };

    const handleTacticChange = (tactic: 'expiring_offer' | 'payment_in_full_discount' | 'broken_promise_fee_waiver') => {
        if (!formData || !formData.allowedTactics) return;
        const newTactics = formData.allowedTactics.includes(tactic)
            ? formData.allowedTactics.filter(t => t !== tactic)
            : [...formData.allowedTactics, tactic];
        handleFieldChange('allowedTactics', newTactics);
    };

    const handleConfirmSave = async () => {
        setIsSaving(true);
        try {
            const finalData = { ...formData, id: isNew ? `new_${Date.now()}` : (modelToEdit as NegotiationModel).id };
            await onSave(finalData as NegotiationModel);
            onClose();
        } catch (error) {
            // Parent handles toast, modal stays open
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-xl w-full max-w-2xl border border-slate-200 dark:border-slate-700 max-h-[90vh] flex flex-col">
                <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-700">
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">{isNew ? 'Create New Model' : 'Edit Model'}</h2>
                     <button onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white"><Icon name="x" className="h-6 w-6" /></button>
                </div>

                <div className="p-6 space-y-6 overflow-y-auto">
                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Model Name</label>
                            <input type="text" value={formData.name || ''} onChange={(e) => handleFieldChange('name', e.target.value)} className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md" />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Description</label>
                            <textarea rows={2} value={formData.description || ''} onChange={(e) => handleFieldChange('description', e.target.value)} className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md" />
                        </div>
                    </div>

                    <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-700">
                        <div className="flex items-center gap-2 mb-2">
                             <h4 className="font-semibold text-slate-800 dark:text-white">Offer & Pricing Strategy</h4>
                             <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-brand-accent/20 text-brand-accent flex items-center gap-1">
                                 <Icon name="lock" className="h-3 w-3" /> Policy Guardrail
                             </span>
                        </div>
                        <p className="text-xs text-brand-accent dark:text-brand-accent font-medium mb-4">Values define the authorized discount thresholds and offer pacing. The AI operates within these bounds.</p>
                        
                        <div>
                            <SliderControl label="Min Discount / Flexibility" tooltip="Authorized flexibility percentage for the agent." value={formData.minPifDiscount || 0} min={0} max={100} unit="%" onChange={val => handleFieldChange('minPifDiscount', val)} />
                        </div>
                        <ToggleSwitch label="Simulate Manager Approval Phase" tooltip="If enabled, the agent will say things like 'Let me check with my manager...' before offering the max discount, to increase its perceived value." checked={formData.requiresApprovalSimulation || false} onChange={val => handleFieldChange('requiresApprovalSimulation', val)} />
                        <div>
                            <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Offer Pacing</label>
                            <select value={formData.offerPacing || 'gradual'} onChange={e => handleFieldChange('offerPacing', e.target.value as NegotiationModel['offerPacing'])} className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md">
                                <option value="immediate">Immediate (Offer best deal first)</option>
                                <option value="gradual">Gradual (Start low and increase)</option>
                                <option value="last_resort">Last Resort (Only if customer refuses)</option>
                            </select>
                        </div>
                    </div>

                    <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-700">
                         <div className="flex items-center gap-2 mb-2">
                             <h4 className="font-semibold text-slate-800 dark:text-white">Payment Plan Strategy</h4>
                             <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-brand-accent/20 text-brand-accent flex items-center gap-1">
                                 <Icon name="lock" className="h-3 w-3" /> Policy Guardrail
                             </span>
                        </div>
                        <p className="text-xs text-brand-accent dark:text-brand-accent font-medium mb-4">Duration and installment options authorized for customer plans.</p>
                        
                        <div className="opacity-60 pointer-events-none space-y-4">
                            <ToggleSwitch label="Allow Custom Plans" tooltip="Allow the agent to negotiate payment plan terms (duration, amount) beyond the pre-defined options." checked={formData.allowCustomPlans || false} onChange={val => handleFieldChange('allowCustomPlans', val)} />
                            <SliderControl label="DC Max Plan Duration" tooltip="The maximum number of months a payment plan can last." value={formData.paymentPlanOptions?.monthly?.maxDurationMonths || 1} min={1} max={36} unit=" months" onChange={val => handlePaymentPlanOptionChange('maxDurationMonths', val)} />
                            <SliderControl label="DC Min Installment" tooltip="Minimum payment amount as a percentage of the total balance." value={formData.paymentPlanOptions?.monthly?.minInstallmentPercentage || 1} min={1} max={50} unit="%" onChange={val => handlePaymentPlanOptionChange('minInstallmentPercentage', val)} />
                        </div>
                    </div>
                    
                    <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-700">
                        <h4 className="font-semibold text-slate-800 dark:text-white">Special Protocols & Tactics</h4>
                        <div>
                            <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Hardship Protocol</label>
                            <select value={formData.hardshipProtocol || 'link_to_hardship_playbook'} onChange={e => handleFieldChange('hardshipProtocol', e.target.value as NegotiationModel['hardshipProtocol'])} className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md">
                                <option value="link_to_hardship_playbook">Switch to Hardship Playbook</option>
                                <option value="offer_pause">Offer 30-Day Payment Pause</option>
                                <option value="verify_income">Attempt to Verify Income</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Allowed Tactics</label>
                            <div className="space-y-2 mt-2">
                                <ToggleSwitch label="Expiring Offer" tooltip="Creates urgency by stating an offer is time-limited." checked={formData.allowedTactics?.includes('expiring_offer') || false} onChange={() => handleTacticChange('expiring_offer')} />
                                <ToggleSwitch label="P-I-F Discount" tooltip="Offer a small additional discount for payment in full." checked={formData.allowedTactics?.includes('payment_in_full_discount') || false} onChange={() => handleTacticChange('payment_in_full_discount')} />
                                <ToggleSwitch label="Fee Waiver" tooltip="Offer to waive a 'late fee' or 'broken promise fee' as a goodwill gesture." checked={formData.allowedTactics?.includes('broken_promise_fee_waiver') || false} onChange={() => handleTacticChange('broken_promise_fee_waiver')} />
                            </div>
                        </div>
                    </div>
                </div>
                
                <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-4">
                    <button onClick={onClose} className="bg-slate-200 text-slate-800 dark:bg-slate-600 dark:text-white font-semibold py-2 px-4 rounded-lg hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors">
                        Cancel
                    </button>
                    <button onClick={handleConfirmSave} disabled={isSaving} className="bg-brand-accent text-white font-semibold py-2 px-4 rounded-lg hover:bg-sky-500 disabled:opacity-50 flex items-center gap-2">
                        {isSaving && <Icon name="spinner" className="h-4 w-4 animate-spin"/>}
                        {isSaving ? 'Saving...' : 'Save Changes'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default NegotiationModelModal;
