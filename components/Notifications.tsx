import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Icon } from './Icon';
import { Notification, NotificationPriority, NotificationStatus, BillingEventType, IconName } from '../types';
import ConversationModal from './notifications/ConversationModal';
import { apiService } from '../services/apiService';
import { useToast } from '../hooks/useToast';
import ConfirmationModal from './ConfirmationModal';

const priorityOptions: NotificationPriority[] = ['high', 'normal', 'low'];
const statusOptions: NotificationStatus[] = ['unread', 'read', 'responded'];

const PriorityBadge: React.FC<{ priority: NotificationPriority }> = ({ priority }) => {
    const config = {
        high: 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-300',
        normal: 'bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-300',
        low: 'bg-slate-200 text-slate-600 dark:bg-slate-600 dark:text-slate-300',
    };
    return <span className={`px-2 py-1 text-xs font-semibold capitalize rounded-md ${config[priority]}`}>{priority}</span>;
};

const StatusBadge: React.FC<{ status: NotificationStatus }> = ({ status }) => {
    const config = {
        unread: 'bg-red-500 text-white',
        read: 'bg-slate-200 text-slate-600 dark:bg-slate-600 dark:text-slate-300',
        responded: 'bg-sky-500 text-white',
    };
    return <span className={`px-2 py-1 text-xs font-semibold capitalize rounded-md ${config[status]}`}>{status}</span>;
};

const FilterCheckbox: React.FC<{ label: string; checked: boolean; onChange: () => void; }> = ({ label, checked, onChange }) => (
    <label className="flex items-center space-x-2 cursor-pointer p-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700">
        <input
            type="checkbox"
            checked={checked}
            onChange={onChange}
            className="h-4 w-4 rounded text-brand-accent focus:ring-brand-accent bg-slate-200 dark:bg-slate-700 border-slate-400 dark:border-slate-500"
        />
        <span className="capitalize text-slate-700 dark:text-slate-300">{label}</span>
    </label>
);

const NotificationsSkeleton: React.FC = () => (
    <div className="bg-white dark:bg-brand-secondary/50 p-6 rounded-lg border border-slate-200 dark:border-slate-700/50 animate-pulse">
        <div className="flex justify-between items-center mb-6">
            <div className="h-8 w-48 bg-slate-200 dark:bg-slate-700 rounded"></div>
            <div className="h-10 w-32 bg-slate-200 dark:bg-slate-700 rounded"></div>
        </div>
         <div className="h-16 w-full bg-slate-200 dark:bg-slate-700 rounded mb-6"></div>
         <div className="space-y-4">
            {[...Array(8)].map((_, i) => (
                <div key={i} className="h-14 w-full bg-slate-200 dark:bg-slate-700 rounded"></div>
            ))}
         </div>
    </div>
);

interface NotificationsProps {
    logBillingEvent: (eventType: BillingEventType, usageCount: number) => void;
}

const Notifications: React.FC<NotificationsProps> = ({ logBillingEvent }) => {
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [selectedNotification, setSelectedNotification] = useState<Notification | null>(null);
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [openActionMenuId, setOpenActionMenuId] = useState<string | null>(null);
    const [confirmationAction, setConfirmationAction] = useState<{ action: () => void; title: string; content: React.ReactNode; confirmText: string; confirmVariant: 'primary' | 'danger'; icon: IconName } | null>(null);
    const [filters, setFilters] = useState<{
        priorities: Set<NotificationPriority>;
        statuses: Set<NotificationStatus>;
    }>({
        priorities: new Set(),
        statuses: new Set(),
    });

    const filterRef = useRef<HTMLDivElement>(null);
    const actionMenuRef = useRef<HTMLDivElement>(null);
    const addToast = useToast();
    
    const loadNotifications = async () => {
        // Don't show main loader on background refresh
        if (notifications.length === 0) setLoading(true);
        try {
            const data = await apiService.getNotifications();
            setNotifications(data);
        } catch (err: any) {
            setError(err.message || 'Failed to load notifications.');
            addToast(err.message || 'Failed to load notifications.', 'error');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadNotifications();
        const interval = setInterval(loadNotifications, 10000); // Poll every 10 seconds
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (filterRef.current && !filterRef.current.contains(event.target as Node)) {
                setIsFilterOpen(false);
            }
            if (actionMenuRef.current && !actionMenuRef.current.contains(event.target as Node)) {
                setOpenActionMenuId(null);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const summaryStats = useMemo(() => ({
        total: notifications.length,
        unread: notifications.filter(n => n.status === 'unread').length,
        requiresAction: notifications.filter(n => n.status !== 'responded').length,
        highPriority: notifications.filter(n => n.priority === 'high').length,
    }), [notifications]);

    const handleFilterChange = (type: 'priorities' | 'statuses', value: NotificationPriority | NotificationStatus) => {
        setFilters(prev => {
            const newSet = new Set(prev[type]);
            if (newSet.has(value as any)) newSet.delete(value as any);
            else newSet.add(value as any);
            return { ...prev, [type]: newSet };
        });
    };

    const clearFilters = () => {
        setFilters({ priorities: new Set(), statuses: new Set() });
        setIsFilterOpen(false);
    };

    const filteredNotifications = useMemo(() => {
        const lowercasedSearch = searchTerm.toLowerCase();
        return notifications.filter(n => {
            const priorityMatch = filters.priorities.size === 0 || filters.priorities.has(n.priority);
            const statusMatch = filters.statuses.size === 0 || filters.statuses.has(n.status);
            const searchMatch = searchTerm === '' ||
                n.title.toLowerCase().includes(lowercasedSearch) ||
                n.message.toLowerCase().includes(lowercasedSearch) ||
                n.debtorName.toLowerCase().includes(lowercasedSearch);
            return priorityMatch && statusMatch && searchMatch;
        });
    }, [notifications, filters, searchTerm]);
    
    useEffect(() => {
        // Clear selection if filtered items change
        setSelectedIds(new Set());
    }, [filteredNotifications]);

    const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
        setSelectedIds(e.target.checked ? new Set(filteredNotifications.map(n => n.id)) : new Set());
    };
    
    const handleSelectOne = (id: string) => {
        setSelectedIds(prev => {
            const newSet = new Set(prev);
            if (newSet.has(id)) newSet.delete(id);
            else newSet.add(id);
            return newSet;
        });
    };

    const openConversation = async (notification: Notification) => {
        if (notification.type === 'New Text Received') {
            setSelectedNotification(notification);
            if (notification.status === 'unread') {
                handleUpdateStatus(notification.id, 'read');
            }
        } else {
            addToast('This action is only available for SMS notifications.', 'info');
        }
    };
    
    // --- Single & Bulk Action Handlers ---

    const handleUpdateStatus = async (id: string, status: NotificationStatus) => {
        try {
            const updatedNotification = status === 'read' 
                ? await apiService.markNotificationRead(id)
                : await apiService.markNotificationUnread(id);
            setNotifications(prev => prev.map(n => n.id === id ? updatedNotification : n));
            setOpenActionMenuId(null);
            addToast(`Notification marked as ${status}.`, 'success');
        } catch (err) {
            addToast('Failed to update status.', 'error');
        }
    };

    const requestDelete = (ids: string[]) => {
        const handler = async () => {
            try {
                if (ids.length === 1) {
                    await apiService.deleteNotification(ids[0]);
                } else {
                    await apiService.bulkDeleteNotifications(ids);
                }
                setNotifications(prev => prev.filter(n => !ids.includes(n.id)));
                setSelectedIds(new Set());
                setOpenActionMenuId(null);
                addToast(`${ids.length} notification(s) deleted.`, 'success');
            } catch (err) {
                addToast('Failed to delete notification(s).', 'error');
            }
            setConfirmationAction(null);
        };

        setConfirmationAction({
            action: handler,
            title: `Delete ${ids.length} Notification(s)`,
            content: `Are you sure you want to delete ${ids.length} notification(s)? This action cannot be undone.`,
            confirmText: 'Delete',
            confirmVariant: 'danger',
            icon: 'trash'
        });
    };
    
    const requestBulkUpdate = (status: NotificationStatus) => {
        const ids = Array.from(selectedIds);
        if (ids.length === 0) return;

        const handler = async () => {
            try {
                await apiService.bulkUpdateNotifications(ids, status);
                setNotifications(prev => prev.map(n => ids.includes(n.id) ? { ...n, status } : n));
                setSelectedIds(new Set());
                addToast(`${ids.length} notifications marked as ${status}.`, 'success');
            } catch (err) {
                addToast('Failed to update notifications.', 'error');
            }
            setConfirmationAction(null);
        };
        
        setConfirmationAction({
            action: handler,
            title: `Mark ${ids.length} as ${status}`,
            content: `Are you sure you want to mark ${ids.length} notification(s) as ${status}?`,
            confirmText: `Mark as ${status}`,
            confirmVariant: 'primary',
            icon: status === 'read' ? 'check' : 'message-square'
        });
    };


    if (loading && notifications.length === 0) {
        return <NotificationsSkeleton />;
    }

    if (error && notifications.length === 0) {
        return <div className="p-6 text-red-500">{error}</div>;
    }

    return (
        <section className="bg-white dark:bg-brand-secondary/50 p-6 rounded-lg border border-slate-200 dark:border-slate-700/50 relative">
            {/* Bulk Actions Toolbar */}
            {selectedIds.size > 0 && (
                <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-slate-800 text-white p-2 rounded-lg shadow-lg flex items-center gap-4 z-20 animate-fade-in-down">
                    <span className="text-sm font-semibold">{selectedIds.size} selected</span>
                    <div className="h-6 w-px bg-slate-600"></div>
                    <button onClick={() => requestBulkUpdate('read')} className="flex items-center gap-1.5 text-sm hover:text-brand-accent"><Icon name="check" className="h-4 w-4"/> Mark Read</button>
                    <button onClick={() => requestBulkUpdate('unread')} className="flex items-center gap-1.5 text-sm hover:text-brand-accent"><Icon name="message-square" className="h-4 w-4"/> Mark Unread</button>
                    <button onClick={() => requestDelete(Array.from(selectedIds) as string[])} className="flex items-center gap-1.5 text-sm hover:text-brand-danger"><Icon name="trash" className="h-4 w-4"/> Delete</button>
                </div>
            )}
            
            {/* Header */}
            <div className="flex justify-between items-center mb-4">
                <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Notifications</h1>
                <div className="flex items-center gap-2">
                    <div ref={filterRef} className="relative">
                        <button 
                            onClick={() => setIsFilterOpen(!isFilterOpen)}
                            className="flex items-center gap-2 bg-white dark:bg-slate-700/80 text-slate-800 dark:text-white font-semibold py-2 px-4 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-600 transition-colors border border-slate-300 dark:border-slate-600"
                        >
                            <Icon name="filter" className="h-5 w-5" />
                            <span>Filter</span>
                            {(filters.priorities.size > 0 || filters.statuses.size > 0) && <span className="w-2 h-2 rounded-full bg-brand-accent"></span>}
                        </button>
                        {isFilterOpen && (
                            <div className="absolute top-full right-0 mt-2 w-64 bg-white dark:bg-brand-secondary rounded-lg shadow-lg border border-slate-200 dark:border-slate-700 z-10 p-4">
                                <div>
                                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">Filter by Priority</h4>
                                    {priorityOptions.map(p => (
                                        <FilterCheckbox key={p} label={p} checked={filters.priorities.has(p)} onChange={() => handleFilterChange('priorities', p)} />
                                    ))}
                                </div>
                                <div className="mt-4">
                                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">Filter by Status</h4>
                                     {statusOptions.map(s => (
                                        <FilterCheckbox key={s} label={s} checked={filters.statuses.has(s)} onChange={() => handleFilterChange('statuses', s)} />
                                    ))}
                                </div>
                                <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
                                    <button onClick={clearFilters} className="w-full text-sm text-center text-brand-accent font-semibold hover:underline">
                                        Clear Filters
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                    <div className="relative">
                        <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                        <input type="text" placeholder="Search notifications..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="w-80 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg py-2 pl-10 pr-4 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:ring-1 focus:ring-brand-accent focus:border-brand-accent" />
                    </div>
                    <button onClick={loadNotifications} className="flex items-center gap-2 bg-brand-accent text-white font-semibold py-2 px-4 rounded-lg hover:bg-sky-600 transition-colors">
                        <Icon name="refresh" className="h-5 w-5" />
                        <span>Refresh</span>
                    </button>
                </div>
            </div>

            {/* Summary Bar */}
            <div className="mb-6 p-4 bg-slate-50 dark:bg-brand-secondary rounded-lg border border-slate-200 dark:border-slate-700/50 flex items-center gap-8">
                <div className="flex items-center gap-2"><span className="text-slate-500 dark:text-slate-400">Total:</span><span className="font-bold text-slate-900 dark:text-white">{summaryStats.total}</span></div>
                <div className="flex items-center gap-2"><span className="text-slate-500 dark:text-slate-400">Unread:</span><span className="px-2 py-0.5 text-sm font-semibold bg-red-500 text-white rounded-full">{summaryStats.unread}</span></div>
                <div className="flex items-center gap-2"><span className="text-slate-500 dark:text-slate-400">Requires Action:</span> <span className="px-2 py-0.5 text-sm font-semibold bg-yellow-500 text-white rounded-full">{summaryStats.requiresAction}</span></div>
                 <div className="flex items-center gap-2"><span className="text-slate-500 dark:text-slate-400">High Priority:</span><span className="px-2 py-0.5 text-sm font-semibold bg-red-500 text-white rounded-full">{summaryStats.highPriority}</span></div>
            </div>

            {/* Notifications Table */}
            <div className="overflow-x-auto">
                <table className="w-full text-sm text-left text-slate-600 dark:text-brand-text">
                    <thead className="text-xs text-slate-500 dark:text-slate-300 uppercase bg-slate-50 dark:bg-slate-800/50">
                        <tr>
                            <th scope="col" className="p-4 w-4"><input type="checkbox" onChange={handleSelectAll} checked={selectedIds.size === filteredNotifications.length && filteredNotifications.length > 0} className="w-4 h-4 text-brand-accent bg-slate-200 dark:bg-slate-700 border-slate-400 dark:border-slate-500 rounded focus:ring-brand-accent" /></th>
                            <th scope="col" className="px-4 py-3 w-12">TYPE</th>
                            <th scope="col" className="px-4 py-3">TITLE & MESSAGE</th>
                            <th scope="col" className="px-4 py-3">DEBTOR</th>
                            <th scope="col" className="px-4 py-3">PRIORITY</th>
                            <th scope="col" className="px-4 py-3">STATUS</th>
                            <th scope="col" className="px-4 py-3">CREATED</th>
                            <th scope="col" className="px-4 py-3">VIEW CONVERSATION</th>
                            <th scope="col" className="px-4 py-3">ACTIONS</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredNotifications.map(n => (
                            <tr
                                key={n.id}
                                className={`border-b border-slate-200 dark:border-slate-800 transition-colors ${
                                    selectedIds.has(n.id)
                                    ? 'bg-sky-100 dark:bg-sky-900/50 hover:bg-sky-200/70 dark:hover:bg-sky-900/70'
                                    : n.status === 'unread'
                                    ? 'bg-white dark:bg-brand-secondary font-semibold hover:bg-slate-100 dark:hover:bg-slate-800'
                                    : 'bg-slate-50 dark:bg-brand-secondary/50 font-normal hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                            >
                                <td className="p-4"><input type="checkbox" onChange={() => handleSelectOne(n.id)} checked={selectedIds.has(n.id)} className="w-4 h-4 text-brand-accent bg-slate-200 dark:bg-slate-700 border-slate-400 dark:border-slate-500 rounded focus:ring-brand-accent" /></td>
                                <td className="px-4 py-4"><Icon name={n.icon} className="h-6 w-6 text-slate-400" /></td>
                                <td className="px-4 py-4"><p className="text-slate-900 dark:text-white">{n.title}</p><p className="text-slate-500 dark:text-slate-400 text-xs">{n.message}</p></td>
                                <td className="px-4 py-4 font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer">{n.debtorName}</td>
                                <td className="px-4 py-4"><PriorityBadge priority={n.priority} /></td>
                                <td className="px-4 py-4"><StatusBadge status={n.status} /></td>
                                <td className="px-4 py-4">{new Date(n.createdAt).toLocaleDateString()}</td>
                                <td className="px-4 py-4"><button onClick={() => openConversation(n)} disabled={n.type !== 'New Text Received'} className="bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-white font-semibold py-1.5 px-3 rounded-md hover:bg-slate-300 dark:hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed">View</button></td>
                                <td className="px-4 py-4 relative">
                                    <button onClick={(e) => { e.stopPropagation(); setOpenActionMenuId(n.id === openActionMenuId ? null : n.id); }} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700">
                                        <Icon name="more-horizontal" className="h-5 w-5" />
                                    </button>
                                     {openActionMenuId === n.id && (
                                        <div ref={actionMenuRef} className="absolute top-full right-0 mt-1 w-48 bg-white dark:bg-brand-secondary rounded-md shadow-lg border border-slate-200 dark:border-slate-700 z-10 py-1">
                                            {n.status === 'unread' ? (
                                                <button onClick={() => handleUpdateStatus(n.id, 'read')} className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-700">
                                                    <Icon name="check" className="h-4 w-4"/> Mark as Read
                                                </button>
                                            ) : (
                                                 <button onClick={() => handleUpdateStatus(n.id, 'unread')} className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-700">
                                                    <Icon name="message-square" className="h-4 w-4"/> Mark as Unread
                                                </button>
                                            )}
                                            <button onClick={() => requestDelete([n.id])} className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10">
                                                <Icon name="trash" className="h-4 w-4"/> Delete
                                            </button>
                                        </div>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                 {filteredNotifications.length === 0 && (
                    <div className="text-center py-16"><Icon name="search" className="h-12 w-12 mx-auto text-slate-400" /><h3 className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">No Notifications Found</h3><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Try adjusting your filters or check back later.</p></div>
                )}
            </div>

            {selectedNotification && (
                <ConversationModal
                    notification={selectedNotification}
                    onClose={() => setSelectedNotification(null)}
                    logBillingEvent={logBillingEvent}
                />
            )}

            {confirmationAction && (
                <ConfirmationModal
                    isOpen={!!confirmationAction}
                    onClose={() => setConfirmationAction(null)}
                    onConfirm={confirmationAction.action}
                    title={confirmationAction.title}
                    confirmText={confirmationAction.confirmText}
                    confirmVariant={confirmationAction.confirmVariant}
                    icon={confirmationAction.icon}
                >
                    <p>{confirmationAction.content}</p>
                </ConfirmationModal>
            )}
        </section>
    );
};

export default Notifications;