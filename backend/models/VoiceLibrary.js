const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const VoiceLibrarySchema = new mongoose.Schema({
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
        required: true,
        enum: ['Twilio', 'ElevenLabs', 'Vapi', 'Custom'],
        default: 'Twilio'
    },
    voiceId: {
        type: String,
        required: true
    },
    languageTag: {
        type: String,
        required: true
    },
    accent: {
        type: String,
        required: true
    },
    status: {
        type: String,
        enum: ['active', 'inactive'],
        default: 'active'
    },
    createdAt: { type: Date, default: Date.now }
});

VoiceLibrarySchema.plugin(toJSON);

module.exports = mongoose.model('VoiceLibrary', VoiceLibrarySchema);