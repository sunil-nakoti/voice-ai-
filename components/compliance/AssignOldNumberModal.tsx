import React, { useState, useEffect } from 'react';
import { Icon } from '../Icon';
import { AvailablePhoneNumber } from '../../types';
import { apiService } from '../../services/apiService';
import { useToast } from '../../hooks/useToast';

interface AssignOldNumberModalProps {
    isOpen: boolean;
    onClose: () => void;
    onAssign: (newNumber: AvailablePhoneNumber) => void;
}

const AssignOldNumberModal: React.FC<AssignOldNumberModalProps> = ({ isOpen, onClose, onAssign }) => {
    const [existingNumbers, setExistingNumbers] = useState<any[]>([]);
    const [selectedNumber, setSelectedNumber] = useState<any | null>(null);
    const [loading, setLoading] = useState(false);
    const [assigning, setAssigning] = useState(false);
    const addToast = useToast();

    useEffect(() => {
        if (isOpen) {
            fetchExistingNumbers();
        }
    }, [isOpen]);

    const fetchExistingNumbers = async () => {
        setLoading(true);
        try {
            const numbers = await apiService.getExistingTwilioNumbers();
            setExistingNumbers(numbers);
        } catch (error: any) {
            addToast(error.message || 'Failed to fetch existing numbers', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleAssign = async () => {
        if (!selectedNumber) return;
        
        setAssigning(true);
        try {
            // First assign the number to our system
            const assignedNumber = await apiService.assignExistingTwilioNumber(selectedNumber.sid, selectedNumber.phoneNumber);
            
            // Then auto-configure it with proper URLs and TwiML app
            try {
                await apiService.autoConfigurePhoneNumber(selectedNumber.sid);
                addToast('Number assigned and configured successfully!', 'success');
            } catch (configError) {
                console.warn('Number assigned but configuration failed:', configError);
                addToast('Number assigned but auto-configuration failed. Please configure manually.', 'warning');
            }
            
            onAssign(assignedNumber);
            onClose();
        } catch (error: any) {
            addToast(error.message || 'Failed to assign number', 'error');
        } finally {
            setAssigning(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-xl w-full max-w-2xl mx-4">
                <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-700">
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                        Assign Existing Twilio Number
                    </h3>
                    <button
                        onClick={onClose}
                        className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                    >
                        <Icon name="x" className="h-6 w-6" />
                    </button>
                </div>

                <div className="p-6">
                    {loading ? (
                        <div className="flex items-center justify-center py-8">
                            <Icon name="spinner" className="h-8 w-8 animate-spin text-brand-accent" />
                            <span className="ml-2 text-slate-600 dark:text-slate-400">Loading existing numbers...</span>
                        </div>
                    ) : existingNumbers.length === 0 ? (
                        <div className="text-center py-8">
                            <Icon name="phone" className="h-12 w-12 text-slate-400 mx-auto mb-4" />
                            <p className="text-slate-600 dark:text-slate-400">
                                No unassigned numbers found in your Twilio account.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <p className="text-sm text-slate-600 dark:text-slate-400">
                                Select a number from your Twilio account to assign to your phone pool:
                            </p>
                            
                            <div className="max-h-64 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-lg">
                                {existingNumbers.map((number) => (
                                    <div
                                        key={number.sid}
                                        className={`p-3 border-b border-slate-200 dark:border-slate-700 last:border-b-0 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                                            selectedNumber?.sid === number.sid
                                                ? 'bg-brand-accent/10 border-brand-accent'
                                                : ''
                                        }`}
                                        onClick={() => setSelectedNumber(number)}
                                    >
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <div className="font-mono font-semibold text-slate-900 dark:text-white">
                                                    {number.phoneNumber}
                                                </div>
                                                <div className="text-sm text-slate-500 dark:text-slate-400">
                                                    SID: {number.sid}
                                                </div>
                                            </div>
                                            <div className="flex items-center">
                                                {selectedNumber?.sid === number.sid && (
                                                    <Icon name="check" className="h-5 w-5 text-brand-accent" />
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                <div className="flex items-center justify-end gap-3 p-6 border-t border-slate-200 dark:border-slate-700">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleAssign}
                        disabled={!selectedNumber || assigning}
                        className="flex items-center gap-2 bg-brand-accent text-white px-4 py-2 rounded-lg font-semibold hover:bg-sky-600 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {assigning ? (
                            <>
                                <Icon name="spinner" className="h-4 w-4 animate-spin" />
                                Assigning...
                            </>
                        ) : (
                            <>
                                <Icon name="plus" className="h-4 w-4" />
                                Assign Number
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AssignOldNumberModal;