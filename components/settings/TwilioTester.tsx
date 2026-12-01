
import React, { useState } from 'react';
import { Icon } from '../Icon';
import { AIAgentProfile, BrandingProfile } from '../../types';
import { apiService } from '../../services/apiService';
import { useToast } from '../../hooks/useToast';
import Tooltip from '../Tooltip';

type ActionStatus = 'idle' | 'processing' | 'success' | 'failed';

interface TwilioTesterProps {
    agents: AIAgentProfile[];
    brandingProfiles: BrandingProfile[];
}

const TwilioTester: React.FC<TwilioTesterProps> = ({ agents, brandingProfiles }) => {
    const [phoneNumber, setPhoneNumber] = useState('');
    const [message, setMessage] = useState('This is a test message from Agent Simulator.');
    const [callStatus, setCallStatus] = useState<ActionStatus>('idle');
    const [smsStatus, setSmsStatus] = useState<ActionStatus>('idle');
    const [selectedBrandingId, setSelectedBrandingId] = useState<string>(brandingProfiles[0]?.id || '');
    const [selectedAgentId, setSelectedAgentId] = useState<string>(agents.find(a => a.role === 'Collector')?.id || agents[0]?.id || '');

    const addToast = useToast();

    const validatePhoneNumber = (number: string) => {
        const cleaned = number.replace(/\D/g, '');
        return cleaned.length >= 10; // Simple validation
    };

    const handleTestCall = async () => {
        if (!phoneNumber) {
            addToast('Please enter a phone number.', 'warning');
            return;
        }
        if (!validatePhoneNumber(phoneNumber)) {
            addToast('Please enter a valid phone number (at least 10 digits).', 'warning');
            return;
        }
        setCallStatus('processing');
        try {
            const result = await apiService.makeTestCall(phoneNumber, selectedAgentId, selectedBrandingId);
            addToast(`Test call initiated with SID: ${result.sid}`, 'success');
            setCallStatus('success');
        } catch (error: any) {
            addToast(error.message, 'error');
            setCallStatus('failed');
        }
    };

    const handleTestSms = async () => {
        if (!phoneNumber || !message) {
            addToast('Please enter a phone number and message.', 'warning');
            return;
        }
        if (!validatePhoneNumber(phoneNumber)) {
            addToast('Please enter a valid phone number (at least 10 digits).', 'warning');
            return;
        }
        setSmsStatus('processing');
        try {
            const result = await apiService.sendTestSms(phoneNumber, message, selectedBrandingId);
            addToast(`Test SMS sent with SID: ${result.sid}`, 'success');
            setSmsStatus('success');
        } catch (error: any) {
            addToast(error.message, 'error');
            setSmsStatus('failed');
        }
    };

    return (
        <div className="bg-white dark:bg-brand-secondary p-4 sm:p-6 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50">
            <div className="flex items-start gap-4 mb-4">
                <div className="bg-sky-100 dark:bg-brand-accent/20 text-sky-600 dark:text-brand-accent p-3 rounded-lg">
                    <Icon name="zap" className="h-6 w-6" />
                </div>
                <div>
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Twilio Integration Tester</h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400">Send a test call or SMS to verify your Twilio credentials and phone number configurations.</p>
                </div>
            </div>

            <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label htmlFor="test-phone-number" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Test Phone Number</label>
                        <input
                            id="test-phone-number"
                            type="tel"
                            value={phoneNumber}
                            onChange={(e) => setPhoneNumber(e.target.value)}
                            placeholder="Enter a valid phone number (e.g., +1...)"
                            className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md text-slate-900 dark:text-white"
                        />
                    </div>
                    <div>
                        <label htmlFor="branding-select-test" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">
                            <Tooltip content="The branding profile determines the 'From' number and Twilio credentials to use.">
                                <span className="flex items-center gap-1">Branding Profile <Icon name="info" className="h-4 w-4"/></span>
                            </Tooltip>
                        </label>
                        <select
                            id="branding-select-test"
                            value={selectedBrandingId}
                            onChange={(e) => setSelectedBrandingId(e.target.value)}
                            className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md text-slate-900 dark:text-white"
                            disabled={brandingProfiles.length === 0}
                        >
                            {brandingProfiles.length > 0 ? (
                                brandingProfiles.map(p => (
                                    <option key={p.id} value={p.id}>{p.companyName}</option>
                                ))
                            ) : (
                                <option>No profiles available</option>
                            )}
                        </select>
                    </div>
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-700/50">
                    <h4 className="font-semibold text-slate-800 dark:text-white mb-2">Test Call</h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                         <div>
                            <label htmlFor="agent-select-test" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">AI Agent for Greeting</label>
                            <select
                                id="agent-select-test"
                                value={selectedAgentId}
                                onChange={(e) => setSelectedAgentId(e.target.value)}
                                className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md text-slate-900 dark:text-white"
                                disabled={agents.length === 0}
                            >
                                {agents.length > 0 ? (
                                    agents.map(p => (
                                        <option key={p.id} value={p.id}>{p.name}</option>
                                    ))
                                ) : (
                                    <option>No agents available</option>
                                )}
                            </select>
                        </div>
                        <button
                            onClick={handleTestCall}
                            disabled={!phoneNumber || callStatus === 'processing'}
                            className="w-full flex items-center justify-center gap-2 bg-slate-100 dark:bg-slate-700/80 text-slate-700 dark:text-slate-200 font-semibold py-2 px-4 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors disabled:opacity-50"
                        >
                            <Icon name={callStatus === 'processing' ? 'spinner' : 'phone'} className={`h-5 w-5 ${callStatus === 'processing' ? 'animate-spin' : ''}`} />
                            Send Test Call
                        </button>
                    </div>
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-700/50">
                    <h4 className="font-semibold text-slate-800 dark:text-white mb-2">Test Message</h4>
                    <div>
                        <label htmlFor="test-message" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Message Content</label>
                        <textarea
                            id="test-message"
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            rows={2}
                            className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md text-slate-900 dark:text-white"
                        />
                    </div>
                     <div className="text-right mt-2">
                        <button
                            onClick={handleTestSms}
                            disabled={!phoneNumber || !message || smsStatus === 'processing'}
                            className="w-full md:w-auto flex items-center justify-center gap-2 bg-slate-100 dark:bg-slate-700/80 text-slate-700 dark:text-slate-200 font-semibold py-2 px-4 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors disabled:opacity-50"
                        >
                            <Icon name={smsStatus === 'processing' ? 'spinner' : 'sms'} className={`h-5 w-5 ${smsStatus === 'processing' ? 'animate-spin' : ''}`} />
                            Send Test Message
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default TwilioTester;
