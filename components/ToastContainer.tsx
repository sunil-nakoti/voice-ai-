
import React, { useContext } from 'react';
import { ToastContext } from '../contexts/ToastContext';
import { Toast } from './Toast';

export const ToastContainer: React.FC = () => {
    const context = useContext(ToastContext);
    
    if (!context) {
        // This should not happen if used within ToastProvider
        return null;
    }
    
    const { toasts, removeToast } = context;

    return (
        <div
            aria-live="assertive"
            className="fixed inset-0 flex flex-col items-end px-4 py-6 pointer-events-none sm:p-6 space-y-4 z-[9999]"
        >
            {toasts.map(toast => (
                <Toast key={toast.id} toast={toast} onRemove={removeToast} />
            ))}
        </div>
    );
};
