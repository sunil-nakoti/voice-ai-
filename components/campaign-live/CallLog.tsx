import React, { useState, useEffect, useMemo } from 'react';
import { Icon } from '../Icon';
import { apiService } from '../../services/apiService';

const CallLog: React.FC = () => {
    const [calls, setCalls] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [filters, setFilters] = useState({ search: '', outcome: 'all', sentiment: 'all', score: 'all' });
    const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' }>({ key: 'timestamp', direction: 'desc' });

    useEffect(() => {
        apiService.getCallReports().then(data => {
            setCalls(data || []);
        }).catch(() => setCalls([])).finally(() => setLoading(false));
    }, []);

    const filtered = useMemo(() => {
        return calls.filter(c => {
            const s = filters.search.toLowerCase();
            const matchSearch = !s || c.debtorName?.toLowerCase().includes(s) || c.agentName?.toLowerCase().includes(s) || c.callSid?.toLowerCase().includes(s);
            const matchOutcome = filters.outcome === 'all' || c.outcome?.toLowerCase() === filters.outcome;
            const matchSentiment = filters.sentiment === 'all' || c.sentiment === filters.sentiment;
            const matchScore = filters.score === 'all' ||
                (filters.score === '>80' && c.aiSupervisorScore > 80) ||
                (filters.score === '<70' && c.aiSupervisorScore < 70);
            return matchSearch && matchOutcome && matchSentiment && matchScore;
        }).sort((a, b) => {
            const av = a[sortConfig.key], bv = b[sortConfig.key];
            return sortConfig.direction === 'asc' ? (av > bv ? 1 : -1) : (av < bv ? 1 : -1);
        });
    }, [calls, filters, sortConfig]);

    const handleSort = (key: string) => setSortConfig(prev => ({ key, direction: prev.key === key && prev.direction === 'desc' ? 'asc' : 'desc' }));

    if (loading) return <div className="animate-pulse h-96 bg-slate-200 dark:bg-brand-secondary rounded-lg"></div>;

    return (
        <>
            <div>
                <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Calls</h1>
                <p className="text-slate-500 dark:text-slate-400 mt-1">{calls.length.toLocaleString()} total calls</p>
            </div>

            <div className="mt-4 p-4 bg-white dark:bg-brand-secondary rounded-lg border border-slate-200 dark:border-slate-700/50 space-y-4">
                <div className="relative">
                    <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                    <input type="text" placeholder="Search by debtor, agent, or call ID..." value={filters.search}
                        onChange={e => setFilters(p => ({ ...p, search: e.target.value }))}
                        className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md py-2 pl-10 pr-4 text-slate-900 dark:text-white focus:ring-1 focus:ring-brand-accent" />
                </div>
                <div className="grid grid-cols-3 gap-4">
                    <select value={filters.outcome} onChange={e => setFilters(p => ({ ...p, outcome: e.target.value }))}
                        className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md p-2 text-slate-900 dark:text-white">
                        <option value="all">All Outcomes</option>
                        <option value="completed">Completed</option>
                        <option value="initiated">Initiated</option>
                        <option value="failed">Failed</option>
                    </select>
                    <select value={filters.score} onChange={e => setFilters(p => ({ ...p, score: e.target.value }))}
                        className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md p-2 text-slate-900 dark:text-white">
                        <option value="all">All Scores</option>
                        <option value=">80">Score &gt; 80</option>
                        <option value="<70">Score &lt; 70</option>
                    </select>
                    <select value={filters.sentiment} onChange={e => setFilters(p => ({ ...p, sentiment: e.target.value }))}
                        className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md p-2 text-slate-900 dark:text-white">
                        <option value="all">All Sentiments</option>
                        <option value="Positive">Positive</option>
                        <option value="Neutral">Neutral</option>
                        <option value="Negative">Negative</option>
                    </select>
                </div>
            </div>

            <div className="overflow-x-auto bg-white dark:bg-brand-secondary rounded-lg border border-slate-200 dark:border-slate-700/50 mt-4">
                <table className="w-full text-sm text-left text-slate-600 dark:text-brand-text">
                    <thead className="text-xs text-slate-500 dark:text-slate-300 uppercase bg-slate-50 dark:bg-slate-800/50">
                        <tr>
                            <th className="px-6 py-3">Debtor</th>
                            <th className="px-6 py-3">Agent</th>
                            <th className="px-6 py-3 cursor-pointer" onClick={() => handleSort('timestamp')}>
                                <div className="flex items-center gap-1">Date {sortConfig.key === 'timestamp' && <Icon name="chevron-down" className={`h-4 w-4 ${sortConfig.direction === 'asc' ? 'rotate-180' : ''}`} />}</div>
                            </th>
                            <th className="px-6 py-3">Outcome</th>
                            <th className="px-6 py-3 cursor-pointer" onClick={() => handleSort('aiSupervisorScore')}>
                                <div className="flex items-center gap-1">AI Score {sortConfig.key === 'aiSupervisorScore' && <Icon name="chevron-down" className={`h-4 w-4 ${sortConfig.direction === 'asc' ? 'rotate-180' : ''}`} />}</div>
                            </th>
                            <th className="px-6 py-3">Duration</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filtered.length === 0 ? (
                            <tr><td colSpan={6} className="px-6 py-12 text-center text-slate-500">No call reports found.</td></tr>
                        ) : filtered.map((call: any) => (
                            <tr key={call.id} className="border-b border-slate-200 dark:border-slate-700/50 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                <td className="px-6 py-4 font-medium text-slate-900 dark:text-white">{call.debtorName}</td>
                                <td className="px-6 py-4">{call.agentName}</td>
                                <td className="px-6 py-4">{new Date(call.timestamp).toLocaleString()}</td>
                                <td className="px-6 py-4 capitalize">{call.outcome || 'N/A'}</td>
                                <td className="px-6 py-4 font-semibold">{call.aiSupervisorScore || 'N/A'}</td>
                                <td className="px-6 py-4">{call.duration ? `${call.duration}s` : 'N/A'}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </>
    );
};

export default CallLog;

