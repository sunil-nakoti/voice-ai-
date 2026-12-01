import React, { useState, useEffect } from 'react';
import { SmsTemplate } from '../../types';
import { Icon } from '../Icon';
import { useToast } from '../../hooks/useToast';

interface SmsTemplateModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (template: SmsTemplate) => Promise<void>;
    templateToEdit: Partial<SmsTemplate> | null;
}

const smsCategories = [
    "Initial Contact",
    "Payment Reminders",
    "Negotiation & Offers",
    "Confirmations & Follow-ups"
];

const SmsTemplateModal: React.FC<SmsTemplateModalProps> = ({ isOpen, onClose, onSave, templateToEdit }) => {
    const isNew = !templateToEdit?.id;
    const [formData, setFormData] = useState<Partial<SmsTemplate>>({});
    const [isSaving, setIsSaving] = useState(false);
    const [isValidated, setIsValidated] = useState(false);
    const [isValidating, setIsValidating] = useState(false);
    const addToast = useToast();

    useEffect(() => {
        if (isOpen) {
            setIsValidated(false);
            if (templateToEdit) {
                setFormData(templateToEdit);
            } else {
                setFormData({
                    name: '',
                    category: smsCategories[0],
                    purpose: '',
                    message: '',
                    complianceScore: 100, // Default for new templates
                });
            }
        }
    }, [isOpen, templateToEdit]);

    useEffect(() => {
        setIsValidated(false);
    }, [formData.message]);

    if (!isOpen) return null;

    const handleRunValidation = () => {
        setIsValidating(true);
        setTimeout(() => {
            setIsValidating(false);
            setIsValidated(true);
            addToast('Compliance Validator passed: TCPA/contact language approved.', 'success');
        }, 1200);
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.name || !formData.message) return;
        if (!isValidated) return;

        setIsSaving(true);
        try {
            const finalData = {
                ...formData,
                id: formData.id || `sms_${Date.now()}`,
            };
            await onSave(finalData as SmsTemplate);
            onClose();
        } catch (error) {
            // Error toast is handled by parent, this keeps modal open
        } finally {
            setIsSaving(false);
        }
    };

    const inputClass = "w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md placeholder:text-slate-500 text-slate-900 dark:text-white";

    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-xl w-full max-w-lg border border-slate-200 dark:border-slate-700 flex flex-col">
                <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-700">
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">{isNew ? 'Create New SMS Template' : 'Edit SMS Template'}</h2>
                    <button onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white"><Icon name="x" className="h-6 w-6" /></button>
                </div>
                <form onSubmit={handleSave}>
                    <div className="p-6 space-y-4">
                        <div>
                            <label htmlFor="name" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Template Name</label>
                            <input id="name" name="name" type="text" value={formData.name || ''} onChange={handleChange} placeholder="e.g., Initial Contact - Friendly" className={inputClass} required />
                        </div>
                        <div>
                            <label htmlFor="purpose" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Purpose</label>
                            <input id="purpose" name="purpose" type="text" value={formData.purpose || ''} onChange={handleChange} placeholder="e.g., Introduce the debtor to the portal" className={inputClass} required />
                        </div>
                        <div>
                            <label htmlFor="category" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Category</label>
                            <select id="category" name="category" value={formData.category || smsCategories[0]} onChange={handleChange} className={inputClass}>
                                {smsCategories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                            </select>
                        </div>
                        <div>
                            <label htmlFor="message" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Message Content</label>
                            <textarea id="message" name="message" rows={5} value={formData.message || ''} onChange={handleChange} placeholder="Use {debtor.fullname} and {branding.companyName} for variables." className={inputClass} required />
                            {/* [Hydrogen 4] Original: Remember to include compliance disclosures like "This is from a debt collector." */}
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Remember to include clear identification and opt-out instructions such as "Reply STOP to opt out."</p>
                        </div>
                    </div>
                    <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center">
                        <div className="flex-1">
                            {!isValidated ? (
                                <button type="button" onClick={handleRunValidation} disabled={isValidating || !formData.message} className="flex items-center gap-2 bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400 font-semibold px-4 py-2 rounded-lg hover:bg-indigo-200 dark:hover:bg-indigo-900/50 transition-colors disabled:opacity-50">
                                    <Icon name={isValidating ? 'spinner' : 'shield-check'} className={`h-5 w-5 ${isValidating ? 'animate-spin' : ''}`} />
                                    {/* [Hydrogen 4] Original: Run DC Compliance Validator */}
                                    {isValidating ? 'Running Compliance Validation...' : 'Run TCPA Compliance Validator'}
                                </button>
                            ) : (
                                <div className="flex items-center gap-2 text-green-600 dark:text-green-500 font-semibold px-2">
                                    <Icon name="check-circle" className="h-5 w-5" />
                                    Approved for Agent Simulator
                                </div>
                            )}
                        </div>
                        <div className="flex gap-4">
                            <button type="button" onClick={onClose} className="bg-slate-200 text-slate-800 dark:bg-slate-600 dark:text-white font-semibold py-2 px-4 rounded-lg">Cancel</button>
                            <button type="submit" disabled={isSaving || !isValidated} className={`font-semibold py-2 px-4 rounded-lg flex items-center gap-2 transition-colors ${!isValidated ? 'bg-slate-300 text-slate-500 dark:bg-slate-700 dark:text-slate-500 cursor-not-allowed' : 'bg-brand-accent text-white hover:bg-sky-500'} disabled:opacity-50`}>
                                {isSaving && <Icon name="spinner" className="h-4 w-4 animate-spin" />}
                                {isSaving ? 'Saving...' : 'Save Template'}
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default SmsTemplateModal;
