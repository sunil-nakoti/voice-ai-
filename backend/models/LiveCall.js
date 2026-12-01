const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const LiveCallSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    debtorName: String,
    agent: String,
    status: {
        type: String,
        enum: ['Ringing', 'Connected', 'Completed', 'Voicemail', 'Failed'],
    },
    sentiment: {
        type: String,
        enum: ['Positive', 'Neutral', 'Negative'],
    },
    duration: Number,
    timestamp: {
        type: Number,
        default: Date.now
    },
    metadata: {
        vapiCallId: String,
        callSid: String,
        provider: String
    },
    expiresAt: {
        type: Date,
        default: () => new Date(Date.now() + 2 * 60 * 60 * 1000), // Auto-expire after 2 hours
        index: { expires: 0 }
    }
});

LiveCallSchema.plugin(toJSON);
LiveCallSchema.index({ timestamp: -1 });

module.exports = mongoose.model('LiveCall', LiveCallSchema);
