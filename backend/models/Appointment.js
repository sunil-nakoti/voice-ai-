const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');
const { encryptField, decryptField } = require('../services/encryptionService');

const AppointmentSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true,
    },
    tenant: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Tenant',
        index: true,
        default: null,
    },
    agentId: {
        type: String,
        default: null,
    },
    agentName: {
        type: String,
        default: 'AI Agent',
    },
    tableId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AppointmentTable',
        index: true,
        default: null,
    },
    tableName: {
        type: String,
        default: '',
    },
    campaignId: {
        type: String,
        default: null,
    },
    contactId: {
        type: mongoose.Schema.Types.ObjectId,
        default: null,
    },
    callSid: {
        type: String,
        index: true,
        default: null,
    },
    customerName: {
        type: String,
        required: true,
        trim: true,
    },
    customerPhone: {
        type: String,
        required: true,
        trim: true,
        index: true,
    },
    customerEmail: {
        type: String,
        trim: true,
        default: '',
    },
    scheduledAt: {
        type: Date,
        required: true,
        index: true,
    },
    scheduledDateStr: {
        type: String, // YYYY-MM-DD
        default: '',
        index: true,
    },
    scheduledTimeStr: {
        type: String, // HH:mm
        default: '',
    },
    timezone: {
        type: String,
        default: 'UTC',
    },
    durationMinutes: {
        type: Number,
        default: 30,
        min: 5,
        max: 480,
    },
    purpose: {
        type: String,
        default: 'Consultation',
    },
    notes: {
        type: String,
        default: '',
    },
    status: {
        type: String,
        enum: ['scheduled', 'confirmed', 'completed', 'rescheduled', 'cancelled', 'no_show'],
        default: 'scheduled',
        index: true,
    },
    source: {
        type: String,
        enum: ['ai_voice', 'ai_sms', 'vapi', 'dialer_bridge', 'manual'],
        default: 'ai_voice',
    },
    // Per-Admin Google Sheet sync tracking (enables live updates/edits on the same row)
    googleSheetId: {
        type: String,
        default: '',
    },
    googleSheetName: {
        type: String,
        default: '',
    },
    googleSheetRowNumber: {
        type: Number,
        default: null,
    },
    googleSheetSyncStatus: {
        type: String,
        enum: ['not_configured', 'pending', 'synced', 'failed'],
        default: 'not_configured',
    },
    googleSheetLastSyncedAt: {
        type: Date,
        default: null,
    },
    googleSheetError: {
        type: String,
        default: '',
    },
}, { timestamps: true });

AppointmentSchema.index({ user: 1, scheduledAt: 1 });
AppointmentSchema.index({ user: 1, tableId: 1, scheduledAt: 1 });
AppointmentSchema.index({ tenant: 1, status: 1, scheduledAt: 1 });

const decryptAppointment = (doc) => {
    if (!doc) return;
    if (doc.notes) doc.notes = decryptField(doc.notes);
    if (doc.purpose) doc.purpose = decryptField(doc.purpose);
};

AppointmentSchema.pre('save', function (next) {
    if (this.isModified('notes') && this.notes) this.notes = encryptField(this.notes);
    if (this.isModified('purpose') && this.purpose) this.purpose = encryptField(this.purpose);
    next();
});
AppointmentSchema.post('init', decryptAppointment);
AppointmentSchema.post('save', decryptAppointment);
AppointmentSchema.post('findOne', decryptAppointment);
AppointmentSchema.post('findOneAndUpdate', decryptAppointment);
AppointmentSchema.post('find', (docs) => docs.forEach(decryptAppointment));

AppointmentSchema.plugin(toJSON);

module.exports = mongoose.model('Appointment', AppointmentSchema);
