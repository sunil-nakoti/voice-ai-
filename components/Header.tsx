
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { User } from '../types.ts';
import { Icon } from './Icon.tsx';

interface HeaderProps {
    user: User | null;
    onLogout: () => void;
    onToggleMobileSidebar: () => void;
    appName: string;
}

const Header: React.FC<HeaderProps> = ({ user, onLogout, onToggleMobileSidebar, appName }) => {
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const navigate = useNavigate();

    const [time, setTime] = useState(new Date());
    const [ping, setPing] = useState<number | null>(null);
    const [engineOnline, setEngineOnline] = useState(true);

    useEffect(() => {
        const timer = setInterval(() => setTime(new Date()), 1000);
        const measurePing = async () => {
            const start = performance.now();
            try {
                const res = await fetch('/api/health', { cache: 'no-store' });
                if (!res.ok) throw new Error('Health check failed');
                setPing(Math.max(1, Math.round(performance.now() - start)));
                setEngineOnline(true);
            } catch {
                setPing(null);
                setEngineOnline(false);
            }
        };
        measurePing();
        const pingTimer = setInterval(measurePing, 30000);
        return () => {
            clearInterval(timer);
            clearInterval(pingTimer);
        };
    }, []);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsDropdownOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, []);
    
    return (
        <header className="bg-white dark:bg-brand-secondary h-14 flex-shrink-0 flex items-center justify-between px-4 border-b border-slate-200 dark:border-slate-700/50 sticky top-0 z-20 shadow-sm md:shadow-none">
            <div className="flex items-center gap-3">
                 <button 
                    onClick={onToggleMobileSidebar}
                    className="md:hidden p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md transition-colors"
                    aria-label="Open Menu"
                >
                    <Icon name="menu" className="h-6 w-6" />
                </button>
                 <div className="md:hidden font-bold text-xl text-slate-900 dark:text-white">{appName}</div>
            </div>
            
            {user && (
                <div className="flex items-center gap-4">
                    {/* System Clock & Uplink Status */}
                    <div className="hidden lg:flex items-center gap-4 mr-4 pr-4 border-r border-slate-200 dark:border-slate-700/50">
                        <div className="flex flex-col items-end">
                            <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                                {time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                            </span>
                            <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="relative flex h-2 w-2">
                                    {engineOnline && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>}
                                    <span className={`relative inline-flex rounded-full h-2 w-2 ${engineOnline ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
                                </span>
                                <span className={`text-[10px] uppercase tracking-wider font-bold ${engineOnline ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                    {engineOnline ? 'AI Engine Active' : 'Reconnecting'}
                                </span>
                                <span className="text-[10px] text-slate-400 font-mono ml-1">{ping !== null ? `${ping}ms` : '--'}</span>
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-4">
                    <button 
                        onClick={() => navigate('/notifications')}
                        className="p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700/50 rounded-full transition-colors relative"
                        aria-label="Notifications"
                    >
                        <Icon name="bell" className="h-5 w-5" />
                        {/* Optional: Add a subtle indicator badge if needed in the future */}
                        {/* <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-brand-accent rounded-full"></span> */}
                    </button>
                    
                    <div className="relative" ref={dropdownRef}>
                        <button 
                            onClick={() => setIsDropdownOpen(prev => !prev)}
                            className="flex items-center gap-3 p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700/50 transition-colors"
                        >
                        <div className="w-9 h-9 bg-slate-200 dark:bg-slate-700 rounded-full flex items-center justify-center overflow-hidden">
                            <Icon name="user" className="h-5 w-5 text-slate-500 dark:text-slate-400" />
                        </div>
                        <div className="text-left hidden md:block">
                            <p className="text-sm font-semibold text-slate-800 dark:text-white leading-tight">{user.name}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 leading-tight capitalize">{user.role}</p>
                        </div>
                        <Icon name="chevron-down" className={`h-4 w-4 text-slate-400 transition-transform hidden md:block ${isDropdownOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {isDropdownOpen && (
                        <div className="absolute top-full right-0 mt-2 w-56 bg-white dark:bg-brand-secondary rounded-lg shadow-xl border border-slate-200 dark:border-slate-700 py-1 animate-fade-in-down z-50">
                            <button 
                                onClick={() => {
                                    navigate('/profile');
                                    setIsDropdownOpen(false);
                                }} 
                                className="w-full text-left flex items-center gap-3 px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/50"
                            >
                                <Icon name="user" className="h-4 w-4" />
                                My Profile
                            </button>
                            <button 
                                onClick={onLogout} 
                                className="w-full text-left flex items-center gap-3 px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10"
                            >
                                <Icon name="x" className="h-4 w-4" />
                                Logout
                            </button>
                        </div>
                    )}
                </div>
                </div>
                </div>
            )}
        </header>
    );
};

export default Header;