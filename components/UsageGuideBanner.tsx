import React, { useState } from 'react';
import { Icon } from './Icon.tsx';

interface UsageGuideBannerProps {
    title: string;
    subtitle: string;
    steps: string[];
    example?: string;
    defaultExpanded?: boolean;
}

/**
 * Concise client-facing setup & usage guide banner.
 * Intentionally contains business-user instructions and examples only.
 */
const UsageGuideBanner: React.FC<UsageGuideBannerProps> = ({
    title,
    subtitle,
    steps,
    example,
    defaultExpanded = false,
}) => {
    const [open, setOpen] = useState(defaultExpanded);

    return (
        <div className="mb-4 rounded-xl border border-sky-200 dark:border-sky-500/30 bg-sky-50/70 dark:bg-sky-500/10 px-4 py-3">
            <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-lg bg-sky-100 dark:bg-sky-500/20 text-sky-600 dark:text-sky-300">
                        <Icon name="info" className="h-4 w-4" />
                    </div>
                    <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">{title}</p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">{subtitle}</p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={() => setOpen(v => !v)}
                    className="text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline whitespace-nowrap"
                >
                    {open ? 'Hide Guide' : 'How to Use'}
                </button>
            </div>

            {open && (
                <div className="mt-3 pt-3 border-t border-sky-200/70 dark:border-sky-500/20 space-y-2 text-xs text-slate-700 dark:text-slate-200">
                    <ol className="list-decimal list-inside space-y-1">
                        {steps.map((s, idx) => (
                            <li key={idx}>{s}</li>
                        ))}
                    </ol>
                    {example && (
                        <div className="mt-2 p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/50 border border-sky-200/60 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300">
                            <span className="font-semibold text-slate-800 dark:text-white">Good Example: </span>
                            {example}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default UsageGuideBanner;
