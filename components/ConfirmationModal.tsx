import React from 'react';
import { Icon } from './Icon';
import { IconName } from '../types';

interface ConfirmationModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title: string;
    children: React.ReactNode;
    confirmText?: string;
    confirmVariant?: 'primary' | 'danger';
    icon?: IconName;
    iconBgColor?: string;
}

const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
    isOpen,
    onClose,
    onConfirm,
    title,
    children,
    confirmText = 'Confirm',
    confirmVariant = 'primary',
    icon = 'alert-triangle',
}) => {
    if (!isOpen) return null;

    const confirmButtonClasses = confirmVariant === 'danger'
        ? 'bg-brand-danger text-white hover:bg-red-700'
        : 'bg-brand-accent text-white hover:bg-sky-600';

    const iconConfig = {
        'primary': {
            icon: icon || 'info',
            bgColor: 'bg-sky-100 dark:bg-sky-500/10',
            color: 'text-sky-600 dark:text-sky-400',
        },
        'danger': {
            icon: icon || 'alert-triangle',
            bgColor: 'bg-red-100 dark:bg-red-500/10',
            color: 'text-red-600 dark:text-red-400',
        },
    }[confirmVariant];


    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-xl w-full max-w-md border border-slate-200 dark:border-slate-700 flex flex-col animate-fade-in-down">
                <div className="p-6">
                    <div className="flex items-start gap-4">
                        <div className={`flex-shrink-0 p-3 rounded-full ${iconConfig.bgColor}`}>
                            <Icon name={iconConfig.icon} className={`h-6 w-6 ${iconConfig.color}`} />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white">{title}</h3>
                            <div className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                                {children}
                            </div>
                        </div>
                    </div>
                </div>
                <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-3">
                    <button onClick={onClose} className="bg-slate-200 text-slate-800 dark:bg-slate-600 dark:text-white font-semibold py-2 px-4 rounded-lg hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors">
                        Cancel
                    </button>
                    <button onClick={onConfirm} className={`font-semibold py-2 px-4 rounded-lg transition-colors ${confirmButtonClasses}`}>
                        {confirmText}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ConfirmationModal;
