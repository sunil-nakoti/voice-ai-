
import React from 'react';
import * as ReactFlowLib from 'reactflow';
import { CanvasNodeData, NodeType } from '../../types.ts';
import { Icon } from '../Icon.tsx';

// Workaround for ReactFlow export issues
const { Handle, Position } = ReactFlowLib as any;
type NodeProps<T> = any;

const nodeColors: Record<string, { bg: string, border: string, icon: string }> = {
    'start-call': { bg: 'bg-green-100 dark:bg-green-900/50', border: 'border-green-400', icon: 'text-green-600 dark:text-green-400' },
    'start-text': { bg: 'bg-green-100 dark:bg-green-900/50', border: 'border-green-400', icon: 'text-green-600 dark:text-green-400' },
    'missed-payment': { bg: 'bg-green-100 dark:bg-green-900/50', border: 'border-green-400', icon: 'text-green-600 dark:text-green-400' }, // Added missed-payment as start type
    'end': { bg: 'bg-red-100 dark:bg-red-900/50', border: 'border-red-400', icon: 'text-red-600 dark:text-red-400' },
    'delay': { bg: 'bg-yellow-100 dark:bg-yellow-900/50', border: 'border-yellow-400', icon: 'text-yellow-600 dark:text-yellow-400' },
    'wait': { bg: 'bg-yellow-100 dark:bg-yellow-900/50', border: 'border-yellow-400', icon: 'text-yellow-600 dark:text-yellow-400' },
    'schedule': { bg: 'bg-yellow-100 dark:bg-yellow-900/50', border: 'border-yellow-400', icon: 'text-yellow-600 dark:text-yellow-400' },
    'decision': { bg: 'bg-purple-100 dark:bg-purple-900/50', border: 'border-purple-400', icon: 'text-purple-600 dark:text-purple-400' },
    'webhook': { bg: 'bg-indigo-100 dark:bg-indigo-900/50', border: 'border-indigo-400', icon: 'text-indigo-600 dark:text-indigo-400' },
    'tag-crm': { bg: 'bg-pink-100 dark:bg-pink-900/50', border: 'border-pink-400', icon: 'text-pink-600 dark:text-pink-400' },
    'handle-objection': { bg: 'bg-orange-100 dark:bg-orange-900/50', border: 'border-orange-400', icon: 'text-orange-600 dark:text-orange-400' },
    'payment-negotiation': { bg: 'bg-teal-100 dark:bg-teal-900/50', border: 'border-teal-400', icon: 'text-teal-600 dark:text-teal-400' },
    // Default blue for others
    'default': { bg: 'bg-white dark:bg-slate-800', border: 'border-slate-300 dark:border-slate-600', icon: 'text-sky-600 dark:text-brand-accent' },
};

const objectionCategories = [
    { id: 'stalls_hardship', label: 'Stalls/Hardship' },
    { id: 'disputes_validity', label: 'Disputes' },
    { id: 'refusals_legal', label: 'Refusals' },
    { id: 'emotional_evasive', label: 'Emotional' },
    { id: 'default', label: 'Default/Other' },
];

const CanvasNode: React.FC<NodeProps<CanvasNodeData['data']>> = ({ data, selected, type }) => {
    // Treat missed-payment as a start node (no input handle)
    const isStartNode = type?.startsWith('start-') || type === 'missed-payment';
    const isEndNode = type === 'end';
    // Enable branching handles for decision, sms, follow-up-sms, and payment-negotiation
    const showTwoHandles = type === 'decision' || type === 'sms' || type === 'follow-up-sms' || type === 'payment-negotiation';
    const isObjectionNode = type === 'handle-objection';
    const isSmsType = type === 'sms' || type === 'follow-up-sms';
    
    const colors = nodeColors[type as NodeType] || nodeColors['default'];
    
    return (
        <div className={`
            w-64 rounded-lg shadow-md border-2 relative
            ${isObjectionNode ? 'min-h-[160px]' : ''}
            ${colors.bg} 
            ${selected ? 'border-brand-accent shadow-lg shadow-sky-500/20' : colors.border}
        `}>
            {!isStartNode && <Handle type="target" position={Position.Left} className="!bg-slate-400" />}
            
            <div className="p-3">
                <div className="flex items-center gap-3">
                    <Icon name={data.icon} className={`h-5 w-5 flex-shrink-0 ${colors.icon}`} />
                    <span className="text-sm font-medium text-slate-900 dark:text-white truncate">{data.label}</span>
                </div>
                {/* Display Reply Keywords for SMS nodes if present */}
                {isSmsType && data.settings?.replyKeywords && (
                    <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700/50">
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-semibold tracking-wider">Keywords</p>
                        <p className="text-xs text-slate-700 dark:text-slate-300 break-words leading-snug mt-0.5">
                            {data.settings.replyKeywords}
                        </p>
                    </div>
                )}
            </div>
            
            {!isEndNode && !showTwoHandles && !isObjectionNode && <Handle type="source" position={Position.Right} className="!bg-slate-400" />}
            
            {showTwoHandles && (
                <>
                    {/* Top handle for Yes/Keyword Match */}
                    <Handle type="source" position={Position.Right} id="yes" style={{ top: '33%', background: '#22C55E' }} />
                     <div className="absolute text-xs right-[-35px] top-[33%] -translate-y-1/2 text-green-700 dark:text-green-400 font-bold">
                        {isSmsType ? 'Match' : 'Yes'}
                    </div>

                    {/* Bottom handle for No/Default */}
                    <Handle type="source" position={Position.Right} id="no" style={{ top: '66%', background: '#EF4444' }} />
                     <div className="absolute text-xs right-[-30px] top-[66%] -translate-y-1/2 text-red-700 dark:text-red-400 font-bold">
                        {isSmsType ? 'Next' : 'No'}
                    </div>
                </>
            )}

            {isObjectionNode && (
                 <>
                    {objectionCategories.map((cat, index) => {
                        const topPosition = `${(index + 1) * (100 / (objectionCategories.length + 1))}%`;
                        return (
                            <React.Fragment key={cat.id}>
                                <Handle
                                    type="source"
                                    position={Position.Right}
                                    id={cat.id}
                                    style={{ top: topPosition }}
                                />
                                <div className="absolute text-xs right-[-65px] -translate-y-1/2 text-slate-600 dark:text-slate-300 font-semibold" style={{ top: topPosition }}>
                                    {cat.label}
                                </div>
                            </React.Fragment>
                        )
                    })}
                </>
            )}
        </div>
    );
};

export default CanvasNode;
