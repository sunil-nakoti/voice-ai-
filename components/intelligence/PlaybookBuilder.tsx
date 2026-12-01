import React, { useState, useEffect } from 'react';
import { apiService } from '../../services/apiService';
import { useToast } from '../../hooks/useToast';
import { Icon } from '../Icon';
import PlaybookEditorModal from './PlaybookEditorModal';
import ReactFlowDefault from 'reactflow';
import * as ReactFlowLib from 'reactflow';
import 'reactflow/dist/style.css';
import CanvasNode from '../drip/CanvasNode';

const { ReactFlowProvider, Background, Controls, useReactFlow } = ReactFlowLib as any;

const FlowViewer: React.FC<{ nodes: any[]; edges: any[] }> = ({ nodes, edges }) => {
    const { fitView } = useReactFlow();
    const nodeTypes = React.useMemo(() => ({
        'start-call': CanvasNode, 'start-text': CanvasNode, 'missed-payment': CanvasNode,
        'delay': CanvasNode, 'sms': CanvasNode, 'mini-miranda': CanvasNode, 'voicemail-drop': CanvasNode,
        'handle-objection': CanvasNode, 'payment-negotiation': CanvasNode, 'follow-up-call': CanvasNode,
        'follow-up-sms': CanvasNode, 'decision': CanvasNode, 'tag-crm': CanvasNode, 'webhook': CanvasNode,
        'schedule': CanvasNode, 'end': CanvasNode, 'wait': CanvasNode, 'email': CanvasNode, 'call': CanvasNode,
    }), []);
    React.useEffect(() => {
        const t = setTimeout(() => fitView({ padding: 0.2, duration: 300 }), 50);
        return () => clearTimeout(t);
    }, [nodes, fitView]);
    return (
        <ReactFlowDefault
            nodes={nodes} edges={edges} nodeTypes={nodeTypes}
            nodesDraggable={false} nodesConnectable={false}
            proOptions={{ hideAttribution: true }}
        >
            <Background gap={15} size={1} />
            <Controls showInteractive={false} />
        </ReactFlowDefault>
    );
};

const PlaybookViewModal: React.FC<{ playbook: any; onClose: () => void }> = ({ playbook, onClose }) => (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
        <div className="bg-white dark:bg-brand-secondary rounded-2xl shadow-2xl w-full max-w-6xl h-[85vh] flex flex-col border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-700/50">
                <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">{playbook.name}</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {playbook.nodes?.length || 0} nodes · {playbook.edges?.length || 0} connections · {playbook.status}
                    </p>
                </div>
                <button onClick={onClose} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-colors">
                    <Icon name="x" className="h-5 w-5 text-slate-500" />
                </button>
            </div>
            <div className="flex-1 overflow-hidden p-4">
                <ReactFlowProvider>
                    <FlowViewer nodes={playbook.nodes || []} edges={playbook.edges || []} />
                </ReactFlowProvider>
            </div>
        </div>
    </div>
);

const PlaybookBuilder: React.FC = () => {
    const [playbooks, setPlaybooks] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [showEditor, setShowEditor] = useState(false);
    const [showPreview, setShowPreview] = useState(false);
    const [selectedPlaybook, setSelectedPlaybook] = useState<any>(null);
    const [agents, setAgents] = useState<any[]>([]);
    const [negotiationModels, setNegotiationModels] = useState<any[]>([]);
    const addToast = useToast();

    const load = async () => {
        try {
            setLoading(true);
            const [data, agentsData, modelsData] = await Promise.all([
                apiService.getPlaybooks(),
                apiService.getAgents(),
                apiService.getNegotiationModels(),
            ]);
            setPlaybooks(data || []);
            setAgents(agentsData || []);
            setNegotiationModels(modelsData || []);
        } catch (e: any) {
            addToast('Failed to load playbooks', 'error');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { load(); }, []);

    const handleDelete = async (id: string) => {
        try {
            await apiService.deletePlaybook(id);
            setPlaybooks(prev => prev.filter(p => p.id !== id));
            addToast('Playbook deleted', 'success');
        } catch (e: any) {
            addToast('Failed to delete playbook', 'error');
        }
    };

    const handleSave = async (data: any) => {
        try {
            if (selectedPlaybook?.id) {
                const updated = await apiService.updatePlaybook(selectedPlaybook.id, data);
                setPlaybooks(prev => prev.map(p => p.id === updated.id ? updated : p));
                addToast('Playbook updated', 'success');
            } else {
                const created = await apiService.createPlaybook(data);
                setPlaybooks(prev => [created, ...prev]);
                addToast('Playbook created', 'success');
            }
            setShowEditor(false);
            setSelectedPlaybook(null);
        } catch (e: any) {
            addToast('Failed to save playbook', 'error');
        }
    };

    if (loading) return <div className="animate-pulse h-96 bg-slate-200 dark:bg-brand-secondary rounded-lg"></div>;

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <div>
                    <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Playbooks</h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400">{playbooks.length} playbooks</p>
                </div>
                <button onClick={() => { setSelectedPlaybook(null); setShowEditor(true); }}
                    className="flex items-center gap-2 px-4 py-2 bg-brand-accent text-white rounded-lg hover:bg-sky-600 transition-colors text-sm font-medium">
                    <Icon name="plus-square" className="h-4 w-4" />
                    New Playbook
                </button>
            </div>

            {playbooks.length === 0 ? (
                <div className="text-center py-16 bg-white dark:bg-brand-secondary rounded-lg border border-slate-200 dark:border-slate-700/50">
                    <Icon name="git-branch" className="h-12 w-12 mx-auto text-slate-400 mb-3" />
                    <p className="text-slate-500 dark:text-slate-400">No playbooks yet.</p>
                    <button onClick={() => { setSelectedPlaybook(null); setShowEditor(true); }}
                        className="mt-3 text-brand-accent hover:underline text-sm">
                        Create your first playbook
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {playbooks.map(p => (
                        <div key={p.id} className="bg-white dark:bg-brand-secondary p-4 rounded-lg border border-slate-200 dark:border-slate-700/50 hover:border-brand-accent/50 transition-colors">
                            <div className="flex justify-between items-start mb-3">
                                <div className="flex-1 min-w-0">
                                    <h3 className="font-semibold text-slate-900 dark:text-white truncate">{p.name}</h3>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                        {p.nodes?.length || 0} nodes · {p.edges?.length || 0} connections
                                    </p>
                                </div>
                                <span className={`text-xs px-2 py-0.5 rounded-full ml-2 ${p.status === 'active' ? 'bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}`}>
                                    {p.status || 'draft'}
                                </span>
                            </div>
                            {p.description && (
                                <p className="text-sm text-slate-600 dark:text-slate-400 mb-3 line-clamp-2">{p.description}</p>
                            )}
                            <div className="flex gap-2 mt-3">
                                <button onClick={() => { setSelectedPlaybook(p); setShowPreview(true); }}
                                    className="flex-1 text-xs py-1.5 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors">
                                    Preview
                                </button>
                                <button onClick={() => { setSelectedPlaybook(p); setShowEditor(true); }}
                                    className="flex-1 text-xs py-1.5 bg-brand-accent/10 text-brand-accent rounded hover:bg-brand-accent/20 transition-colors">
                                    Edit
                                </button>
                                <button onClick={() => handleDelete(p.id)}
                                    className="text-xs py-1.5 px-2 bg-red-50 dark:bg-red-500/10 text-red-500 rounded hover:bg-red-100 dark:hover:bg-red-500/20 transition-colors">
                                    <Icon name="trash" className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {showEditor && (
                <PlaybookEditorModal
                    playbook={selectedPlaybook}
                    agents={agents}
                    negotiationModels={negotiationModels}
                    onClose={() => { setShowEditor(false); setSelectedPlaybook(null); }}
                    onSave={handleSave}
                />
            )}

            {showPreview && selectedPlaybook && (
                <PlaybookViewModal
                    playbook={selectedPlaybook}
                    onClose={() => { setShowPreview(false); setSelectedPlaybook(null); }}
                />
            )}
        </div>
    );
};

export default PlaybookBuilder;
