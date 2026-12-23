
import React, { useState, useEffect } from 'react';
import { Routes, Route, useNavigate, Navigate, Outlet } from 'react-router-dom';
import Dashboard from './components/Dashboard.tsx';
import CampaignManager from './components/CampaignManager.tsx';
import IntelligenceCenter from './components/Analytics.tsx';
import AgentCommand from './components/AgentCommand.tsx';
import ComplianceDesk from './components/ComplianceDesk.tsx';
import Settings from './components/Settings.tsx';
import Notifications from './components/Notifications.tsx';
import CampaignLive from './components/CampaignLive.tsx';
import PaymentReporting from './components/PaymentReporting.tsx';
// [Hydrogen 4] Removed legacy PaymentPage import
// import PaymentPage from './components/PaymentPage.tsx';
import LoginPage from './components/LoginPage.tsx';
import RegisterPage from './components/RegisterPage.tsx';
import PricingCheckoutPage from './components/PricingCheckoutPage.tsx'; // [Hydrogen 4]
import ProfilePage from './components/ProfilePage.tsx';
import MainLayout from './components/MainLayout.tsx';
import PlaybookBuilder from './components/intelligence/PlaybookBuilder.tsx';
import CampaignWorkflowBuilder from './components/intelligence/CampaignWorkflowBuilder.tsx';
import IntegrationsHub from './components/IntegrationsHub.tsx';
import SuperAdminPanel from './components/SuperAdminPanel.tsx';
import AppointmentsHub from './components/AppointmentsHub.tsx';
import { 
    BrandingProfile, User, BillingEventType
} from './types.ts';
import * as authService from './services/authService.ts';
import { apiService } from './services/apiService.ts';
import { ToastProvider } from './contexts/ToastContext.tsx';
import { ToastContainer } from './components/ToastContainer.tsx';
import GlobalLoader from './components/GlobalLoader.tsx';
import Sidebar from './components/Sidebar.tsx'; // Kept if used in skeleton or other parts, but MainLayout uses it internally. Checking if needed.
// Sidebar is used in AppSkeleton, so keep import.

const AppSkeleton: React.FC = () => (
    <div className="flex h-screen bg-slate-100 dark:bg-brand-primary overflow-hidden">
        {/* Sidebar Skeleton */}
        <div className="w-64 bg-white dark:bg-brand-secondary border-r border-slate-200 dark:border-slate-700/50 hidden md:flex flex-col p-4 gap-4">
            <div className="h-8 w-32 bg-slate-200 dark:bg-slate-700 rounded animate-pulse mb-6"></div>
            <div className="space-y-2">
                {[...Array(6)].map((_, i) => (
                    <div key={i} className="h-10 w-full bg-slate-200 dark:bg-slate-700 rounded-lg animate-pulse"></div>
                ))}
            </div>
            <div className="mt-auto space-y-2">
                 <div className="h-10 w-full bg-slate-200 dark:bg-slate-700 rounded-lg animate-pulse"></div>
            </div>
        </div>
        {/* Main Content Skeleton */}
        <div className="flex-1 flex flex-col">
            <div className="h-14 bg-white dark:bg-brand-secondary border-b border-slate-200 dark:border-slate-700/50 flex items-center px-6 justify-between">
                 <div className="h-8 w-8 bg-slate-200 dark:bg-slate-700 rounded animate-pulse md:hidden"></div>
                 <div className="h-6 w-32 bg-slate-200 dark:bg-slate-700 rounded animate-pulse ml-auto md:ml-0"></div>
            </div>
            <div className="p-6 flex-1 overflow-hidden">
                 <div className="h-32 w-full bg-slate-200 dark:bg-slate-700/50 rounded-xl animate-pulse mb-6"></div>
                 <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-full">
                    <div className="lg:col-span-2 h-96 bg-slate-200 dark:bg-slate-700/50 rounded-xl animate-pulse"></div>
                    <div className="h-96 bg-slate-200 dark:bg-slate-700/50 rounded-xl animate-pulse"></div>
                 </div>
            </div>
        </div>
    </div>
);

const AppContent: React.FC = () => {
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const [theme, setTheme] = useState<'light' | 'dark'>('dark');
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
    const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
    const [isAppLoading, setIsAppLoading] = useState(true);
    
    // Global platform settings
    const [appName, setAppName] = useState('Agent Platform');

    // Branding profiles are needed for payment page preview, so we fetch them here.
    const [brandingProfiles, setBrandingProfiles] = useState<BrandingProfile[]>([]);
    const [defaultBrandingProfile, setDefaultBrandingProfile] = useState<BrandingProfile | null>(null);
    
    const navigate = useNavigate();

    useEffect(() => {
        const checkAuth = async () => {
            try {
                const user = await authService.getProfile();
                if (user) {
                    setCurrentUser(user);
                    setIsAuthenticated(true);
                }
            } catch (error) {
                authService.logout();
            } finally {
                setIsAppLoading(false);
            }
        };
        checkAuth();
    }, []);

    // Fetch branding profiles and settings once authenticated
    useEffect(() => {
        if (isAuthenticated) {
            Promise.all([
                apiService.getBrandingProfiles(),
                apiService.getSettings()
            ]).then(([profiles, settings]) => {
                setBrandingProfiles(profiles);
                
                // Set global app name and brand color
                // [Hydrogen 4] Original: setAppName(settings?.appName || 'Agent Platform');
                // document.title = settings?.appName || 'Agent Platform';
                const resolvedBrand = (settings?.appName && settings.appName !== 'Agent Simulator' && settings.appName !== 'Agent Platform') ? settings.appName : 'VoiceAgent';
                setAppName(resolvedBrand);
                document.title = `${resolvedBrand} — AI Voice Agents & Conversation Automation`;
                if (settings?.brandColor) {
                     document.documentElement.style.setProperty('--brand-accent-color', settings.brandColor);
                }

                // Determine default branding for payment page
                const defaultProfileId = settings?.brandedCallingSettings?.defaultBrandingProfileId;
                const defaultProfile = profiles.find(p => p.id === defaultProfileId) || profiles[0] || null;
                setDefaultBrandingProfile(defaultProfile);
            }).catch(console.error);
        }
    }, [isAuthenticated]);

    const handleLogin = async (credentials: {email: string, password: string}) => {
        const { user } = await authService.login(credentials);
        setCurrentUser(user);
        setIsAuthenticated(true);
        // [Hydrogen 4] Route platform superadmin straight to separated SuperAdmin Portal
        // Original: navigate('/dashboard');
        navigate(user?.role === 'superadmin' ? '/superadmin' : '/dashboard');
    };

    // [Hydrogen 4] Original: const handleRegister = async (userData: {name: string, email: string, password: string}) => {
    const handleRegister = async (userData: { name: string; email: string; password: string; company?: string; industry?: string }) => {
        const { user } = await authService.register(userData);
        setCurrentUser(user);
        setIsAuthenticated(true);
        navigate('/dashboard');
    };

    const handleLogout = () => {
        authService.logout();
        setIsAuthenticated(false);
        setCurrentUser(null);
        navigate('/login');
    };

    const logBillingEvent = (eventType: BillingEventType, usageCount: number) => {
        console.log(`Billing Event Logged: ${eventType}, Usage: ${usageCount}`);
    };

    useEffect(() => {
        document.documentElement.classList.toggle('dark', theme === 'dark');
    }, [theme]);

    const toggleTheme = () => setTheme(prev => prev === 'light' ? 'dark' : 'light');
    const toggleSidebar = () => setIsSidebarCollapsed(prev => !prev);
    
    /* [Hydrogen 4] Removed legacy Payment Page preview handlers
    const handlePreviewDefaultPaymentPage = () => {
        if (defaultBrandingProfile) {
           navigate('/payment-page', { replace: true });
        }
    };
    */

    const ProtectedRoute: React.FC = () => {
        if (!isAuthenticated) {
            return <Navigate to="/login" replace />;
        }
        return <Outlet />;
    };
    
    const AdminRoute: React.FC = () => {
        // [Hydrogen 4] Original: if (currentUser?.role !== 'admin') {
        if (!['admin', 'superadmin'].includes(currentUser?.role || '')) {
            console.warn(`Access denied: User with role '${currentUser?.role}' tried to access admin view.`);
            return <Navigate to="/dashboard" replace />;
        }
        return <Outlet />;
    };

    // [Hydrogen 4] Strict SuperAdmin-only guard — client 'admin' accounts cannot open Platform SuperAdmin Portal
    const SuperAdminRoute: React.FC = () => {
        if (currentUser?.role !== 'superadmin') {
            console.warn(`Access denied: User with role '${currentUser?.role}' tried to access SuperAdmin Portal.`);
            return <Navigate to="/dashboard" replace />;
        }
        return <Outlet />;
    };

    if (isAppLoading) {
        return <AppSkeleton />;
    }

    /* [Hydrogen 4] Removed legacy Payment Page preview handler
    const handlePreviewPaymentPage = (profileId: string) => {
        const profile = brandingProfiles.find(p => p.id === profileId) || defaultBrandingProfile;
        if (profile) {
            setDefaultBrandingProfile(profile);
            navigate('/payment-page', { replace: true });
        }
    };
    */

    return (
        <Routes>
            {/* Public routes */}
            {/* [Hydrogen 4] Redirect authenticated superadmin directly to /superadmin, others to /dashboard; direct register to /pricing checkout */}
            {/* Original:
            <Route path="/login" element={!isAuthenticated ? <LoginPage appName={appName} onLogin={handleLogin} onSwitchToRegister={() => navigate('/register')} /> : <Navigate to="/dashboard" />} />
            <Route path="/register" element={!isAuthenticated ? <RegisterPage appName={appName} onRegister={handleRegister} onSwitchToLogin={() => navigate('/login')} /> : <Navigate to="/dashboard" />} />
            */}
            <Route path="/login" element={!isAuthenticated ? <LoginPage appName={appName} onLogin={handleLogin} onSwitchToRegister={() => navigate('/pricing')} /> : <Navigate to={currentUser?.role === 'superadmin' ? '/superadmin' : '/dashboard'} />} />
            <Route path="/register" element={!isAuthenticated ? <PricingCheckoutPage appName={appName} onSwitchToLogin={() => navigate('/login')} /> : <Navigate to={currentUser?.role === 'superadmin' ? '/superadmin' : '/dashboard'} />} />
            <Route path="/pricing" element={<PricingCheckoutPage appName={appName} onSwitchToLogin={() => navigate('/login')} />} />

            {/* Protected routes */}
            <Route element={<ProtectedRoute />}>
                {/* [Hydrogen 4] Original: <Route path="/payment-page" element={<PaymentPage onLogin={() => {}} brandingProfile={defaultBrandingProfile!} />} /> */}
                                <Route path="/payment-page" element={<Navigate to="/" replace />} />
                
                {/* Routes with Main Layout */}
                <Route element={
                    <MainLayout 
                        appName={appName}
                        isSidebarCollapsed={isSidebarCollapsed}
                        toggleSidebar={toggleSidebar}
                        theme={theme}
                        toggleTheme={toggleTheme}
                        user={currentUser}
                        isMobileSidebarOpen={isMobileSidebarOpen}
                        setIsMobileSidebarOpen={setIsMobileSidebarOpen}
                        onLogout={handleLogout}
                        /* [Hydrogen 4] Original: onPreviewPaymentPage={handlePreviewDefaultPaymentPage} */
                    />
                }>
                    <Route path="/" element={<Navigate to="/dashboard" replace />} />
                    <Route path="/dashboard" element={<Dashboard />} />
                    <Route path="/fileUpload" element={<CampaignManager />} />
                    <Route path="/campaigns" element={<div className="flex flex-col" style={{minHeight: 'calc(100vh - 120px)'}}><CampaignWorkflowBuilder /></div>} />
                    <Route path="/playbooks" element={<div className="h-full overflow-hidden p-6"><PlaybookBuilder /></div>} />
                    <Route path="/campaignLive" element={<CampaignLive />} />
                    <Route path="/integrations" element={<IntegrationsHub />} />
                    <Route path="/appointments" element={<AppointmentsHub />} />
                    <Route path="/notifications" element={<Notifications logBillingEvent={logBillingEvent} />} />
                    <Route path="/intelligence" element={<IntelligenceCenter />} />
                    <Route path="/agentCommand" element={<AgentCommand />} />
                    <Route path="/paymentReporting" element={<PaymentReporting />} />
                    <Route path="/profile" element={<ProfilePage user={currentUser!} onLogout={handleLogout} />} />
                    
                    {/* Nested Client Admin routes */}
                    <Route element={<AdminRoute />}>
                        {/* [Hydrogen 4] Original passed onPreviewPaymentPage={handlePreviewPaymentPage} */}
                        <Route path="/compliance" element={<ComplianceDesk />} />
                        <Route path="/settings" element={<Settings />} />
                        {/* [Hydrogen 4] Moved SuperAdmin out of AdminRoute into strict SuperAdminRoute:
                        <Route path="/superadmin" element={<SuperAdminPanel />} /> */}
                    </Route>

                    {/* [Hydrogen 4] Separated Platform SuperAdmin-only Portal routes */}
                    <Route element={<SuperAdminRoute />}>
                        <Route path="/superadmin" element={<SuperAdminPanel />} />
                        <Route path="/super-admin" element={<SuperAdminPanel />} />
                    </Route>
                </Route>
            </Route>
            
            {/* Fallback route */}
            <Route path="*" element={<Navigate to={isAuthenticated ? "/dashboard" : "/login"} replace />} />
        </Routes>
    );
};

const App: React.FC = () => {
    return (
        <ToastProvider>
            <AppContent />
            <GlobalLoader />
            <ToastContainer />
        </ToastProvider>
    );
};

export default App;
