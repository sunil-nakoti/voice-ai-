
import React from 'react';
import { Kpi, KpiColor } from '../types.ts';
import { Icon } from './Icon.tsx';

const KpiCard: React.FC<Kpi> = ({ label, value, description, icon, color = 'accent', trend, trendValue }) => {
    
    const colorClasses: Record<KpiColor, { bg: string; text: string; iconBg: string }> = {
        accent: { bg: 'bg-white dark:bg-slate-800', text: 'text-sky-600 dark:text-sky-400', iconBg: 'bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400' },
        success: { bg: 'bg-white dark:bg-slate-800', text: 'text-emerald-600 dark:text-emerald-400', iconBg: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400' },
        warning: { bg: 'bg-white dark:bg-slate-800', text: 'text-amber-600 dark:text-amber-400', iconBg: 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400' },
        danger: { bg: 'bg-white dark:bg-slate-800', text: 'text-rose-600 dark:text-rose-400', iconBg: 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400' },
    };

    const selectedColor = colorClasses[color];

    const trendColor = trend === 'up' ? 'text-emerald-500' : trend === 'down' ? 'text-rose-500' : 'text-slate-400';
    const trendIcon = trend === 'up' ? 'trending-up' : trend === 'down' ? 'trending-up' : 'minus'; // Using trending-up for both up/down logic visually, rotated later or distinct icon if available

    return (
        <div className={`relative overflow-hidden p-5 rounded-2xl border border-slate-100 dark:border-slate-700/60 shadow-sm hover:shadow-md transition-all duration-300 ${selectedColor.bg}`}>
            <div className="flex justify-between items-start mb-4">
                <div className={`p-3 rounded-xl ${selectedColor.iconBg}`}>
                    <Icon name={icon} className="h-6 w-6" />
                </div>
                {trend && (
                    <div className={`flex items-center gap-1 text-xs font-medium ${trendColor} bg-slate-50 dark:bg-slate-700/50 px-2 py-1 rounded-full`}>
                        {trend === 'down' && <Icon name="trending-up" className="h-3 w-3 rotate-180" />}
                        {trend === 'up' && <Icon name="trending-up" className="h-3 w-3" />}
                        <span>{trendValue}</span>
                    </div>
                )}
            </div>
            
            <div>
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
                <h3 className="text-3xl font-bold text-slate-900 dark:text-white mt-1 tracking-tight">{value}</h3>
            </div>
            
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-3 leading-relaxed">
                {description}
            </p>
        </div>
    );
};

export default KpiCard;
