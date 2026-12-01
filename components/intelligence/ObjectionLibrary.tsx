
import React, { useEffect, useState } from 'react';
import { useToast } from '../../hooks/useToast';
import { apiService } from '../../services/apiService';
import { Objection, Playbook } from '../../types';
import ConfirmationModal from '../ConfirmationModal';
import { Icon } from '../Icon';

const OBJECTION_TYPES = {
    conversational: [
        "Stalls & Financial Hardship",
        "Disputes & Questioning Validity",
        "Emotional & Evasive Responses"
    ],
    regulatory: [
        "Refusals & Legal Challenges",
        "Third-Party & Scammer Defenses"
    ]
};

const objectionCategories = [...OBJECTION_TYPES.conversational, ...OBJECTION_TYPES.regulatory];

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

interface ObjectionCategoryProps {
    category: string;
    objections: Objection[];
    isExpanded: boolean;
    onToggle: () => void;
    onEdit: (obj: Objection) => void;
    onDelete: (obj: Objection) => void;
}

const ObjectionCategory: React.FC<ObjectionCategoryProps> = ({ category, objections, isExpanded, onToggle, onEdit, onDelete }) => {
    const isDcLocked = OBJECTION_TYPES.regulatory.includes(category);
    return (
    <div className={`bg-slate-50 dark:bg-brand-secondary/50 rounded-lg border ${isDcLocked ? 'border-red-500/30' : 'border-slate-200 dark:border-slate-700/50'}`}>
        <button onClick={onToggle} className="w-full flex items-center justify-between p-4">
            <div className="flex items-center gap-3">
                <h4 className="font-semibold text-slate-800 dark:text-white">{category}</h4>
                {isDcLocked && (
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-red-500/10 text-red-500 border border-red-500/20 flex items-center gap-1">
                        <Icon name="lock" className="h-3 w-3" /> Compliance Safety Gate
                    </span>
                )}
            </div>
            <div className="flex items-center gap-2">
                <span className="text-sm text-slate-500 dark:text-slate-400">{objections.length} objections</span>
                <Icon name="chevron-down" className={`h-5 w-5 text-slate-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
            </div>
        </button>
        {isExpanded && (
            <div className="p-4 border-t border-slate-200 dark:border-slate-700/50 space-y-3">
                {isDcLocked && (
                    <p className="text-xs text-red-500 font-medium mb-3">
                        If these critical phrases are detected, the Compliance Supervisor halts execution and flags the call for immediate review.
                    </p>
                )}
                {objections.map(obj => (
                    <div key={obj.id} className={`bg-white dark:bg-slate-800 p-3 rounded-md shadow-sm ${isDcLocked ? 'opacity-80' : ''}`}>
                        <div className="flex justify-between items-start">
                            <div>
                                <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                                    {obj.name}
                                    {isDcLocked && <Icon name="shield-alert" className="h-4 w-4 text-red-500" />}
                                </p>
                                <div className="flex flex-wrap gap-1 mt-1">
                                    {obj.keywords.map(kw => <span key={kw} className="text-xs bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded-full">{kw}</span>)}
                                </div>
                            </div>
                            <div className="flex items-center gap-1">
                                <button onClick={() => isDcLocked ? null : onEdit(obj)} className={`p-1.5 ${isDcLocked ? 'text-slate-300 cursor-not-allowed' : 'text-slate-500 hover:text-brand-accent'}`} disabled={isDcLocked}><Icon name={isDcLocked ? 'lock' : 'settings'} className="h-4 w-4"/></button>
                                <button onClick={() => isDcLocked ? null : onDelete(obj)} className={`p-1.5 ${isDcLocked ? 'text-slate-300 cursor-not-allowed' : 'text-slate-500 hover:text-brand-danger'}`} disabled={isDcLocked}><Icon name={isDcLocked ? 'lock' : 'trash'} className="h-4 w-4"/></button>
                            </div>
                        </div>
                        <div className={`mt-2 text-sm flex items-center gap-2 ${isDcLocked ? 'text-red-500' : 'text-sky-600 dark:text-sky-400'}`}>
                            <Icon name={isDcLocked ? 'shield-alert' : 'drip'} className="h-4 w-4"/>
                            <span>{isDcLocked ? 'DC Action Hook: Route to Compliance' : `Response Playbook: ${obj.linkedPlaybookName}`}</span>
                        </div>
                    </div>
                ))}
            </div>
        )}
    </div>
    );
};

const ObjectionLibrary: React.FC = () => {
    const [objections, setObjections] = useState<Objection[]>([]);
    const [playbooks, setPlaybooks] = useState<Playbook[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isFormModalOpen, setIsFormModalOpen] = useState(false);
    const [expandedCategories, setExpandedCategories] = useState<string[]>([objectionCategories[0]]);
    const [editingObjection, setEditingObjection] = useState<Objection | null>(null);
    const [objectionToDelete, setObjectionToDelete] = useState<Objection | null>(null);
    const addToast = useToast();

    const defaultFormState: Omit<Objection, 'id' | 'linkedPlaybookName' | 'keywords'> & { keywords: string } = {
        name: '',
        category: objectionCategories[0],
        keywords: '',
        linkedPlaybookId: playbooks[0]?.id || '',
        responseStrategy: 'empathetic_validation',
        keyTalkingPoints: [],
        escalationThreshold: 3,
        sentimentGoal: 'neutralize',
        bestPractices: [],
        exampleResponses: [],
    };
    
    const [formData, setFormData] = useState(defaultFormState);
    
    useEffect(() => {
        const loadData = async () => {
            try {
                setIsLoading(true);
                const [objectionsData, playbooksData] = await Promise.all([
                    apiService.getObjections(),
                    apiService.getPlaybooks()
                ]);
                setObjections(objectionsData);
                setPlaybooks(playbooksData);
            } catch (err) {
                addToast('Failed to load objection library data.', 'error');
            } finally {
                setIsLoading(false);
            }
        };
        loadData();
    }, [addToast]);

    useEffect(() => {
        if (isFormModalOpen) {
            if (editingObjection) {
                setFormData({
                    ...editingObjection,
                    keywords: editingObjection.keywords.join(', '),
                });
            }
        }
    }, [editingObjection, isFormModalOpen]);

    const handleFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };
    
    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        const playbook = playbooks.find(p => p.id === formData.linkedPlaybookId);
        if (!playbook) {
            addToast('Selected playbook not found.', 'error');
            return;
        }

        const { keywords, ...restOfFormData } = formData;
        const keywordsArray = keywords.split(',').map(k => k.trim()).filter(Boolean);

        const dataToSave = {
            ...restOfFormData,
            keywords: keywordsArray,
            linkedPlaybookName: playbook.name,
        };
        
        const originalObjections = [...objections];
        setIsFormModalOpen(false);

        try {
            if (editingObjection) {
                const updatedObjection = { ...dataToSave, id: editingObjection.id } as Objection;
                setObjections(objections.map(o => o.id === editingObjection.id ? updatedObjection : o)); // Optimistic update
                await apiService.saveObjections(objections.map(o => o.id === editingObjection.id ? updatedObjection : o));
            } else {
                const newObjection = { ...dataToSave, id: `temp_${Date.now()}` } as unknown as Objection;
                setObjections([newObjection, ...objections]); // Optimistic update
                await apiService.saveObjections([newObjection, ...objections]);
            }
            addToast(`Objection "${formData.name}" saved successfully!`, 'success');
            // Refetch to get real IDs from backend
            const freshData = await apiService.getObjections();
            setObjections(freshData);
        } catch (err) {
            addToast('Failed to save objection.', 'error');
            setObjections(originalObjections); // Rollback on error
        }
    };

    const handleEdit = (objection: Objection) => {
        setEditingObjection(objection);
        setIsFormModalOpen(true);
    };

    const confirmDeleteObjection = async () => {
        if (!objectionToDelete) return;
        
        const originalObjections = [...objections];
        const updatedObjections = objections.filter(o => o.id !== objectionToDelete.id);
        
        setObjections(updatedObjections); // Optimistic update
        setObjectionToDelete(null); // Close modal

        try {
            await apiService.saveObjections(updatedObjections);
            addToast(`Objection "${objectionToDelete.name}" deleted.`, 'success');
        } catch (err: any) {
            addToast(`Failed to delete objection: ${err.message}`, 'error');
            setObjections(originalObjections); // Rollback
        }
    };
    
    const toggleCategory = (category: string) => {
        setExpandedCategories(prev =>
            prev.includes(category)
                ? prev.filter(c => c !== category)
                : [...prev, category]
        );
    };

    const objectionsByCategory = objections.reduce((acc, obj) => {
        (acc[obj.category] = acc[obj.category] || []).push(obj);
        return acc;
    }, {} as Record<string, Objection[]>);

    const inputClass = "w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md placeholder:text-slate-500 text-slate-900 dark:text-white";

    if (isLoading) {
        return <LibrarySkeleton />;
    }

    return (
        <div>
            <div className="flex justify-between items-center mb-6">
                 <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Objection Library</h3>
                 <div className="flex items-center gap-2">
                    <button onClick={() => {setEditingObjection(null); setFormData(defaultFormState); setIsFormModalOpen(true);}} className="flex items-center gap-2 bg-brand-accent text-white font-semibold py-2 px-4 rounded-lg hover:bg-sky-500 transition-colors">
                        <Icon name="plus-square" className="h-5 w-5" /> Add New Objection
                    </button>
                 </div>
            </div>

            <div className="space-y-4">
                {objectionCategories.map(category => (
                     <ObjectionCategory
                        key={category}
                        category={category}
                        objections={objectionsByCategory[category] || []}
                        isExpanded={expandedCategories.includes(category)}
                        onToggle={() => toggleCategory(category)}
                        onEdit={handleEdit}
                        onDelete={setObjectionToDelete}
                    />
                ))}
            </div>

            {isFormModalOpen && (
                <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
                    <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-xl w-full max-w-lg border border-slate-200 dark:border-slate-700 flex flex-col">
                        <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-700">
                             <h2 className="text-xl font-bold text-slate-900 dark:text-white">{editingObjection ? 'Edit Objection' : 'Create New Objection'}</h2>
                             <button onClick={() => setIsFormModalOpen(false)} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white"><Icon name="x" className="h-6 w-6"/></button>
                        </div>
                        <form onSubmit={handleSave}>
                            <div className="p-6 space-y-4">
                                <div>
                                    <label htmlFor="name" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Objection Name</label>
                                    <input id="name" name="name" type="text" value={formData.name} onChange={handleFormChange} placeholder="e.g., I already paid this" className={inputClass} required />
                                </div>
                                <div>
                                    <label htmlFor="category" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Category</label>
                                    <select id="category" name="category" value={formData.category} onChange={handleFormChange} className={inputClass}>
                                        {objectionCategories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label htmlFor="keywords" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Detection Keywords</label>
                                    <textarea id="keywords" name="keywords" rows={3} value={formData.keywords} onChange={handleFormChange} placeholder="e.g., already paid, paid off, settled" className={inputClass} required />
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Comma-separated phrases the AI will listen for.</p>
                                </div>
                                 <div>
                                    <label htmlFor="linkedPlaybookId" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Response Playbook</label>
                                    <select id="linkedPlaybookId" name="linkedPlaybookId" value={formData.linkedPlaybookId} onChange={handleFormChange} className={inputClass}>
                                        {playbooks.map(pb => <option key={pb.id} value={pb.id}>{pb.name}</option>)}
                                    </select>
                                </div>
                            </div>
                            <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-4">
                                <button type="button" onClick={() => setIsFormModalOpen(false)} className="bg-slate-200 text-slate-800 dark:bg-slate-600 dark:text-white font-semibold py-2 px-4 rounded-lg">Cancel</button>
                                <button type="submit" className="bg-brand-accent text-white font-semibold py-2 px-4 rounded-lg">{editingObjection ? 'Save Changes' : 'Create Objection'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {objectionToDelete && (
                <ConfirmationModal
                    isOpen={!!objectionToDelete}
                    onClose={() => setObjectionToDelete(null)}
                    onConfirm={confirmDeleteObjection}
                    title="Delete Objection"
                    confirmText="Delete"
                    confirmVariant="danger"
                    icon="trash"
                >
                    <p>Are you sure you want to delete the objection <strong className="text-slate-900 dark:text-white">"{objectionToDelete.name}"</strong>? This action cannot be undone.</p>
                </ConfirmationModal>
            )}
        </div>
    );
};

export default ObjectionLibrary;
