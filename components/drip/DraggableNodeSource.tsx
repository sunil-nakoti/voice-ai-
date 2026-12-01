
import React from 'react';
import { NodeData } from '../../types.ts';
import { Icon } from '../Icon.tsx';

interface DraggableNodeSourceProps {
    nodeData: NodeData;
}

const DraggableNodeSource: React.FC<DraggableNodeSourceProps> = ({ nodeData }) => {
    const handleDragStart = (e: React.DragEvent<HTMLDivElement>) => {
        // This is the type React Flow looks for
        e.dataTransfer.setData('application/reactflow', nodeData.type);
        // We also pass the full node data for creation
        e.dataTransfer.setData('application/json', JSON.stringify({ ...nodeData, type: nodeData.type }));
        e.dataTransfer.effectAllowed = 'move';
    };

    return (
        <div
            draggable
            onDragStart={handleDragStart}
            className="flex items-center p-3 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-grab active:cursor-grabbing hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
        >
            <Icon name={nodeData.icon} className="h-5 w-5 mr-3 text-sky-600 dark:text-brand-accent" />
            <span className="text-sm font-medium text-slate-800 dark:text-white">{nodeData.label}</span>
        </div>
    );
};

export default DraggableNodeSource;
        