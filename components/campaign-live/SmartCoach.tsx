import React, { useState, useEffect } from 'react';
import { Icon } from '../Icon';
import { LiveCall, SmartCoachDirective, SmartCoachDirectiveType } from '../../types';

const directiveConfig: Record<SmartCoachDirectiveType, { icon: any, color: string }> = {
    sentiment_warning: { icon: 'trending-up', color: 'text-yellow-500' },
    objection_missed: { icon: 'shield-check', color: 'text-red-500' },
    playbook_suggestion: { icon: 'drip', color: 'text-sky-500' },
    human_intervention: { icon: 'user', color: 'text-purple-500' }
};

interface SmartCoachProps {
    call: LiveCall | null;
}

const SmartCoach: React.FC<SmartCoachProps> = ({ call }) => {
    if (!call) {
        return (
            <div className="bg-white dark:bg-brand-secondary p-4 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700/50 flex flex-col h-full items-center justify-center text-center">
                <Icon name="message-circle-heart" className="h-12 w-12 text-slate-400 mb-4"/>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Smart Coach</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">Click the "Coach" button on a live call to view real-time AI supervisor insights.</p>
            </div>
        );
    }

    return (
        <div className="bg-white dark:bg-brand-secondary p-4 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700/50 flex flex-col h-full overflow-hidden">
            <div className="flex items-center gap-3 mb-3 flex-shrink-0">
                <Icon name="message-circle-heart" className="h-6 w-6 text-brand-accent" />
                <div>
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Smart Coach: {call.debtorName}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Agent: {call.agent}</p>
                </div>
            </div>
            <div className="flex-1 flex items-center justify-center text-slate-500 dark:text-slate-400 text-sm">
                <p>Waiting for AI directives on this call...</p>
            </div>
            <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700/50 flex-shrink-0">
                <h4 className="text-sm font-semibold text-slate-600 dark:text-slate-300 mb-2">Human Supervisor Actions</h4>
                <div className="grid grid-cols-2 gap-2">
                    <button className="text-sm p-2 bg-slate-200 dark:bg-slate-700 rounded-md hover:bg-slate-300 dark:hover:bg-slate-600">Offer Settlement</button>
                    <button className="text-sm p-2 bg-slate-200 dark:bg-slate-700 rounded-md hover:bg-slate-300 dark:hover:bg-slate-600">Escalate to Human</button>
                </div>
            </div>
        </div>
    );
};

export default SmartCoach;

