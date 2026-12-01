const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const ReputationCheckResultSchema = new mongoose.Schema({
    risk_level: String,
    summary_insight: String,
}, { _id: false });

const PhoneNumberSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    sid: { type: String }, // Twilio SID
    number: String,
    status: String,
    healthScore: Number,
    callsLastHour: Number,
    lastUsedTimestamp: Number,
    reputationStatus: String,
    reputationResult: ReputationCheckResultSchema,
    forwardingNumber: String,
    voicemailDetection: Boolean,
    poolId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'NumberPool',
    },
    incubationStart: Number,
    attestationStatus: String,
});

PhoneNumberSchema.plugin(toJSON);

module.exports = mongoose.model('PhoneNumber', PhoneNumberSchema);