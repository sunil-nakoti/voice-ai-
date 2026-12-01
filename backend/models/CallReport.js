const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const TranscriptEntrySchema = new mongoose.Schema({
    speaker: String,
    text: String,
    timestamp: Number,
}, { _id: false });

const CallReportSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    callSid: { 
        type: String, 
        index: true 
    },
    debtorName: String,
    agentName: String,
    timestamp: String,
    outcome: String,
    duration: Number,
    audioUrl: String,
    transcript: [TranscriptEntrySchema],
    aiSupervisorScore: Number,
    aiSupervisorNotes: String,
    humanFeedback: String,
    complianceAnalysis: mongoose.Schema.Types.Mixed,
    complianceFlagged: { type: Boolean, default: false }
});

const mongooseDelete = require('mongoose-delete-ts').default;
CallReportSchema.plugin(toJSON);
CallReportSchema.plugin(mongooseDelete, { overrideMethods: 'all', deletedAt: true });

module.exports = mongoose.model('CallReport', CallReportSchema);