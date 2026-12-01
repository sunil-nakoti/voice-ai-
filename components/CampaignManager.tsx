
import React, { useState, useEffect } from 'react';
import { Portfolio, Debtor, DebtorStatus, SavedPlaybook, AvailablePhoneNumber, AIAgentProfile, PortfolioStatus, BillingEventType, BrandingProfile, LoginEvent, NumberPool, IconName, Playbook } from '../types.ts';
import CampaignImport from './CampaignImport.tsx';
import PortfolioTable from './PortfolioTable.tsx';
import DebtorTable from './DebtorTable.tsx';
import LaunchCampaign from './LaunchCampaign.tsx';
import DiscordNotification from './DiscordNotification.tsx';
// [Hydrogen 4] Removed Debt Catalyst sync modal import
// import SyncCatalystModal from './SyncCatalystModal.tsx';
import DataEnrichmentImport from './DataEnrichmentImport.tsx';
import { apiService } from '../services/apiService.ts';
import { Icon } from './Icon.tsx';
import Tooltip from './Tooltip.tsx';
import { useToast } from '../hooks/useToast';
import ConfirmationModal from './ConfirmationModal.tsx';

const CampaignManagerSkeleton: React.FC = () => (
    <div className="space-y-4 animate-pulse">
        <div className="bg-slate-200 dark:bg-brand-secondary h-48 rounded-lg"></div>
        <div className="bg-slate-200 dark:bg-brand-secondary h-80 rounded-lg"></div>
        <div className="bg-slate-200 dark:bg-brand-secondary h-64 rounded-lg"></div>
    </div>
);

const CampaignManager: React.FC = () => {
    const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
    const [selectedPortfolioIds, setSelectedPortfolioIds] = useState<Set<string>>(new Set());
    const [view, setView] = useState<'portfolios' | 'debtors'>('portfolios');
    const [currentPortfolio, setCurrentPortfolio] = useState<Portfolio | null>(null);
    const [notification, setNotification] = useState<{ debtor: Debtor; message: string; icon: 'check' | 'warning' } | null>(null);

    // Data fetched from backend
    const [playbooks, setPlaybooks] = useState<SavedPlaybook[]>([]);
    const [phoneNumbers, setPhoneNumbers] = useState<AvailablePhoneNumber[]>([]);
    // FIX: Updated type to AIAgentProfile to match backend
    const [aiAgents, setAiAgents] = useState<AIAgentProfile[]>([]);
    const [brandingProfiles, setBrandingProfiles] = useState<BrandingProfile[]>([]);
    const [numberPools, setNumberPools] = useState<NumberPool[]>([]);
    const [loginEvents, setLoginEvents] = useState<LoginEvent[]>([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    // [Hydrogen 4] Removed Debt Catalyst sync modal state
    // const [isSyncing, setIsSyncing] = useState(false);
    // const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
    const [statusUpdateInfo, setStatusUpdateInfo] = useState<{ portfolio: Portfolio; status: PortfolioStatus } | null>(null);
    const addToast = useToast();

    const loadData = async () => {
        try {
            setLoading(true);
            setError(null);
            const [portfoliosData, launchConfigData, complianceData] = await Promise.all([
                apiService.getPortfolios(),
                apiService.getLaunchConfig(),
                apiService.getComplianceData(),
            ]);
            setPortfolios(portfoliosData);
            setPlaybooks(launchConfigData.playbooks);
            setPhoneNumbers(launchConfigData.phoneNumbers);
            setAiAgents(launchConfigData.aiAgents);
            setBrandingProfiles(launchConfigData.brandingProfiles);
            setNumberPools(complianceData.numberPools);
        } catch (err: any) {
            setError(err.message || 'Failed to load campaign data.');
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    /* [Hydrogen 4] Removed Debt Catalyst sync handler
    const handleConfirmSync = async (portfolioIds: string[]) => {
        setIsSyncing(true);
        setIsSyncModalOpen(false);
        try {
            const result = await apiService.syncSelectedCatalystPortfolios(portfolioIds);
            addToast(result.message || `${result.count} portfolios synced successfully!`, 'success');
            await loadData();
        } catch (err: any) {
            addToast(`Sync failed: ${err.message}`, 'error');
        } finally {
            setIsSyncing(false);
        }
    };
    */

    const handleViewDebtors = (portfolio: Portfolio) => {
        setCurrentPortfolio(portfolio);
        setView('debtors');
    };

    const handleBackToPortfolios = () => {
        setCurrentPortfolio(null);
        setView('portfolios');
    };

    const handlePortfolioUpdate = (updatedPortfolio: Portfolio) => {
        setPortfolios(prev => prev.map(p => p.id === updatedPortfolio.id ? updatedPortfolio : p));
        setCurrentPortfolio(updatedPortfolio);
    };


    const handleUpdateDebtorStatus = async (debtorId: string, status: DebtorStatus) => {
        // [Hydrogen 4] Original: console.log(`Updating debtor ${debtorId} to status ${status}`);
        try {
            await apiService.updateContactStatus(debtorId, status);
        } catch (err) {
            console.error('Failed to update contact status:', err);
        }
    };

    const handleUpdatePortfolioStatus = async (portfolioId: string, status: PortfolioStatus) => {
        try {
            const updatedPortfolio = await apiService.updatePortfolio(portfolioId, { status });
            setPortfolios(prev => prev.map(p => p.id === portfolioId ? updatedPortfolio : p));
            addToast(`Campaign "${updatedPortfolio.name}" status updated to ${status}.`, 'success');
        } catch (err) {
            addToast('Failed to update portfolio status.', 'error');
        }
    };

    const confirmStatusUpdate = () => {
        if (statusUpdateInfo) {
            handleUpdatePortfolioStatus(statusUpdateInfo.portfolio.id, statusUpdateInfo.status);
            setStatusUpdateInfo(null);
        }
    };

    const getModalContent = () => {
        if (!statusUpdateInfo) return null;
        const { portfolio, status } = statusUpdateInfo;
        switch (status) {
            case 'Active':
                return { title: 'Start Campaign', message: `Are you sure you want to start the campaign "${portfolio.name}"? This will begin AI outreach.`, confirmText: 'Start Campaign', confirmVariant: 'primary' as const, icon: 'rocket' as IconName };
            case 'Paused':
                return { title: 'Pause Campaign', message: `Are you sure you want to pause the campaign "${portfolio.name}"? All AI activity will be halted.`, confirmText: 'Pause Campaign', confirmVariant: 'danger' as const, icon: 'pause' as IconName };
            case 'Completed':
                return { title: 'Complete Campaign', message: `Are you sure you want to mark the campaign "${portfolio.name}" as completed? This action cannot be undone.`, confirmText: 'Mark as Complete', confirmVariant: 'danger' as const, icon: 'check' as IconName };
            default:
                return null;
        }
    };
    const modalContent = getModalContent();

    const handleUpdateSettlementOffer = async (portfolioId: string, percentage: number) => {
        try {
            const updatedPortfolio = await apiService.updatePortfolio(portfolioId, { settlementOfferPercentage: percentage });
            setPortfolios(prev => prev.map(p => p.id === portfolioId ? updatedPortfolio : p));
            addToast(`Settlement offer for "${updatedPortfolio.name}" updated to ${percentage}%.`, 'success');
        } catch (err) {
            addToast('Failed to update settlement offer.', 'error');
        }
    };

    const handleUpdateBrandingProfile = async (portfolioId: string, brandingProfileId: string) => {
        try {
            const updatedPortfolio = await apiService.updatePortfolio(portfolioId, { brandingProfileId });
            setPortfolios(prev => prev.map(p => p.id === portfolioId ? updatedPortfolio : p));
            addToast(`Branding updated for "${updatedPortfolio.name}".`, 'success');
        } catch (err) {
            addToast('Failed to update branding.', 'error');
        }
    };

    const handleLaunchCampaign = async (config: { portfolioId: string; playbookId: string; agentId: string; brandingProfileId: string; phoneNumberIds: string[] }) => {
        try {
            const payload: Partial<Portfolio> = {
                status: 'Active',
                brandingProfileId: config.brandingProfileId,
                activePlaybookId: config.playbookId,
                activeAgentId: config.agentId,
                activePhoneNumberIds: config.phoneNumberIds,
            };
            const updatedPortfolio = await apiService.updatePortfolio(config.portfolioId, payload);
            setPortfolios(prev => prev.map(p => p.id === config.portfolioId ? updatedPortfolio : p));
            addToast(`Campaign "${updatedPortfolio.name}" launched successfully!`, 'success');
        } catch (err) {
            addToast('Failed to launch campaign.', 'error');
        }
    };

    const handleDeletePortfolio = async (portfolioId: string) => {
        try {
            await apiService.deletePortfolio(portfolioId);
            const deletedPortfolioName = portfolios.find(p => p.id === portfolioId)?.name;
            setPortfolios(prev => prev.filter(p => p.id !== portfolioId));
            addToast(`Portfolio "${deletedPortfolioName || 'Unknown'}" deleted successfully.`, 'success');
        } catch (err: any) {
            addToast(`Failed to delete portfolio: ${err.message}`, 'error');
        }
    };

    const handleShowNotification = (debtor: Debtor, message: string, icon: 'check' | 'warning') => {
        setNotification({ debtor, message, icon });
        setTimeout(() => setNotification(null), 5000); // Auto-dismiss after 5 seconds
    };

    return (
        <div className="space-y-4">
            {view === 'portfolios' ? (
                <>
                    <LaunchCampaign
                        portfolios={portfolios}
                        playbooks={playbooks}
                        phoneNumbers={phoneNumbers}
                        aiAgents={aiAgents}
                        brandingProfiles={brandingProfiles}
                        numberPools={numberPools}
                        onLaunch={handleLaunchCampaign}
                        onAgentCreated={(agent) => setAiAgents(prev => [...prev, agent])}
                        onPlaybookCreated={(playbook) => setPlaybooks(prev => [...prev, { id: playbook.id!, name: playbook.name }])}
                    />
                    <div className="flex justify-between items-center mt-4">
                        {/* [Hydrogen 4] Original: Portfolios */}
                        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Contact Lists &amp; Campaigns</h2>
                        {/* [Hydrogen 4] External Debt Catalyst sync button hidden by default (kept commented cleanly):
                         <Tooltip content="Fetch the latest contacts and lists from your connected CRM or dialer.">
                            <button
                                onClick={() => setIsSyncModalOpen(true)}
                                disabled={isSyncing}
                                className="flex items-center gap-2 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold py-2 px-4 rounded-lg hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-slate-500 dark:focus:ring-offset-brand-primary"
                            >
                                <Icon name={isSyncing ? 'spinner' : 'refresh'} className={`h-5 w-5 ${isSyncing ? 'animate-spin' : ''}`} />
                                {isSyncing ? 'Syncing...' : 'Sync from Dialer / CRM'}
                            </button>
                        </Tooltip> */}
                    </div>
                    <PortfolioTable
                        portfolios={portfolios}
                        onViewDebtors={handleViewDebtors}
                        selectedPortfolioIds={selectedPortfolioIds}
                        setSelectedPortfolioIds={setSelectedPortfolioIds}
                        onRequestStatusUpdate={(portfolio, status) => setStatusUpdateInfo({ portfolio, status })}
                        onUpdateSettlementOffer={handleUpdateSettlementOffer}
                        onDeletePortfolio={handleDeletePortfolio}
                        brandingProfiles={brandingProfiles}
                        onUpdateBrandingProfile={handleUpdateBrandingProfile}
                        loginEvents={loginEvents}
                        aiAgents={aiAgents}
                        playbooks={playbooks}
                    />
                    <CampaignImport onImportSuccess={loadData} />
                    <DataEnrichmentImport onImportSuccess={loadData} />
                </>
            ) : currentPortfolio ? (
                <DebtorTable
                    portfolio={currentPortfolio}
                    onBack={handleBackToPortfolios}
                    onUpdateDebtorStatus={handleUpdateDebtorStatus}
                    onShowNotification={handleShowNotification}
                    onPortfolioUpdate={handlePortfolioUpdate}
                />
            ) : null}
            {notification && (
                <DiscordNotification
                    debtor={notification.debtor}
                    message={notification.message}
                    icon={notification.icon}
                    onClose={() => setNotification(null)}
                />
            )}
            {/* [Hydrogen 4] Removed external Debt Catalyst Sync modal */}
            {/* <SyncCatalystModal 
                isOpen={isSyncModalOpen}
                onClose={() => setIsSyncModalOpen(false)}
                onSync={handleConfirmSync}
            /> */}
            {statusUpdateInfo && modalContent && (
                <ConfirmationModal
                    isOpen={!!statusUpdateInfo}
                    onClose={() => setStatusUpdateInfo(null)}
                    onConfirm={confirmStatusUpdate}
                    title={modalContent.title}
                    confirmText={modalContent.confirmText}
                    confirmVariant={modalContent.confirmVariant}
                    icon={modalContent.icon}
                >
                    <p>{modalContent.message}</p>
                </ConfirmationModal>
            )}
        </div>
    );
};

export default CampaignManager;
