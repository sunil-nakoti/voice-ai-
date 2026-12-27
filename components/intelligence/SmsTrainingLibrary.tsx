
import React, { useState, useEffect, useMemo } from 'react';
import { SmsTemplate, IconName } from '../../types';
import { Icon } from '../Icon';
import UsageGuideBanner from '../UsageGuideBanner';
import Tooltip from '../Tooltip';
import { useToast } from '../../hooks/useToast';
import { apiService } from '../../services/apiService';
import ConfirmationModal from '../ConfirmationModal';
import SmsTemplateModal from './SmsTemplateModal';

const smsCategories = [
    "Initial Contact",
    "Payment Reminders",
    "Negotiation & Offers",
    "Confirmations & Follow-ups"
];

const LibrarySkeleton = () => (
    <div className="space-y-4 animate-pulse">
         <div className="flex justify-between mb-6">
            <div className="h-8 w-48 bg-slate-200 dark:bg-brand-secondary rounded"></div>
            <div className="h-10 w-32 bg-slate-200 dark:bg-brand-secondary rounded"></div>
         </div>
         {[...Array(4)].map((_,i) => (
             <div key={i} className="h-16 w-full bg-slate-200 dark:bg-brand-secondary rounded-lg"></div>
         ))}
    </div>
);

const KpiDisplay: React.FC<{ label: string; value: string; icon: IconName; tooltip: string }> = ({ label, value, icon, tooltip }) => (
    <Tooltip content={tooltip}>
        <div className="text-center">
            <Icon name={icon} className="h-5 w-5 mx-auto text-slate-500 dark:text-slate-400 mb-1" />
            <p className="text-md font-bold text-slate-900 dark:text-white">{value}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
        </div>
    </Tooltip>
);

const ComplianceGuard: React.FC<{ score: number }> = ({ score }) => {
    const color = score > 95 ? 'text-green-500' : score > 85 ? 'text-yellow-500' : 'text-red-500';
    return (
        <div className="flex items-center gap-1">
            <Icon name="shield-check" className={`h-4 w-4 ${color}`} />
            <span className={`text-sm font-semibold ${color}`}>{score.toFixed(1)}%</span>
        </div>
    );
};

const SmsCategory: React.FC<{ 
    category: string, 
    templates: SmsTemplate[], 
    isExpanded: boolean, 
    onToggle: () => void, 
    onEdit: (template: SmsTemplate) => void, 
    onDelete: (template: SmsTemplate) => void 
}> = ({ category, templates, isExpanded, onToggle, onEdit, onDelete }) => (
    <div className="bg-slate-50 dark:bg-brand-secondary/50 rounded-lg border border-slate-200 dark:border-slate-700/50">
        <button onClick={onToggle} className="w-full flex items-center justify-between p-4">
            <h4 className="font-semibold text-slate-800 dark:text-white">{category}</h4>
            <div className="flex items-center gap-2">
                <span className="text-sm text-slate-500 dark:text-slate-400">{templates.length} templates</span>
                <Icon name="chevron-down" className={`h-5 w-5 text-slate-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
            </div>
        </button>
        {isExpanded && (
            <div className="p-4 border-t border-slate-200 dark:border-slate-700/50 space-y-3">
                {templates.map(tpl => (
                    <div key={tpl.id} className="bg-white dark:bg-slate-800 p-3 rounded-md shadow-sm">
                        <div className="flex justify-between items-start mb-2">
                            <div>
                                <p className="font-semibold text-slate-900 dark:text-white">{tpl.name}</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">{tpl.purpose}</p>
                            </div>
                            <div className="flex items-center gap-2">
                                <ComplianceGuard score={tpl.complianceScore || 100} />
                                <button onClick={() => onEdit(tpl)} className="p-1.5 text-slate-500 hover:text-brand-accent"><Icon name="settings" className="h-4 w-4"/></button>
                                <button onClick={() => onDelete(tpl)} className="p-1.5 text-slate-500 hover:text-brand-danger"><Icon name="trash" className="h-4 w-4"/></button>
                            </div>
                        </div>
                        <p className="text-sm italic p-2 bg-slate-100 dark:bg-slate-700/50 rounded-md text-slate-700 dark:text-slate-300">"{tpl.message}"</p>
                        <div className="grid grid-cols-5 gap-2 mt-3 pt-2 border-t border-slate-200 dark:border-slate-700/50">
                            <KpiDisplay label="CTR" value={`${(tpl.ctr || 0).toFixed(1)}%`} icon="eye" tooltip="Click-Through Rate"/>
                            <KpiDisplay label="Reply Rate" value={`${(tpl.replyRate || 0).toFixed(1)}%`} icon="message-square" tooltip="Reply Rate"/>
                            <KpiDisplay label="Conversion" value={`${(tpl.conversionRate || 0).toFixed(1)}%`} icon="dollar" tooltip="Conversion Rate (Payment)"/>
                            <KpiDisplay label="Opt-Out" value={`${(tpl.optOutRate || 0).toFixed(1)}%`} icon="zap-off" tooltip="Opt-Out Rate"/>
                            <KpiDisplay label="Sentiment" value={`${(tpl.avgSentiment || 0).toFixed(1)}`} icon="thumbs-up" tooltip="Average Sentiment"/>
                        </div>
                    </div>
                ))}
                 {templates.length === 0 && <p className="text-center text-sm text-slate-500 dark:text-slate-400 py-4">No templates in this category.</p>}
            </div>
        )}
    </div>
);

const SmsTrainingLibrary: React.FC = () => {
    const [templates, setTemplates] = useState<SmsTemplate[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingTemplate, setEditingTemplate] = useState<SmsTemplate | null>(null);
    const [templateToDelete, setTemplateToDelete] = useState<SmsTemplate | null>(null);
    const [expandedCategories, setExpandedCategories] = useState<string[]>([smsCategories[0]]);
    const addToast = useToast();

    useEffect(() => {
        const loadTemplates = async () => {
            try {
                setIsLoading(true);
                const data = await apiService.getSmsTemplates();
                setTemplates(data);
            } catch (err) {
                addToast('Failed to load SMS templates.', 'error');
            } finally {
                setIsLoading(false);
            }
        };
        loadTemplates();
    }, [addToast]);

    const templatesByCategory = useMemo(() => templates.reduce((acc, tpl) => {
        (acc[tpl.category] = acc[tpl.category] || []).push(tpl);
        return acc;
    }, {} as Record<string, SmsTemplate[]>), [templates]);

    const handleSave = async (templateData: SmsTemplate) => {
        let updatedTemplates: SmsTemplate[];
        if (editingTemplate) {
            updatedTemplates = templates.map(t => t.id === templateData.id ? templateData : t);
        } else {
            updatedTemplates = [templateData, ...templates];
        }

        try {
            const saved = await apiService.saveSmsTemplates(updatedTemplates);
            setTemplates(saved);
            addToast(`Template "${templateData.name}" saved successfully!`, 'success');
        } catch (err: any) {
            addToast(`Failed to save template: ${err.message}`, 'error');
            throw err;
        }
    };
    
    const confirmDelete = async () => {
        if (!templateToDelete) return;
        const updatedTemplates = templates.filter(t => t.id !== templateToDelete.id);
        try {
            const saved = await apiService.saveSmsTemplates(updatedTemplates);
            setTemplates(saved);
            addToast(`Template "${templateToDelete.name}" deleted.`, 'success');
        } catch (err: any) {
            addToast(`Failed to delete template: ${err.message}`, 'error');
        } finally {
            setTemplateToDelete(null);
        }
    };
    
    const handleEdit = (template: SmsTemplate) => {
        setEditingTemplate(template);
        setIsModalOpen(true);
    };

    const handleAddNew = () => {
        setEditingTemplate(null);
        setIsModalOpen(true);
    };

    const toggleCategory = (category: string) => {
        setExpandedCategories(prev => prev.includes(category) ? prev.filter(c => c !== category) : [...prev, category]);
    };

    if (isLoading) {
        return <LibrarySkeleton />;
    }

    return (
        <div>
            <div className="flex justify-between items-center mb-6">
                 <h3 className="text-lg font-semibold text-slate-900 dark:text-white">SMS Training Library</h3>
                 <div className="flex items-center gap-2">
                    <button onClick={handleAddNew} className="flex items-center gap-2 bg-brand-accent text-white font-semibold py-2 px-4 rounded-lg hover:bg-sky-500 transition-colors">
                        <Icon name="plus-square" className="h-5 w-5" /> Add New Template
                    </button>
                </div>
            </div>

            <UsageGuideBanner
                title="How SMS Training Works"
                subtitle="Teach your messaging assistant how to write clear, compliant replies"
                steps={[
                    'Organize short message templates by category (Initial Contact, Reminders, Confirmations, Follow-ups).',
                    'Keep customer-facing messages concise, polite, and ideally under 160 characters.',
                    'Always identify your business name clearly and include opt-out wording like "Reply STOP to opt out" on first outreach.',
                    'Avoid aggressive capitalization or misleading claims so mobile carriers deliver your messages reliably.',
                ]}
                example="Hi {FirstName}, this is Bright Dental confirming your consultation tomorrow at 2:00 PM. Reply YES to confirm or STOP to opt out."
            />

            <div className="space-y-4">
                {smsCategories.map(category => (
                    <SmsCategory
                        key={category}
                        category={category}
                        templates={templatesByCategory[category] || []}
                        isExpanded={expandedCategories.includes(category)}
                        onToggle={() => toggleCategory(category)}
                        onEdit={handleEdit}
                        onDelete={setTemplateToDelete}
                    />
                ))}
            </div>
            
            <SmsTemplateModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSave={handleSave}
                templateToEdit={editingTemplate}
            />
            
            {templateToDelete && (
                <ConfirmationModal
                    isOpen={!!templateToDelete}
                    onClose={() => setTemplateToDelete(null)}
                    onConfirm={confirmDelete}
                    title="Delete SMS Template"
                    confirmText="Delete"
                    confirmVariant="danger"
                    icon="trash"
                >
                    <p>Are you sure you want to delete the template <strong className="text-slate-900 dark:text-white">"{templateToDelete.name}"</strong>?</p>
                </ConfirmationModal>
            )}
        </div>
    );
};

export default SmsTrainingLibrary;
