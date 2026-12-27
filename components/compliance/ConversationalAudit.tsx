import React, { useState } from 'react';
import { Icon } from '../Icon';
import { ConversationalAuditEntry, CallReport } from '../../types';
import { apiService } from '../../services/apiService';
import { useToast } from '../../hooks/useToast';
import CallReviewModal from './CallReviewModal';

interface ConversationalAuditProps {
    auditData: ConversationalAuditEntry[];
}

const SentimentTrendChart: React.FC<{ trend: number[] }> = ({ trend }) => {
    if (!trend || trend.length < 2) return null;

    const width = 100;
    const height = 20;
    const points = trend.map((d, i) => `${(i / (trend.length - 1)) * width},${height - (d * height)}`).join(' ');

    const color = trend[trend.length - 1] < 0.3 ? 'text-red-500' : trend[trend.length - 1] < 0.6 ? 'text-yellow-500' : 'text-green-500';

    return (
        <svg viewBox={`0 0 ${width} ${height}`} className={`w-full h-8 ${color}`} preserveAspectRatio="none">
            <polyline fill="none" stroke="currentColor" strokeWidth="2" points={points} />
        </svg>
    );
};

const RiskCard: React.FC<{ 
    entry: ConversationalAuditEntry; 
    onReview: (callId: string) => void;
    isLoading: boolean;
}> = ({ entry, onReview, isLoading }) => {
    const riskColor = entry.riskScore >= 60 ? 'border-red-500' : entry.riskScore >= 30 ? 'border-amber-500' : 'border-emerald-500';
    const complianceScore = Math.max(0, Math.min(100, Math.round(100 - (entry.riskScore ?? 0))));
    const scoreBadgeColor = complianceScore >= 80 ? 'text-emerald-600 dark:text-emerald-400' : complianceScore >= 60 ? 'text-amber-600 dark:text-amber-400' : 'text-red-500';

    return (
        <div className={`bg-slate-50 dark:bg-slate-800/50 p-4 rounded-lg border-l-4 ${riskColor}`}>
            <div className="flex justify-between items-start gap-4">
                <div>
                    <h4 className="font-semibold text-slate-900 dark:text-white">{entry.riskType}</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{entry.debtorName} with {entry.agentName} on {new Date(entry.timestamp).toLocaleDateString()}</p>
                </div>
                <div className="flex items-center gap-4 text-right">
                    <div>
                        <p className={`text-2xl font-bold ${scoreBadgeColor}`}>{complianceScore}%</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Compliance Score</p>
                    </div>
                    <div className="pl-3 border-l border-slate-200 dark:border-slate-700">
                        <p className={`text-lg font-bold ${riskColor.replace('border-', 'text-')}`}>{entry.riskScore}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Risk</p>
                    </div>
                </div>
            </div>
            <div className="my-3">
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">AI Audit Summary:</p>
                <p className="text-sm text-slate-600 dark:text-slate-400 italic">"{entry.summary}"</p>
            </div>
             <div className="my-3 p-2 bg-slate-200 dark:bg-slate-700/50 rounded">
                <p className="text-xs font-mono text-slate-500 dark:text-slate-300">"{entry.flaggedTranscriptSnippet}"</p>
            </div>
            {Array.isArray(entry.sentimentTrend) && entry.sentimentTrend.length >= 2 && (
                <div>
                     <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Caller Sentiment Trend:</p>
                     <SentimentTrendChart trend={entry.sentimentTrend} />
                </div>
            )}
             <div className="mt-4 text-right">
                <button 
                    onClick={() => onReview(entry.callId)} 
                    disabled={isLoading}
                    className="text-sm font-semibold text-brand-accent hover:underline disabled:opacity-50 disabled:cursor-wait flex items-center gap-1.5 ml-auto"
                >
                    {isLoading && <Icon name="spinner" className="h-4 w-4 animate-spin"/>}
                    {isLoading ? 'Loading...' : 'Review Full Call'}
                </button>
            </div>
        </div>
    );
};


const ConversationalAudit: React.FC<ConversationalAuditProps> = ({ auditData }) => {
    const [entries, setEntries] = useState<ConversationalAuditEntry[]>(auditData || []);
    const [reviewingCall, setReviewingCall] = useState<CallReport | null>(null);
    const [loadingCallId, setLoadingCallId] = useState<string | null>(null);
    const [auditingPending, setAuditingPending] = useState(false);
    const addToast = useToast();

    React.useEffect(() => {
        setEntries(auditData || []);
    }, [auditData]);

    const handleReviewCall = async (callId: string) => {
        setLoadingCallId(callId);
        try {
            const report = await apiService.getCallReport(callId);
            setReviewingCall(report);
        } catch (error: any) {
            addToast('Could not load the full call report.', 'error');
            console.error(error);
        } finally {
            setLoadingCallId(null);
        }
    };

    const handleAuditPending = async () => {
        setAuditingPending(true);
        try {
            const res = await apiService.auditPendingCalls();
            const added = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
            if (added.length > 0) {
                setEntries(prev => [...added, ...prev.filter(e => !added.some((n: any) => n.callId === e.callId))]);
                addToast(`Audited ${added.length} recent call(s).`, 'success');
            } else {
                addToast('All recent calls are already audited.', 'info');
            }
        } catch (err: any) {
            addToast(err.message || 'Audit run failed.', 'error');
        } finally {
            setAuditingPending(false);
        }
    };

    return (
        <div className="bg-white dark:bg-brand-secondary p-6 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50">
             <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                <div className="flex items-start gap-4">
                    <div className="bg-sky-100 dark:bg-brand-accent/20 text-sky-600 dark:text-brand-accent p-3 rounded-lg">
                        <Icon name="user-round-search" className="h-6 w-6" />
                    </div>
                    <div>
                        <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Telecom Compliance &amp; Sentiment Audit</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Evaluates caller identity clarity, opt-out compliance, booking commitment accuracy, and caller sentiment across recent conversations.</p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={handleAuditPending}
                    disabled={auditingPending}
                    className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-brand-accent text-white hover:bg-sky-600 disabled:opacity-50"
                >
                    {auditingPending ? 'Auditing Recent Calls…' : 'Audit Pending Calls'}
                </button>
            </div>
            <div className="space-y-4">
                {entries.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-8">No audited calls yet. Completed multi-turn calls are scored automatically.</p>
                ) : (
                    entries.map(entry => <RiskCard key={entry.id || entry.callId} entry={entry} onReview={handleReviewCall} isLoading={loadingCallId === entry.callId} />)
                )}
            </div>

            {reviewingCall && (
                <CallReviewModal report={reviewingCall} onClose={() => setReviewingCall(null)} />
            )}
        </div>
    );
};

export default ConversationalAudit;