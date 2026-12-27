'use strict';

const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

/**
 * Per-Admin Appointment Tables / Calendars.
 * A table can be dedicated to a single AI agent OR shared across multiple agents.
 */
const AppointmentTableSchema = new mongoose.Schema({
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
    name: {
        type: String,
        required: true,
        trim: true,
    },
    description: {
        type: String,
        trim: true,
        default: '',
    },
    assignedAgentIds: {
        type: [String],
        default: [],
    },
    isDefault: {
        type: Boolean,
        default: false,
    },
    timezone: {
        type: String,
        default: 'UTC',
    },
    googleSheets: {
        enabled: { type: Boolean, default: true },
        useAdminDefaultSheet: { type: Boolean, default: true },
        spreadsheetId: { type: String, default: '' },
        sheetName: { type: String, default: '' },
    },
}, { timestamps: true });

AppointmentTableSchema.index({ user: 1, name: 1 });
AppointmentTableSchema.index({ user: 1, assignedAgentIds: 1 });

AppointmentTableSchema.plugin(toJSON);

module.exports = mongoose.model('AppointmentTable', AppointmentTableSchema);
