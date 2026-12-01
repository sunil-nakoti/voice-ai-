
import React from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import AiChatbotWidget from './settings/AiChatbotWidget';
import { User, Theme } from '../types';

interface MainLayoutProps {
    appName: string;
    isSidebarCollapsed: boolean;
    toggleSidebar: () => void;
    theme: Theme;
    toggleTheme: () => void;
    user: User | null;
    isMobileSidebarOpen: boolean;
    setIsMobileSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
    onLogout: () => void;
    // [Hydrogen 4] Original: onPreviewPaymentPage: () => void;
    onPreviewPaymentPage?: () => void;
}

const MainLayout: React.FC<MainLayoutProps> = ({
    appName,
    isSidebarCollapsed,
    toggleSidebar,
    theme,
    toggleTheme,
    user,
    isMobileSidebarOpen,
    setIsMobileSidebarOpen,
    onLogout,
    onPreviewPaymentPage
}) => {
    return (
        <div className="flex h-screen bg-slate-100 dark:bg-brand-primary text-slate-800 dark:text-brand-text overflow-hidden">
            <Sidebar
                appName={appName}
                isCollapsed={isSidebarCollapsed}
                toggleSidebar={toggleSidebar}
                theme={theme}
                toggleTheme={toggleTheme}
                user={user}
                onPreviewDefaultPaymentPage={onPreviewPaymentPage}
                isMobileOpen={isMobileSidebarOpen}
                closeMobileSidebar={() => setIsMobileSidebarOpen(false)}
            />
            <div className={`flex flex-col flex-1 transition-all duration-300 h-full w-full`}>
                <Header
                    appName={appName}
                    user={user}
                    onLogout={onLogout}
                    onToggleMobileSidebar={() => setIsMobileSidebarOpen(prev => !prev)}
                />
                <main className="flex-1 p-4 md:p-5 overflow-y-auto overflow-x-hidden w-full">
                    <Outlet />
                </main>
            </div>
            <AiChatbotWidget />
        </div>
    );
};

export default MainLayout;
