
import React, { useState, useCallback, useMemo, useEffect } from 'react';
import ReactFlowDefault from 'reactflow';
import * as ReactFlowLib from 'reactflow';
import 'reactflow/dist/style.css';
import { CanvasNodeData, NegotiationModel } from '../../types.ts';
import CanvasNode from './CanvasNode.tsx';
import SettingsPanel from './SettingsPanel.tsx';

// Workaround for ReactFlow export issues
const { Controls, Background, addEdge } = ReactFlowLib as any;
type Node = any;
type Edge = any;
type OnNodesChange = any;
type OnEdgesChange = any;
type OnConnect = any;
type Connection = any;
type NodeTypes = any;

interface WorkflowCanvasProps {
    playbookName: string;
    onNameChange: (newName: string) => void;
    nodes: Node[];
    edges: Edge[];
    onNodesChange: OnNodesChange;
    onEdgesChange: OnEdgesChange;
    onConnect: OnConnect;
    onDrop: (event: React.DragEvent<HTMLDivElement>) => void;
    onDragOver: (event: React.DragEvent<HTMLDivElement>) => void;
    setNodes: React.Dispatch<React.SetStateAction<Node[]>>;
    setEdges: React.Dispatch<React.SetStateAction<Edge[]>>;
    negotiationModels: NegotiationModel[];
}

const WorkflowCanvas: React.FC<WorkflowCanvasProps> = (props) => {
    const { 
        playbookName, onNameChange,
        nodes, edges, onNodesChange, onEdgesChange, 
        onConnect, onDrop, onDragOver,
        setNodes, setEdges,
        negotiationModels
    } = props;
    
    const [selectedNode, setSelectedNode] = useState<Node | null>(null);
    const [isEditingName, setIsEditingName] = useState(false);
    const [nameInputValue, setNameInputValue] = useState(playbookName);

    useEffect(() => {
        setNameInputValue(playbookName);
    }, [playbookName]);

    const onNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
        setSelectedNode(node);
    }, []);

    const onPaneClick = useCallback(() => {
        setSelectedNode(null);
        setIsEditingName(false);
    }, []);
    
    const updateNodeSettings = useCallback((nodeId: string, newSettings: any) => {
        setNodes((nds: any[]) =>
            nds.map(node =>
                node.id === nodeId 
                    ? { ...node, data: { ...node.data, settings: { ...(node.data.settings || {}), ...newSettings } } } 
                    : node
            )
        );
        setSelectedNode((prev: any) => 
            prev && prev.id === nodeId 
                ? { ...prev, data: { ...prev.data, settings: { ...(prev.data.settings || {}), ...newSettings } } }
                : prev
        );
    }, [setNodes]);

    const deleteSelectedNode = () => {
        if (selectedNode) {
            setNodes((nds: any[]) => nds.filter(n => n.id !== selectedNode.id));
            setEdges((eds: any[]) => eds.filter(e => e.source !== selectedNode.id && e.target !== selectedNode.id));
            setSelectedNode(null);
        }
    };
    
    const nodeTypes: NodeTypes = useMemo(() => ({
        'start-call': CanvasNode, 'start-text': CanvasNode, 'missed-payment': CanvasNode,
        'delay': CanvasNode, 'sms': CanvasNode, 'mini-miranda': CanvasNode, 'voicemail-drop': CanvasNode,
        'handle-objection': CanvasNode, 'payment-negotiation': CanvasNode, 'follow-up-call': CanvasNode,
        'follow-up-sms': CanvasNode, 'decision': CanvasNode, 'tag-crm': CanvasNode, 'webhook': CanvasNode,
        'end': CanvasNode,
        'start': CanvasNode, 'wait': CanvasNode, 'email': CanvasNode, 'call': CanvasNode,
    }), []);
        
    const handleNameBlur = () => {
        setIsEditingName(false);
        onNameChange(nameInputValue);
    };

    return (
        <div className="flex-1 flex h-full">
            <div className="flex-1 relative bg-white dark:bg-brand-secondary rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50 overflow-hidden">
                <div className="absolute top-0 left-0 p-4 z-10 w-full bg-gradient-to-b from-white dark:from-brand-secondary via-white/80 dark:via-brand-secondary/80 to-transparent">
                     {isEditingName ? (
                        <input
                            type="text"
                            value={nameInputValue}
                            onChange={(e) => setNameInputValue(e.target.value)}
                            onBlur={handleNameBlur}
                            onKeyDown={(e) => e.key === 'Enter' && handleNameBlur()}
                            className="text-lg font-bold bg-transparent border-b-2 border-brand-accent text-slate-900 dark:text-white outline-none"
                            autoFocus
                        />
                    ) : (
                        <h3 onDoubleClick={() => setIsEditingName(true)} className="text-lg font-bold text-slate-900 dark:text-white cursor-pointer">
                            {nameInputValue}
                        </h3>
                    )}
                </div>
                <ReactFlowDefault
                    nodes={nodes}
                    edges={edges}
                    onNodesChange={onNodesChange}
                    onEdgesChange={onEdgesChange}
                    onConnect={onConnect}
                    onDrop={onDrop}
                    onDragOver={onDragOver}
                    onNodeClick={onNodeClick}
                    onPaneClick={onPaneClick}
                    nodeTypes={nodeTypes}
                    fitView
                    className="bg-slate-200 dark:bg-slate-900/50"
                >
                    <Background gap={15} size={1} />
                    <Controls />
                </ReactFlowDefault>
            </div>
            <div className="w-80 ml-6">
                 <SettingsPanel 
                    key={selectedNode?.id}
                    selectedNode={selectedNode}
                    updateNodeSettings={updateNodeSettings}
                    onDelete={deleteSelectedNode}
                    negotiationModels={negotiationModels}
                />
            </div>
        </div>
    );
};

export default WorkflowCanvas;
