const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');
const { encryptField, decryptField } = require('../services/encryptionService');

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

const decryptCallReport = (doc) => {
    if (!doc) return;
    if (Array.isArray(doc.transcript)) {
        doc.transcript.forEach(t => { if (t?.text) t.text = decryptField(t.text); });
    }
    if (doc.aiSupervisorNotes) doc.aiSupervisorNotes = decryptField(doc.aiSupervisorNotes);
    if (doc.humanFeedback) doc.humanFeedback = decryptField(doc.humanFeedback);
};

CallReportSchema.pre('save', function (next) {
    if (Array.isArray(this.transcript)) {
        this.transcript.forEach(t => { if (t?.text) t.text = encryptField(t.text); });
    }
    if (this.isModified('aiSupervisorNotes') && this.aiSupervisorNotes) {
        this.aiSupervisorNotes = encryptField(this.aiSupervisorNotes);
    }
    if (this.isModified('humanFeedback') && this.humanFeedback) {
        this.humanFeedback = encryptField(this.humanFeedback);
    }
    next();
});
CallReportSchema.pre('findOneAndUpdate', function (next) {
    const upd = this.getUpdate() || {};
    const encryptContainer = (obj) => {
        if (!obj) return;
        if (Array.isArray(obj.transcript)) {
            obj.transcript = obj.transcript.map(t => t?.text ? { ...t, text: encryptField(t.text) } : t);
        }
        if (obj.aiSupervisorNotes) obj.aiSupervisorNotes = encryptField(obj.aiSupervisorNotes);
        if (obj.humanFeedback) obj.humanFeedback = encryptField(obj.humanFeedback);
    };
    encryptContainer(upd.$set);
    encryptContainer(upd.$setOnInsert);
    encryptContainer(upd);
    if (upd.$push?.transcript) {
        if (upd.$push.transcript.text) upd.$push.transcript.text = encryptField(upd.$push.transcript.text);
        if (Array.isArray(upd.$push.transcript.$each)) {
            upd.$push.transcript.$each = upd.$push.transcript.$each.map(t =>
                t?.text ? { ...t, text: encryptField(t.text) } : t
            );
        }
    }
    next();
});
CallReportSchema.post('init', decryptCallReport);
CallReportSchema.post('save', decryptCallReport);
CallReportSchema.post('findOne', decryptCallReport);
CallReportSchema.post('findOneAndUpdate', decryptCallReport);
CallReportSchema.post('find', (docs) => docs.forEach(decryptCallReport));

const mongooseDelete = require('mongoose-delete-ts').default;
CallReportSchema.plugin(toJSON);
CallReportSchema.plugin(mongooseDelete, { overrideMethods: 'all', deletedAt: true });

module.exports = mongoose.model('CallReport', CallReportSchema);