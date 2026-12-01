import React from 'react';
// FIX: Corrected import path for types
import { Mission } from '../../types';
// FIX: Corrected import path for Icon component
import { Icon } from '../Icon';

interface MissionsBoardProps {
    missions: Mission[];
    onEdit: (mission: Mission) => void;
    onDelete: (missionId: string) => void;
}

const MissionCard: React.FC<{ mission: Mission; onEdit: (mission: Mission) => void; onDelete: (missionId: string) => void; }> = ({ mission, onEdit, onDelete }) => {
    const progressPercentage = (mission.progress / mission.goal) * 100;
    
    // Deterministically pick a tag based on the first character of the ID
    const charCode = mission.id.charCodeAt(0) || 0;
    const tagOptions = [
        "Performance Optimizer: Q1",
        "Yield Calibrated",
        "High Intent Detection Active",
        "Compliance Budget: Active"
    ];
    const dcTag = tagOptions[charCode % tagOptions.length];

    return (
        <div className="group bg-slate-50 dark:bg-slate-800/50 p-4 rounded-lg">
            <div className="flex justify-between items-start gap-4">
                <div className="flex-1 min-w-0">
                    <h5 className="font-semibold text-slate-900 dark:text-white truncate" title={mission.title}>{mission.title}</h5>
                    <div className="mt-1 flex flex-wrap gap-2">
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-brand-accent/10 border border-brand-accent/20 text-brand-accent dark:text-sky-400">
                            {dcTag}
                        </span>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 mt-2">
                        <div className="flex items-center gap-1">
                            <Icon name="database" className="h-3 w-3" />
                            <span>Update Weight: {mission.rewardXp.toLocaleString()}</span>
                        </div>
                        <div className="flex items-center gap-1 truncate">
                            <Icon name="user" className="h-3 w-3 flex-shrink-0" />
                            <span className="truncate">Route to: {mission.agentName || 'Global Queue'}</span>
                        </div>
                    </div>
                </div>
                <div className="flex flex-col items-end gap-2 flex-shrink-0">
                    <div className="flex items-center gap-1 transition-opacity">
                        <button onClick={() => onEdit(mission)} className="p-1 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md">
                            <Icon name="settings" className="h-4 w-4"/>
                        </button>
                        <button onClick={() => onDelete(mission.id)} className="p-1 text-slate-500 dark:text-slate-400 hover:bg-red-100 dark:hover:bg-red-500/20 hover:text-red-500 dark:hover:text-red-400 rounded-md">
                            <Icon name="trash" className="h-4 w-4"/>
                        </button>
                    </div>
                    <div className="text-xs text-yellow-500 dark:text-yellow-400 flex items-center gap-1">
                        <Icon name="wait" className="h-4 w-4" />
                        <span>{mission.timeLimitDays}d left</span>
                    </div>
                </div>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 my-3">{mission.description}</p>
            <div>
                 <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
                    <span>Progress</span>
                    <span>{mission.progress} / {mission.goal} {mission.goalType}</span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-slate-700/50 rounded-full h-2">
                    <div 
                        className="bg-green-500 h-2 rounded-full" 
                        style={{ width: `${progressPercentage}%` }}
                    ></div>
                </div>
            </div>
        </div>
    );
};


const MissionsBoard: React.FC<MissionsBoardProps> = ({ missions, onEdit, onDelete }) => {
    return (
        <div className="">
            {missions.length > 0 ? (
                <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
                    {missions.map(mission => (
                        <MissionCard key={mission.id} mission={mission} onEdit={onEdit} onDelete={onDelete} />
                    ))}
                </div>
            ) : (
                <div className="text-center py-8">
                    <p className="text-slate-500 dark:text-slate-400">No active missions. Click 'Create Mission' to add one.</p>
                </div>
            )}
        </div>
    );
};

export default MissionsBoard;