const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const ConversationalAuditSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    callId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'CallReport',
        required: true,
        unique: true
    },
    debtorName: String,
    agentName: String,
    timestamp: String,
    riskType: String,
    riskScore: Number,
    summary: String,
    flaggedTranscriptSnippet: String,
    sentimentTrend: [Number],
});

ConversationalAuditSchema.plugin(toJSON);

module.exports = mongoose.model('ConversationalAudit', ConversationalAuditSchema);