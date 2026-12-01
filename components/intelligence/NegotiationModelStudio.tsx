
import React, { useState, useEffect, useMemo } from 'react';
import { Icon } from '../Icon';
import { NegotiationModel } from '../../types';
import Tooltip from '../Tooltip';
import { useToast } from '../../hooks/useToast';
import ConfirmationModal from '../ConfirmationModal';
import { apiService } from '../../services/apiService';
import NegotiationModelView from './NegotiationModelView';
import NegotiationModelModal from './NegotiationModelModal';


const NegotiationStudioSkeleton = () => (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-pulse">
        <div className="lg:col-span-1 bg-slate-200 dark:bg-brand-secondary h-[500px] rounded-lg"></div>
        <div className="lg:col-span-2 bg-slate-200 dark:bg-brand-secondary h-[500px] rounded-lg"></div>
    </div>
);

const NegotiationModelStudio: React.FC = () => {
    const [models, setModels] = useState<NegotiationModel[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [selectedModelId, setSelectedModelId] = useState<string | null>(null);
    const [modelToEdit, setModelToEdit] = useState<NegotiationModel | 'new' | null>(null);
    const [modelToDelete, setModelToDelete] = useState<NegotiationModel | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const addToast = useToast();

    useEffect(() => {
        const loadModels = async () => {
            try {
                setIsLoading(true);
                const data = await apiService.getNegotiationModels();
                setModels(data);
                if (data.length > 0) {
                    setSelectedModelId(data[0].id);
                }
            } catch (err) {
                addToast('Failed to load negotiation models.', 'error');
            } finally {
                setIsLoading(false);
            }
        };
        loadModels();
    }, [addToast]);
    
    const filteredModels = useMemo(() => {
        return models.filter(m => 
            m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            (m.description && m.description.toLowerCase().includes(searchTerm.toLowerCase()))
        );
    }, [models, searchTerm]);

    const selectedModel = useMemo(() => models.find(m => m.id === selectedModelId), [selectedModelId, models]);

    // Ensure a model is always selected if possible
    useEffect(() => {
        if (selectedModelId && !models.some(m => m.id === selectedModelId)) {
            setSelectedModelId(models[0]?.id || null);
        }
    }, [models, selectedModelId]);

    const confirmDeleteModel = async () => {
        if (!modelToDelete || !modelToDelete.id) return;
        try {
            await apiService.deleteNegotiationModel(modelToDelete.id);
            const updatedModels = models.filter(m => m.id !== modelToDelete.id);
            setModels(updatedModels);
            addToast(`Model "${modelToDelete.name}" deleted successfully.`, 'success');
        } catch (err: any) {
            addToast(`Failed to delete model: ${err.message}`, 'error');
        } finally {
            setModelToDelete(null);
        }
    };

    const handleSaveModel = async (modelData: NegotiationModel) => {
        try {
            if (modelToEdit === 'new') {
                const { id, ...dataToCreate } = modelData;
                const newModel = await apiService.createNegotiationModel(dataToCreate);
                setModels(prev => [...prev, newModel]);
                setSelectedModelId(newModel.id);
                addToast(`Model "${newModel.name}" created!`, 'success');
            } else {
                const updatedModel = await apiService.updateNegotiationModel(modelData.id, modelData);
                setModels(prev => prev.map(m => (m.id === updatedModel.id ? updatedModel : m)));
                addToast(`Model "${updatedModel.name}" saved!`, 'success');
            }
        } catch (err: any) {
            addToast(`Failed to save model: ${err.message}`, 'error');
            throw err; // Re-throw to keep modal open
        }
    };

    if (isLoading) {
        return <NegotiationStudioSkeleton />;
    }

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-1 bg-white dark:bg-brand-secondary p-4 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white">DC Financial Guardrails</h3>
                    <div className="flex items-center gap-1">
                        <Tooltip content="Create a new negotiation model from scratch.">
                            <button onClick={() => setModelToEdit('new')} className="p-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 text-brand-accent">
                                <Icon name="plus-square" className="h-5 w-5" />
                            </button>
                        </Tooltip>
                    </div>
                </div>
                <div className="mb-4 relative">
                    <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input 
                        type="text" 
                        placeholder="Search models..." 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md py-1.5 pl-9 pr-3 text-sm text-slate-900 dark:text-white focus:ring-1 focus:ring-brand-accent focus:border-brand-accent" 
                    />
                </div>
                <div className="space-y-2">
                    {filteredModels.length === 0 && <p className="text-sm text-slate-500 text-center py-4">No models match.</p>}
                    {filteredModels.map(model => (
                        <button key={model.id} onClick={() => setSelectedModelId(model.id)} className={`w-full text-left p-3 rounded-lg transition-colors ${selectedModelId === model.id ? 'bg-sky-100 dark:bg-brand-accent/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}>
                            <p className={`font-semibold ${selectedModelId === model.id ? 'text-sky-700 dark:text-brand-accent' : 'text-slate-800 dark:text-white'}`}>{model.name}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{model.description}</p>
                        </button>
                    ))}
                </div>
            </div>
            <div className="lg:col-span-2">
                {!selectedModel ? (
                    <div className="flex items-center justify-center h-full text-center bg-white dark:bg-brand-secondary p-6 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50">
                        <div>
                            <Icon name="gavel" className="h-12 w-12 mx-auto text-slate-400" />
                            <p className="mt-2 font-semibold text-slate-600 dark:text-slate-300">Select a model to view or create a new one.</p>
                        </div>
                    </div>
                ) : (
                    <NegotiationModelView 
                        model={selectedModel}
                        onEdit={() => setModelToEdit(selectedModel)}
                        onDelete={() => setModelToDelete(selectedModel)}
                    />
                )}
            </div>
            
            <NegotiationModelModal
                isOpen={!!modelToEdit}
                onClose={() => setModelToEdit(null)}
                modelToEdit={modelToEdit}
                onSave={handleSaveModel}
            />

            {modelToDelete && (
                <ConfirmationModal
                    isOpen={!!modelToDelete}
                    onClose={() => setModelToDelete(null)}
                    onConfirm={confirmDeleteModel}
                    title="Delete Negotiation Model"
                    confirmText="Delete"
                    confirmVariant="danger"
                    icon="trash"
                >
                    <p>Are you sure you want to delete the model <strong className="text-slate-900 dark:text-white">"{modelToDelete.name}"</strong>? This could affect agents currently using it.</p>
                </ConfirmationModal>
            )}
        </div>
    );
};

export default NegotiationModelStudio;
