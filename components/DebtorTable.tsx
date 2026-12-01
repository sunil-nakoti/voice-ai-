import React, { useState, useEffect } from 'react';
import { Portfolio, Debtor, DebtorStatus } from '../types.ts';
import DebtorDetailModal from './DebtorDetailModal.tsx';
import { Icon } from './Icon.tsx';
import ConfirmationModal from './ConfirmationModal.tsx';
import { apiService } from '../services/apiService.ts';
import { useToast } from '../hooks/useToast';

interface DebtorTableProps {
    portfolio: Portfolio;
    onBack: () => void;
    onUpdateDebtorStatus: (debtorId: string, status: DebtorStatus) => void;
    onShowNotification: (debtor: Debtor, message: string, icon: 'check' | 'warning') => void;
    onPortfolioUpdate: (updatedPortfolio: Portfolio) => void;
}

const DEBTORS_PER_PAGE = 25;

const getStatusClass = (status: DebtorStatus) => {
    switch(status) {
        case 'Verified':
            return 'bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-300';
        case 'Flagged':
            return 'bg-yellow-100 text-yellow-700 dark:bg-yellow-500/20 dark:text-yellow-300';
        case 'Not Verified':
            return 'bg-slate-200 text-slate-600 dark:bg-slate-600 dark:text-slate-300';
        case 'PTP':
            return 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300';
        default:
            return 'bg-slate-200 text-slate-600 dark:bg-slate-600 dark:text-slate-300';
    }
};

const DebtorTable: React.FC<DebtorTableProps> = ({ portfolio, onBack, onUpdateDebtorStatus, onShowNotification, onPortfolioUpdate }) => {
    const [debtors, setDebtors] = useState<Debtor[]>([]);
    const [loadingDebtors, setLoadingDebtors] = useState(true);
    const [refetchTrigger, setRefetchTrigger] = useState(0);
    const [selectedDebtor, setSelectedDebtor] = useState<Debtor | null>(null);
    const [isVerifying, setIsVerifying] = useState(false);
    const [isVerificationModalOpen, setIsVerificationModalOpen] = useState(false);
    const addToast = useToast();

    // Pagination state
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalDebtors, setTotalDebtors] = useState(0);
    const [notVerifiedCount, setNotVerifiedCount] = useState(0);

    useEffect(() => {
        if (portfolio.id) {
            setLoadingDebtors(true);
            apiService.getPortfolioDebtors(portfolio.id, currentPage, DEBTORS_PER_PAGE)
                .then(data => {
                    setDebtors(data.debtors);
                    setTotalPages(data.pagination.totalPages);
                    setTotalDebtors(data.pagination.totalDebtors);
                    setNotVerifiedCount(data.pagination.notVerifiedCount);
                })
                .catch(err => {
                    console.error("Failed to fetch contacts:", err);
                    // [Hydrogen 4] Original: addToast('Failed to load debtor data.', 'error');
                    addToast('Failed to load contact data.', 'error');
                    setTotalPages(1);
                    setTotalDebtors(0);
                    setNotVerifiedCount(0);
                })
                .finally(() => setLoadingDebtors(false));
        }
    }, [portfolio.id, refetchTrigger, currentPage, addToast]);

    // Reset page when portfolio changes
    useEffect(() => {
        setCurrentPage(1);
    }, [portfolio.id]);


    const handleConfirmVerification = async () => {
        setIsVerificationModalOpen(false);
        setIsVerifying(true);
        try {
            const updatedPortfolio = await apiService.verifyDebtorsInPortfolio(portfolio.id);
            onPortfolioUpdate(updatedPortfolio);
            setRefetchTrigger(c => c + 1); // Trigger refetch to get updated statuses
            // [Hydrogen 4] Original: addToast(`Verification process initiated. Debtor statuses will update shortly.`, 'success');
            addToast(`Verification process initiated. Contact statuses will update shortly.`, 'success');
        } catch (err: any) {
            addToast(`Verification failed: ${err.message}`, 'error');
        } finally {
            setIsVerifying(false);
        }
    };


    return (
        <div className="bg-white dark:bg-brand-secondary p-4 sm:p-6 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50">
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-4">
                    <button onClick={onBack} className="flex items-center gap-2 text-sm font-semibold text-sky-600 dark:text-brand-accent">
                        <Icon name="arrow-right" className="h-4 w-4 transform rotate-180" />
                        Back
                    </button>
                    {/* [Hydrogen 4] Original: Debtors for: / Verify Debtors */}
                    <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Contacts for: {portfolio.name}</h2>
                </div>
                <button
                    onClick={() => setIsVerificationModalOpen(true)}
                    disabled={isVerifying || notVerifiedCount === 0}
                    className="flex items-center gap-2 bg-slate-100 dark:bg-slate-700/80 text-slate-700 dark:text-slate-200 font-semibold py-2 px-4 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors disabled:opacity-50"
                >
                    <Icon name={isVerifying ? 'spinner' : 'shield-check'} className={`h-5 w-5 ${isVerifying ? 'animate-spin' : ''}`} />
                    {isVerifying ? 'Verifying...' : 'Verify Contacts'}
                </button>
            </div>
            
             <div className="overflow-x-auto">
                <table className="w-full text-sm text-left text-slate-600 dark:text-brand-text">
                    <thead className="text-xs text-slate-500 dark:text-slate-300 uppercase bg-slate-50 dark:bg-slate-800/50">
                       <tr>
                            <th scope="col" className="px-6 py-3">Full Name</th>
                            <th scope="col" className="px-6 py-3">Reference #</th>
                            <th scope="col" className="px-6 py-3">Value</th>
                            <th scope="col" className="px-6 py-3">Status</th>
                             <th scope="col" className="px-6 py-3 text-center">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                         {loadingDebtors ? (
                             <tr>
                                 <td colSpan={5} className="text-center py-10">
                                     <div className="flex justify-center items-center gap-2 text-slate-500">
                                         <Icon name="spinner" className="h-6 w-6 animate-spin" />
                                         Loading Contacts...
                                     </div>
                                 </td>
                             </tr>
                         ) : debtors.length === 0 ? (
                             <tr>
                                <td colSpan={5} className="text-center py-10 text-slate-500">
                                    This list has no contacts.
                                </td>
                             </tr>
                         ) : (debtors.map(debtor => (
                            <tr key={debtor.id} className="border-b border-slate-200 dark:border-slate-700/50 last:border-b-0 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                <td className="px-6 py-4 font-medium text-slate-900 dark:text-white">{debtor.fullname}</td>
                                <td className="px-6 py-4">{debtor.accountnumber}</td>
                                <td className="px-6 py-4">${debtor.currentbalance.toLocaleString()}</td>
                                <td className="px-6 py-4">
                                     <span className={`px-2 py-1 text-xs font-semibold rounded-full ${getStatusClass(debtor.status)}`}>
                                        {debtor.status}
                                    </span>
                                </td>
                                <td className="px-6 py-4 text-center">
                                    <button onClick={() => setSelectedDebtor(debtor)} className="font-medium text-sky-600 dark:text-brand-accent hover:underline">
                                        View Details
                                    </button>
                                </td>
                            </tr>
                         )))}
                    </tbody>
                </table>
            </div>
             <div className="flex justify-between items-center mt-4">
                <span className="text-sm text-slate-500 dark:text-slate-400">
                    Showing {debtors.length} of {totalDebtors.toLocaleString()} debtors
                </span>
                <div className="flex items-center gap-2">
                    <button 
                        onClick={() => setCurrentPage(p => Math.max(1, p - 1))} 
                        disabled={currentPage === 1 || loadingDebtors} 
                        className="p-2 disabled:opacity-50 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md"
                    >
                        <Icon name="arrow-right" className="h-5 w-5 rotate-180" />
                    </button>
                    <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                        Page {currentPage} of {totalPages}
                    </span>
                    <button 
                        onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} 
                        disabled={currentPage === totalPages || loadingDebtors}
                        className="p-2 disabled:opacity-50 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md"
                    >
                        <Icon name="arrow-right" className="h-5 w-5" />
                    </button>
                </div>
            </div>

            {selectedDebtor && <DebtorDetailModal debtor={selectedDebtor} onClose={() => setSelectedDebtor(null)} />}
            <ConfirmationModal
                isOpen={isVerificationModalOpen}
                onClose={() => setIsVerificationModalOpen(false)}
                onConfirm={handleConfirmVerification}
                title="Confirm Debtor Verification"
                confirmText="Verify"
                icon="shield-check"
            >
                <p>
                    You are about to verify <strong className="text-slate-900 dark:text-white">{notVerifiedCount.toLocaleString()}</strong> unverified debtor(s) in this portfolio.
                    This process runs compliance checks like bankruptcy and TCPA litigator scrubs.
                </p>
                <p className="mt-2">Are you sure you want to proceed?</p>
            </ConfirmationModal>
        </div>
    );
};

export default DebtorTable;