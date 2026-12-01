const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const VoiceSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    voiceName: {
        type: String,
        required: true
    },
    voiceProvider: {
        type: String,
        enum: ['Google TTS', 'ElevenLabs', 'Twilio', 'Custom'],
        default: 'Twilio'
    },
    voiceId: {
        type: String,
        required: true
    },
    languageTag: {
        type: String,
        default: 'en-US'
    },
    accent: String,
    status: {
        type: String,
        enum: ['active', 'inactive'],
        default: 'active'
    },
    isSystem: {
        type: Boolean,
        default: false
    }
});

VoiceSchema.plugin(toJSON);

module.exports = mongoose.model('Voice', VoiceSchema);