import React, { useState, useEffect, useCallback } from 'react';
import { FunnelStage, ComplianceAlert, PtpEntry, Kpi, CampaignKpiSet, CampaignInfo, LoginEvent } from '../types.ts';
import CampaignFunnel from './dashboard/CampaignFunnel.tsx';
import ComplianceAlerts from './dashboard/ComplianceAlerts.tsx';
import TodaysPtps from './dashboard/TodaysPtps.tsx';
import { Icon } from './Icon.tsx';
import KpiCard from './KpiCard.tsx';
import Tooltip from './Tooltip.tsx';
import CampaignKpiOverview from './dashboard/CampaignKpiOverview.tsx';
import { apiService } from '../services/apiService.ts';
import DatePicker from './DatePicker.tsx';

const DashboardSkeleton: React.FC = () => (
    <div className="animate-pulse space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
            <div className="bg-slate-200 dark:bg-slate-800 h-32 rounded-2xl"></div>
            <div className="bg-slate-200 dark:bg-slate-800 h-32 rounded-2xl"></div>
            <div className="bg-slate-200 dark:bg-slate-800 h-32 rounded-2xl"></div>
            <div className="bg-slate-200 dark:bg-slate-800 h-32 rounded-2xl"></div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-slate-200 dark:bg-slate-800 h-96 rounded-2xl"></div>
            <div className="bg-slate-200 dark:bg-slate-800 h-96 rounded-2xl"></div>
        </div>
    </div>
);

const Dashboard: React.FC = () => {
    const [kpis, setKpis] = useState<Kpi[]>([]);
    const [funnelData, setFunnelData] = useState<FunnelStage[]>([]);
    const [alerts, setAlerts] = useState<ComplianceAlert[]>([]);
    const [ptps, setPtps] = useState<PtpEntry[]>([]);
    const [campaignKpis, setCampaignKpis] = useState<CampaignKpiSet>({});
    const [activeCampaigns, setActiveCampaigns] = useState<CampaignInfo[]>([]);
    const [loginEvents, setLoginEvents] = useState<LoginEvent[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [dateRange, setDateRange] = useState({ start: '', end: '' });

    const loadDashboardData = useCallback(async (currentDateRange: { start: string, end: string }) => {
        try {
            setLoading(true);
            setError(null);
            // In a real app, you would pass the date range to the API call
            const data = await apiService.getDashboardData();
            
            const enhancedKpis: Kpi[] = data.kpis.map((kpi: Kpi) => {
                if (kpi.label === 'SMS Delivered') {
                    return {
                        ...kpi,
                        label: 'Target vs Actual',
                        value: '104%',
                        trend: '+4.2% above target',
                        trendDirection: 'up' as const,
                        icon: 'trending-up' as const,
                        description: 'AI agents are beating performance projections'
                    };
                }
                return kpi;
            });

            setKpis(enhancedKpis);
            setFunnelData(data.funnelData);
            setAlerts(data.alerts);
            setPtps(data.ptps);
            setCampaignKpis(data.campaignKpis.kpiData);
            setActiveCampaigns(data.campaignKpis.campaigns);
            setLoginEvents(data.loginEvents);
        } catch (err: any) {
            setError(err.message || "Failed to load dashboard data. Please try again later.");
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const today = new Date();
        const thirtyDaysAgo = new Date(new Date().setDate(today.getDate() - 30));
        const initialDateRange = {
            start: thirtyDaysAgo.toISOString().split('T')[0],
            end: today.toISOString().split('T')[0],
        };
        setDateRange(initialDateRange);
        loadDashboardData(initialDateRange);
    }, [loadDashboardData]);

    const handleApplyFilter = () => {
        loadDashboardData(dateRange);
    };

    return (
        <section className="space-y-8">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                         <Icon name="brain" className="text-brand-accent h-6 w-6" /> 
                         AI Agent Command Center
                    </h1>
                    <p className="text-slate-500 dark:text-slate-400 mt-1 text-sm bg-brand-accent/10 text-brand-accent px-2 py-1 inline-block rounded-md font-medium">Live Performance Overview</p>
                </div>
                <div className="flex items-center gap-2 bg-white dark:bg-slate-800 p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
                     <DatePicker value={dateRange.start} onChange={value => setDateRange(prev => ({ ...prev, start: value }))} />
                     <span className="text-slate-400">-</span>
                     <DatePicker value={dateRange.end} onChange={value => setDateRange(prev => ({ ...prev, end: value }))} />
                     <button onClick={handleApplyFilter} className="bg-brand-accent text-white p-2 rounded-lg hover:bg-sky-600 transition-colors shadow-sm">
                        <Icon name="filter" className="h-4 w-4" />
                     </button>
                </div>
            </div>

            {loading ? (
                <DashboardSkeleton />
            ) : error ? (
                <div className="flex flex-col items-center justify-center h-96 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <Icon name="warning" className="h-12 w-12 text-rose-500 mb-4" />
                    <p className="text-slate-600 dark:text-slate-300 font-medium">{error}</p>
                    <button onClick={handleApplyFilter} className="mt-4 px-4 py-2 bg-slate-100 dark:bg-slate-700 rounded-lg text-sm font-semibold hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors">Try Again</button>
                </div>
            ) : (
                <>
                    {/* AI Campaign Intelligence */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                        {kpis.map((kpi, idx) => (
                            <KpiCard key={idx} {...kpi} />
                        ))}
                    </div>

                    {/* Execution Flow Diagram */}
                    <div className="w-full flex items-center justify-center py-4 relative">
                        <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t-2 border-dashed border-slate-300 dark:border-slate-600"></div>
                        </div>
                        <div className="relative flex items-center gap-6 bg-slate-50 dark:bg-slate-900 px-6 py-2 rounded-full border border-slate-200 dark:border-slate-700">
                             <div className="flex flex-col items-center text-xs font-semibold text-slate-500">
                                  <Icon name="database" className="h-4 w-4 mb-1" />
                                  Contact Ingest
                             </div>
                             <Icon name="arrow-right" className="h-4 w-4 text-slate-400" />
                             <div className="flex flex-col items-center text-xs font-semibold text-blue-600 dark:text-blue-400">
                                  <Icon name="brain" className="h-4 w-4 mb-1" />
                                  AI Strategy Engine
                             </div>
                             <Icon name="arrow-right" className="h-4 w-4 text-slate-400" />
                             <div className="flex flex-col items-center text-xs font-semibold text-brand-accent">
                                  <Icon name="robot" className="h-4 w-4 mb-1" />
                                  Agent Execution
                             </div>
                             <Icon name="arrow-right" className="h-4 w-4 text-slate-400" />
                             <div className="flex flex-col items-center text-xs font-semibold text-green-600 dark:text-green-400">
                                  <Icon name="dollar" className="h-4 w-4 mb-1" />
                                  Outcomes
                             </div>
                        </div>
                    </div>

                    {/* AI Workforce Execution */}
                    <div>
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight mb-4 flex items-center gap-2">
                             <Icon name="robot" className="text-brand-accent h-6 w-6" /> 
                             AI Agent Workforce
                        </h2>
                        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                            {/* Main Chart Area */}
                            <div className="xl:col-span-2 flex flex-col gap-6">
                                <CampaignFunnel data={funnelData} loginEvents={loginEvents} />
                                <CampaignKpiOverview kpiData={campaignKpis} campaigns={activeCampaigns} />
                            </div>

                            {/* Side Column */}
                            <div className="flex flex-col gap-6">
                                <TodaysPtps ptps={ptps} />
                                <ComplianceAlerts alerts={alerts} />
                            </div>
                        </div>
                    </div>
                </>
            )}
        </section>
    );
};

export default Dashboard;

