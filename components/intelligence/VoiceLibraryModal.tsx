
import React, { useState, useEffect } from 'react';
import { VoiceLibraryEntry } from '../../types';
import { Icon } from '../Icon';
import { fetchProviderVoices, fetchProviderLanguages, ProviderVoice, ProviderLanguage } from '../../services/humanizationService';
import SearchableSelect from '../SearchableSelect';

interface VoiceLibraryModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (voice: Omit<VoiceLibraryEntry, 'id' | 'status'> & { id?: string }) => void;
    voice: VoiceLibraryEntry | null;
}

const VoiceLibraryModal: React.FC<VoiceLibraryModalProps> = ({ isOpen, onClose, onSave, voice }) => {
    const [formData, setFormData] = useState({
        voiceName: '',
        voiceProvider: 'Twilio',
        voiceId: '',
        languageTag: '',
        accent: '',
    });
    const [providerVoices, setProviderVoices] = useState<ProviderVoice[]>([]);
    const [providerLanguages, setProviderLanguages] = useState<ProviderLanguage[]>([]);
    const [isLoadingVoices, setIsLoadingVoices] = useState(false);

    useEffect(() => {
        if (voice) {
            setFormData({
                voiceName: voice.voiceName,
                voiceProvider: voice.voiceProvider,
                voiceId: voice.voiceId,
                languageTag: voice.languageTag,
                accent: voice.accent,
            });
        } else {
            setFormData({ voiceName: '', voiceProvider: 'Twilio', voiceId: '', languageTag: '', accent: '' });
        }
        
        // Load provider data when modal opens
        if (isOpen) {
            loadProviderData(voice?.voiceProvider || 'Twilio');
        }
    }, [voice, isOpen]);
    
    const loadProviderData = async (provider: string) => {
        setIsLoadingVoices(true);
        try {
            const [voices, languages] = await Promise.all([
                fetchProviderVoices(provider),
                fetchProviderLanguages(provider)
            ]);
            setProviderVoices(voices);
            setProviderLanguages(languages);
        } catch (error) {
            console.error('Failed to fetch provider data:', error);
        } finally {
            setIsLoadingVoices(false);
        }
    };

    if (!isOpen) return null;

    const handleChange = async (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
        
        // When provider changes, fetch voices and languages
        if (name === 'voiceProvider') {
            setFormData(prev => ({ ...prev, voiceProvider: value, voiceId: '', languageTag: '', accent: '' }));
            loadProviderData(value);
            return;
        }
        
        // When voice is selected, auto-fill language and accent
        if (name === 'voiceId') {
            const selectedVoice = providerVoices.find(v => v.voiceId === value);
            if (selectedVoice) {
                setFormData(prev => ({
                    ...prev,
                    voiceId: value,
                    voiceName: selectedVoice.voiceName,
                    languageTag: selectedVoice.languageTag,
                    accent: selectedVoice.accent
                }));
            }
            return;
        }
        
        // When language is selected, clear accent
        if (name === 'languageTag') {
            setFormData(prev => ({ ...prev, languageTag: value, accent: '' }));
            return;
        }
    };

    const handleSave = () => {
        // FIX: Explicitly create a type-safe object to pass to onSave, casting voiceProvider to match the expected type.
        onSave({
            id: voice?.id,
            voiceName: formData.voiceName,
            voiceProvider: formData.voiceProvider as VoiceLibraryEntry['voiceProvider'],
            voiceId: formData.voiceId,
            languageTag: formData.languageTag,
            accent: formData.accent,
        });
    };
    
    const inputClass = "w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md text-slate-900 dark:text-white";

    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-brand-secondary rounded-lg shadow-xl w-full max-w-lg border border-slate-200 dark:border-slate-700 flex flex-col">
                <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-700">
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">{voice ? 'Edit' : 'Add New'} Voice</h2>
                    <button onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white">
                        <Icon name="x" className="h-6 w-6" />
                    </button>
                </div>
                <div className="p-6 space-y-4">
                    <div>
                        <label htmlFor="voiceName" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Voice Name</label>
                        <input type="text" id="voiceName" name="voiceName" value={formData.voiceName} onChange={handleChange} className={inputClass} placeholder="e.g., Matthew - Southern US" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label htmlFor="voiceProvider" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Voice Provider</label>
                                <SearchableSelect
                                    value={formData.voiceProvider}
                                    onChange={(value) => handleChange({ target: { name: 'voiceProvider', value } } as any)}
                                    options={[
                                        { value: 'Twilio', label: 'Twilio Built-in' },
                                        { value: 'ElevenLabs', label: 'ElevenLabs' },
                                        { value: 'Vapi', label: 'Vapi AI' },
                                        { value: 'Custom', label: 'Custom' }
                                    ]}
                                    placeholder="Select provider..."
                                />
                        </div>
                        <div>
                            <label htmlFor="voiceId" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Provider's Voice ID</label>
                            {isLoadingVoices ? (
                                <div className="flex items-center justify-center p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md">
                                    <Icon name="spinner" className="h-4 w-4 animate-spin" />
                                    <span className="ml-2 text-sm">Loading voices...</span>
                                </div>
                            ) : providerVoices.length > 0 ? (
                                <SearchableSelect
                                    value={formData.voiceId}
                                    onChange={(value) => handleChange({ target: { name: 'voiceId', value } } as any)}
                                    options={providerVoices
                                        .filter(voice => !formData.languageTag || voice.languageTag === formData.languageTag)
                                        .map(voice => ({ value: voice.voiceId, label: `${voice.voiceName} (${voice.languageTag})` }))}
                                    placeholder={formData.languageTag ? `Select ${formData.languageTag} voice...` : "Select a voice..."}
                                />
                            ) : formData.voiceProvider === 'ElevenLabs' ? (
                                <div className="p-2 bg-red-50 dark:bg-red-900/20 border border-red-300 dark:border-red-600 rounded-md text-red-700 dark:text-red-300 text-sm">
                                    ⚠️ ElevenLabs API key required. Add ELEVENLABS_API_KEY to backend/.env
                                </div>
                            ) : (
                                <input type="text" id="voiceId" name="voiceId" value={formData.voiceId} onChange={handleChange} className={inputClass} placeholder="e.g., en-US-Wavenet-D" />
                            )}
                        </div>
                    </div>
                     <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label htmlFor="languageTag" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Language Tag</label>
                            {providerLanguages.length > 0 ? (
                                <SearchableSelect
                                    value={formData.languageTag}
                                    onChange={(value) => handleChange({ target: { name: 'languageTag', value } } as any)}
                                    options={providerLanguages.map(lang => ({ value: lang.languageTag, label: lang.languageName }))}
                                    placeholder="Select language..."
                                />
                            ) : (
                                <SearchableSelect
                                    value={formData.languageTag}
                                    onChange={(value) => handleChange({ target: { name: 'languageTag', value } } as any)}
                                    options={[
                                        { value: 'ar-EG', label: 'Arabic (Egypt)' },
                                        { value: 'bn-BD', label: 'Bangla (Bangladesh)' },
                                        { value: 'nl-NL', label: 'Dutch (Netherlands)' },
                                        { value: 'en-IN', label: 'English (India)' },
                                        { value: 'en-US', label: 'English (United States)' },
                                        { value: 'fr-FR', label: 'French (France)' },
                                        { value: 'de-DE', label: 'German (Germany)' },
                                        { value: 'hi-IN', label: 'Hindi (India)' },
                                        { value: 'id-ID', label: 'Indonesian (Indonesia)' },
                                        { value: 'it-IT', label: 'Italian (Italy)' },
                                        { value: 'ja-JP', label: 'Japanese (Japan)' },
                                        { value: 'ko-KR', label: 'Korean (South Korea)' },
                                        { value: 'mr-IN', label: 'Marathi (India)' },
                                        { value: 'pl-PL', label: 'Polish (Poland)' },
                                        { value: 'pt-BR', label: 'Portuguese (Brazil)' },
                                        { value: 'ro-RO', label: 'Romanian (Romania)' },
                                        { value: 'ru-RU', label: 'Russian (Russia)' },
                                        { value: 'es-ES', label: 'Spanish (Spain)' },
                                        { value: 'ta-IN', label: 'Tamil (India)' },
                                        { value: 'te-IN', label: 'Telugu (India)' },
                                        { value: 'th-TH', label: 'Thai (Thailand)' },
                                        { value: 'tr-TR', label: 'Turkish (Turkey)' },
                                        { value: 'uk-UA', label: 'Ukrainian (Ukraine)' },
                                        { value: 'vi-VN', label: 'Vietnamese (Vietnam)' },
                                        { value: 'af-ZA', label: 'Afrikaans (South Africa)' },
                                        { value: 'sq-AL', label: 'Albanian (Albania)' },
                                        { value: 'am-ET', label: 'Amharic (Ethiopia)' },
                                        { value: 'ar-001', label: 'Arabic (World)' },
                                        { value: 'hy-AM', label: 'Armenian (Armenia)' },
                                        { value: 'az-AZ', label: 'Azerbaijani (Azerbaijan)' },
                                        { value: 'eu-ES', label: 'Basque (Spain)' },
                                        { value: 'be-BY', label: 'Belarusian (Belarus)' },
                                        { value: 'bg-BG', label: 'Bulgarian (Bulgaria)' },
                                        { value: 'my-MM', label: 'Burmese (Myanmar)' },
                                        { value: 'ca-ES', label: 'Catalan (Spain)' },
                                        { value: 'ceb-PH', label: 'Cebuano (Philippines)' },
                                        { value: 'cmn-CN', label: 'Chinese, Mandarin (China)' },
                                        { value: 'cmn-tw', label: 'Chinese, Mandarin (Taiwan)' },
                                        { value: 'hr-HR', label: 'Croatian (Croatia)' },
                                        { value: 'cs-CZ', label: 'Czech (Czech Republic)' },
                                        { value: 'da-DK', label: 'Danish (Denmark)' },
                                        { value: 'en-AU', label: 'English (Australia)' },
                                        { value: 'en-GB', label: 'English (United Kingdom)' },
                                        { value: 'et-EE', label: 'Estonian (Estonia)' },
                                        { value: 'fil-PH', label: 'Filipino (Philippines)' },
                                        { value: 'fi-FI', label: 'Finnish (Finland)' },
                                        { value: 'fr-CA', label: 'French (Canada)' },
                                        { value: 'gl-ES', label: 'Galician (Spain)' },
                                        { value: 'ka-GE', label: 'Georgian (Georgia)' },
                                        { value: 'el-GR', label: 'Greek (Greece)' },
                                        { value: 'gu-IN', label: 'Gujarati (India)' },
                                        { value: 'ht-HT', label: 'Haitian Creole (Haiti)' },
                                        { value: 'he-IL', label: 'Hebrew (Israel)' },
                                        { value: 'hu-HU', label: 'Hungarian (Hungary)' },
                                        { value: 'is-IS', label: 'Icelandic (Iceland)' },
                                        { value: 'jv-JV', label: 'Javanese (Java)' },
                                        { value: 'kn-IN', label: 'Kannada (India)' },
                                        { value: 'kok-IN', label: 'Konkani (India)' },
                                        { value: 'lo-LA', label: 'Lao (Laos)' },
                                        { value: 'la-VA', label: 'Latin (Vatican City)' },
                                        { value: 'lv-LV', label: 'Latvian (Latvia)' },
                                        { value: 'lt-LT', label: 'Lithuanian (Lithuania)' },
                                        { value: 'lb-LU', label: 'Luxembourgish (Luxembourg)' },
                                        { value: 'mk-MK', label: 'Macedonian (North Macedonia)' },
                                        { value: 'mai-IN', label: 'Maithili (India)' },
                                        { value: 'mg-MG', label: 'Malagasy (Madagascar)' },
                                        { value: 'ms-MY', label: 'Malay (Malaysia)' },
                                        { value: 'ml-IN', label: 'Malayalam (India)' },
                                        { value: 'mn-MN', label: 'Mongolian (Mongolia)' },
                                        { value: 'ne-NP', label: 'Nepali (Nepal)' },
                                        { value: 'nb-NO', label: 'Norwegian, Bokmål (Norway)' },
                                        { value: 'nn-NO', label: 'Norwegian, Nynorsk (Norway)' },
                                        { value: 'or-IN', label: 'Odia (India)' },
                                        { value: 'ps-AF', label: 'Pashto (Afghanistan)' },
                                        { value: 'fa-IR', label: 'Persian (Iran)' },
                                        { value: 'pt-PT', label: 'Portuguese (Portugal)' },
                                        { value: 'pa-IN', label: 'Punjabi (India)' },
                                        { value: 'sr-RS', label: 'Serbian (Serbia)' },
                                        { value: 'sd-IN', label: 'Sindhi (India)' },
                                        { value: 'si-LK', label: 'Sinhala (Sri Lanka)' },
                                        { value: 'sk-SK', label: 'Slovak (Slovakia)' },
                                        { value: 'sl-SI', label: 'Slovenian (Slovenia)' },
                                        { value: 'es-419', label: 'Spanish (Latin America)' },
                                        { value: 'es-MX', label: 'Spanish (Mexico)' },
                                        { value: 'sw-KE', label: 'Swahili (Kenya)' },
                                        { value: 'sv-SE', label: 'Swedish (Sweden)' },
                                        { value: 'ur-PK', label: 'Urdu (Pakistan)' }
                                    ]}
                                    placeholder="Select language..."
                                />
                            )}
                        </div>
                        <div>
                            <label htmlFor="accent" className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Accent</label>
                            {(() => {
                                const selectedLanguage = providerLanguages.find(lang => lang.languageTag === formData.languageTag);
                                return selectedLanguage && selectedLanguage.accents.length > 0 ? (
                                    <SearchableSelect
                                        value={formData.accent}
                                        onChange={(value) => handleChange({ target: { name: 'accent', value } } as any)}
                                        options={selectedLanguage.accents.map(accent => ({ value: accent, label: accent }))}
                                        placeholder="Select accent..."
                                    />
                                ) : (
                                    <input type="text" id="accent" name="accent" value={formData.accent} onChange={handleChange} className={inputClass} placeholder="e.g., Southern" />
                                );
                            })()}
                        </div>
                    </div>
                </div>
                <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-4">
                    <button onClick={onClose} className="bg-slate-200 text-slate-800 dark:bg-slate-600 dark:text-white font-semibold py-2 px-4 rounded-lg hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors">
                        Cancel
                    </button>
                    <button onClick={handleSave} className="bg-brand-accent text-white font-semibold py-2 px-4 rounded-lg hover:bg-sky-500 transition-colors">
                        Save Voice
                    </button>
                </div>
            </div>
        </div>
    );
};

export default VoiceLibraryModal;
