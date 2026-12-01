import React, { useState, useEffect, useMemo } from 'react';
import { Icon } from '../Icon';
import Tooltip from '../Tooltip';
import { BrandingProfile, BrandedCallingSettings, Portfolio } from '../../types';
import BrandingProfileModal from './BrandingProfileModal';
import ConfirmationModal from '../ConfirmationModal';
import AssociatedPortfoliosModal from './AssociatedPortfoliosModal';
import { useToast } from '../../hooks/useToast';
import { apiService } from '../../services/apiService';
import SearchableSelect from '../SearchableSelect';

interface BrandingManagerProps {
    profiles: BrandingProfile[];
    setProfiles: React.Dispatch<React.SetStateAction<BrandingProfile[]>>;
    brandedCallingSettings: BrandedCallingSettings;
    setBrandedCallingSettings: React.Dispatch<React.SetStateAction<BrandedCallingSettings>>;
    // [Hydrogen 4] Original: onPreviewPaymentPage: (profileId: string) => void;
    onPreviewPaymentPage?: (profileId: string) => void;
    portfolios: Portfolio[];
    defaultTwilioSid?: string;
    defaultTwilioAuthToken?: string;
}

const ToggleSwitch: React.FC<{ label: string; enabled: boolean; setEnabled: (enabled: boolean) => void; tooltip: string; }> = ({ label, enabled, setEnabled, tooltip }) => (
    <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">{label}</label>
            <Tooltip content={tooltip}><Icon name="info" className="h-4 w-4 text-slate-400" /></Tooltip>
        </div>
        <button type="button" onClick={() => setEnabled(!enabled)} className={`relative inline-flex items-center h-6 rounded-full w-11 transition-colors flex-shrink-0 ${enabled ? 'bg-brand-success' : 'bg-slate-300 dark:bg-slate-600'}`}>
            <span className={`inline-block w-4 h-4 transform bg-white rounded-full transition-transform ${enabled ? 'translate-x-6' : 'translate-x-1'}`} />
        </button>
    </div>
);

const BrandingManager: React.FC<BrandingManagerProps> = ({ profiles, setProfiles, brandedCallingSettings: initialSettings, setBrandedCallingSettings, onPreviewPaymentPage, portfolios, defaultTwilioSid, defaultTwilioAuthToken }) => {
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingProfile, setEditingProfile] = useState<Partial<BrandingProfile> | null>(null);
    const [profileToDelete, setProfileToDelete] = useState<BrandingProfile | null>(null);
    const [localSettings, setLocalSettings] = useState(initialSettings);
    const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
    const [viewingPortfoliosFor, setViewingPortfoliosFor] = useState<BrandingProfile | null>(null);
    const addToast = useToast();

    useEffect(() => {
        setLocalSettings(initialSettings);
    }, [initialSettings]);

    const handleLocalChange = (field: keyof BrandedCallingSettings, value: any) => {
        setLocalSettings(prev => ({ ...prev, [field]: value }));
    };

    const hasChanges = JSON.stringify(localSettings) !== JSON.stringify(initialSettings);

    const handleConfirmSave = () => {
        setBrandedCallingSettings(localSettings);
        setIsConfirmModalOpen(false);
    };

    const handleAddNew = () => {
        setEditingProfile(null);
        setIsModalOpen(true);
    };

    const handleEdit = (profile: BrandingProfile) => {
        setEditingProfile(profile);
        setIsModalOpen(true);
    };

    const handleSave = async (profileData: Partial<BrandingProfile>) => {
        const isNew = !profileData.id;
        try {
            if (isNew) {
                const newProfile = await apiService.createBrandingProfile(profileData);
                setProfiles(prev => [...prev, newProfile]);
                addToast(`Profile "${newProfile.companyName}" created!`, 'success');
            } else {
                const updatedProfile = await apiService.updateBrandingProfile(profileData.id!, profileData);
                setProfiles(prev => prev.map(p => p.id === updatedProfile.id ? updatedProfile : p));
                addToast(`Profile "${updatedProfile.companyName}" updated!`, 'success');
            }
        } catch (err: any) {
            addToast(`Failed to save profile: ${err.message}`, 'error');
            throw err; // Re-throw to keep modal open
        }
    };

    const confirmDelete = async () => {
        if (!profileToDelete) return;
        try {
            await apiService.deleteBrandingProfile(profileToDelete.id);
            setProfiles(prev => prev.filter(p => p.id !== profileToDelete.id));
            addToast(`Profile "${profileToDelete.companyName}" deleted.`, 'success');
        } catch (err: any) {
            addToast(`Failed to delete profile: ${err.message}`, 'error');
        } finally {
            setProfileToDelete(null);
        }
    };

    const associatedPortfolios = useMemo(() => {
        if (!viewingPortfoliosFor) return [];
        return portfolios.filter(p => p.brandingProfileId === viewingPortfoliosFor.id);
    }, [viewingPortfoliosFor, portfolios]);

    return (
        <div className="space-y-6">
            <div className="bg-white dark:bg-brand-secondary p-6 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">Branded Calling Settings</h3>
                <div className="space-y-4">
                    <ToggleSwitch
                        label="Enable Branded Calling (CNAM)"
                        enabled={localSettings.isEnabled}
                        setEnabled={(val) => handleLocalChange('isEnabled', val)}
                        tooltip="When enabled, outbound calls will attempt to display your company name on the recipient's caller ID."
                    />
                    <div>
                        <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Default Branding Profile</label>
                        <SearchableSelect
                            value={localSettings.defaultBrandingProfileId || ''}
                            onChange={(value) => handleLocalChange('defaultBrandingProfileId', value)}
                            options={[{ value: '', label: 'None' }, ...profiles.map(p => ({ value: p.id, label: p.companyName }))]}
                            placeholder="Select a default profile..."
                            disabled={!localSettings.isEnabled}
                            className="w-full"
                        />
                    </div>
                </div>
                <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-700/50 flex justify-end">
                    <button
                        onClick={() => setIsConfirmModalOpen(true)}
                        disabled={!hasChanges}
                        className="bg-brand-accent text-white font-semibold py-2 px-4 rounded-lg hover:bg-sky-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        Save Calling Settings
                    </button>
                </div>
            </div>

            <div className="bg-white dark:bg-brand-secondary p-6 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Branding Profiles</h3>
                    <button onClick={handleAddNew} className="flex items-center gap-2 bg-brand-accent text-white font-semibold py-2 px-4 rounded-lg hover:bg-sky-500 transition-colors">
                        <Icon name="plus-square" className="h-5 w-5" />
                        Add New Profile
                    </button>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left text-slate-600 dark:text-brand-text">
                        <thead className="text-xs text-slate-500 dark:text-slate-300 uppercase bg-slate-50 dark:bg-slate-800/50">
                            <tr>
                                <th scope="col" className="px-6 py-3">Company Name</th>
                                <th scope="col" className="px-6 py-3">Phone</th>
                                <th scope="col" className="px-6 py-3">Website</th>
                                <th scope="col" className="px-6 py-3 text-center">Portfolios</th>
                                <th scope="col" className="px-6 py-3 text-center">Integrations</th>
                                <th scope="col" className="px-6 py-3 text-center">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {profiles.map(profile => {
                                const portfolioCount = portfolios.filter(p => p.brandingProfileId === profile.id).length;
                                return (
                                    <tr key={profile.id} className="border-b border-slate-200 dark:border-slate-700/50">
                                        <td className="px-6 py-4 font-medium text-slate-900 dark:text-white flex items-center gap-2">
                                            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: profile.brandColor }}></div>
                                            {profile.companyName}
                                        </td>
                                        <td className="px-6 py-4">{profile.phoneNumber}</td>
                                        <td className="px-6 py-4">{profile.websiteUrl}</td>
                                        <td className="px-6 py-4 text-center">
                                            <button
                                                onClick={() => setViewingPortfoliosFor(profile)}
                                                disabled={portfolioCount === 0}
                                                className="font-semibold text-sky-600 dark:text-brand-accent hover:underline disabled:text-slate-400 disabled:no-underline disabled:cursor-not-allowed"
                                            >
                                                {portfolioCount}
                                            </button>
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            <div className="flex items-center justify-center gap-3">
                                                {/* [Hydrogen 4] Removed legacy Payment Portal / Gateway status icons
                                                <Tooltip content={profile.paymentPortalIsEnabled ? "Payment Portal: Enabled" : "Payment Portal: Disabled"}>
                                                    <Icon name="credit-card" className={`h-5 w-5 ${profile.paymentPortalIsEnabled ? 'text-green-500' : 'text-slate-400'}`} />
                                                </Tooltip> */}
                                                <Tooltip content={profile.twilioSid ? "Twilio Integrated" : "Twilio Not Integrated"}>
                                                    <Icon name="phone" className={`h-5 w-5 ${profile.twilioSid ? 'text-green-500' : 'text-slate-400'}`} />
                                                </Tooltip>
                                                {/* <Tooltip content={profile.paymentGatewayApiKey ? "Payment Gateway Integrated" : "Payment Gateway Not Integrated"}>
                                                    <Icon name="dollar" className={`h-5 w-5 ${profile.paymentGatewayApiKey ? 'text-green-500' : 'text-slate-400'}`} />
                                                </Tooltip> */}
                                                <Tooltip content={profile.clientApiKey ? "External API Enabled" : "External API Disabled"}>
                                                    <Icon name="link" className={`h-5 w-5 ${profile.clientApiKey ? 'text-green-500' : 'text-slate-400'}`} />
                                                </Tooltip>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            <div className="flex items-center justify-center gap-2">
                                                {/* [Hydrogen 4] Removed Payment Page preview action */}
                                                {/* <Tooltip content="Preview Payment Page"><button onClick={() => onPreviewPaymentPage(profile.id)} className="p-1 text-slate-500 hover:text-green-500"><Icon name="eye" className="h-4 w-4" /></button></Tooltip> */}
                                                <Tooltip content="Edit Profile"><button onClick={() => handleEdit(profile)} className="p-1 text-slate-500 hover:text-brand-accent"><Icon name="settings" className="h-4 w-4" /></button></Tooltip>
                                                <Tooltip content="Delete Profile"><button onClick={() => setProfileToDelete(profile)} className="p-1 text-slate-500 hover:text-brand-danger"><Icon name="trash" className="h-4 w-4" /></button></Tooltip>
                                            </div>
                                        </td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            <BrandingProfileModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSave={handleSave}
                profile={editingProfile}
                defaultTwilioSid={defaultTwilioSid}
                defaultTwilioAuthToken={defaultTwilioAuthToken}
            />
            {viewingPortfoliosFor && (
                <AssociatedPortfoliosModal
                    isOpen={!!viewingPortfoliosFor}
                    onClose={() => setViewingPortfoliosFor(null)}
                    brandingProfile={viewingPortfoliosFor}
                    portfolios={associatedPortfolios}
                />
            )}
            {profileToDelete && (
                <ConfirmationModal
                    isOpen={!!profileToDelete}
                    onClose={() => setProfileToDelete(null)}
                    onConfirm={confirmDelete}
                    title="Delete Branding Profile"
                    confirmText="Delete"
                    confirmVariant="danger"
                    icon="trash"
                >
                    <p>Are you sure you want to delete the profile <strong className="text-slate-900 dark:text-white">"{profileToDelete.companyName}"</strong>? This could affect active campaigns using this profile.</p>
                </ConfirmationModal>
            )}
            <ConfirmationModal
                isOpen={isConfirmModalOpen}
                onClose={() => setIsConfirmModalOpen(false)}
                onConfirm={handleConfirmSave}
                title="Confirm Settings Update"
                confirmText="Save Changes"
                icon="settings"
            >
                <p>Are you sure you want to save these changes to your branded calling settings?</p>
            </ConfirmationModal>
        </div>
    );
};

export default BrandingManager;
