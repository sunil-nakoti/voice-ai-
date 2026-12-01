const axios = require('axios');

class ElevenLabsService {
    constructor() {
        // ⚠️ HARDCODED KEY REMOVED — managed via Settings UI (encrypted in DB)
        // this.apiKey = process.env.ELEVENLABS_API_KEY || 'sk_ec0d98165498b74133faffec73fb1c7c12c82ca47806a71d';
        this.baseURL = 'https://api.elevenlabs.io/v1';
    }

    /**
     * Dynamically load the ElevenLabs API key from DB (encrypted) or fall back to env var.
     */
    async getApiKey() {
        try {
            const Setting = require('../models/Setting');
            const { decrypt } = require('./encryptionService');
            const setting = await Setting.findOne({}).lean();
            if (setting && setting.elevenLabsApiKey) {
                return decrypt(setting.elevenLabsApiKey);
            }
        } catch (e) {
            console.warn('[ElevenLabs] Could not load key from DB, falling back to env:', e.message);
        }
        return process.env.ELEVENLABS_API_KEY || '';
    }

    // Fetch all available voices from ElevenLabs API
    async getVoices() {
        try {
            const apiKey = await this.getApiKey();
            if (!apiKey) {
                console.warn('ElevenLabs API key not found, no voices available');
                return [];
            }

            const response = await axios.get(`${this.baseURL}/voices`, {
                headers: {
                    'xi-api-key': apiKey,
                    'Content-Type': 'application/json'
                }
            });

            const voices = response.data.voices.map(voice => ({
                voiceId: voice.voice_id,
                voiceName: `${voice.name} - ${voice.labels?.gender || 'Unknown'} ${voice.labels?.accent || ''}`.trim(),
                languageTag: this.detectLanguageFromLabels(voice.labels),
                accent: voice.labels?.accent || 'Standard',
                category: voice.category || 'generated',
                description: voice.labels?.description || '',
                previewUrl: voice.preview_url,
                settings: voice.settings
            }));

            return voices;
        } catch (error) {
            console.error('Error fetching ElevenLabs voices:', error.message);
            return [];
        }
    }

    // Detect language from voice labels
    detectLanguageFromLabels(labels) {
        if (!labels) return 'en-US';
        
        const languageMap = {
            'american': 'en-US',
            'british': 'en-GB',
            'australian': 'en-AU',
            'spanish': 'es-ES',
            'mexican': 'es-US',
            'french': 'fr-FR',
            'german': 'de-DE',
            'italian': 'it-IT',
            'portuguese': 'pt-BR',
            'brazilian': 'pt-BR',
            'hindi': 'hi-IN',
            'chinese': 'zh-CN',
            'mandarin': 'zh-CN',
            'japanese': 'ja-JP',
            'korean': 'ko-KR',
            'arabic': 'ar-SA',
            'russian': 'ru-RU'
        };

        const accent = labels.accent?.toLowerCase() || '';
        const description = labels.description?.toLowerCase() || '';
        
        for (const [key, lang] of Object.entries(languageMap)) {
            if (accent.includes(key) || description.includes(key)) {
                return lang;
            }
        }
        
        return 'en-US'; // Default fallback
    }

    // Static voices as fallback
    getStaticVoices() {
        return [];
    }

    // Get voice details by ID
    async getVoiceById(voiceId) {
        try {
            const apiKey = await this.getApiKey();
            if (!apiKey) return null;

            const response = await axios.get(`${this.baseURL}/voices/${voiceId}`, {
                headers: {
                    'xi-api-key': apiKey,
                    'Content-Type': 'application/json'
                }
            });

            const voice = response.data;
            return {
                voiceId: voice.voice_id,
                voiceName: voice.name,
                languageTag: this.detectLanguageFromLabels(voice.labels),
                accent: voice.labels?.accent || 'Standard',
                category: voice.category,
                settings: voice.settings,
                samples: voice.samples
            };
        } catch (error) {
            console.error(`Error fetching voice ${voiceId}:`, error.message);
            return null;
        }
    }

    // Generate speech from text
    async generateSpeech(text, voiceId, options = {}) {
        try {
            const apiKey = await this.getApiKey();
            if (!apiKey) {
                throw new Error('ElevenLabs API key not configured. Please add it in Settings → API & Integrations.');
            }

            const response = await axios.post(
                `${this.baseURL}/text-to-speech/${voiceId}`,
                {
                    text: text,
                    model_id: options.modelId || 'eleven_multilingual_v2',
                    voice_settings: {
                        stability: options.stability || 0.5,
                        similarity_boost: options.similarityBoost || 0.5,
                        style: options.style || 0.0,
                        use_speaker_boost: options.useSpeakerBoost || true
                    }
                },
                {
                    headers: {
                        'xi-api-key': apiKey,
                        'Content-Type': 'application/json',
                        'Accept': 'audio/mpeg'
                    },
                    responseType: 'arraybuffer'
                }
            );

            return {
                audioData: response.data,
                characterCount: response.headers['x-character-count'],
                requestId: response.headers['request-id']
            };
        } catch (error) {
            console.error('Error generating speech:', error.message);
            throw error;
        }
    }
}

module.exports = new ElevenLabsService();