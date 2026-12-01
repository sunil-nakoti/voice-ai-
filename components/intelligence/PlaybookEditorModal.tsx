
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import ReactFlowDefault from 'reactflow';
import * as ReactFlowLib from 'reactflow';
import 'reactflow/dist/style.css';

import { Playbook, NodeData, CanvasNodeData, NodeType, AIAgentProfile, NegotiationModel } from '../../types';
import { apiService } from '../../services/apiService';
import { useToast } from '../../hooks/useToast';
import { Icon } from '../Icon';
import DraggableNodeSource from '../drip/DraggableNodeSource';
import SettingsPanel from '../drip/SettingsPanel';
import CanvasNode from '../drip/CanvasNode';
import PlaybookSuggestionModal from './PlaybookSuggestionModal';
import { PlaybookSuggestion } from '../../services/geminiService';
import AIGenerateModal from './AIGenerateModal';
import Tooltip from '../Tooltip';
import usePlaybookStore from '../../hooks/usePlaybookStore';
import CampaignSimulationModal from '../CampaignSimulationModal';

// Workaround for ReactFlow export issues
const { ReactFlowProvider, Background, useReactFlow, Controls, addEdge, MiniMap } = ReactFlowLib as any;
type Node<T = any> = any;
type Edge = any;
type Connection = any;
type NodeTypes = any;

// --- Configuration ---

const nodeSources: NodeData[] = [
    { type: 'start-call', label: 'Start Call', icon: 'call', settings: { openingMessage: 'Hello, may I speak with {debtor.fullname}?' } },
    { type: 'start-text', label: 'Start Text', icon: 'sms', settings: { message: 'Hello {debtor.fullname}, this is a message from...' } },
    { type: 'missed-payment', label: 'Missed Payment', icon: 'calendar', settings: { actions: [] } },
    { type: 'delay', label: 'Delay', icon: 'wait', settings: { duration: '1', unit: 'days' } },
    { type: 'wait', label: 'Wait Period', icon: 'wait', settings: { duration: '1', unit: 'days' } },
    { type: 'sms', label: 'Send SMS', icon: 'sms', settings: { message: '', replyKeywords: '' } },
    { type: 'email', label: 'Send Email', icon: 'email', settings: { campaignGoal: 'Initial Outreach', subject: '', body: '' } },
    { type: 'schedule', label: 'Schedule Action', icon: 'calendar-plus', settings: { scheduleTime: 'in 5 seconds', action: 'call' } },
    { type: 'follow-up-call', label: 'Follow-Up Call', icon: 'phone', settings: { openingMessage: 'This is a follow-up call regarding your account. May I speak with {debtor.fullname}?' } },
    { type: 'follow-up-sms', label: 'Follow-Up SMS', icon: 'sms', settings: { message: 'Following up on our conversation...', replyKeywords: '' } },
    // [Hydrogen 4] Original mini-miranda default was debt-collection disclosure
    { type: 'mini-miranda', label: 'Deliver Disclosure', icon: 'gavel', settings: { message: 'This call or message may be recorded for quality assurance and compliance purposes. Reply STOP to opt out.' } },
    { type: 'voicemail-drop', label: 'Voicemail Drop', icon: 'volume-2', settings: { message: 'Please return our call...' } },
    { type: 'handle-objection', label: 'Handle Objection', icon: 'shield-check', settings: {} },
    { type: 'payment-negotiation', label: 'Payment Negotiation', icon: 'gavel', settings: { negotiationModelId: '' } },
    { type: 'decision', label: 'Decision / Branch', icon: 'git-branch', settings: { condition: '' } },
    { type: 'tag-crm', label: 'Tag / Update CRM', icon: 'tag', settings: { crmField: '', crmValue: '' } },
    { type: 'webhook', label: 'Webhook / API', icon: 'webhook', settings: { url: '' } },
    { type: 'end', label: 'End Playbook', icon: 'check', settings: {} },
];


let idCounter = 0;
const getId = () => `dndnode_${Date.now()}_${idCounter++}`;

interface PlaybookEditorModalProps {
    playbook: Playbook | null;
    agents: AIAgentProfile[];
    onSave: (playbookData: Playbook) => Promise<void>;
    onClose: () => void;
    negotiationModels: NegotiationModel[];
}

const EditorComponent: React.FC<PlaybookEditorModalProps> = ({ playbook, agents, onSave, onClose, negotiationModels }) => {
    const { nodes, edges, onNodesChange, onEdgesChange, setNodes, setEdges, addNode, updateNodeSettings, undo, redo, past, future, setInitialState } = usePlaybookStore();
    const [playbookName, setPlaybookName] = useState('');
    const [assignedAgentId, setAssignedAgentId] = useState<string>('');
    const [selectedNode, setSelectedNode] = useState<Node<CanvasNodeData['data']> | null>(null);
    const [settingsPanelKey, setSettingsPanelKey] = useState(0);

    const [isSaving, setIsSaving] = useState(false);
    const [isGenerating, setIsGenerating] = useState(false);
    const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
    const [suggestion, setSuggestion] = useState<(PlaybookSuggestion & { name: string }) | null>(null);
    const [isSuggestionModalOpen, setIsSuggestionModalOpen] = useState(false);
    const [isImproving, setIsImproving] = useState(false);
    const [isSimulationModalOpen, setIsSimulationModalOpen] = useState(false);

    const { screenToFlowPosition, fitView } = useReactFlow();
    const addToast = useToast();

    useEffect(() => {
        if (playbook) {
            setPlaybookName(playbook.name);
            setAssignedAgentId(playbook.agentId || '');
            setInitialState({ nodes: playbook.nodes as Node<CanvasNodeData['data']>[], edges: playbook.edges });
        } else { // New playbook
            const zephyrAgent = agents.find(a => a.name === 'Zephyr');
            setPlaybookName('');
            setAssignedAgentId(zephyrAgent?.id || agents.find((a: any) => a.role === 'Collector')?.id || agents[0]?.id || '');

            const startNode = nodeSources.find(n => n.type === 'missed-payment')!;
            const delayNode = nodeSources.find(n => n.type === 'delay')!;
            const smsFollowUp = nodeSources.find(n => n.type === 'follow-up-sms')!;
            const emailNode = nodeSources.find(n => n.type === 'email')!;
            const decisionNode = nodeSources.find(n => n.type === 'decision')!;
            const endNode = nodeSources.find(n => n.type === 'end')!;

            const initialNodes: Node<CanvasNodeData['data']>[] = [
                { id: 'start-1', type: 'missed-payment', data: { ...startNode, label: 'Trigger: Missed Payment' }, position: { x: 50, y: 250 } },
                { id: 'delay-1', type: 'delay', data: { ...delayNode, label: 'Wait 1 Day', settings: { duration: '1', unit: 'days' } }, position: { x: 250, y: 250 } },
                { id: 'sms-1', type: 'follow-up-sms', data: { ...smsFollowUp, label: 'Send SMS', settings: { message: 'Hello {debtor.fullname}, this is a follow-up regarding your account with {branding.companyName}. Please contact us at {branding.phoneNumber}.', replyKeywords: '' } }, position: { x: 450, y: 250 } },
                { id: 'email-1', type: 'email', data: { ...emailNode, label: 'Send Email', settings: { campaignGoal: 'Payment Reminder', subject: 'Account Notice - {debtor.accountnumber}', body: 'Dear {debtor.fullname},\n\nYour account with {branding.companyName} has a balance of {debtor.currentbalance}.\n\nPlease contact us at {branding.phoneNumber} to resolve this matter.\n\nThank you.' } }, position: { x: 650, y: 250 } },
                { id: 'decision-1', type: 'decision', data: { ...decisionNode, label: 'Replied?', settings: { condition: 'replied' } }, position: { x: 900, y: 250 } },
                { id: 'end-1', type: 'end', data: { ...endNode, label: 'End' }, position: { x: 1100, y: 150 } },
                { id: 'end-2', type: 'end', data: { ...endNode, label: 'End' }, position: { x: 1100, y: 350 } },
            ];

            const initialEdges: Edge[] = [
                { id: 'e-start-delay', source: 'start-1', target: 'delay-1' },
                { id: 'e-delay-sms', source: 'delay-1', target: 'sms-1' },
                { id: 'e-sms-email', source: 'sms-1', target: 'email-1' },
                { id: 'e-email-decision', source: 'email-1', target: 'decision-1' },
                { id: 'e-decision-end', source: 'decision-1', target: 'end-1', sourceHandle: 'yes' },
                { id: 'e-decision-end2', source: 'decision-1', target: 'end-2', sourceHandle: 'no' },
            ];

            setInitialState({
                nodes: initialNodes,
                edges: initialEdges
            });
        }
    }, [playbook, agents, setInitialState]);

    useEffect(() => {
        const timeout = setTimeout(() => fitView({ padding: 0.2 }), 100);
        return () => clearTimeout(timeout);
    }, [nodes.length, fitView]);

    const onNodeClick = useCallback((_: React.MouseEvent, node: Node<CanvasNodeData['data']>) => {
        setSelectedNode(node);
        setSettingsPanelKey(k => k + 1);
    }, []);

    const savePlaybookData = async (status: 'draft' | 'published') => {
        if (!playbookName.trim()) {
            addToast('Playbook name is required.', 'error');
            throw new Error('Playbook name required.');
        }
        setIsSaving(true);
        try {
            const validNodeIds = new Set(nodes.map((n: any) => n.id));
            const cleanEdges = edges.filter((e: any) => validNodeIds.has(e.source) && validNodeIds.has(e.target));

            const playbookData: Playbook = {
                id: playbook?.id || `playbook_${Date.now()}`,
                name: playbookName.trim(),
                agentId: assignedAgentId,
                nodes: nodes.map((n: any) => ({ id: n.id, type: n.type as NodeType, position: n.position, data: n.data })),
                edges: cleanEdges,
                status,
            };
            await onSave(playbookData);
        } finally {
            setIsSaving(false);
        }
    };

    const handleSaveAndClose = async () => {
        try {
            await savePlaybookData('published');
            onClose();
        } catch (error) {
            console.error("Save & Close failed:", error);
        }
    };

    const handleSaveDraft = async () => {
        try {
            await savePlaybookData('draft');
            addToast('Draft saved successfully!', 'success');
        } catch (error) {
            console.error("Save Draft failed:", error);
        }
    };

    const handleGenerateWorkflow = async (prompt: string) => {
        setIsGenerateModalOpen(false);
        setIsGenerating(true);
        try {
            const agent = agents.find(a => a.id === assignedAgentId);
            let augmentedPrompt = prompt;

            if (agent) {
                const persona = agent.configuration.basePersona;
                augmentedPrompt = `Design a playbook for an AI agent with an '${persona}' persona. The user's specific goal is: "${prompt}"`;
            }

            const result = await apiService.generatePlaybookWorkflow(augmentedPrompt, nodeSources);
            setSuggestion(result);
            setIsSuggestionModalOpen(true);
        } catch (error: any) {
            addToast(`AI Generation failed: ${error.message}`, 'error');
        } finally { setIsGenerating(false); }
    };

    const handleSuggestImprovements = async () => {
        setIsImproving(true);
        try {
            const result = await apiService.suggestPlaybookImprovements(nodes, edges, nodeSources);
            // The API now returns the COMPLETE graph in newNodes/newEdges, merging existing + new.
            setSuggestion({
                name: playbookName,
                reasoning: result.reasoning,
                newNodes: result.newNodes,
                newEdges: result.newEdges
            });
            setIsSuggestionModalOpen(true);
        } catch (error: any) {
            addToast(`Suggestion failed: ${error.message}`, 'error');
        } finally {
            setIsImproving(false);
        }
    };

    const handleApplySuggestion = (appliedSuggestion: PlaybookSuggestion & { name: string }) => {
        // Whether generating from scratch or improving, we now replace the entire graph 
        // because the backend service returns the complete, connected workflow.
        setPlaybookName(appliedSuggestion.name || playbookName);
        setNodes(appliedSuggestion.newNodes as Node[]);
        setEdges(appliedSuggestion.newEdges as Edge[]);

        setIsSuggestionModalOpen(false);
        addToast('AI suggestion applied to canvas.', 'info');
    };

    const isValidConnection = useCallback((connection: Connection): boolean => {
        if (connection.source === connection.target) {
            addToast("Cannot connect a node to itself.", "warning");
            return false;
        }
        return true;
    }, [addToast]);

    const onConnect = useCallback((params: Edge | Connection) => {
        const newEdge = { ...params, id: `e-${params.source}-${params.target}` };
        setEdges(addEdge(newEdge, edges));
    }, [setEdges, edges]);

    const onDragOver = useCallback((event: React.DragEvent<HTMLDivElement>) => { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; }, []);

    const onDrop = useCallback((event: React.DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        const type = event.dataTransfer.getData('application/reactflow') as NodeType;
        const nodeSourceData = JSON.parse(event.dataTransfer.getData('application/json'));
        if (!type) return;
        const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
        addNode({ id: getId(), type, position, data: { ...nodeSourceData } });
    }, [screenToFlowPosition, addNode]);

    const deleteSelectedNode = () => {
        if (selectedNode) {
            onNodesChange([{ type: 'remove', id: selectedNode.id }]);
            setSelectedNode(null);
        }
    };

    const nodeTypes: NodeTypes = useMemo(() => ({
        'start-call': CanvasNode, 'start-text': CanvasNode, 'missed-payment': CanvasNode,
        'delay': CanvasNode, 'sms': CanvasNode, 'mini-miranda': CanvasNode, 'voicemail-drop': CanvasNode,
        'handle-objection': CanvasNode, 'payment-negotiation': CanvasNode, 'follow-up-call': CanvasNode,
        'follow-up-sms': CanvasNode, 'decision': CanvasNode, 'tag-crm': CanvasNode, 'webhook': CanvasNode,
        'schedule': CanvasNode, 'end': CanvasNode, 'wait': CanvasNode, 'email': CanvasNode, 'call': CanvasNode,
    }), []);

    return (
        <>
            <div className="flex flex-col h-full">
                <header className="flex-shrink-0 bg-white dark:bg-brand-secondary p-3 border-b border-slate-200 dark:border-slate-700/50 flex items-center justify-between">
                    <div className="flex items-center gap-4 flex-1 min-w-0">
                        <div className="flex items-center gap-1">
                            <Tooltip content="Undo">
                                <button onClick={undo} disabled={past.length === 0} className="p-2 disabled:opacity-50 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md">
                                    <Icon name="undo" className="h-5 w-5" />
                                </button>
                            </Tooltip>
                            <Tooltip content="Redo">
                                <button onClick={redo} disabled={future.length === 0} className="p-2 disabled:opacity-50 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md">
                                    <Icon name="redo" className="h-5 w-5" />
                                </button>
                            </Tooltip>
                        </div>
                        <input type="text" value={playbookName} onChange={(e) => setPlaybookName(e.target.value)} placeholder="Enter playbook name..." className="text-lg font-bold bg-transparent border-b-2 border-transparent focus:border-brand-accent text-slate-900 dark:text-white outline-none" />
                    </div>
                    <div className="flex items-center gap-2">
                        <Tooltip content="Run a virtual simulation of this campaign logic">
                            <button onClick={() => setIsSimulationModalOpen(true)} className="flex items-center gap-2 font-semibold text-sm bg-slate-100 dark:bg-slate-700 py-2 px-4 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors">
                                <Icon name="flask-conical" className="h-5 w-5 text-orange-500" />
                                Simulate
                            </button>
                        </Tooltip>
                        <button onClick={handleSuggestImprovements} disabled={isImproving} className="flex items-center gap-2 font-semibold text-sm bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 py-2 px-4 rounded-lg hover:bg-sky-200 dark:hover:bg-sky-500/30 disabled:opacity-50">
                            <Icon name={isImproving ? "spinner" : "trending-up"} className={`h-5 w-5 ${isImproving ? 'animate-spin' : ''}`} />
                            Suggest Improvements
                        </button>
                        <button onClick={() => setIsGenerateModalOpen(true)} disabled={isGenerating} className="flex items-center gap-2 font-semibold text-sm bg-slate-100 dark:bg-slate-700 py-2 px-4 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-50">
                            <Icon name={isGenerating ? "spinner" : "brain-circuit"} className={`h-5 w-5 text-brand-accent ${isGenerating ? 'animate-spin' : ''}`} />
                            Generate with AI
                        </button>
                        <button onClick={handleSaveDraft} disabled={isSaving || !playbookName.trim()} className="font-semibold text-sm bg-slate-200 dark:bg-slate-600 py-2 px-4 rounded-lg hover:bg-slate-300 dark:hover:bg-slate-500 disabled:opacity-50">
                            Save Draft
                        </button>
                        <button onClick={handleSaveAndClose} disabled={isSaving || !playbookName.trim()} className="flex items-center gap-2 font-semibold text-sm bg-brand-accent text-white py-2 px-4 rounded-lg hover:bg-sky-500 disabled:opacity-50">
                            <Icon name={isSaving ? "spinner" : "check"} className={`h-5 w-5 ${isSaving ? 'animate-spin' : ''}`} />
                            {isSaving ? 'Saving...' : 'Save & Close'}
                        </button>
                        <button onClick={onClose} className="p-2 text-slate-500 dark:text-slate-400 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">
                            <Icon name="x" className="h-5 w-5" />
                        </button>
                    </div>
                </header>
                <main className="flex-1 flex gap-4 p-4 min-h-0">
                    <div className="w-64 bg-white dark:bg-brand-secondary p-4 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50 flex flex-col">
                        <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">Nodes</h3>
                        <div className="space-y-2 overflow-y-auto pr-2 flex-1">
                            {nodeSources.map(node => <DraggableNodeSource key={node.type} nodeData={node} />)}
                        </div>
                    </div>
                    <div className="flex-1 relative bg-white dark:bg-brand-secondary rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50 overflow-hidden">
                        <ReactFlowDefault nodes={nodes} edges={edges} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect} onDrop={onDrop} onDragOver={onDragOver} onNodeClick={onNodeClick} onPaneClick={() => setSelectedNode(null)} nodeTypes={nodeTypes} isValidConnection={isValidConnection} fitView className="bg-slate-200 dark:bg-slate-900/50">
                            <Background gap={15} size={1} />
                            <Controls />
                            <MiniMap />
                        </ReactFlowDefault>
                    </div>
                    <div key={settingsPanelKey} className={`w-80 ${selectedNode ? 'animate-highlight' : ''}`}>
                        <SettingsPanel selectedNode={selectedNode} updateNodeSettings={updateNodeSettings} onDelete={deleteSelectedNode} negotiationModels={negotiationModels} />
                    </div>
                </main>
            </div>
            <AIGenerateModal isOpen={isGenerateModalOpen} onClose={() => setIsGenerateModalOpen(false)} onGenerate={handleGenerateWorkflow} isLoading={isGenerating} />
            <PlaybookSuggestionModal isOpen={isSuggestionModalOpen} onClose={() => setIsSuggestionModalOpen(false)} suggestion={suggestion} onApply={handleApplySuggestion} />
            <CampaignSimulationModal isOpen={isSimulationModalOpen} onClose={() => setIsSimulationModalOpen(false)} />
        </>
    );
};

const PlaybookEditorModal: React.FC<PlaybookEditorModalProps> = (props) => (
    <div className="fixed inset-0 bg-slate-100 dark:bg-brand-primary z-50 animate-fade-in-down">
        <ReactFlowProvider>
            <EditorComponent {...props} />
        </ReactFlowProvider>
    </div>
);

export default PlaybookEditorModal;
