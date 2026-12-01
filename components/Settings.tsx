import React, { useState, useEffect, useCallback } from 'react';
// FIX: Added `CallingCadence` to the import from `../types.ts` to resolve a TypeScript error.
import { BillingMeterEntry, ResilienceStatus, ProposedRuleUpdate, JurisdictionRule, IconName, AIAgentProfile, BrandingProfile, Portfolio, BrandedCallingSettings, CallingCadence } from '../types';
import UsageSummaryWidget from './settings/UsageSummaryWidget.tsx';
import WebhookTester from './settings/WebhookTester.tsx';
import ResilienceStatusWidget from './settings/ResilienceStatusWidget.tsx';
import ComplianceUpdates from './settings/ComplianceUpdates.tsx';
import ApiIntegrationGuide from './settings/ApiIntegrationGuide.tsx';
import { Icon } from './Icon.tsx';
import { apiService } from '../services/apiService.ts';
import Tooltip from './Tooltip.tsx';
import { useToast } from '../hooks/useToast.ts';
import TwilioTester from './settings/TwilioTester.tsx';
import BrandingManager from './intelligence/BrandingManager.tsx';
// import AuditLogs from './AuditLogs.tsx';
import A2PDashboard from './settings/A2PDashboard.tsx';
import EmailWarmupDashboard from './settings/EmailWarmupDashboard.tsx';
import AuditLogs from './AuditLogs.tsx';
import ApiKeyManager from './settings/ApiKeyManager.tsx';

type SettingsTab = 'general' | 'compliance' | 'api' | 'notifications' | 'diagnostics' | 'branding' | 'audit' | 'email' | 'a2p';

// Define a comprehensive type for the settings object
interface PlatformSettings {
    appName: string;
    brandColor: string;
    defaultContactPhone: string;
    defaultContactEmail: string;
    callingCadence: CallingCadence;
    isBehaviorSimulationEnabled: boolean;
    incubationHours: number;
    brandedCallingSettings: BrandedCallingSettings;
    isAutoComplianceEnabled: boolean;
    emailNotifications: {
        enabled: boolean;
        recipientEmail: string;
        onComplianceAlert: boolean;
        onAgentCreation: boolean;
    };
    defaultTwilioSid: string;
    defaultTwilioAuthToken: string;
    twilioCallStatusWebhookUrl: string;
    twilioIncomingMessageWebhookUrl: string;
    proposedRuleUpdates?: ProposedRuleUpdate[];
}

const SettingsSkeleton: React.FC = () => (
    <div className="animate-pulse space-y-4">
        <div className="h-12 w-full bg-slate-200 dark:bg-brand-secondary rounded-lg"></div>
        <div className="h-64 w-full bg-slate-200 dark:bg-brand-secondary rounded-lg"></div>
    </div>
);

interface SettingsProps {
    // [Hydrogen 4] Original: onPreviewPaymentPage: (profileId: string) => void;
    onPreviewPaymentPage?: (profileId: string) => void;
}

const Settings: React.FC<SettingsProps> = ({ onPreviewPaymentPage }) => {
    const [activeTab, setActiveTab] = useState<SettingsTab>('general');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const addToast = useToast();

    // Unified state for all settings
    const [settings, setSettings] = useState<Partial<PlatformSettings>>({});
    
    // State for other data fetched on this page
    const [billingLog, setBillingLog] = useState<BillingMeterEntry[]>([]);
    const [resilienceStatus, setResilienceStatus] = useState<ResilienceStatus | null>(null);
    const [jurisdictionRules, setJurisdictionRules] = useState<JurisdictionRule[]>([]);
    const [agents, setAgents] = useState<AIAgentProfile[]>([]);
    const [brandingProfiles, setBrandingProfiles] = useState<BrandingProfile[]>([]);
    const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
    
    const loadData = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);
            const [billingData, complianceData, settingsData, agentsData, portfolioData] = await Promise.all([
                apiService.getBillingData(),
                apiService.getComplianceData(),
                apiService.getSettings(),
                apiService.getAgents(),
                apiService.getPortfolios(),
            ]);

            setBillingLog(billingData.billingLog);
            setResilienceStatus(billingData.resilienceStatus);
            setSettings(settingsData || {});
            setJurisdictionRules(complianceData.jurisdictionRules);
            setBrandingProfiles(complianceData.brandingProfiles);
            setAgents(agentsData);
            setPortfolios(portfolioData);

        } catch (err: any) {
            setError(err.message || "Failed to load settings data.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);
    
    const handleSettingsChange = (field: keyof PlatformSettings, value: any) => {
        setSettings(prev => ({ ...prev, [field]: value }));
    };

    const handleEmailSettingsChange = (field: string, value: any) => {
        const newEmailSettings = { ...(settings.emailNotifications || {}), [field]: value };
        handleSettingsChange('emailNotifications', newEmailSettings);
    };

    const handleSaveSettings = async (sectionName: string) => {
        try {
            await apiService.updateSettings(settings);
            addToast(`${sectionName} settings saved!`, 'success');
        } catch(err) {
            addToast('Failed to update settings.', 'error');
            loadData(); // Revert changes on fail
        }
    };
    
    const TabButton: React.FC<{ tabName: SettingsTab; label: string; icon: IconName }> = ({ tabName, label, icon }) => (
        <button
            onClick={() => setActiveTab(tabName)}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                activeTab === tabName
                    ? 'bg-sky-100 text-sky-600 dark:bg-brand-accent/20 dark:text-brand-accent'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700/50'
            }`}
        >
            <Icon name={icon} className="h-5 w-5" />
            {label}
        </button>
    );

    const renderContent = () => {
        if (loading) return <SettingsSkeleton />;
        if (error) return <div className="text-red-500 text-center">{error}</div>;

        switch (activeTab) {
            case 'general':
                return (
                    <div className="space-y-4">
                         <div className="bg-white dark:bg-brand-secondary p-4 sm:p-6 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50">
                            <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">Platform Branding</h3>
                            <div className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label htmlFor="appName" className="text-sm font-medium text-slate-600 dark:text-slate-300">Application Name</label>
                                        <input id="appName" type="text" value={settings.appName || ''} onChange={(e) => handleSettingsChange('appName', e.target.value)} className="mt-1 w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md" />
                                    </div>
                                    <div>
                                        <label htmlFor="brandColor" className="text-sm font-medium text-slate-600 dark:text-slate-300">Primary Brand Color</label>
                                        <input id="brandColor" type="color" value={settings.brandColor || '#0EA5E9'} onChange={(e) => handleSettingsChange('brandColor', e.target.value)} className="mt-1 w-full p-1 h-10 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md" />
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label htmlFor="defaultContactPhone" className="text-sm font-medium text-slate-600 dark:text-slate-300">Default Contact Phone</label>
                                        <input id="defaultContactPhone" type="text" value={settings.defaultContactPhone || ''} onChange={(e) => handleSettingsChange('defaultContactPhone', e.target.value)} className="mt-1 w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md" />
                                    </div>
                                    <div>
                                        <label htmlFor="defaultContactEmail" className="text-sm font-medium text-slate-600 dark:text-slate-300">Default Contact Email</label>
                                        <input id="defaultContactEmail" type="email" value={settings.defaultContactEmail || ''} onChange={(e) => handleSettingsChange('defaultContactEmail', e.target.value)} className="mt-1 w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md" />
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="bg-white dark:bg-brand-secondary p-4 sm:p-6 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50">
                            <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">Default Twilio Integration</h3>
                            <div className="space-y-4">
                                <div>
                                    <label className="text-sm font-medium text-slate-600 dark:text-slate-300">Account SID</label>
                                    <input type="text" value={settings.defaultTwilioSid || ''} onChange={(e) => handleSettingsChange('defaultTwilioSid', e.target.value)} className="mt-1 w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md" />
                                </div>
                                <div>
                                    <label className="text-sm font-medium text-slate-600 dark:text-slate-300">Auth Token</label>
                                    <input type="password" value={settings.defaultTwilioAuthToken || ''} onChange={(e) => handleSettingsChange('defaultTwilioAuthToken', e.target.value)} className="mt-1 w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md" />
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-end">
                            <button onClick={() => handleSaveSettings('General')} className="bg-brand-accent text-white font-semibold py-2 px-4 rounded-lg hover:bg-sky-600">
                                Save General Settings
                            </button>
                        </div>
                        <UsageSummaryWidget billingLog={billingLog} accountCredits={resilienceStatus?.accountCredits || 0} />
                        {resilienceStatus && <ResilienceStatusWidget status={resilienceStatus} />}
                    </div>
                );
            case 'compliance':
                return (
                    <ComplianceUpdates 
                        jurisdictionRules={jurisdictionRules}
                        setJurisdictionRules={setJurisdictionRules}
                        proposedRuleUpdates={settings.proposedRuleUpdates || []}
                        setProposedRuleUpdates={(updates) => handleSettingsChange('proposedRuleUpdates', updates)}
                        isAutoComplianceEnabled={settings.isAutoComplianceEnabled || false}
                        setIsAutoComplianceEnabled={(val) => handleSettingsChange('isAutoComplianceEnabled', val)}
                    />
                );
            case 'api':
                 return <ApiKeyManager />;

            case 'notifications':
                 return (
                    <div className="space-y-4">
                        <div className="bg-white dark:bg-brand-secondary p-4 sm:p-6 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50 max-w-2xl mx-auto">
                            <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">Email Notification Settings</h3>
                            <div className="space-y-4">
                                 <ToggleSwitch
                                    label="Enable Email Notifications"
                                    enabled={settings.emailNotifications?.enabled || false}
                                    setEnabled={(val) => handleEmailSettingsChange('enabled', val)}
                                    description="Receive email alerts for key platform events."
                                />
                                <div className={`space-y-4 transition-opacity ${settings.emailNotifications?.enabled ? 'opacity-100' : 'opacity-50 pointer-events-none'}`}>
                                    <div>
                                        <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Recipient Email Address</label>
                                        <input type="email" value={settings.emailNotifications?.recipientEmail || ''} onChange={(e) => handleEmailSettingsChange('recipientEmail', e.target.value)} className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md" />
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="flex justify-end max-w-2xl mx-auto">
                             <button onClick={() => handleSaveSettings('Notification')} className="bg-brand-accent text-white font-semibold py-2 px-4 rounded-lg hover:bg-sky-600">
                                Save Notification Settings
                            </button>
                        </div>
                    </div>
                );
            case 'diagnostics':
                return (
                    <div className="space-y-4">
                         <TwilioTester brandingProfiles={brandingProfiles} agents={agents} />
                         <WebhookTester />
                    </div>
                );
            case 'branding':
                return <BrandingManager 
                            profiles={brandingProfiles} 
                            setProfiles={setBrandingProfiles} 
                            brandedCallingSettings={settings.brandedCallingSettings || { isEnabled: true, defaultBrandingProfileId: null }}
                            setBrandedCallingSettings={(val) => handleSettingsChange('brandedCallingSettings', val)}
                            onPreviewPaymentPage={onPreviewPaymentPage}
                            portfolios={portfolios}
                            defaultTwilioSid={settings.defaultTwilioSid}
                            defaultTwilioAuthToken={settings.defaultTwilioAuthToken}
                        />;
            case 'audit':
                return <AuditLogs />;
            case 'email':
                return <EmailWarmupDashboard />;
            case 'a2p':
                return <A2PDashboard />;
            default:
                return null;
        }
    };
    
    // Helper component since the original was moved.
    const ToggleSwitch: React.FC<{ label: string; enabled: boolean; setEnabled: (enabled: boolean) => void; description?: string }> = ({ label, enabled, setEnabled, description }) => (
        <div className="flex items-start justify-between">
            <div>
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">{label}</label>
                {description && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{description}</p>}
            </div>
            <button type="button" onClick={() => setEnabled(!enabled)} className={`relative inline-flex items-center h-6 rounded-full w-11 transition-colors flex-shrink-0 ${enabled ? 'bg-brand-success' : 'bg-slate-300 dark:bg-slate-600'}`}>
                <span className={`inline-block w-4 h-4 transform bg-white rounded-full transition-transform ${enabled ? 'translate-x-6' : 'translate-x-1'}`} />
            </button>
        </div>
    );

    return (
        <section className="space-y-4">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Platform Settings &amp; Configuration</h2>
            
            <div className="border-b border-slate-200 dark:border-slate-700">
                <nav className="flex flex-wrap gap-2" aria-label="Tabs">
                    <TabButton tabName="general" label="General" icon="settings" />
                    <TabButton tabName="branding" label="Branding" icon="building" />
                    <TabButton tabName="email" label="Email Warmup" icon="email" />
                    <TabButton tabName="a2p" label="A2P 10DLC" icon="smartphone" />
                    <TabButton tabName="compliance" label="Compliance" icon="shield-check" />
                    <TabButton tabName="notifications" label="Notifications" icon="bell" />
                    <TabButton tabName="api" label="API & Integrations" icon="zap" />
                    <TabButton tabName="diagnostics" label="Diagnostics" icon="beaker" />
                    <TabButton tabName="audit" label="Audit Logs" icon="clock" />
                </nav>
            </div>
            
            <div className="mt-4">
                {renderContent()}
            </div>
        </section>
    );
};

export default Settings;

