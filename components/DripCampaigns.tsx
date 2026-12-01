
import React, { useState, useCallback, useEffect } from 'react';
import * as ReactFlowLib from 'reactflow';
import { CanvasNodeData, NodeData, Playbook, NodeType, NegotiationModel } from '../types.ts';
import DraggableNodeSource from './drip/DraggableNodeSource.tsx';
import WorkflowCanvas from './drip/WorkflowCanvas.tsx';
import SettingsPanel from './drip/SettingsPanel.tsx';
import { Icon } from '../Icon.tsx';
import { apiService } from '../../services/apiService.ts';

// Workaround for ReactFlow export issues in some TS environments
const { ReactFlowProvider, useNodesState, useEdgesState, addEdge, useReactFlow } = ReactFlowLib as any;
type Connection = any;
type Edge = any;
type Node = any;

const nodeSources: NodeData[] = [
    { type: 'start', label: 'Start Trigger', icon: 'arrow-right', settings: {} },
    { type: 'wait', label: 'Wait Period', icon: 'wait', settings: { duration: '1', unit: 'days' } },
    { type: 'sms', label: 'Send SMS', icon: 'sms', settings: { message: '' } },
    { type: 'email', label: 'Send Email', icon: 'email', settings: { subject: '', body: '' } },
    { type: 'call', label: 'Make AI Call', icon: 'call', settings: { script: '' } },
    { type: 'webhook', label: 'Webhook / API', icon: 'webhook', settings: { url: '' } },
    { type: 'end', label: 'End Campaign', icon: 'check', settings: {} },
];

let idCounter = 0;
const getId = () => `dndnode_${Date.now()}_${idCounter++}`;

const DripCampaignsComponent: React.FC = () => {
    const [playbookName, setPlaybookName] = useState('New Drip Campaign');
    const [nodes, setNodes, onNodesChange] = useNodesState([]);
    const [edges, setEdges, onEdgesChange] = useEdgesState([]);
    const [negotiationModels, setNegotiationModels] = useState<NegotiationModel[]>([]);
    const { screenToFlowPosition } = useReactFlow();

    useEffect(() => {
        apiService.getNegotiationModels()
            .then(data => setNegotiationModels(data || []))
            .catch(err => console.error("Failed to fetch negotiation models:", err));
    }, []);


    const handleSave = async () => {
        const playbookToSave: Omit<Playbook, 'id' | 'agentId'> = {
            name: playbookName,
            nodes: nodes.map((n: any) => ({ id: n.id, type: n.type as NodeType, position: n.position, data: n.data })),
            edges: edges,
        };
        try {
            await apiService.createPlaybook({ ...playbookToSave, agentId: '' });
            console.log("Saved drip campaign successfully.");
        } catch (err) {
            console.error("Failed to save drip campaign:", err);
        }
    };
    
    const onConnect = useCallback((params: Edge | Connection) => setEdges((eds: any) => addEdge(params, eds)), [setEdges]);

    const onDragOver = useCallback((event: React.DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
    }, []);

    const onDrop = useCallback((event: React.DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        const type = event.dataTransfer.getData('application/reactflow');
        const nodeSourceData = JSON.parse(event.dataTransfer.getData('application/json'));
        if (typeof type === 'undefined' || !type) return;

        const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
        const newNode: Node = {
            id: getId(),
            type,
            position,
            data: { ...nodeSourceData },
        };
        setNodes((nds: any) => nds.concat(newNode));
    }, [screenToFlowPosition, setNodes]);


    return (
        <div className="flex h-[calc(100vh-160px)] gap-6">
            <div className="w-64 bg-white dark:bg-brand-secondary p-4 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50 flex flex-col">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">Workflow Nodes</h3>
                <div className="space-y-2">
                    {nodeSources.map(node => (
                        <DraggableNodeSource key={node.type} nodeData={node} />
                    ))}
                </div>
                <div className="mt-auto text-center p-2 bg-slate-100 dark:bg-slate-800/50 rounded-md">
                     <p className="text-xs text-slate-500 dark:text-slate-400">Drag nodes onto the canvas to build your campaign.</p>
                </div>
            </div>

            <WorkflowCanvas 
                playbookName={playbookName}
                onNameChange={setPlaybookName}
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                onDrop={onDrop}
                onDragOver={onDragOver}
                setNodes={setNodes}
                setEdges={setEdges}
                negotiationModels={negotiationModels}
            />
        </div>
    );
};


const DripCampaigns: React.FC = () => {
    return (
        <ReactFlowProvider>
            <DripCampaignsComponent />
        </ReactFlowProvider>
    );
};

export default DripCampaigns;
