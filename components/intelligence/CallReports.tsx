
import React, { useState, useEffect, useRef } from 'react';
import { CallReport } from '../../types';
import { Icon } from '../Icon';
import { apiService } from '../../services/apiService';
import { useToast } from '../../hooks/useToast';

const ITEMS_PER_PAGE = 8;

const parseTranscript = (transcript: any[]): { speaker: 'AI' | 'Debtor'; text: string; timestamp: number }[] => {
    if (!transcript || transcript.length === 0) return [];
    
    // If already proper array format
    if (transcript.length > 1 || (transcript[0] && transcript[0].speaker && transcript[0].text !== undefined)) {
        // Check if it's a single string entry that needs parsing
        if (transcript.length === 1 && transcript[0].text && transcript[0].text.includes('User:')) {
            // Parse the combined string
            const raw = transcript[0].text;
            const parts: { speaker: 'AI' | 'Debtor'; text: string; timestamp: number }[] = [];
            const regex = /(AI|User):\s*(.*?)(?=(?:AI|User):|$)/gs;
            let match;
            let i = 0;
            while ((match = regex.exec(raw)) !== null) {
                const text = match[2].trim();
                if (text) parts.push({ speaker: match[1] === 'AI' ? 'AI' : 'Debtor', text, timestamp: i++ });
            }
            return parts.length > 0 ? parts : transcript as any;
        }
        return transcript as any;
    }
    
    return transcript as any;
};

const TranscriptBubble: React.FC<{ entry: CallReport['transcript'][0]; index: number }> = ({ entry, index }) => {
    const isAI = entry.speaker === 'AI';
    const formatTime = (seconds: number) => {
        if (!seconds || isNaN(seconds)) return '0:00';
        const m = Math.floor(seconds / 60);
        const s = Math.floor(seconds % 60);
        return `${m}:${s.toString().padStart(2, '0')}`;
    };

    return (
        <div className={`flex gap-2 ${isAI ? 'justify-start' : 'justify-end'}`}>
            {isAI && (
                <div className="flex-shrink-0 w-7 h-7 rounded-full bg-brand-accent/20 flex items-center justify-center mt-1">
                    <Icon name="robot" className="h-4 w-4 text-brand-accent" />
                </div>
            )}
            <div className={`max-w-[75%] ${isAI ? '' : 'items-end flex flex-col'}`}>
                <div className={`px-3 py-2 rounded-2xl text-sm leading-relaxed ${
                    isAI
                        ? 'bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-white rounded-tl-sm'
                        : 'bg-brand-accent text-white rounded-tr-sm'
                }`}>
                    {entry.text}
                </div>
                <span className="text-[10px] text-slate-400 mt-0.5 px-1">{formatTime(entry.timestamp)}</span>
            </div>
            {!isAI && (
                <div className="flex-shrink-0 w-7 h-7 rounded-full bg-slate-200 dark:bg-slate-600 flex items-center justify-center mt-1">
                    <Icon name="user" className="h-4 w-4 text-slate-500 dark:text-slate-300" />
                </div>
            )}
        </div>
    );
};

const AudioPlayer: React.FC<{ reportId?: string; audioUrl?: string; duration: number }> = ({ reportId, audioUrl, duration }) => {
    const [isPlaying, setIsPlaying] = useState(false);
    const [progress, setProgress] = useState(0);
    const [currentTime, setCurrentTime] = useState(0);
    const [resolvedSrc, setResolvedSrc] = useState<string | undefined>(undefined);
    const audioRef = useRef<HTMLAudioElement | null>(null);

    useEffect(() => {
        let active = true;
        let objectUrlToRevoke: string | null = null;
        setIsPlaying(false);
        setProgress(0);
        setCurrentTime(0);
        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.currentTime = 0;
        }
        if (!audioUrl) {
            setResolvedSrc(undefined);
            return;
        }
        if (audioUrl.includes('api.twilio.com') && reportId) {
            const apiBase = import.meta.env.VITE_API_URL || '/api';
            const token = localStorage.getItem('token');
            fetch(`${apiBase}/call-reports/${reportId}/recording`, {
                headers: token ? { Authorization: `Bearer ${token}` } : {},
            })
                .then(res => (res.ok ? res.blob() : Promise.reject(new Error('Failed to load audio'))))
                .then(blob => {
                    if (!active) return;
                    objectUrlToRevoke = URL.createObjectURL(blob);
                    setResolvedSrc(objectUrlToRevoke);
                })
                .catch(() => {
                    if (active) setResolvedSrc(audioUrl);
                });
        } else {
            setResolvedSrc(audioUrl);
        }
        return () => {
            active = false;
            if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
        };
    }, [audioUrl, reportId]);

    const handlePlayPause = () => {
        if (!audioRef.current) return;
        if (isPlaying) { audioRef.current.pause(); setIsPlaying(false); }
        else { audioRef.current.play(); setIsPlaying(true); }
    };

    const fmt = (s: number) => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;

    if (!audioUrl) {
        return (
            <div className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700">
                <div className="p-2 bg-slate-200 dark:bg-slate-700 rounded-full">
                    <Icon name="play" className="h-4 w-4 text-slate-400" />
                </div>
                <div className="flex-1 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full" />
                <span className="text-xs font-mono text-slate-400">{fmt(duration)}</span>
                <span className="text-xs text-slate-400 italic">No recording</span>
            </div>
        );
    }

    return (
        <div className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700">
            <audio
                ref={audioRef}
                src={resolvedSrc}
                onTimeUpdate={() => {
                    if (audioRef.current) {
                        setCurrentTime(audioRef.current.currentTime);
                        setProgress((audioRef.current.currentTime / audioRef.current.duration) * 100 || 0);
                    }
                }}
                onEnded={() => { setIsPlaying(false); setProgress(0); setCurrentTime(0); }}
            />
            <button onClick={handlePlayPause} className="p-2 bg-brand-accent text-white rounded-full hover:bg-sky-600 transition-colors flex-shrink-0">
                <Icon name={isPlaying ? 'pause' : 'play'} className="h-4 w-4" />
            </button>
            <div
                className="flex-1 h-1.5 bg-slate-200 dark:bg-slate-600 rounded-full cursor-pointer relative"
                onClick={(e) => {
                    if (!audioRef.current) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    audioRef.current.currentTime = ((e.clientX - rect.left) / rect.width) * audioRef.current.duration;
                }}
            >
                <div className="h-1.5 bg-brand-accent rounded-full transition-all" style={{ width: `${progress}%` }} />
            </div>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 flex-shrink-0">
                {fmt(currentTime)} / {fmt(duration)}
            </span>
        </div>
    );
};

const StatusBadge: React.FC<{ outcome: string }> = ({ outcome }) => {
    const color = outcome?.includes('ended') ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
        : outcome === 'Initiated' ? 'bg-yellow-100 text-yellow-700 dark:bg-yellow-500/20 dark:text-yellow-300'
        : 'bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-300';
    return <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${color}`}>{outcome || 'N/A'}</span>;
};

const ScoreBadge: React.FC<{ score?: number }> = ({ score }) => {
    if (score === undefined || score === null) return <span className="text-slate-400 text-sm">—</span>;
    const color = score >= 85 ? 'text-green-500' : score >= 70 ? 'text-yellow-500' : 'text-red-500';
    return <span className={`font-bold text-sm ${color}`}>{score}%</span>;
};

const ReportModal: React.FC<{
    report: CallReport;
    onClose: () => void;
    onSetFeedback: (feedback: 'good' | 'bad' | null) => void;
    onAudit: () => void;
    isAuditing: boolean;
}> = ({ report, onClose, onSetFeedback, onAudit, isAuditing }) => {
    const audioUrl = (report as any).audioUrl || (report as any).recordingUrl;
    const parsedTranscript = parseTranscript(report.transcript);

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col">
                {/* Header */}
                <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-700/50">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-brand-accent/10 rounded-xl">
                            <Icon name="phone" className="h-5 w-5 text-brand-accent" />
                        </div>
                        <div>
                            <h2 className="font-bold text-slate-900 dark:text-white">{report.debtorName}</h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Agent: {report.agentName} · {new Date(report.timestamp).toLocaleString()}
                            </p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-colors">
                        <Icon name="x" className="h-5 w-5 text-slate-500" />
                    </button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-2 gap-0 min-h-0">
                    {/* Left - Transcript (WhatsApp style) */}
                    <div className="flex flex-col border-r border-slate-200 dark:border-slate-700/50 min-h-0">
                        <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700/50">
                            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                                <Icon name="clipboard-list" className="h-4 w-4" />
                                Conversation Transcript
                            </h3>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-white dark:bg-brand-secondary"
                            style={{ backgroundImage: 'radial-gradient(circle, rgba(14,165,233,0.03) 1px, transparent 1px)', backgroundSize: '20px 20px' }}>
                            {parsedTranscript.length === 0 ? (
                                <div className="flex items-center justify-center h-full text-slate-400 text-sm">
                                    No transcript available
                                </div>
                            ) : (
                                parsedTranscript.map((entry, i) => (
                                    <TranscriptBubble key={i} entry={entry} index={i} />
                                ))
                            )}
                        </div>
                    </div>

                    {/* Right - Details */}
                    <div className="flex flex-col overflow-y-auto">
                        <div className="p-4 space-y-4">
                            {/* Stats */}
                            <div className="grid grid-cols-3 gap-3">
                                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 text-center">
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Duration</p>
                                    <p className="font-bold text-slate-900 dark:text-white">{report.duration}s</p>
                                </div>
                                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 text-center">
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Quality Score</p>
                                    <ScoreBadge score={report.aiSupervisorScore} />
                                </div>
                                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 text-center">
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Outcome</p>
                                    <StatusBadge outcome={report.outcome} />
                                </div>
                            </div>

                            {/* Recording */}
                            <div>
                                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Recording</p>
                                <AudioPlayer reportId={report.id} audioUrl={audioUrl} duration={report.duration} />
                            </div>

                            {/* AI Notes */}
                            {report.aiSupervisorNotes && (
                                <div className="bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/30 rounded-xl p-3">
                                    <p className="text-xs font-semibold text-blue-700 dark:text-blue-300 mb-1 flex items-center gap-1">
                                        <Icon name="brain" className="h-3.5 w-3.5" /> AI Supervisor Notes
                                    </p>
                                    <p className="text-xs text-blue-800 dark:text-blue-200 leading-relaxed">{report.aiSupervisorNotes}</p>
                                </div>
                            )}

                            {/* Audit Button */}
                            <button
                                onClick={onAudit}
                                disabled={report.isAudited || isAuditing}
                                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold border-2 transition-colors disabled:opacity-60 disabled:cursor-not-allowed border-brand-accent/30 text-brand-accent hover:bg-brand-accent/10"
                            >
                                {isAuditing ? <Icon name="spinner" className="h-4 w-4 animate-spin" /> : <Icon name="user-round-search" className="h-4 w-4" />}
                                {isAuditing ? 'Running Compliance Audit...' : report.isAudited ? '✓ Audited' : 'Run Compliance Audit'}
                            </button>

                            {/* RLHF Feedback */}
                            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3">
                                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">RLHF Feedback</p>
                                <p className="text-xs text-slate-400 mb-3">Was this a good example of agent performance?</p>
                                <div className="flex gap-3">
                                    <button
                                        onClick={() => onSetFeedback('good')}
                                        className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold border-2 transition-colors ${
                                            report.humanFeedback === 'good'
                                                ? 'bg-green-100 dark:bg-green-500/20 border-green-400 text-green-700 dark:text-green-300'
                                                : 'border-slate-200 dark:border-slate-600 text-slate-500 hover:border-green-400 hover:text-green-600'
                                        }`}
                                    >
                                        <Icon name="thumbs-up" className="h-4 w-4" /> Good
                                    </button>
                                    <button
                                        onClick={() => onSetFeedback('bad')}
                                        className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold border-2 transition-colors ${
                                            report.humanFeedback === 'bad'
                                                ? 'bg-red-100 dark:bg-red-500/20 border-red-400 text-red-700 dark:text-red-300'
                                                : 'border-slate-200 dark:border-slate-600 text-slate-500 hover:border-red-400 hover:text-red-600'
                                        }`}
                                    >
                                        <Icon name="thumbs-down" className="h-4 w-4" /> Bad
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

const CallReports: React.FC = () => {
    const [reports, setReports] = useState<CallReport[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [selectedReport, setSelectedReport] = useState<CallReport | null>(null);
    const [auditingCallId, setAuditingCallId] = useState<string | null>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [searchTerm, setSearchTerm] = useState('');
    const addToast = useToast();

    useEffect(() => {
        const load = async () => {
            try {
                setIsLoading(true);
                const data = await apiService.getCallReports();
                setReports(data);
            } catch {
                setError('Failed to load call reports.');
            } finally {
                setIsLoading(false);
            }
        };
        load();
    }, [addToast]);

    const filtered = reports.filter(r =>
        r.debtorName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.agentName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.outcome?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
    const paginated = filtered.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

    const handleAudit = async (reportId: string) => {
        setAuditingCallId(reportId);
        try {
            await apiService.auditCall(reportId);
            addToast('Compliance Audit completed!', 'success');
            setReports(prev => prev.map(r => r.id === reportId ? { ...r, isAudited: true } : r));
            if (selectedReport?.id === reportId) setSelectedReport(prev => prev ? { ...prev, isAudited: true } : null);
        } catch (e: any) {
            addToast(e.message || 'Audit failed.', 'error');
        } finally {
            setAuditingCallId(null);
        }
    };

    const handleFeedback = async (reportId: string, feedback: 'good' | 'bad' | null) => {
        const report = reports.find(r => r.id === reportId);
        if (!report) return;
        const newFeedback = report.humanFeedback === feedback ? null : feedback;
        try {
            const updated = await apiService.updateCallReport(reportId, { humanFeedback: newFeedback });
            setReports(prev => prev.map(r => r.id === reportId ? updated : r));
            if (selectedReport?.id === reportId) setSelectedReport(updated);
        } catch {
            addToast('Failed to save feedback.', 'error');
        }
    };

    if (isLoading) return (
        <div className="animate-pulse space-y-3">
            <div className="h-10 bg-slate-200 dark:bg-slate-700 rounded-xl w-1/3" />
            {[...Array(5)].map((_, i) => <div key={i} className="h-16 bg-slate-200 dark:bg-slate-700 rounded-xl" />)}
        </div>
    );

    if (error) return <div className="text-center text-red-500 py-8">{error}</div>;

    return (
        <div className="space-y-4">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Icon name="shield-check" className="h-5 w-5 text-brand-accent" />
                        AI Quality Assurance
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {reports.length} interactions monitored and analyzed
                    </p>
                </div>
                <div className="relative">
                    <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Search contact, agent..."
                        value={searchTerm}
                        onChange={e => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                        className="pl-9 pr-4 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-brand-accent focus:border-brand-accent text-slate-900 dark:text-white w-64"
                    />
                </div>
            </div>

            {/* Table */}
            <div className="bg-white dark:bg-brand-secondary rounded-2xl border border-slate-200 dark:border-slate-700/50 overflow-hidden shadow-sm">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700/50">
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Contact</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Agent</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider hidden md:table-cell">Time</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Outcome</th>
                            <th className="px-4 py-3 text-center text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Duration</th>
                            <th className="px-4 py-3 text-center text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Quality Score</th>
                            <th className="px-4 py-3 text-center text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Feedback</th>
                            <th className="px-4 py-3"></th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                        {paginated.length === 0 ? (
                            <tr>
                                <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                                    <Icon name="phone" className="h-10 w-10 mx-auto mb-2 opacity-30" />
                                    <p>No call reports found</p>
                                </td>
                            </tr>
                        ) : paginated.map(report => (
                            <tr key={report.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                                <td className="px-4 py-3">
                                    <div className="font-medium text-slate-900 dark:text-white">{report.debtorName}</div>
                                    {report.aiSupervisorScore !== undefined && report.aiSupervisorScore < 70 && (
                                        <span className="text-[10px] font-bold text-red-500 flex items-center gap-0.5 mt-0.5">
                                            <Icon name="warning" className="h-3 w-3" /> Flagged
                                        </span>
                                    )}
                                </td>
                                <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{report.agentName}</td>
                                <td className="px-4 py-3 text-slate-500 dark:text-slate-400 text-xs hidden md:table-cell">
                                    {new Date(report.timestamp).toLocaleString()}
                                </td>
                                <td className="px-4 py-3"><StatusBadge outcome={report.outcome} /></td>
                                <td className="px-4 py-3 text-center text-slate-600 dark:text-slate-300">{report.duration}s</td>
                                <td className="px-4 py-3 text-center"><ScoreBadge score={report.aiSupervisorScore} /></td>
                                <td className="px-4 py-3 text-center">
                                    {report.humanFeedback === 'good' ? (
                                        <span className="text-green-500"><Icon name="thumbs-up" className="h-4 w-4 inline" /></span>
                                    ) : report.humanFeedback === 'bad' ? (
                                        <span className="text-red-500"><Icon name="thumbs-down" className="h-4 w-4 inline" /></span>
                                    ) : (
                                        <span className="text-slate-300 dark:text-slate-600">—</span>
                                    )}
                                </td>
                                <td className="px-4 py-3">
                                    <button
                                        onClick={() => setSelectedReport(report)}
                                        className="flex items-center gap-1.5 text-xs font-semibold py-1.5 px-3 rounded-lg bg-brand-accent/10 text-brand-accent hover:bg-brand-accent/20 transition-colors"
                                    >
                                        <Icon name="eye" className="h-3.5 w-3.5" />
                                        View
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
                <div className="flex items-center justify-between">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        Showing {(currentPage - 1) * ITEMS_PER_PAGE + 1}–{Math.min(currentPage * ITEMS_PER_PAGE, filtered.length)} of {filtered.length}
                    </p>
                    <div className="flex items-center gap-1">
                        <button
                            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                            disabled={currentPage === 1}
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        >
                            <Icon name="arrow-right" className="h-4 w-4 rotate-180 text-slate-600 dark:text-slate-300" />
                        </button>
                        {[...Array(totalPages)].map((_, i) => (
                            <button
                                key={i}
                                onClick={() => setCurrentPage(i + 1)}
                                className={`w-8 h-8 rounded-lg text-sm font-medium transition-colors ${
                                    currentPage === i + 1
                                        ? 'bg-brand-accent text-white'
                                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                                }`}
                            >
                                {i + 1}
                            </button>
                        ))}
                        <button
                            onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                            disabled={currentPage === totalPages}
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        >
                            <Icon name="arrow-right" className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                        </button>
                    </div>
                </div>
            )}

            {/* Modal */}
            {selectedReport && (
                <ReportModal
                    report={selectedReport}
                    onClose={() => setSelectedReport(null)}
                    onSetFeedback={(f) => handleFeedback(selectedReport.id, f)}
                    onAudit={() => handleAudit(selectedReport.id)}
                    isAuditing={auditingCallId === selectedReport.id}
                />
            )}
        </div>
    );
};

export default CallReports;
