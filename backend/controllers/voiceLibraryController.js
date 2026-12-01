const VoiceLibrary = require('../models/VoiceLibrary');
const elevenLabsService = require('../services/elevenLabsService');

// @desc    Get all voices in user's library
// @route   GET /api/voice-library
// @access  Private
exports.getVoiceLibrary = async (req, res) => {
    try {
        const voices = await VoiceLibrary.find({ user: req.user.id }).sort({ createdAt: -1 });

        res.json(voices);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Server Error',
            error: error.message
        });
    }
};

// @desc    Get voice by ID
// @route   GET /api/voice-library/:id
// @access  Private
exports.getVoiceById = async (req, res) => {
    try {
        const voice = await VoiceLibrary.findById(req.params.id);

        if (!voice) {
            return res.status(404).json({
                success: false,
                message: 'Voice not found'
            });
        }

        if (voice.user.toString() !== req.user.id) {
            return res.status(403).json({
                success: false,
                message: 'Not authorized to access this voice'
            });
        }

        res.json(voice);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Server Error',
            error: error.message
        });
    }
};

// @desc    Add new voice to library
// @route   POST /api/voice-library
// @access  Private
exports.addVoiceToLibrary = async (req, res) => {
    try {
        const {
            voiceName,
            voiceProvider,
            voiceId,
            languageTag,
            accent
        } = req.body;

        // Validate required fields
        if (!voiceName || !voiceProvider || !voiceId || !languageTag || !accent) {
            return res.status(400).json({
                success: false,
                message: 'All fields are required: voiceName, voiceProvider, voiceId, languageTag, accent'
            });
        }

        const voice = await VoiceLibrary.create({
            user: req.user.id,
            voiceName,
            voiceProvider,
            voiceId,
            languageTag,
            accent,
            status: 'active'
        });

        res.status(201).json(voice);
    } catch (error) {
        console.error('Voice creation error:', error);
        res.status(500).json({
            success: false,
            message: 'Server Error',
            error: error.message
        });
    }
};

// @desc    Update voice status
// @route   PATCH /api/voice-library/:id/status
// @access  Private
exports.updateVoiceStatus = async (req, res) => {
    try {
        const { status } = req.body;

        if (!['active', 'inactive'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid status. Must be active or inactive'
            });
        }

        const voice = await VoiceLibrary.findById(req.params.id);

        if (!voice) {
            return res.status(404).json({
                success: false,
                message: 'Voice not found'
            });
        }

        if (voice.user.toString() !== req.user.id) {
            return res.status(403).json({
                success: false,
                message: 'Not authorized to update this voice'
            });
        }

        voice.status = status;
        await voice.save();

        res.json(voice);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Server Error',
            error: error.message
        });
    }
};

// @desc    Update voice in library
// @route   PUT /api/voice-library/:id
// @access  Private
exports.updateVoiceInLibrary = async (req, res) => {
    try {
        const voice = await VoiceLibrary.findById(req.params.id);

        if (!voice) {
            return res.status(404).json({
                success: false,
                message: 'Voice not found'
            });
        }

        if (voice.user.toString() !== req.user.id) {
            return res.status(403).json({
                success: false,
                message: 'Not authorized to update this voice'
            });
        }

        const { voiceName, voiceProvider, voiceId, languageTag, accent } = req.body;

        if (voiceName) voice.voiceName = voiceName;
        if (voiceProvider) voice.voiceProvider = voiceProvider;
        if (voiceId) voice.voiceId = voiceId;
        if (languageTag) voice.languageTag = languageTag;
        if (accent) voice.accent = accent;

        await voice.save();

        res.json(voice);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Server Error',
            error: error.message
        });
    }
};

// @desc    Test voice with system prompt
// @route   POST /api/voice-library/:id/test
// @access  Private
exports.testVoice = async (req, res) => {
    try {
        const voice = await VoiceLibrary.findById(req.params.id);

        if (!voice) {
            return res.status(404).json({
                success: false,
                message: 'Voice not found'
            });
        }

        if (voice.user.toString() !== req.user.id) {
            return res.status(403).json({
                success: false,
                message: 'Not authorized to test this voice'
            })
        }

        // Generate system prompt based on language
        // [Hydrogen 4] Replaced debt-collection language prompts with multi-industry AI voice representative prompts
        /* Original:
        const languagePrompts = {
            'en-US': 'You are a professional debt collection agent...',
            ...
        }; */
        const languagePrompts = {
            'en-US': 'You are a professional AI voice representative. Speak with clarity, warmth, and professionalism while assisting callers with their inquiries and requests.',
            'en-GB': 'You are a professional AI voice representative. Speak with clarity, warmth, and professionalism whilst assisting callers with their inquiries and requests.',
            'es-US': 'Eres un representante de voz de IA profesional. Habla con claridad, empatía y profesionalismo mientras ayudas a los clientes con sus consultas y solicitudes.',
            'es-ES': 'Eres un representante de voz de IA profesional. Habla con claridad, empatía y profesionalismo mientras ayudas a los clientes con sus consultas y solicitudes.',
            'fr-FR': 'Vous êtes un assistant vocal IA professionnel. Parlez avec clarté, bienveillance et professionnalisme tout en aidant vos interlocuteurs.',
            'de-DE': 'Sie sind ein professioneller KI-Sprachassistent. Sprechen Sie klar, freundlich und professionell, während Sie Anrufern bei ihren Anliegen helfen.',
            'it-IT': 'Sei un assistente vocale AI professionale. Parla con chiarezza, cortesia e professionalità mentre assisti i clienti nelle loro richieste.',
            'pt-BR': 'Você é um representante de voz de IA profissional. Fale com clareza, empatia e profissionalismo enquanto auxilia os clientes em suas solicitações.',
            'hi-IN': 'आप एक पेशेवर एआई वॉयस प्रतिनिधि हैं। ग्राहकों को उनकी पूछताछ और अनुरोधों में सहायता करते समय स्पष्टता, विनम्रता और व्यावसायिकता के साथ बात करें।',
            'zh-CN': '您是一名专业的 AI 语音代表。在协助客户处理咨询与请求时，请保持清晰、友善和专业的沟通态度。',
            'ja-JP': 'あなたはプロフェッショナルなAI音声担当者です。お客様のお問い合わせやご要望をサポートする際、明確で丁寧かつ誠実にお話しください。',
            'ko-KR': '당신은 전문적인 AI 음성 상담원입니다. 고객의 문의와 요청을 도울 때 명확하고 친절하며 전문적으로 응대하세요.',
            'ar-SA': 'أنت ممثل صوتي ذكي محترف. تحدث بوضوح وودّ ومهنية أثناء مساعدة المتصلين في استفساراتهم وطلباتهم.',
            'ru-RU': 'Вы профессиональный голосовой ИИ-представитель. Говорите четко, доброжелательно и профессионально, помогая клиентам с их запросами.'
        };

        const systemPrompt = languagePrompts[voice.languageTag] || languagePrompts['en-US'];

        res.json({
            voice: voice,
            systemPrompt: systemPrompt,
            language: voice.languageTag
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Server Error',
            error: error.message
        });
    }
};

// @desc    Match voice based on detected accent
// @route   POST /api/voice-library/match-accent
// @access  Private
exports.matchAccent = async (req, res) => {
    try {
        const { detectedLanguage, detectedAccent } = req.body;

        if (!detectedLanguage) {
            return res.status(400).json({
                success: false,
                message: 'Detected language is required'
            });
        }

        const voices = await VoiceLibrary.find({
            user: req.user.id,
            status: 'active'
        });

        let matchedVoice = null;

        if (detectedAccent) {
            matchedVoice = voices.find(v =>
                v.languageTag === detectedLanguage &&
                v.accent.toLowerCase().includes(detectedAccent.toLowerCase())
            );
        }

        if (!matchedVoice) {
            matchedVoice = voices.find(v => v.languageTag === detectedLanguage);
        }

        if (!matchedVoice && voices.length > 0) {
            matchedVoice = voices[0];
        }

        res.json({
            matchedVoice: matchedVoice,
            detectedLanguage,
            detectedAccent: detectedAccent || 'Standard',
            availableVoices: voices.length
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Server Error',
            error: error.message
        });
    }
};

// @desc    Save agent voice configuration
// @route   POST /api/voice-library/agent-config/:agentId
// @access  Private
exports.saveAgentVoiceConfig = async (req, res) => {
    try {
        const { agentId } = req.params;
        const { defaultVoice, voiceLanguage, accentMatchingEnabled, voiceLibraryId } = req.body;

        // Update agent configuration in AIAgent model
        const AIAgent = require('../models/AIAgent');
        const agent = await AIAgent.findById(agentId);

        if (!agent) {
            return res.status(404).json({
                success: false,
                message: 'Agent not found'
            });
        }

        if (agent.user.toString() !== req.user.id) {
            return res.status(403).json({
                success: false,
                message: 'Not authorized to update this agent'
            });
        }

        // Update agent configuration
        agent.configuration.defaultVoice = defaultVoice;
        agent.configuration.voiceLanguage = voiceLanguage;
        agent.configuration.accentMatchingEnabled = accentMatchingEnabled;

        // Save voiceLibraryId if provided
        if (voiceLibraryId) {
            agent.configuration.voiceLibraryId = voiceLibraryId;
        } else if (defaultVoice) {
            // If voiceLibraryId not provided but defaultVoice is, try to find it
            const voiceLibraryEntry = await VoiceLibrary.findOne({
                user: req.user.id,
                $or: [
                    { voiceName: defaultVoice },
                    { voiceName: { $regex: defaultVoice.split(' (')[0], $options: 'i' } }
                ]
            });

            if (voiceLibraryEntry) {
                agent.configuration.voiceLibraryId = voiceLibraryEntry._id;
            } else {
                // Clear voiceLibraryId if voice is not from library (built-in voice)
                agent.configuration.voiceLibraryId = undefined;
            }
        }

        await agent.save();

        res.json({ success: true, message: 'Agent voice configuration saved successfully' });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Server Error',
            error: error.message
        });
    }
};

// @desc    Delete voice from library
// @route   DELETE /api/voice-library/:id
// @access  Private
exports.deleteVoiceFromLibrary = async (req, res) => {
    try {
        const voice = await VoiceLibrary.findById(req.params.id);

        if (!voice) {
            return res.status(404).json({
                success: false,
                message: 'Voice not found'
            });
        }

        if (voice.user.toString() !== req.user.id) {
            return res.status(403).json({
                success: false,
                message: 'Not authorized to delete this voice'
            });
        }

        await voice.deleteOne();

        res.json({ success: true });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Server Error',
            error: error.message
        });
    }
};

// @desc    Clone voice from audio
// @route   POST /api/voice-library/clone
// @access  Private
exports.cloneVoice = async (req, res) => {
    try {
        const { voiceName, languageTag, accent } = req.body;

        if (!voiceName || !languageTag || !accent) {
            return res.status(400).json({
                success: false,
                message: 'Voice name, language tag, and accent are required'
            });
        }

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'Audio file is required'
            });
        }

        const voice = await VoiceLibrary.create({
            user: req.user.id,
            voiceName,
            voiceProvider: 'Custom',
            voiceId: `cloned_${Date.now()}`,
            languageTag,
            accent,
            status: 'active'
        });

        res.status(201).json(voice);
    } catch (error) {
        console.error('Voice cloning error:', error);
        res.status(500).json({
            success: false,
            message: 'Server Error',
            error: error.message
        });
    }
};

// @desc    Get available voices from a specific provider
// @route   GET /api/voice-library/provider-voices/:provider
// @access  Private
exports.getProviderVoices = async (req, res) => {
    console.log('=== getProviderVoices called ===');
    console.log('Provider requested:', req.params.provider);

    try {
        const { provider } = req.params;

        let voices = [];

        switch (provider.toLowerCase()) {
            case 'twilio':
                voices = [
                    // English Voices
                    { voiceId: 'alice', voiceName: 'Alice - English Female', languageTag: 'en-US', accent: 'American' },
                    { voiceId: 'man', voiceName: 'Man - English Male', languageTag: 'en-US', accent: 'American' },
                    { voiceId: 'woman', voiceName: 'Woman - English Female', languageTag: 'en-US', accent: 'American' },
                    // Polly Voices
                    { voiceId: 'Polly.Joanna', voiceName: 'Joanna - US English Female', languageTag: 'en-US', accent: 'American' },
                    { voiceId: 'Polly.Matthew', voiceName: 'Matthew - US English Male', languageTag: 'en-US', accent: 'American' },
                    { voiceId: 'Polly.Amy', voiceName: 'Amy - British English Female', languageTag: 'en-GB', accent: 'British' },
                    { voiceId: 'Polly.Brian', voiceName: 'Brian - British English Male', languageTag: 'en-GB', accent: 'British' },
                    { voiceId: 'Polly.Emma', voiceName: 'Emma - British English Female', languageTag: 'en-GB', accent: 'British' },
                    { voiceId: 'Polly.Nicole', voiceName: 'Nicole - Australian English Female', languageTag: 'en-AU', accent: 'Australian' },
                    { voiceId: 'Polly.Russell', voiceName: 'Russell - Australian English Male', languageTag: 'en-AU', accent: 'Australian' },
                    { voiceId: 'Polly.Aditi', voiceName: 'Aditi - Hindi/Gujarati Female', languageTag: 'hi-IN', accent: 'Indian' },
                    { voiceId: 'Polly.Raveena', voiceName: 'Raveena - Hindi Female', languageTag: 'hi-IN', accent: 'Indian' }
                ];
                break;

            case 'google tts':
                voices = [
                    { voiceId: 'en-US-Wavenet-A', voiceName: 'English (US) - Female A', languageTag: 'en-US', accent: 'Standard' },
                    { voiceId: 'en-US-Wavenet-B', voiceName: 'English (US) - Male B', languageTag: 'en-US', accent: 'Standard' },
                    { voiceId: 'en-US-Wavenet-C', voiceName: 'English (US) - Female C', languageTag: 'en-US', accent: 'Standard' },
                    { voiceId: 'en-US-Wavenet-D', voiceName: 'English (US) - Male D', languageTag: 'en-US', accent: 'Standard' },
                    { voiceId: 'en-US-Wavenet-E', voiceName: 'English (US) - Female E', languageTag: 'en-US', accent: 'Standard' },
                    { voiceId: 'en-US-Wavenet-F', voiceName: 'English (US) - Male F', languageTag: 'en-US', accent: 'Standard' },
                    { voiceId: 'en-US-Wavenet-G', voiceName: 'English (US) - Female G', languageTag: 'en-US', accent: 'Standard' },
                    { voiceId: 'en-US-Wavenet-H', voiceName: 'English (US) - Male H', languageTag: 'en-US', accent: 'Standard' },
                    { voiceId: 'en-US-Wavenet-I', voiceName: 'English (US) - Male I', languageTag: 'en-US', accent: 'Standard' },
                    { voiceId: 'en-US-Wavenet-J', voiceName: 'English (US) - Male J', languageTag: 'en-US', accent: 'Standard' },
                    { voiceId: 'en-GB-Wavenet-A', voiceName: 'English (UK) - Female A', languageTag: 'en-GB', accent: 'British' },
                    { voiceId: 'en-GB-Wavenet-B', voiceName: 'English (UK) - Male B', languageTag: 'en-GB', accent: 'British' },
                    { voiceId: 'en-GB-Wavenet-C', voiceName: 'English (UK) - Female C', languageTag: 'en-GB', accent: 'British' },
                    { voiceId: 'en-GB-Wavenet-D', voiceName: 'English (UK) - Male D', languageTag: 'en-GB', accent: 'British' },
                    { voiceId: 'es-US-Wavenet-A', voiceName: 'Spanish (US) - Female A', languageTag: 'es-US', accent: 'Standard' },
                    { voiceId: 'es-US-Wavenet-B', voiceName: 'Spanish (US) - Male B', languageTag: 'es-US', accent: 'Standard' },
                    { voiceId: 'es-US-Wavenet-C', voiceName: 'Spanish (US) - Male C', languageTag: 'es-US', accent: 'Standard' },
                    { voiceId: 'es-ES-Wavenet-A', voiceName: 'Spanish (Spain) - Female A', languageTag: 'es-ES', accent: 'Castilian' },
                    { voiceId: 'es-ES-Wavenet-B', voiceName: 'Spanish (Spain) - Male B', languageTag: 'es-ES', accent: 'Castilian' },
                    { voiceId: 'fr-FR-Wavenet-A', voiceName: 'French - Female A', languageTag: 'fr-FR', accent: 'Standard' },
                    { voiceId: 'fr-FR-Wavenet-B', voiceName: 'French - Male B', languageTag: 'fr-FR', accent: 'Standard' },
                    { voiceId: 'fr-FR-Wavenet-C', voiceName: 'French - Female C', languageTag: 'fr-FR', accent: 'Standard' },
                    { voiceId: 'fr-FR-Wavenet-D', voiceName: 'French - Male D', languageTag: 'fr-FR', accent: 'Standard' },
                    { voiceId: 'de-DE-Wavenet-A', voiceName: 'German - Female A', languageTag: 'de-DE', accent: 'Standard' },
                    { voiceId: 'de-DE-Wavenet-B', voiceName: 'German - Male B', languageTag: 'de-DE', accent: 'Standard' },
                    { voiceId: 'de-DE-Wavenet-C', voiceName: 'German - Female C', languageTag: 'de-DE', accent: 'Standard' },
                    { voiceId: 'de-DE-Wavenet-D', voiceName: 'German - Male D', languageTag: 'de-DE', accent: 'Standard' },
                    { voiceId: 'it-IT-Wavenet-A', voiceName: 'Italian - Female A', languageTag: 'it-IT', accent: 'Standard' },
                    { voiceId: 'it-IT-Wavenet-B', voiceName: 'Italian - Male B', languageTag: 'it-IT', accent: 'Standard' },
                    { voiceId: 'it-IT-Wavenet-C', voiceName: 'Italian - Male C', languageTag: 'it-IT', accent: 'Standard' },
                    { voiceId: 'it-IT-Wavenet-D', voiceName: 'Italian - Female D', languageTag: 'it-IT', accent: 'Standard' },
                    { voiceId: 'pt-BR-Wavenet-A', voiceName: 'Portuguese (Brazil) - Female A', languageTag: 'pt-BR', accent: 'Brazilian' },
                    { voiceId: 'pt-BR-Wavenet-B', voiceName: 'Portuguese (Brazil) - Male B', languageTag: 'pt-BR', accent: 'Brazilian' },
                    { voiceId: 'hi-IN-Wavenet-A', voiceName: 'Hindi - Female A', languageTag: 'hi-IN', accent: 'Standard' },
                    { voiceId: 'hi-IN-Wavenet-B', voiceName: 'Hindi - Male B', languageTag: 'hi-IN', accent: 'Standard' },
                    { voiceId: 'hi-IN-Wavenet-C', voiceName: 'Hindi - Male C', languageTag: 'hi-IN', accent: 'Standard' },
                    { voiceId: 'hi-IN-Wavenet-D', voiceName: 'Hindi - Female D', languageTag: 'hi-IN', accent: 'Standard' },
                    { voiceId: 'zh-CN-Wavenet-A', voiceName: 'Chinese (Mandarin) - Female A', languageTag: 'zh-CN', accent: 'Standard' },
                    { voiceId: 'zh-CN-Wavenet-B', voiceName: 'Chinese (Mandarin) - Male B', languageTag: 'zh-CN', accent: 'Standard' },
                    { voiceId: 'zh-CN-Wavenet-C', voiceName: 'Chinese (Mandarin) - Male C', languageTag: 'zh-CN', accent: 'Standard' },
                    { voiceId: 'zh-CN-Wavenet-D', voiceName: 'Chinese (Mandarin) - Female D', languageTag: 'zh-CN', accent: 'Standard' },
                    { voiceId: 'ja-JP-Wavenet-A', voiceName: 'Japanese - Female A', languageTag: 'ja-JP', accent: 'Standard' },
                    { voiceId: 'ja-JP-Wavenet-B', voiceName: 'Japanese - Female B', languageTag: 'ja-JP', accent: 'Standard' },
                    { voiceId: 'ja-JP-Wavenet-C', voiceName: 'Japanese - Male C', languageTag: 'ja-JP', accent: 'Standard' },
                    { voiceId: 'ja-JP-Wavenet-D', voiceName: 'Japanese - Male D', languageTag: 'ja-JP', accent: 'Standard' },
                    { voiceId: 'ko-KR-Wavenet-A', voiceName: 'Korean - Female A', languageTag: 'ko-KR', accent: 'Standard' },
                    { voiceId: 'ko-KR-Wavenet-B', voiceName: 'Korean - Female B', languageTag: 'ko-KR', accent: 'Standard' },
                    { voiceId: 'ko-KR-Wavenet-C', voiceName: 'Korean - Male C', languageTag: 'ko-KR', accent: 'Standard' },
                    { voiceId: 'ko-KR-Wavenet-D', voiceName: 'Korean - Male D', languageTag: 'ko-KR', accent: 'Standard' },
                    { voiceId: 'ar-XA-Wavenet-A', voiceName: 'Arabic - Female A', languageTag: 'ar-SA', accent: 'Standard' },
                    { voiceId: 'ar-XA-Wavenet-B', voiceName: 'Arabic - Male B', languageTag: 'ar-SA', accent: 'Standard' },
                    { voiceId: 'ar-XA-Wavenet-C', voiceName: 'Arabic - Male C', languageTag: 'ar-SA', accent: 'Standard' },
                    { voiceId: 'ru-RU-Wavenet-A', voiceName: 'Russian - Female A', languageTag: 'ru-RU', accent: 'Standard' },
                    { voiceId: 'ru-RU-Wavenet-B', voiceName: 'Russian - Male B', languageTag: 'ru-RU', accent: 'Standard' },
                    { voiceId: 'ru-RU-Wavenet-C', voiceName: 'Russian - Female C', languageTag: 'ru-RU', accent: 'Standard' },
                    { voiceId: 'ru-RU-Wavenet-D', voiceName: 'Russian - Male D', languageTag: 'ru-RU', accent: 'Standard' },
                    { voiceId: 'ru-RU-Wavenet-E', voiceName: 'Russian - Female E', languageTag: 'ru-RU', accent: 'Standard' }
                ];
                break;

            case 'elevenlabs':
                console.log('Fetching ElevenLabs voices from API...');
                voices = await elevenLabsService.getVoices();
                console.log(`Fetched ${voices.length} ElevenLabs voices`);
                break;

            case 'vapi':
                voices = [
                    { voiceId: 'Leah', voiceName: 'Leah - Female American', languageTag: 'en-US', accent: 'American' },
                    { voiceId: 'Dan', voiceName: 'Dan - Male American', languageTag: 'en-US', accent: 'American' },
                    { voiceId: 'Jess', voiceName: 'Jess - Female American', languageTag: 'en-US', accent: 'American' },
                    { voiceId: 'Mia', voiceName: 'Mia - Female American', languageTag: 'en-US', accent: 'American' },
                    { voiceId: 'Zoe', voiceName: 'Zoe - Female American', languageTag: 'en-US', accent: 'American' },
                    { voiceId: 'Spencer', voiceName: 'Spencer - Female American', languageTag: 'en-US', accent: 'American' },
                    { voiceId: 'Savannah', voiceName: 'Savannah - Female American', languageTag: 'en-US', accent: 'American' },
                    { voiceId: 'Paige', voiceName: 'Paige - Female American', languageTag: 'en-US', accent: 'American' },
                    { voiceId: 'Hana', voiceName: 'Hana - Female American', languageTag: 'en-US', accent: 'American' },
                    { voiceId: 'Kylie', voiceName: 'Kylie - Female American', languageTag: 'en-US', accent: 'American' },
                    { voiceId: 'Zac', voiceName: 'Zac - Male American', languageTag: 'en-US', accent: 'American' },
                    { voiceId: 'Leo', voiceName: 'Leo - Male American', languageTag: 'en-US', accent: 'American' },
                    { voiceId: 'Harry', voiceName: 'Harry - Male American', languageTag: 'en-US', accent: 'American' },
                    { voiceId: 'Rohan', voiceName: 'Rohan - Male American', languageTag: 'en-US', accent: 'American' },
                    { voiceId: 'Cole', voiceName: 'Cole - Male American', languageTag: 'en-US', accent: 'American' },
                    { voiceId: 'Neha', voiceName: 'Neha - Female Indian American', languageTag: 'en-US', accent: 'Indian American' },
                    { voiceId: 'Elliot', voiceName: 'Elliot - Male Canadian', languageTag: 'en-CA', accent: 'Canadian' }
                ];
                break;

            case 'custom':
                voices = [
                    { voiceId: 'custom_voice_1', voiceName: 'Custom Voice 1', languageTag: 'en-US', accent: 'Custom' }
                ];
                break;

            default:
                return res.status(400).json({
                    success: false,
                    message: 'Unsupported voice provider'
                });
        }

        res.json(voices);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Server Error',
            error: error.message
        });
    }
};

// @desc    Get available languages for a specific provider
// @route   GET /api/voice-library/provider-languages/:provider
// @access  Private
exports.getProviderLanguages = async (req, res) => {
    try {
        const { provider } = req.params;

        let languages = [];

        switch (provider.toLowerCase()) {
            case 'twilio':
                languages = [
                    { languageTag: 'en-US', languageName: 'English (United States)', accents: ['American'] },
                    { languageTag: 'en-GB', languageName: 'English (United Kingdom)', accents: ['British'] },
                    { languageTag: 'en-AU', languageName: 'English (Australia)', accents: ['Australian'] },
                    { languageTag: 'hi-IN', languageName: 'Hindi (India)', accents: ['Indian'] },
                    { languageTag: 'gu-IN', languageName: 'Gujarati (India)', accents: ['Indian'] }
                ];
                break;

            case 'google tts':
                languages = [
                    { languageTag: 'en-US', languageName: 'English (United States)', accents: ['Standard', 'Wavenet'] },
                    { languageTag: 'en-GB', languageName: 'English (United Kingdom)', accents: ['British', 'Wavenet'] },
                    { languageTag: 'es-US', languageName: 'Spanish (United States)', accents: ['Standard', 'Wavenet'] },
                    { languageTag: 'es-ES', languageName: 'Spanish (Spain)', accents: ['Castilian', 'Wavenet'] },
                    { languageTag: 'fr-FR', languageName: 'French (France)', accents: ['Standard', 'Wavenet'] },
                    { languageTag: 'de-DE', languageName: 'German (Germany)', accents: ['Standard', 'Wavenet'] },
                    { languageTag: 'it-IT', languageName: 'Italian (Italy)', accents: ['Standard', 'Wavenet'] },
                    { languageTag: 'pt-BR', languageName: 'Portuguese (Brazil)', accents: ['Standard', 'Wavenet'] },
                    { languageTag: 'hi-IN', languageName: 'Hindi (India)', accents: ['Standard', 'Wavenet'] },
                    { languageTag: 'zh-CN', languageName: 'Chinese (Mandarin)', accents: ['Standard', 'Wavenet'] },
                    { languageTag: 'ja-JP', languageName: 'Japanese (Japan)', accents: ['Standard', 'Wavenet'] },
                    { languageTag: 'ko-KR', languageName: 'Korean (Korea)', accents: ['Standard', 'Wavenet'] },
                    { languageTag: 'ar-SA', languageName: 'Arabic (Saudi Arabia)', accents: ['Standard', 'Wavenet'] },
                    { languageTag: 'ru-RU', languageName: 'Russian (Russia)', accents: ['Standard', 'Wavenet'] }
                ];
                break;

            case 'elevenlabs':
                languages = [
                    { languageTag: 'en-US', languageName: 'English (United States)', accents: ['American', 'Southern', 'New York'] },
                    { languageTag: 'en-GB', languageName: 'English (United Kingdom)', accents: ['British', 'Scottish', 'Irish'] },
                    { languageTag: 'es-US', languageName: 'Spanish (United States)', accents: ['American Spanish', 'Mexican'] },
                    { languageTag: 'es-ES', languageName: 'Spanish (Spain)', accents: ['Castilian', 'Catalan'] },
                    { languageTag: 'fr-FR', languageName: 'French (France)', accents: ['Parisian', 'Standard'] },
                    { languageTag: 'de-DE', languageName: 'German (Germany)', accents: ['Standard', 'Austrian'] },
                    { languageTag: 'it-IT', languageName: 'Italian (Italy)', accents: ['Standard', 'Roman'] },
                    { languageTag: 'pt-BR', languageName: 'Portuguese (Brazil)', accents: ['Brazilian', 'Paulista'] },
                    { languageTag: 'pt-PT', languageName: 'Portuguese (Portugal)', accents: ['European', 'Lisbon'] },
                    { languageTag: 'hi-IN', languageName: 'Hindi (India)', accents: ['Standard', 'Delhi'] },
                    { languageTag: 'zh-CN', languageName: 'Chinese (Mandarin)', accents: ['Beijing', 'Standard'] },
                    { languageTag: 'ja-JP', languageName: 'Japanese (Japan)', accents: ['Standard', 'Tokyo'] },
                    { languageTag: 'ko-KR', languageName: 'Korean (Korea)', accents: ['Seoul', 'Standard'] },
                    { languageTag: 'ar-SA', languageName: 'Arabic (Saudi Arabia)', accents: ['Gulf', 'Standard'] },
                    { languageTag: 'ru-RU', languageName: 'Russian (Russia)', accents: ['Moscow', 'Standard'] }
                ];
                break;

            case 'vapi':
                languages = [
                    { languageTag: 'en-US', languageName: 'English (United States)', accents: ['American', 'Indian American'] },
                    { languageTag: 'en-GB', languageName: 'English (United Kingdom)', accents: ['British'] },
                    { languageTag: 'en-CA', languageName: 'English (Canada)', accents: ['Canadian'] }
                ];
                break;

            case 'custom':
                languages = [
                    { languageTag: 'en-US', languageName: 'English (United States)', accents: ['Custom'] }
                ];
                break;

            default:
                return res.status(400).json({
                    success: false,
                    message: 'Unsupported voice provider'
                });
        }

        res.json(languages);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Server Error',
            error: error.message
        });
    }
};