import React, { useState, useMemo, useEffect } from 'react';
import { Icon } from '../Icon';
import { apiService } from '../../services/apiService';
import { AvailablePhoneNumber } from '../../types';
import { useToast } from '../../hooks/useToast';

interface PhoneNumberPurchaseModalProps {
    isOpen: boolean;
    onClose: () => void;
    onPurchase: (newNumber: AvailablePhoneNumber) => void;
}

const PhoneNumberPurchaseModal: React.FC<PhoneNumberPurchaseModalProps> = ({ isOpen, onClose, onPurchase }) => {
    const [areaCode, setAreaCode] = useState('');
    const [availableNumbers, setAvailableNumbers] = useState<any[]>([]);
    const [selectedNumber, setSelectedNumber] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isPurchasing, setIsPurchasing] = useState(false);
    const [searchAttempted, setSearchAttempted] = useState(false);
    const addToast = useToast();
    
    const showPriceColumn = useMemo(() => availableNumbers.some(num => num.price !== undefined && num.price !== null), [availableNumbers]);

    useEffect(() => {
        if (!isOpen) {
            setAreaCode('');
            setAvailableNumbers([]);
            setSelectedNumber(null);
            setIsLoading(false);
            setIsPurchasing(false);
            setSearchAttempted(false);
        }
    }, [isOpen]);

    if (!isOpen) {
        return null;
    }

    const handleSearch = async () => {
        if (!areaCode.trim()) return;
        setIsLoading(true);
        setSearchAttempted(true);
        setAvailableNumbers([]);
        setSelectedNumber(null);
        try {
            const numbers = await apiService.searchTwilioNumbers(areaCode);
            setAvailableNumbers(numbers);
            if(numbers.length === 0){
                addToast(`No numbers found for area code ${areaCode}.`, 'info');
            }
        } catch (error: any) {
            addToast(error.message || 'Failed to search for numbers.', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    const handlePurchase = async () => {
        if (!selectedNumber) return;
        setIsPurchasing(true);
        try {
            const newPhoneNumber = await apiService.purchaseTwilioNumber(selectedNumber);
            
            // Auto-configure the purchased number
            try {
                await apiService.autoConfigurePhoneNumber(newPhoneNumber.sid || newPhoneNumber.id);
                addToast(`Successfully purchased and configured ${newPhoneNumber.number}!`, 'success');
            } catch (configError) {
                console.warn('Number purchased but configuration failed:', configError);
                addToast(`Successfully purchased ${newPhoneNumber.number} but auto-configuration failed. Please configure manually.`, 'warning');
            }
            
            onPurchase(newPhoneNumber);
            onClose();
        } catch (error: any) {
            addToast(error.message || 'Failed to purchase number.', 'error');
        } finally {
            setIsPurchasing(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-xl w-full max-w-lg border border-slate-200 dark:border-slate-700 flex flex-col">
                <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-700">
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">Purchase New Phone Numbers</h2>
                    <button type="button" onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white">
                        <svg className="h-6 w-6" fill="none" viewBox="0 0 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>
                <div className="p-6 space-y-4">
                    <div className="flex items-center gap-2">
                        <input
                            type="text"
                            value={areaCode}
                            onChange={(e) => setAreaCode(e.target.value.replace(/\D/g, ''))}
                            maxLength={3}
                            placeholder="Search by Area Code (e.g., 415)"
                            className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md text-slate-900 dark:text-white"
                        />
                        <button onClick={handleSearch} disabled={isLoading} className="bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-white font-semibold py-2 px-4 rounded-lg hover:bg-slate-300 dark:hover:bg-slate-600 disabled:opacity-50">
                            {isLoading ? <Icon name="spinner" className="h-5 w-5 animate-spin" /> : 'Search'}
                        </button>
                    </div>
                    <div className="border border-slate-200 dark:border-slate-700 rounded-lg max-h-60 overflow-y-auto">
                        {isLoading ? (
                            <div className="flex items-center justify-center h-40">
                                <Icon name="spinner" className="h-8 w-8 text-sky-600 dark:text-brand-accent animate-spin" />
                            </div>
                        ) : (
                            <>
                                {searchAttempted && availableNumbers.length > 0 && (
                                    <div className="p-2 text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700">
                                        Found {availableNumbers.length} available number(s).
                                    </div>
                                )}
                                {availableNumbers.length > 0 ? (
                                    <table className="w-full text-sm">
                                        <thead className="text-xs text-slate-500 dark:text-slate-300 uppercase bg-slate-50 dark:bg-slate-800/50">
                                            <tr>
                                                <th scope="col" className="p-3 w-4"></th>
                                                <th scope="col" className="p-3 text-left">Number</th>
                                                <th scope="col" className="p-3 text-left">Location</th>
                                                {showPriceColumn && <th scope="col" className="p-3 text-right">Price/Month</th>}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {availableNumbers.map(num => (
                                                <tr key={num.phoneNumber} className={`border-b border-slate-200 dark:border-slate-700 last:border-0 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer ${selectedNumber === num.phoneNumber ? 'bg-sky-100 dark:bg-sky-900/50' : ''}`} onClick={() => setSelectedNumber(num.phoneNumber)}>
                                                    <td className="p-3">
                                                        <input
                                                            type="radio"
                                                            checked={selectedNumber === num.phoneNumber}
                                                            onChange={() => setSelectedNumber(num.phoneNumber)}
                                                            name="selectedNumber"
                                                            className="w-4 h-4 text-brand-accent bg-slate-200 dark:bg-slate-700 border-slate-400 dark:border-slate-500 focus:ring-brand-accent"
                                                        />
                                                    </td>
                                                    <td className="p-3 font-mono text-slate-900 dark:text-white">{num.friendlyName}</td>
                                                    <td className="p-3 text-slate-500 dark:text-slate-300">{num.locality}</td>
                                                    {showPriceColumn && (
                                                        <td className="p-3 text-right font-semibold text-green-600 dark:text-green-400">
                                                            {num.price ? `$${Number(num.price).toFixed(2)}` : '-'}
                                                        </td>
                                                    )}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                ) : searchAttempted ? (
                                    <div className="p-6 text-center text-slate-500 dark:text-slate-400">
                                        No numbers found for this area code. Try a different one.
                                    </div>
                                ) : (
                                    <div className="p-6 text-center text-slate-500 dark:text-slate-400">
                                        Enter an area code to search for numbers.
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </div>
                <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center">
                    <div>
                        <span className="text-slate-600 dark:text-slate-300">{selectedNumber ? `Selected: ${selectedNumber}` : 'Select a number to purchase'}</span>
                    </div>
                    <div className="flex items-center gap-4">
                        <button type="button" onClick={onClose} className="bg-slate-200 text-slate-800 dark:bg-slate-600 dark:text-white font-semibold py-2 px-4 rounded-lg hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors">
                            Cancel
                        </button>
                        <button onClick={handlePurchase} disabled={!selectedNumber || isPurchasing} className="bg-brand-accent text-white font-semibold py-2 px-4 rounded-lg hover:bg-sky-500 transition-colors disabled:bg-slate-400 dark:disabled:bg-slate-600 flex items-center gap-2">
                           {isPurchasing && <Icon name="spinner" className="h-4 w-4 animate-spin"/>}
                           {isPurchasing ? 'Purchasing...' : 'Purchase'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default PhoneNumberPurchaseModal;