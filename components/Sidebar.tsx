import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { Icon } from './Icon.tsx';
import { IconName, View, Theme, User } from '../types.ts';
import Tooltip from './Tooltip.tsx';

interface NavItemProps {
    icon: IconName;
    label: string;
    active?: boolean;
    isCollapsed: boolean;
    onClick: () => void;
    isMobile?: boolean;
}

const NavItem: React.FC<NavItemProps> = ({ icon, label, active, isCollapsed, onClick, isMobile }) => (
    <button
        onClick={onClick}
        className={`flex items-center p-2.5 rounded-lg transition-colors duration-200 w-full text-left whitespace-nowrap ${active
            ? 'bg-brand-accent/20 text-brand-accent dark:text-white'
            : 'text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            } ${isCollapsed && !isMobile ? 'justify-center' : ''}`}
    >
        <Icon name={icon} className="h-5 w-5 flex-shrink-0" />
        <span className={`font-medium ml-3 transition-opacity duration-200 ${isCollapsed && !isMobile ? 'opacity-0 w-0 hidden' : 'opacity-100'}`}>{label}</span>
    </button>
);

interface SidebarProps {
    appName: string;
    isCollapsed: boolean;
    toggleSidebar: () => void;
    theme: Theme;
    toggleTheme: () => void;
    // [Hydrogen 4] Original: onPreviewDefaultPaymentPage: () => void;
    onPreviewDefaultPaymentPage?: () => void;
    user: User | null;
    isMobileOpen: boolean;
    closeMobileSidebar: () => void;
}

// [Hydrogen 4] Separate superAdminOnly flag so client 'admin' users never see Platform SuperAdmin Portal
// Original: const mainNavItems: { view: View; label: string; icon: IconName; tooltip: string, adminOnly?: boolean }[] = [
const mainNavItems: { view: View; label: string; icon: IconName; tooltip: string; adminOnly?: boolean; superAdminOnly?: boolean }[] = [
    { view: 'dashboard', label: 'Dashboard', icon: 'dashboard', tooltip: 'Real-time overview of agent performance and campaign metrics.' },
    { view: 'intelligence', label: 'Intelligence', icon: 'brain', tooltip: 'Design, train, and analyze your AI agents and conversation strategies.' },
    { view: 'agentCommand', label: 'AI Agents', icon: 'robot', tooltip: 'Monitor and manage your autonomous AI agent workforce.' },
    { view: 'appointments', label: 'Appointments', icon: 'calendar', tooltip: 'View AI-booked appointments and connect per-admin Google Sheets.' },
    { view: 'integrations', label: 'Integrations', icon: 'zap', tooltip: 'Connect CRMs, dialers, SMS, email platforms, and manage your team.' },
    { view: 'compliance', label: 'Compliance', icon: 'clipboard-list', tooltip: 'Review flagged interactions and manage compliance rules.', adminOnly: true },
    // [Hydrogen 4] Original: { view: 'superadmin', label: 'SuperAdmin', icon: 'shield-check', tooltip: '...', adminOnly: true },
    { view: 'superadmin', label: 'SuperAdmin', icon: 'shield-check', tooltip: 'Platform owner portal — create client admins, manage billing, plans, and AI voice stacks.', superAdminOnly: true },
];

const campaignParentItem: { view: View; label: string; icon: IconName; tooltip: string } = {
    view: 'campaigns', label: 'Campaigns', icon: 'rocket',
    tooltip: 'Manage contact lists and launch AI-driven outreach campaigns.',
};

const campaignSubItems: { view: View; label: string; icon: IconName; tooltip: string }[] = [
    { view: 'campaigns', label: 'Workflows', icon: 'drip', tooltip: 'AI-generated outreach campaign workflows.' },
    { view: 'playbooks', label: 'Playbooks', icon: 'git-branch', tooltip: 'Build and manage AI conversation playbooks.' },
    { view: 'campaignLive', label: 'Live Monitor', icon: 'zap', tooltip: 'Monitor active campaigns in real-time.' },
    { view: 'paymentReporting', label: 'Reporting', icon: 'reports', tooltip: 'Track and analyze campaign performance.' },
];

const settingsParentItem: { view: View; label: string; icon: IconName; tooltip: string, adminOnly?: boolean } = { view: 'settings', label: 'Settings', icon: 'settings', tooltip: 'Configure platform settings.', adminOnly: true };

const settingsSubItems: { view: View; label: string; icon: IconName; tooltip: string }[] = [
    { view: 'settings', label: 'General', icon: 'settings', tooltip: 'Configure platform settings.' },
    { view: 'fileUpload', label: 'Contacts', icon: 'upload', tooltip: 'Import and manage contacts.' },
];


const Sidebar: React.FC<SidebarProps> = ({ appName, isCollapsed, toggleSidebar, theme, toggleTheme, onPreviewDefaultPaymentPage, user, isMobileOpen, closeMobileSidebar }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const currentView = location.pathname.substring(1) as View;

    const campaignRelatedViews: View[] = ['campaigns', 'playbooks', 'campaignLive', 'paymentReporting'];
    const [isCampaignExpanded, setIsCampaignExpanded] = useState(campaignRelatedViews.includes(currentView));

    const settingsRelatedViews: View[] = ['settings', 'fileUpload'];
    const [isSettingsExpanded, setIsSettingsExpanded] = useState(settingsRelatedViews.includes(currentView));

    // Visual state: On mobile, we always show expanded content when open. On desktop, we respect isCollapsed.
    const isVisualCollapsed = isMobileOpen ? false : isCollapsed;

    // State for the floating menu
    const [hoveredCampaign, setHoveredCampaign] = useState(false);
    const [campaignButtonRect, setCampaignButtonRect] = useState<DOMRect | null>(null);
    const campaignButtonRef = useRef<HTMLButtonElement>(null);

    const [hoveredSettings, setHoveredSettings] = useState(false);
    const [settingsButtonRect, setSettingsButtonRect] = useState<DOMRect | null>(null);
    const settingsButtonRef = useRef<HTMLButtonElement>(null);

    // [Hydrogen 4] Strict role separation: superAdminOnly only visible to role==='superadmin'
    // Original: const visibleNavItems = mainNavItems.filter(item => !item.adminOnly || (user?.role === 'admin'));
    const visibleNavItems = mainNavItems.filter(item => {
        if (item.superAdminOnly) return user?.role === 'superadmin';
        if (item.adminOnly) return user?.role === 'admin' || user?.role === 'superadmin';
        return true;
    });

    const handleNavigation = (view: View) => {
        navigate(`/${view}`);
        closeMobileSidebar();
        setHoveredCampaign(false);
        setHoveredSettings(false);
    };

    const closeTimeoutRef = useRef<number | null>(null);

    const openMenu = () => {
        if (closeTimeoutRef.current) window.clearTimeout(closeTimeoutRef.current);
        if (isVisualCollapsed && campaignButtonRef.current) {
            setCampaignButtonRect(campaignButtonRef.current.getBoundingClientRect());
            setHoveredCampaign(true);
        }
    };

    const closeMenu = () => {
        closeTimeoutRef.current = window.setTimeout(() => {
            setHoveredCampaign(false);
        }, 150);
    };

    const openSettingsMenu = () => {
        if (closeTimeoutRef.current) window.clearTimeout(closeTimeoutRef.current);
        if (isVisualCollapsed && settingsButtonRef.current) {
            setSettingsButtonRect(settingsButtonRef.current.getBoundingClientRect());
            setHoveredSettings(true);
        }
    };

    const closeSettingsMenu = () => {
        closeTimeoutRef.current = window.setTimeout(() => {
            setHoveredSettings(false);
        }, 150);
    };

    const IconButton: React.FC<{ tooltip: string, onClick: () => void, icon: IconName }> = ({ tooltip, onClick, icon }) => (
        <Tooltip content={tooltip} position="top" disabled={!isVisualCollapsed}>
            <button onClick={onClick} className="p-2 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                <Icon name={icon} className="h-5 w-5" />
            </button>
        </Tooltip>
    );

    return (
        <>
            {/* Mobile Backdrop - Z-index 30 to sit below sidebar (Z-40) but above content */}
            {isMobileOpen && (
                <div
                    className="fixed inset-0 bg-black/50 z-30 md:hidden transition-opacity duration-300"
                    onClick={closeMobileSidebar}
                />
            )}

            {/* Sidebar Drawer */}
            <aside className={`
                bg-white dark:bg-brand-secondary flex flex-col border-r border-slate-200 dark:border-slate-700/50 
                fixed md:relative h-full transition-all duration-300 z-40
                ${isMobileOpen ? 'translate-x-0 w-64 shadow-2xl' : '-translate-x-full md:translate-x-0'}
                ${isCollapsed ? 'md:w-16' : 'md:w-64'}
            `}>
                <div className={`h-14 flex items-center mb-4 border-b border-slate-200 dark:border-slate-700/50 flex-shrink-0 ${isVisualCollapsed ? 'justify-center' : 'justify-between px-4'}`}>
                    {isVisualCollapsed ? (
                        <span className="text-2xl font-bold text-slate-900 dark:text-white">{appName.charAt(0)}</span>
                    ) : (
                        <>
                            <h2 className="text-xl font-bold text-slate-900 dark:text-white">{appName}</h2>
                            {/* Mobile Close Button inside header */}
                            <button onClick={closeMobileSidebar} className="md:hidden p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white">
                                <Icon name="panel-left-close" className="h-5 w-5" />
                            </button>
                        </>
                    )}
                </div>

                {/* Navigation Items Container */}
                <nav className="flex flex-col gap-1.5 flex-1 pr-1 overflow-y-auto overflow-x-hidden">
                    <div className="px-2">
                        {visibleNavItems.slice(0, 1).map((item) => (
                            <Tooltip key={item.view} content={item.tooltip} position="right" disabled={!isVisualCollapsed}>
                                <NavItem
                                    icon={item.icon}
                                    label={item.label}
                                    active={currentView === item.view}
                                    onClick={() => handleNavigation(item.view)}
                                    isCollapsed={isVisualCollapsed}
                                    isMobile={isMobileOpen}
                                />
                            </Tooltip>
                        ))}
                    </div>

                    {/* Campaign Group (Expandable) */}
                    <div
                        className="px-2"
                        onMouseEnter={openMenu}
                        onMouseLeave={closeMenu}
                    >
                        <div className="flex flex-col relative group">
                            {/* Tooltip only when collapsed on desktop */}
                            <Tooltip content={!hoveredCampaign ? campaignParentItem.tooltip : ''} position="right" disabled={!isVisualCollapsed}>
                                <button
                                    ref={campaignButtonRef}
                                    onClick={() => {
                                        if (!isVisualCollapsed) setIsCampaignExpanded(!isCampaignExpanded);
                                    }}
                                    className={`flex items-center justify-between p-2.5 rounded-lg transition-colors duration-200 w-full text-left ${campaignRelatedViews.includes(currentView) ? 'bg-brand-accent/20 text-brand-accent dark:text-white' : 'text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                                        } ${isVisualCollapsed ? 'justify-center' : ''}`}
                                >
                                    <div className="flex items-center">
                                        <Icon name={campaignParentItem.icon} className="h-5 w-5 flex-shrink-0" />
                                        <span className={`font-medium ml-3 transition-opacity duration-200 ${isVisualCollapsed ? 'opacity-0 w-0 hidden' : 'opacity-100'}`}>{campaignParentItem.label}</span>
                                    </div>
                                    {!isVisualCollapsed && <Icon name="chevron-down" className={`h-4 w-4 transition-transform ${isCampaignExpanded ? 'rotate-180' : ''}`} />}
                                </button>
                            </Tooltip>

                            {/* Expanded Sub-items (Inline) - Only when expanded AND not visually collapsed (e.g. mobile open or desktop expanded) */}
                            {isCampaignExpanded && !isVisualCollapsed && (
                                <div className="pl-6 mt-1 space-y-1 border-l-2 border-slate-200 dark:border-slate-700 ml-3 animate-fade-in-down">
                                    {campaignSubItems.map(item => (
                                        <NavItem
                                            key={item.view}
                                            icon={item.icon}
                                            label={item.label}
                                            active={currentView === item.view}
                                            onClick={() => handleNavigation(item.view)}
                                            isCollapsed={false}
                                        />
                                    ))}
                                </div>
                            )}

                            {/* Hover Sub-items when collapsed (Floating via Portal) - Desktop Only */}
                            {isVisualCollapsed && hoveredCampaign && campaignButtonRect && createPortal(
                                <div
                                    className="fixed z-[60] w-56 bg-white dark:bg-brand-secondary shadow-xl rounded-lg border border-slate-200 dark:border-slate-700 p-2 animate-fade-in-down"
                                    style={{
                                        top: campaignButtonRect.top,
                                        left: campaignButtonRect.right + 10
                                    }}
                                    onMouseEnter={openMenu}
                                    onMouseLeave={closeMenu}
                                >
                                    <div className="mb-2 px-2 py-1 border-b border-slate-200 dark:border-slate-700 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                                        {campaignParentItem.label}
                                    </div>
                                    {campaignSubItems.map(item => (
                                        <button
                                            key={item.view}
                                            onClick={() => handleNavigation(item.view)}
                                            className={`flex items-center w-full p-2 rounded-md text-sm text-left whitespace-nowrap ${currentView === item.view ? 'bg-brand-accent/10 text-brand-accent' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'}`}
                                        >
                                            <Icon name={item.icon} className="h-4 w-4 mr-2" />
                                            {item.label}
                                        </button>
                                    ))}
                                </div>,
                                document.body
                            )}
                        </div>
                    </div>

                    <div className="px-2">
                        {visibleNavItems.slice(1).map((item) => (
                            <Tooltip key={item.view} content={item.tooltip} position="right" disabled={!isVisualCollapsed}>
                                <NavItem
                                    icon={item.icon}
                                    label={item.label}
                                    active={currentView === item.view}
                                    onClick={() => handleNavigation(item.view)}
                                    isCollapsed={isVisualCollapsed}
                                    isMobile={isMobileOpen}
                                />
                            </Tooltip>
                        ))}
                    </div>

                    {/* Settings Group (Expandable) admin or superadmin */}
                    {/* [Hydrogen 4] Original: {(!settingsParentItem.adminOnly || user?.role === 'admin') && ( */}
                    {(!settingsParentItem.adminOnly || user?.role === 'admin' || user?.role === 'superadmin') && (
                        <div
                            className="px-2 mt-auto"
                            onMouseEnter={openSettingsMenu}
                            onMouseLeave={closeSettingsMenu}
                        >
                            <div className="flex flex-col relative group">
                                <Tooltip content={!hoveredSettings ? settingsParentItem.tooltip : ''} position="right" disabled={!isVisualCollapsed}>
                                    <button
                                        ref={settingsButtonRef}
                                        onClick={() => {
                                            if (!isVisualCollapsed) setIsSettingsExpanded(!isSettingsExpanded);
                                        }}
                                        className={`flex items-center justify-between p-2.5 rounded-lg transition-colors duration-200 w-full text-left ${settingsRelatedViews.includes(currentView) ? 'bg-brand-accent/20 text-brand-accent dark:text-white' : 'text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                                            } ${isVisualCollapsed ? 'justify-center' : ''}`}
                                    >
                                        <div className="flex items-center">
                                            <Icon name={settingsParentItem.icon} className="h-5 w-5 flex-shrink-0" />
                                            <span className={`font-medium ml-3 transition-opacity duration-200 ${isVisualCollapsed ? 'opacity-0 w-0 hidden' : 'opacity-100'}`}>{settingsParentItem.label}</span>
                                        </div>
                                        {!isVisualCollapsed && <Icon name="chevron-down" className={`h-4 w-4 transition-transform ${isSettingsExpanded ? 'rotate-180' : ''}`} />}
                                    </button>
                                </Tooltip>

                                {isSettingsExpanded && !isVisualCollapsed && (
                                    <div className="pl-6 mt-1 space-y-1 border-l-2 border-slate-200 dark:border-slate-700 ml-3 animate-fade-in-down mb-2">
                                        {settingsSubItems.map(item => (
                                            <NavItem
                                                key={item.view}
                                                icon={item.icon}
                                                label={item.label}
                                                active={currentView === item.view}
                                                onClick={() => handleNavigation(item.view)}
                                                isCollapsed={false}
                                            />
                                        ))}
                                    </div>
                                )}

                                {isVisualCollapsed && hoveredSettings && settingsButtonRect && createPortal(
                                    <div
                                        className="fixed z-[60] w-56 bg-white dark:bg-brand-secondary shadow-xl rounded-lg border border-slate-200 dark:border-slate-700 p-2 animate-fade-in-down"
                                        style={{
                                            top: settingsButtonRect.top - 80, // shift up slightly to fit
                                            left: settingsButtonRect.right + 10
                                        }}
                                        onMouseEnter={openSettingsMenu}
                                        onMouseLeave={closeSettingsMenu}
                                    >
                                        <div className="mb-2 px-2 py-1 border-b border-slate-200 dark:border-slate-700 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                                            {settingsParentItem.label}
                                        </div>
                                        {settingsSubItems.map(item => (
                                            <button
                                                key={item.view}
                                                onClick={() => handleNavigation(item.view)}
                                                className={`flex items-center w-full p-2 rounded-md text-sm text-left whitespace-nowrap ${currentView === item.view ? 'bg-brand-accent/10 text-brand-accent' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'}`}
                                            >
                                                <Icon name={item.icon} className="h-4 w-4 mr-2" />
                                                {item.label}
                                            </button>
                                        ))}
                                    </div>,
                                    document.body
                                )}
                            </div>
                        </div>
                    )}
                </nav>

                {/* Footer sticking to bottom */}
                <div className={`mt-auto pt-3 pb-3 px-2 border-t border-slate-200 dark:border-slate-700/50 space-y-2 flex-shrink-0 bg-white dark:bg-brand-secondary z-40`}>
                    <div className={`flex items-center ${isVisualCollapsed ? 'flex-col gap-2' : 'justify-between'}`}>
                        <div className={`${isVisualCollapsed ? 'w-full flex justify-center' : ''}`}>
                            <IconButton
                                tooltip={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                                onClick={toggleTheme}
                                icon={theme === 'dark' ? 'sun' : 'moon'}
                            />
                        </div>
                        <div className="hidden md:block">
                            <IconButton
                                tooltip={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
                                onClick={toggleSidebar}
                                icon={isCollapsed ? 'panel-right-close' : 'panel-left-close'}
                            />
                        </div>
                    </div>
                </div>
            </aside>
        </>
    );
};

export default Sidebar;