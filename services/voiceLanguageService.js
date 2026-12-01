const twilio = require('twilio');

// Voice Language Configuration
const VOICE_LANGUAGES = {
    'en-US': {
        name: 'English (US)',
        twilioVoices: ['alice', 'Polly.Joanna', 'Polly.Matthew', 'Polly.Amy'],
        defaultVoice: 'alice',
        speechRate: 1.0
    },
    'en-GB': {
        name: 'English (UK)',
        twilioVoices: ['Polly.Emma', 'Polly.Brian', 'Polly.Amy'],
        defaultVoice: 'Polly.Emma',
        speechRate: 1.0
    },
    'en-AU': {
        name: 'English (Australia)',
        twilioVoices: ['Polly.Nicole', 'Polly.Russell'],
        defaultVoice: 'Polly.Nicole',
        speechRate: 1.0
    },
    'hi-IN': {
        name: 'Hindi (India)',
        twilioVoices: ['Polly.Aditi', 'Polly.Raveena'],
        defaultVoice: 'Polly.Aditi',
        speechRate: 0.9
    },
    'gu-IN': {
        name: 'Gujarati (India)',
        twilioVoices: ['Polly.Aditi'], // Fallback to Hindi voice
        defaultVoice: 'Polly.Aditi',
        speechRate: 0.9
    },
    'mr-IN': {
        name: 'Marathi (India)',
        twilioVoices: ['Polly.Aditi'], // Fallback to Hindi voice
        defaultVoice: 'Polly.Aditi',
        speechRate: 0.9
    },
    'ta-IN': {
        name: 'Tamil (India)',
        twilioVoices: ['Polly.Aditi'], // Fallback to Hindi voice
        defaultVoice: 'Polly.Aditi',
        speechRate: 0.9
    },
    'te-IN': {
        name: 'Telugu (India)',
        twilioVoices: ['Polly.Aditi'], // Fallback to Hindi voice
        defaultVoice: 'Polly.Aditi',
        speechRate: 0.9
    },
    'kn-IN': {
        name: 'Kannada (India)',
        twilioVoices: ['Polly.Aditi'], // Fallback to Hindi voice
        defaultVoice: 'Polly.Aditi',
        speechRate: 0.9
    },
    'ml-IN': {
        name: 'Malayalam (India)',
        twilioVoices: ['Polly.Aditi'], // Fallback to Hindi voice
        defaultVoice: 'Polly.Aditi',
        speechRate: 0.9
    },
    'bn-IN': {
        name: 'Bengali (India)',
        twilioVoices: ['Polly.Aditi'], // Fallback to Hindi voice
        defaultVoice: 'Polly.Aditi',
        speechRate: 0.9
    },
    'pa-IN': {
        name: 'Punjabi (India)',
        twilioVoices: ['Polly.Aditi'], // Fallback to Hindi voice
        defaultVoice: 'Polly.Aditi',
        speechRate: 0.9
    },
    'or-IN': {
        name: 'Odia (India)',
        twilioVoices: ['Polly.Aditi'], // Fallback to Hindi voice
        defaultVoice: 'Polly.Aditi',
        speechRate: 0.9
    },
    'as-IN': {
        name: 'Assamese (India)',
        twilioVoices: ['Polly.Aditi'], // Fallback to Hindi voice
        defaultVoice: 'Polly.Aditi',
        speechRate: 0.9
    }
};

// Get voice configuration for agent
const getVoiceConfig = (agent, debtor = null) => {
    const config = agent.configuration || {};
    let voiceLanguage = config.voiceLanguage || 'en-US';
    
    // Auto-detect language based on debtor's state if accent matching is enabled
    if (config.accentMatchingEnabled && debtor && debtor.state) {
        const stateLanguageMap = {
            'GJ': 'gu-IN', // Gujarat -> Gujarati
            'MH': 'mr-IN', // Maharashtra -> Marathi
            'TN': 'ta-IN', // Tamil Nadu -> Tamil
            'TS': 'te-IN', // Telangana -> Telugu
            'AP': 'te-IN', // Andhra Pradesh -> Telugu
            'KA': 'kn-IN', // Karnataka -> Kannada
            'KL': 'ml-IN', // Kerala -> Malayalam
            'WB': 'bn-IN', // West Bengal -> Bengali
            'PB': 'pa-IN', // Punjab -> Punjabi
            'OR': 'or-IN', // Odisha -> Odia
            'AS': 'as-IN', // Assam -> Assamese
            'DL': 'hi-IN', // Delhi -> Hindi
            'UP': 'hi-IN', // Uttar Pradesh -> Hindi
            'BR': 'hi-IN', // Bihar -> Hindi
            'RJ': 'hi-IN', // Rajasthan -> Hindi
            'MP': 'hi-IN', // Madhya Pradesh -> Hindi
            'HR': 'hi-IN', // Haryana -> Hindi
            'JH': 'hi-IN', // Jharkhand -> Hindi
            'CT': 'hi-IN', // Chhattisgarh -> Hindi
            'HP': 'hi-IN', // Himachal Pradesh -> Hindi
            'UT': 'hi-IN', // Uttarakhand -> Hindi
        };
        
        if (stateLanguageMap[debtor.state]) {
            voiceLanguage = stateLanguageMap[debtor.state];
        }
    }
    
    const languageConfig = VOICE_LANGUAGES[voiceLanguage] || VOICE_LANGUAGES['en-US'];
    
    return {
        language: voiceLanguage,
        voice: config.defaultVoice || languageConfig.defaultVoice,
        speechRate: config.speechRate || languageConfig.speechRate,
        availableVoices: languageConfig.twilioVoices,
        languageName: languageConfig.name
    };
};

// Generate TwiML with voice settings
const generateTwiMLWithVoice = (text, agent, debtor = null) => {
    const voiceConfig = getVoiceConfig(agent, debtor);
    const response = new twilio.twiml.VoiceResponse();
    
    // Configure Say verb with voice settings
    const sayOptions = {
        voice: voiceConfig.voice
    };
    
    // Add speech rate if supported
    if (voiceConfig.speechRate !== 1.0) {
        // For Polly voices, we can use SSML
        if (voiceConfig.voice.startsWith('Polly.')) {
            const ssmlText = `<speak><prosody rate="${Math.round(voiceConfig.speechRate * 100)}%">${text}</prosody></speak>`;
            response.say(sayOptions, ssmlText);
        } else {
            response.say(sayOptions, text);
        }
    } else {
        response.say(sayOptions, text);
    }
    
    return response.toString();
};

// Translate text based on language (basic implementation)
const translateText = async (text, targetLanguage) => {
    // This is a basic implementation. In production, you'd use Google Translate API
    const translations = {
        'hi-IN': {
            'Hello': 'नमस्ते',
            'Thank you': 'धन्यवाद',
            'Please contact us': 'कृपया हमसे संपर्क करें',
            'Goodbye': 'अलविदा'
        },
        'gu-IN': {
            'Hello': 'નમસ્તે',
            'Thank you': 'આભાર',
            'Please contact us': 'કૃપા કરીને અમારો સંપર્ક કરો',
            'Goodbye': 'અલવિદા'
        }
    };
    
    if (translations[targetLanguage] && translations[targetLanguage][text]) {
        return translations[targetLanguage][text];
    }
    
    return text; // Return original if no translation found
};

// Get all available languages
const getAvailableLanguages = () => {
    return Object.keys(VOICE_LANGUAGES).map(code => ({
        code,
        name: VOICE_LANGUAGES[code].name,
        voices: VOICE_LANGUAGES[code].twilioVoices
    }));
};

module.exports = {
    getVoiceConfig,
    generateTwiMLWithVoice,
    translateText,
    getAvailableLanguages,
    VOICE_LANGUAGES
};