import React, { useState, useEffect } from 'react';
import { Icon } from '../Icon';
import Tooltip from '../Tooltip';
import { VoiceLibraryEntry, VoiceStatus, AIAgentConfiguration } from '../../types';
import * as humanizationService from '../../services/humanizationService';
import VoiceLibraryModal from './VoiceLibraryModal';
import VoiceRecorder from '../analytics/VoiceRecorder';
import SearchableSelect from '../SearchableSelect';

const ToggleSwitch: React.FC<{ label: string; enabled: boolean; setEnabled: (enabled: boolean) => void; tooltip: string; }> = ({ label, enabled, setEnabled, tooltip }) => (
    <div className="flex items-start justify-between">
        <div>
            <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">{label}</label>
                <Tooltip content={tooltip}>
                    <Icon name="info" className="h-4 w-4 text-slate-400" />
                </Tooltip>
            </div>
        </div>
        <button type="button" onClick={() => setEnabled(!enabled)} className={`relative inline-flex items-center h-6 rounded-full w-11 transition-colors flex-shrink-0 ${enabled ? 'bg-brand-success' : 'bg-slate-300 dark:bg-slate-600'}`}>
            <span className={`inline-block w-4 h-4 transform bg-white rounded-full transition-transform ${enabled ? 'translate-x-6' : 'translate-x-1'}`} />
        </button>
    </div>
);

interface HumanizationSettingsProps {
    config: AIAgentConfiguration;
    onConfigChange: (field: keyof AIAgentConfiguration, value: any) => void;
    agentId?: string;
}


const HumanizationSettings: React.FC<HumanizationSettingsProps> = ({ config, onConfigChange, agentId }) => {
    const [voiceLibrary, setVoiceLibrary] = useState<VoiceLibraryEntry[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingVoice, setEditingVoice] = useState<VoiceLibraryEntry | null>(null);
    const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);

    useEffect(() => {
        humanizationService.fetchVoiceLibrary()
            .then(data => {
                setVoiceLibrary(data);
                setIsLoading(false);
            })
            .catch(error => {
                console.error('Failed to fetch voice library:', error);
                setIsLoading(false);
            });
    }, []);
    
    const handleSaveVoice = async (voiceData: Omit<VoiceLibraryEntry, 'id' | 'status'> & { id?: string }) => {
        try {
            const savedVoice = await humanizationService.saveVoiceEntry(voiceData);
            if (voiceData.id) {
                setVoiceLibrary(prev => prev.map(v => v.id === savedVoice.id ? savedVoice : v));
            } else {
                setVoiceLibrary(prev => [...prev, savedVoice]);
                
                // Auto-select the newly created voice as default
                const newVoiceName = savedVoice.voiceName;
                onConfigChange('defaultVoice', newVoiceName);
                onConfigChange('voiceLibraryId', savedVoice.id);
                handleSaveAgentConfig('defaultVoice', newVoiceName);
            }
            setIsModalOpen(false);
            setEditingVoice(null);
        } catch (error) {
            console.error('Failed to save voice:', error);
            alert('Failed to save voice. Please try again.');
        }
    };

    const handleSaveClonedVoice = async (voiceName: string) => {
        try {
            const newVoiceData: Omit<VoiceLibraryEntry, 'id' | 'status'> = {
                voiceName,
                voiceProvider: 'Custom',
                voiceId: `custom_${voiceName.toLowerCase().replace(/\s/g, '_')}_${Date.now()}`,
                languageTag: 'en-US', // Defaulting for simplicity
                accent: 'Cloned'
            };
            const savedVoice = await humanizationService.saveVoiceEntry(newVoiceData);
            setVoiceLibrary(prev => [...prev, savedVoice]);
            
            // Auto-select the newly cloned voice as default
            onConfigChange('defaultVoice', voiceName);
            onConfigChange('voiceLibraryId', savedVoice.id);
            handleSaveAgentConfig('defaultVoice', voiceName);
        } catch (error) {
            console.error('Failed to save cloned voice:', error);
            alert('Failed to save cloned voice. Please try again.');
        }
    };
    
    const handleToggleStatus = async (voiceId: string, newStatus: VoiceStatus) => {
        try {
            const updatedVoice = await humanizationService.updateVoiceStatus(voiceId, newStatus);
            setVoiceLibrary(prev => prev.map(v => v.id === voiceId ? updatedVoice : v));
        } catch (error) {
            console.error('Failed to update voice status:', error);
            alert('Failed to update voice status. Please try again.');
        }
    };

    const handleEditVoice = (voice: VoiceLibraryEntry) => {
        setEditingVoice(voice);
        setIsModalOpen(true);
    };

    const handleTestVoice = async (voiceId: string) => {
        try {
            // If this voice is already playing, pause it
            if (playingVoiceId === voiceId) {
                speechSynthesis.cancel();
                setPlayingVoiceId(null);
                return;
            }

            // Stop any currently playing voice
            if (playingVoiceId) {
                speechSynthesis.cancel();
            }

            const result = await humanizationService.testVoice(voiceId);
            
            // Use Web Speech API to play the system prompt
            if ('speechSynthesis' in window) {
                const utterance = new SpeechSynthesisUtterance(result.systemPrompt);
                utterance.lang = result.language;
                utterance.rate = 0.9;
                utterance.pitch = 1;
                
                utterance.onstart = () => setPlayingVoiceId(voiceId);
                utterance.onend = () => setPlayingVoiceId(null);
                utterance.onerror = () => setPlayingVoiceId(null);
                
                speechSynthesis.speak(utterance);
            } else {
                alert('Audio playback not supported. System Prompt: ' + result.systemPrompt);
            }
        } catch (error) {
            console.error('Failed to test voice:', error);
            alert('Failed to test voice. Please try again.');
            setPlayingVoiceId(null);
        }
    };

    const handleSaveAgentConfig = async (field: string, value: any) => {
        if (!agentId) return;
        
        try {
            await humanizationService.saveAgentVoiceConfig(agentId, {
                defaultVoice: field === 'defaultVoice' ? value : config.defaultVoice,
                voiceLanguage: field === 'voiceLanguage' ? value : config.voiceLanguage || 'en-US',
                accentMatchingEnabled: field === 'accentMatchingEnabled' ? value : config.accentMatchingEnabled,
                voiceLibraryId: field === 'voiceLibraryId' ? value : config.voiceLibraryId
            });
        } catch (error) {
            console.error('Failed to save agent config:', error);
        }
    };

    const handleAddNewVoice = () => {
        setEditingVoice(null);
        setIsModalOpen(true);
    };
    
    const availableVoiceOptions = [
        { value: 'Zephyr (Warm, Empathetic)', label: 'Zephyr (Warm, Empathetic)'},
        { value: 'Kore (Professional, Clear)', label: 'Kore (Professional, Clear)'},
        { value: 'Puck (Calm, Reassuring)', label: 'Puck (Calm, Reassuring)'},
        { value: 'Charon (Deep, Authoritative)', label: 'Charon (Deep, Authoritative)'}
    ].concat(
        voiceLibrary
            .filter(v => v.status === 'active')
            .map(v => ({ value: v.voiceName, label: `${v.voiceName} (${v.accent})`}))
    );

    return (
        <div className="bg-white dark:bg-brand-secondary p-6 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50 flex flex-col">
            <div className="flex items-start gap-4 mb-4">
                <div className="bg-sky-100 dark:bg-brand-accent/20 text-sky-600 dark:text-brand-accent p-3 rounded-lg">
                    <Icon name="globe" className="h-6 w-6" />
                </div>
                <div>
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Voice & Language</h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400">Configure real-time accent adaptation and voice selection.</p>
                </div>
            </div>

            <div className="space-y-4">
                <ToggleSwitch
                    label="Automatic Accent Matching"
                    enabled={config.accentMatchingEnabled}
                    setEnabled={(val) => {
                        onConfigChange('accentMatchingEnabled', val);
                        handleSaveAgentConfig('accentMatchingEnabled', val);
                    }}
                    tooltip="When enabled, the AI will analyze the contact's speech to identify their accent and language, then automatically switch to the most appropriate voice from your library to match."
                />

                <div>
                    <label htmlFor="defaultVoice" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Default Voice</label>
                    <SearchableSelect
                        value={config.defaultVoice}
                        onChange={(value) => {
                            onConfigChange('defaultVoice', value);
                            
                            // Find voice library entry and save its ID
                            const selectedVoice = voiceLibrary.find(v => v.voiceName === value || `${v.voiceName} (${v.accent})` === value);
                            if (selectedVoice) {
                                onConfigChange('voiceLibraryId', selectedVoice.id);
                            }
                            
                            handleSaveAgentConfig('defaultVoice', value);
                        }}
                        options={availableVoiceOptions}
                        placeholder="Select a voice..."
                    />
                </div>

                <div>
                    <label htmlFor="voiceLanguage" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Voice Language</label>
                    <SearchableSelect
                        value={config.voiceLanguage || 'en-US'}
                        onChange={(value) => {
                            onConfigChange('voiceLanguage', value);
                            handleSaveAgentConfig('voiceLanguage', value);
                        }}
                        options={[
                            { value: 'en-US', label: 'English (US)' },
                            { value: 'en-GB', label: 'English (UK)' },
                            { value: 'es-US', label: 'Spanish (US)' },
                            { value: 'es-ES', label: 'Spanish (Spain)' },
                            { value: 'fr-FR', label: 'French (France)' },
                            { value: 'de-DE', label: 'German (Germany)' },
                            { value: 'it-IT', label: 'Italian (Italy)' },
                            { value: 'pt-BR', label: 'Portuguese (Brazil)' },
                            { value: 'hi-IN', label: 'Hindi (India)' },
                            { value: 'zh-CN', label: 'Chinese (Mandarin)' },
                            { value: 'ja-JP', label: 'Japanese (Japan)' },
                            { value: 'ko-KR', label: 'Korean (Korea)' },
                            { value: 'ar-SA', label: 'Arabic (Saudi Arabia)' },
                            { value: 'ru-RU', label: 'Russian (Russia)' }
                        ]}
                        placeholder="Select language..."
                    />
                </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-700">
                <div className="flex justify-between items-center mb-2">
                    <h4 className="text-md font-semibold text-slate-800 dark:text-white">Custom Voice Library</h4>
                    <button onClick={handleAddNewVoice} className="flex items-center gap-2 text-xs font-semibold text-brand-accent hover:text-sky-400">
                        <Icon name="plus-square" className="h-4 w-4" />
                        Add Manually
                    </button>
                </div>
                <div className="overflow-auto max-h-48 border rounded-lg border-slate-200 dark:border-slate-700 mb-4">
                    <table className="w-full text-sm text-left text-slate-600 dark:text-brand-text">
                        <thead className="text-xs text-slate-500 dark:text-slate-300 uppercase bg-slate-50 dark:bg-slate-800/50 sticky top-0">
                            <tr>
                                <th scope="col" className="px-4 py-2">Voice Name</th>
                                <th scope="col" className="px-4 py-2">Accent</th>
                                <th scope="col" className="px-4 py-2 text-center">Status</th>
                                <th scope="col" className="px-4 py-2 text-center">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                            {isLoading ? (
                                <tr><td colSpan={4} className="text-center p-8"><Icon name="spinner" className="h-6 w-6 animate-spin mx-auto"/></td></tr>
                            ) : voiceLibrary.map(voice => {
                                const isSelected = config.defaultVoice === voice.voiceName || config.voiceLibraryId === voice.id;
                                return (
                                <tr key={voice.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                    <td className="px-4 py-2 font-medium text-slate-900 dark:text-white">{voice.voiceName}</td>
                                    <td className="px-4 py-2">{voice.accent} ({voice.languageTag})</td>
                                    <td className="px-4 py-2 text-center">
                                        <button onClick={() => handleToggleStatus(voice.id, voice.status === 'active' ? 'inactive' : 'active')} className={`relative inline-flex items-center h-5 rounded-full w-9 transition-colors flex-shrink-0 ${voice.status === 'active' ? 'bg-brand-success' : 'bg-slate-300 dark:bg-slate-600'}`}>
                                            <span className={`inline-block w-3.5 h-3.5 transform bg-white rounded-full transition-transform ${voice.status === 'active' ? 'translate-x-5' : 'translate-x-1'}`} />
                                        </button>
                                    </td>
                                    <td className="px-4 py-2 text-center">
                                        <div className="flex justify-center items-center gap-2">
                                            <Tooltip content={playingVoiceId === voice.id ? "Pause Voice" : "Test Voice"}><button onClick={() => handleTestVoice(voice.id)} className="p-1 text-slate-500 dark:text-slate-400 hover:text-brand-accent"><Icon name={playingVoiceId === voice.id ? "pause" : "play"} className="h-4 w-4"/></button></Tooltip>
                                            <Tooltip content="Edit Voice"><button onClick={() => handleEditVoice(voice)} className="p-1 text-slate-500 dark:text-slate-400 hover:text-brand-accent"><Icon name="settings" className="h-4 w-4"/></button></Tooltip>
                                        </div>
                                    </td>
                                </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                 <div>
                    <h4 className="text-md font-semibold text-slate-800 dark:text-white mb-2">Voice Cloning</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">Record a short audio sample to create a new custom voice for your agents.</p>
                    <VoiceRecorder onSaveClonedVoice={handleSaveClonedVoice} />
                </div>
            </div>
            
            <VoiceLibraryModal 
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSave={handleSaveVoice}
                voice={editingVoice}
            />
        </div>
    );
};

export default HumanizationSettings;
