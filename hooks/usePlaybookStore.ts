
import { create } from 'zustand';
import * as ReactFlowLib from 'reactflow';
import { CanvasNodeData } from '../types';

// Workaround for ReactFlow export issues
const { applyNodeChanges, applyEdgeChanges } = ReactFlowLib as any;
type Node<T = any> = any;
type Edge = any;
type OnNodesChange = any;
type OnEdgesChange = any;
type Connection = any;

type RFState = {
  nodes: Node<CanvasNodeData['data']>[];
  edges: Edge[];
  onNodesChange: OnNodesChange;
  onEdgesChange: OnEdgesChange;
  setNodes: (nodes: Node<CanvasNodeData['data']>[]) => void;
  setEdges: (edges: Edge[]) => void;
  updateNodeSettings: (nodeId: string, settings: any) => void;
  addNode: (node: Node<CanvasNodeData['data']>) => void;
  addEdge: (edge: Edge | Connection) => void;
};

// For undo/redo
type HistoryState = {
  past: { nodes: Node<CanvasNodeData['data']>[]; edges: Edge[] }[];
  future: { nodes: Node<CanvasNodeData['data']>[]; edges: Edge[] }[];
};

type Actions = {
  undo: () => void;
  redo: () => void;
  takeSnapshot: () => void;
  setInitialState: (state: { nodes: Node<CanvasNodeData['data']>[]; edges: Edge[] }) => void;
};

const usePlaybookStore = create<RFState & HistoryState & Actions>((set, get) => ({
  nodes: [],
  edges: [],
  past: [],
  future: [],

  setInitialState: (state) => {
    set({ ...state, past: [], future: [] });
  },

  takeSnapshot: () => {
    set(state => ({
      past: [...state.past, { nodes: state.nodes, edges: state.edges }],
      future: [], // Clear future on new action
    }));
  },

  onNodesChange: (changes: any) => {
    const { nodes } = get();
    const isUndoableChange = changes.some((c: any) => 
        c.type === 'remove' || 
        c.type === 'add' || 
        (c.type === 'position' && !c.dragging)
    );
    if (isUndoableChange) {
        get().takeSnapshot();
    }
    set({
      nodes: applyNodeChanges(changes, nodes),
    });
  },

  onEdgesChange: (changes: any) => {
    const { edges } = get();
    if (changes.some((c: any) => c.type === 'remove' || c.type === 'add')) {
        get().takeSnapshot();
    }
    set({
      edges: applyEdgeChanges(changes, edges),
    });
  },
  
  setNodes: (nodes) => {
    get().takeSnapshot();
    set({ nodes });
  },

  setEdges: (edges) => {
    get().takeSnapshot();
    set({ edges });
  },

  updateNodeSettings: (nodeId, settings) => {
    get().takeSnapshot();
    set({
      nodes: get().nodes.map((node) => {
        if (node.id === nodeId) {
          return { ...node, data: { ...node.data, settings } };
        }
        return node;
      }),
    });
  },

  addNode: (node) => {
      get().takeSnapshot();
      set(state => ({ nodes: [...state.nodes, node] }));
  },
  
  addEdge: (edge) => {
      get().takeSnapshot();
      set(state => ({ edges: [...state.edges, edge as Edge] }));
  },

  undo: () => {
    const { past, nodes, edges } = get();
    if (past.length === 0) return;

    const lastState = past[past.length - 1];
    set(state => ({
      past: state.past.slice(0, -1),
      nodes: lastState.nodes,
      edges: lastState.edges,
      future: [{ nodes, edges }, ...state.future],
    }));
  },

  redo: () => {
    const { future, nodes, edges } = get();
    if (future.length === 0) return;

    const nextState = future[0];
    set(state => ({
      future: state.future.slice(1),
      nodes: nextState.nodes,
      edges: nextState.edges,
      past: [...state.past, { nodes, edges }],
    }));
  },
}));

export default usePlaybookStore;
