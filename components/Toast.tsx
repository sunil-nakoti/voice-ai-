import React, { useEffect, useState } from 'react';
import { ToastMessage, ToastType } from '../contexts/ToastContext';
import { Icon } from './Icon';
import { IconName } from '../types';

interface ToastProps {
    toast: ToastMessage;
    onRemove: (id: number) => void;
}

const toastConfig: Record<ToastType, { icon: IconName; color: string; }> = {
    success: { icon: 'check', color: 'bg-brand-success' },
    error: { icon: 'warning', color: 'bg-brand-danger' },
    info: { icon: 'info', color: 'bg-brand-accent' },
    warning: { icon: 'alert-triangle', color: 'bg-brand-warning' },
};

export const Toast: React.FC<ToastProps> = ({ toast, onRemove }) => {
    const [isVisible, setIsVisible] = useState(false);

    useEffect(() => {
        // Animate in
        const entryTimer = setTimeout(() => setIsVisible(true), 10);

        // Auto-dismiss
        const timer = setTimeout(() => {
            setIsVisible(false);
            // Wait for animation out before removing from state
            setTimeout(() => onRemove(toast.id), 300);
        }, toast.duration || 5000);
        
        return () => {
            clearTimeout(entryTimer);
            clearTimeout(timer);
        };
    }, [toast.id, toast.duration, onRemove]);

    const handleClose = () => {
        setIsVisible(false);
        setTimeout(() => onRemove(toast.id), 300);
    };

    const config = toastConfig[toast.type];

    return (
        <div
            className={`
                flex items-center w-full max-w-sm p-4 text-white rounded-lg shadow-lg
                transition-all duration-300 ease-in-out transform
                ${config.color}
                ${isVisible ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0'}
            `}
            role="alert"
        >
            <div className="inline-flex items-center justify-center flex-shrink-0 w-8 h-8 bg-black/20 rounded-lg">
                <Icon name={config.icon} className="w-5 h-5" />
            </div>
            <div className="ml-3 text-sm font-medium">{toast.message}</div>
            <button
                type="button"
                className="ml-auto -mx-1.5 -my-1.5 bg-white/10 text-white hover:text-white hover:bg-white/20 rounded-lg focus:ring-2 focus:ring-gray-300 p-1.5 inline-flex h-8 w-8"
                aria-label="Close"
                onClick={handleClose}
            >
                <span className="sr-only">Close</span>
                <Icon name="x" className="w-5 h-5" />
            </button>
        </div>
    );
};