
import React from 'react';
import ReactFlowDefault from 'reactflow';
import * as ReactFlowLib from 'reactflow';
import 'reactflow/dist/style.css';
import { Icon } from '../Icon';
import CanvasNode from '../drip/CanvasNode';
import { CanvasNodeData } from '../../types';

// Workaround for ReactFlow export issues
const { ReactFlowProvider, Background, useReactFlow, Controls } = ReactFlowLib as any;
type Node = any;
type Edge = any;

interface PlaybookPreviewModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    playbookData: {
        name: string;
        nodes: Node[];
        edges: Edge[];
    } | null;
    isCreating: boolean;
}

const ReadOnlyViewer: React.FC<{ nodes: Node[], edges: Edge[] }> = ({ nodes, edges }) => {
    const { fitView } = useReactFlow();

    const nodeTypes = React.useMemo(() => ({
        'start-call': CanvasNode, 'start-text': CanvasNode, 'missed-payment': CanvasNode,
        'delay': CanvasNode, 'sms': CanvasNode, 'mini-miranda': CanvasNode, 'voicemail-drop': CanvasNode,
        'handle-objection': CanvasNode, 'payment-negotiation': CanvasNode, 'follow-up-call': CanvasNode,
        'follow-up-sms': CanvasNode, 'decision': CanvasNode, 'tag-crm': CanvasNode, 'webhook': CanvasNode,
        'schedule': CanvasNode, 'end': CanvasNode, 'wait': CanvasNode, 'email': CanvasNode, 'call': CanvasNode,
    }), []);

    React.useEffect(() => {
        const timer = setTimeout(() => fitView({ padding: 0.2, duration: 250 }), 10);
        return () => clearTimeout(timer);
    }, [nodes, fitView]);

    return (
        <div className="w-full h-full bg-slate-200 dark:bg-slate-900/50 rounded-lg border border-slate-300 dark:border-slate-600">
             <ReactFlowDefault
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                nodesDraggable={false}
                nodesConnectable={false}
                proOptions={{ hideAttribution: true }}
            >
                <Background gap={15} size={1} />
                <Controls showInteractive={false} />
            </ReactFlowDefault>
        </div>
    );
};

const PlaybookPreviewModal: React.FC<PlaybookPreviewModalProps> = ({ isOpen, onClose, onConfirm, playbookData, isCreating }) => {
    if (!isOpen || !playbookData) return null;

    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-xl w-full max-w-6xl h-[85vh] border border-slate-200 dark:border-slate-700 flex flex-col animate-fade-in-down">
                <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-700 flex-shrink-0">
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <Icon name="brain-circuit" className="h-6 w-6 text-brand-accent" />
                            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Generated Playbook Preview</h2>
                        </div>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            Review the workflow generated from <span className="font-semibold text-slate-800 dark:text-white">{playbookData.name}</span>
                        </p>
                    </div>
                    <button onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white">
                        <Icon name="x" className="h-6 w-6" />
                    </button>
                </div>

                <div className="flex-1 p-4 overflow-hidden flex flex-col">
                    <ReactFlowProvider>
                        <ReadOnlyViewer nodes={playbookData.nodes} edges={playbookData.edges} />
                    </ReactFlowProvider>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-4 flex-shrink-0">
                    <button onClick={onClose} className="bg-slate-200 text-slate-800 dark:bg-slate-600 dark:text-white font-semibold py-2 px-4 rounded-lg hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors">
                        Cancel
                    </button>
                    <button onClick={onConfirm} disabled={isCreating} className="bg-brand-accent text-white font-semibold py-2 px-4 rounded-lg hover:bg-sky-500 transition-colors flex items-center gap-2 disabled:opacity-50">
                        {isCreating && <Icon name="spinner" className="h-4 w-4 animate-spin" />}
                        {isCreating ? 'Creating...' : 'Confirm & Create Playbook'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default PlaybookPreviewModal;
