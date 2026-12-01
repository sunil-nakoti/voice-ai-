import React from 'react';
import { Icon } from '../Icon';
import { BrandingProfile, Portfolio } from '../../types';

interface AssociatedPortfoliosModalProps {
    isOpen: boolean;
    onClose: () => void;
    brandingProfile: BrandingProfile;
    portfolios: Portfolio[];
}

const AssociatedPortfoliosModal: React.FC<AssociatedPortfoliosModalProps> = ({ isOpen, onClose, brandingProfile, portfolios }) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-xl w-full max-w-lg border border-slate-200 dark:border-slate-700 flex flex-col">
                <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-700">
                    <div>
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Associated Portfolios</h2>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            Portfolios using the "{brandingProfile.companyName}" branding profile.
                        </p>
                    </div>
                    <button onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white">
                        <Icon name="x" className="h-6 w-6" />
                    </button>
                </div>
                <div className="p-6 overflow-y-auto max-h-[60vh]">
                    {portfolios.length > 0 ? (
                        <ul className="space-y-2">
                            {portfolios.map(portfolio => (
                                <li key={portfolio.id} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/50 rounded-md">
                                    <span className="font-medium text-slate-800 dark:text-white">{portfolio.name}</span>
                                    <span className="text-xs font-semibold px-2 py-1 rounded-full bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300">{portfolio.status}</span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-center text-slate-500 dark:text-slate-400 py-8">
                            No portfolios are currently associated with this branding profile.
                        </p>
                    )}
                </div>
                <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-end">
                    <button onClick={onClose} className="bg-slate-200 text-slate-800 dark:bg-slate-600 dark:text-white font-semibold py-2 px-4 rounded-lg hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors">
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AssociatedPortfoliosModal;
