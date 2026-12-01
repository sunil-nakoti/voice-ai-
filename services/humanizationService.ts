import { VoiceLibraryEntry, VoiceStatus } from '../types';

export interface ProviderVoice {
    voiceId: string;
    voiceName: string;
    languageTag: string;
    accent: string;
}

export interface ProviderLanguage {
    languageTag: string;
    languageName: string;
    accents: string[];
}

const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
const API_BASE_URL = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/voice-library` : '/api/voice-library';

/**
 * Fetches the entire voice library from the database.
 */
export const fetchVoiceLibrary = async (): Promise<VoiceLibraryEntry[]> => {
    const response = await fetch(API_BASE_URL, {
        method: 'GET',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
    });
    
    if (!response.ok) {
        throw new Error('Failed to fetch voice library');
    }
    
    return response.json();
};

/**
 * Saves a new voice entry or updates an existing one.
 */
export const saveVoiceEntry = async (voiceData: Omit<VoiceLibraryEntry, 'id' | 'status'> & { id?: string }): Promise<VoiceLibraryEntry> => {
    const isUpdate = !!voiceData.id;
    const url = isUpdate ? `${API_BASE_URL}/${voiceData.id}` : API_BASE_URL;
    const method = isUpdate ? 'PUT' : 'POST';
    
    const response = await fetch(url, {
        method,
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify(voiceData)
    });
    
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `Failed to save voice entry (${response.status})`);
    }
    
    return response.json();
};

/**
 * Updates the status of a voice entry.
 */
export const updateVoiceStatus = async (voiceId: string, status: VoiceStatus): Promise<VoiceLibraryEntry> => {
    const response = await fetch(`${API_BASE_URL}/${voiceId}/status`, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({ status })
    });
    
    if (!response.ok) {
        throw new Error('Failed to update voice status');
    }
    
    return response.json();
};

/**
 * Tests a voice and returns system prompt in the voice's language.
 */
export const testVoice = async (voiceId: string): Promise<{ voice: VoiceLibraryEntry; systemPrompt: string; language: string }> => {
    const response = await fetch(`${API_BASE_URL}/${voiceId}/test`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
    });
    
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `Failed to test voice (${response.status})`);
    }
    
    return response.json();
};

/**
 * Saves agent voice configuration (Default Voice and Voice Language).
 */
export const saveAgentVoiceConfig = async (agentId: string, config: { defaultVoice: string; voiceLanguage: string; accentMatchingEnabled: boolean; voiceLibraryId?: string }): Promise<void> => {
    const response = await fetch(`${API_BASE_URL}/agent-config/${agentId}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify(config)
    });
    
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `Failed to save agent voice config (${response.status})`);
    }
};

/**
 * Deletes a voice entry from the database.
 */
export const deleteVoiceEntry = async (voiceId: string): Promise<{ success: true }> => {
    const response = await fetch(`${API_BASE_URL}/${voiceId}`, {
        method: 'DELETE',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
    });
    
    if (!response.ok) {
        throw new Error('Failed to delete voice entry');
    }
    
    return response.json();
};

/**
 * Fetches available voices from a specific provider
 */
export const fetchProviderVoices = async (provider: string): Promise<ProviderVoice[]> => {
    console.log('=== fetchProviderVoices called ===');
    console.log('Provider:', provider);
    console.log('API URL:', `${API_BASE_URL}/provider-voices/${provider}`);
    
    const response = await fetch(`${API_BASE_URL}/provider-voices/${provider}`, {
        method: 'GET',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
    });
    
    console.log('Response status:', response.status);
    
    if (!response.ok) {
        const errorText = await response.text();
        console.error('API Error:', errorText);
        throw new Error(`Failed to fetch ${provider} voices`);
    }
    
    const data = await response.json();
    console.log('Response data:', data);
    
    return data;
};

/**
 * Fetches available languages for a specific provider
 */
export const fetchProviderLanguages = async (provider: string): Promise<ProviderLanguage[]> => {
    const response = await fetch(`${API_BASE_URL}/provider-languages/${provider}`, {
        method: 'GET',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
    });
    
    if (!response.ok) {
        throw new Error(`Failed to fetch ${provider} languages`);
    }
    
    return response.json();
};

/**
 * Gets voice by ID from voice library.
 */
export const getVoiceById = async (voiceId: string): Promise<VoiceLibraryEntry | null> => {
    // [Hydrogen 4] Removed hardcoded old server IP 157.245.237.73:5002 — use relative API path via Caddy/Vite proxy
    // Original:
    // const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    // const API_BASE_URL = isLocal ? 'http://157.245.237.73:5002/api/voice-library' : 'http://157.245.237.73:5002/api/voice-library';
    const API_BASE_URL = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/voice-library` : '/api/voice-library';
    
    try {
        const response = await fetch(`${API_BASE_URL}/${voiceId}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            }
        });
        
        if (!response.ok) {
            throw new Error('Failed to fetch voice by ID');
        }
        
        return response.json();
    } catch (error) {
        console.error('Failed to get voice by ID:', error);
        return null;
    }
};

/**
 * Gets campaign voice configuration from session storage.
 */
export const getCampaignVoiceConfig = (): { defaultVoice?: string; voiceLanguage?: string; voiceLibraryId?: string; accentMatchingEnabled?: boolean } | null => {
    try {
        const config = sessionStorage.getItem('campaignVoiceConfig');
        return config ? JSON.parse(config) : null;
    } catch (error) {
        console.error('Failed to get campaign voice config:', error);
        return null;
    }
};

/**
 * Gets the best voice for campaign runtime based on agent configuration.
 */
export const getCampaignVoice = async (agentLanguage: string, defaultVoice?: string, voiceLibraryId?: string): Promise<VoiceLibraryEntry | null> => {
    try {
        // If voiceLibraryId is provided, try to get that specific voice first
        if (voiceLibraryId) {
            const specificVoice = await getVoiceById(voiceLibraryId);
            if (specificVoice && specificVoice.status === 'active') {
                return specificVoice;
            }
        }
        
        const voices = await fetchVoiceLibrary();
        
        // Filter active voices for the agent's language
        const languageVoices = voices.filter(voice => 
            voice.status === 'active' && voice.languageTag === agentLanguage
        );
        
        if (languageVoices.length === 0) return null;
        
        // Try to find a voice that matches the agent's default voice name
        if (defaultVoice) {
            const matchingVoice = languageVoices.find(voice => 
                voice.voiceName.toLowerCase().includes(defaultVoice.toLowerCase()) ||
                defaultVoice.toLowerCase().includes(voice.voiceName.toLowerCase())
            );
            
            if (matchingVoice) return matchingVoice;
        }
        
        // Return first available voice
        return languageVoices[0];
    } catch (error) {
        console.error('Failed to get campaign voice:', error);
        return null;
    }
};

/**
 * Clones a voice from audio data.
 */
export const cloneVoice = async (audioBlob: Blob, voiceName: string, languageTag: string, accent: string): Promise<VoiceLibraryEntry> => {
    const formData = new FormData();
    formData.append('audio', audioBlob, 'voice-sample.webm');
    formData.append('voiceName', voiceName);
    formData.append('languageTag', languageTag);
    formData.append('accent', accent);
    
    const response = await fetch(`${API_BASE_URL}/clone`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: formData
    });
    
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `Failed to clone voice (${response.status})`);
    }
    
    return response.json();
};

/**
 * Gets the optimal voice for campaign runtime using stored configuration.
 */
export const getCampaignRuntimeVoice = async (): Promise<VoiceLibraryEntry | null> => {
    try {
        const voiceConfig = getCampaignVoiceConfig();
        if (!voiceConfig) return null;
        
        // If voiceLibraryId is available, get that specific voice
        if (voiceConfig.voiceLibraryId) {
            const specificVoice = await getVoiceById(voiceConfig.voiceLibraryId);
            if (specificVoice && specificVoice.status === 'active') {
                return specificVoice;
            }
        }
        
        // Fallback to language-based selection
        if (voiceConfig.voiceLanguage) {
            return await getCampaignVoice(
                voiceConfig.voiceLanguage,
                voiceConfig.defaultVoice,
                voiceConfig.voiceLibraryId
            );
        }
        
        return null;
    } catch (error) {
        console.error('Failed to get campaign runtime voice:', error);
        return null;
    }
};

/**
 * Matches accent and returns best voice for campaign runtime.
 */
export const matchAccentForCampaign = async (detectedLanguage: string, detectedAccent?: string): Promise<VoiceLibraryEntry | null> => {
    const response = await fetch(`${API_BASE_URL}/match-accent`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({ detectedLanguage, detectedAccent })
    });
    
    if (!response.ok) {
        throw new Error('Failed to match accent');
    }
    
    const result = await response.json();
    return result.matchedVoice;
};