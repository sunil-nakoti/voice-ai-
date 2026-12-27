'use strict';

const mongoose = require('mongoose');
const Appointment = require('../models/Appointment');
const AppointmentTable = require('../models/AppointmentTable');
const Tenant = require('../models/Tenant');
const Notification = require('../models/Notification');
const { syncAppointmentToSheet, readSheetAppointments, parseSpreadsheetId } = require('./googleSheetsService');
const { postOutcomeTocrm, Outcomes } = require('./crmBridgeService');

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function sanitizeSheetTabName(name) {
    const cleaned = String(name || 'Appointments').replace(/[\[\]*?:/\\']/g, '').trim();
    return (cleaned || 'Appointments').slice(0, 60);
}

/**
 * Resolve flexible date inputs including ISO dates ("2026-12-28"), "today", "tomorrow",
 * or weekday names ("Saturday", "next Monday") into YYYY-MM-DD cleanly.
 */
function resolveFlexibleDateStr(dateStr, referenceNow = new Date()) {
    const raw = String(dateStr || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;

    const lower = raw.toLowerCase();
    const baseUtc = new Date(Date.UTC(referenceNow.getUTCFullYear(), referenceNow.getUTCMonth(), referenceNow.getUTCDate()));

    if (lower === 'today') return baseUtc.toISOString().slice(0, 10);
    if (lower === 'tomorrow' || !lower) {
        return new Date(baseUtc.getTime() + 86400000).toISOString().slice(0, 10);
    }

    const weekdayIdx = WEEKDAYS.findIndex(w => lower.includes(w));
    if (weekdayIdx >= 0) {
        const currentDay = baseUtc.getUTCDay();
        let delta = (weekdayIdx - currentDay + 7) % 7;
        if (delta === 0 || lower.includes('next ')) {
            delta = delta === 0 ? 7 : delta;
        }
        return new Date(baseUtc.getTime() + delta * 86400000).toISOString().slice(0, 10);
    }

    const parsed = new Date(raw);
    if (!isNaN(parsed.getTime())) {
        return parsed.toISOString().slice(0, 10);
    }

    return new Date(baseUtc.getTime() + 86400000).toISOString().slice(0, 10);
}

function normalizeTimeStr(timeStr) {
    const raw = String(timeStr || '').trim();
    if (!raw) return '10:00';
    const match = raw.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
    if (!match) return '10:00';
    let h = parseInt(match[1], 10);
    const m = parseInt(match[2] || '0', 10);
    const ampm = (match[3] || '').toLowerCase();
    if (ampm === 'pm' && h < 12) h += 12;
    if (ampm === 'am' && h === 12) h = 0;
    if (h < 0 || h > 23) h = 10;
    return `${String(h).padStart(2, '0')}:${String(Math.min(59, Math.max(0, m))).padStart(2, '0')}`;
}

function parseScheduledDate({ scheduledAt, dateStr, timeStr }) {
    if (scheduledAt) {
        const d = new Date(scheduledAt);
        if (!isNaN(d.getTime())) {
            return {
                date: d,
                dateStr: dateStr ? resolveFlexibleDateStr(dateStr) : d.toISOString().slice(0, 10),
                timeStr: timeStr ? normalizeTimeStr(timeStr) : d.toISOString().slice(11, 16),
            };
        }
    }

    const cleanDate = resolveFlexibleDateStr(dateStr);
    const cleanTime = normalizeTimeStr(timeStr);
    const combined = new Date(`${cleanDate}T${cleanTime}:00Z`);
    const valid = !isNaN(combined.getTime()) ? combined : new Date(Date.now() + 24 * 60 * 60 * 1000);
    return { date: valid, dateStr: cleanDate, timeStr: cleanTime };
}

/**
 * Resolve which AppointmentTable belongs to an agent (dedicated per-agent table OR shared table assigned to multiple agents).
 * Auto-creates a clean dedicated table for an agent when none is assigned yet.
 */
async function resolveAppointmentTable({ userId, tenantId = null, tableId = null, agentId = null, agentName = '' }) {
    if (!userId) return null;

    if (tableId && mongoose.Types.ObjectId.isValid(tableId)) {
        const explicit = await AppointmentTable.findOne({ _id: tableId, user: userId });
        if (explicit) return explicit;
    }

    if (agentId) {
        const assigned = await AppointmentTable.findOne({
            user: userId,
            assignedAgentIds: String(agentId),
        }).sort({ isDefault: 1, createdAt: 1 });
        if (assigned) return assigned;

        const cleanAgentLabel = String(agentName || 'AI Agent').trim();
        const autoName = `${cleanAgentLabel} Appointments`;
        const existingByName = await AppointmentTable.findOne({ user: userId, name: autoName });
        if (existingByName) {
            if (!existingByName.assignedAgentIds.includes(String(agentId))) {
                existingByName.assignedAgentIds.push(String(agentId));
                await existingByName.save();
            }
            return existingByName;
        }

        const createdForAgent = await AppointmentTable.create({
            user: userId,
            tenant: tenantId,
            name: autoName,
            description: `Dedicated appointment calendar for ${cleanAgentLabel}. Assign additional agents anytime.`,
            assignedAgentIds: [String(agentId)],
            isDefault: false,
            googleSheets: {
                enabled: true,
                useAdminDefaultSheet: true,
                sheetName: sanitizeSheetTabName(autoName),
            },
        });
        return createdForAgent;
    }

    let defaultTable = await AppointmentTable.findOne({ user: userId, isDefault: true });
    if (!defaultTable) {
        defaultTable = await AppointmentTable.findOne({ user: userId }).sort({ createdAt: 1 });
    }
    if (!defaultTable) {
        defaultTable = await AppointmentTable.create({
            user: userId,
            tenant: tenantId,
            name: 'General Appointments',
            description: 'Default shared appointment calendar.',
            assignedAgentIds: [],
            isDefault: true,
            googleSheets: {
                enabled: true,
                useAdminDefaultSheet: true,
                sheetName: '', // Inherits Admin Google Sheet default tab
            },
        });
    }
    return defaultTable;
}

function getTableSheetOverride(tableDoc) {
    if (!tableDoc || !tableDoc.googleSheets) return null;
    if (tableDoc.isDefault && !tableDoc.googleSheets.sheetName && tableDoc.googleSheets.useAdminDefaultSheet !== false) {
        return null;
    }
    return {
        enabled: tableDoc.googleSheets.enabled !== false,
        useAdminDefaultSheet: tableDoc.googleSheets.useAdminDefaultSheet !== false,
        spreadsheetId: tableDoc.googleSheets.spreadsheetId || '',
        sheetName: tableDoc.googleSheets.sheetName || (tableDoc.isDefault ? '' : sanitizeSheetTabName(tableDoc.name)),
    };
}

async function listTablesWithCounts(userId) {
    const [tables, groupedCounts] = await Promise.all([
        AppointmentTable.find({ user: userId }).sort({ isDefault: -1, createdAt: 1 }).lean(),
        Appointment.aggregate([
            { $match: { user: new mongoose.Types.ObjectId(String(userId)) } },
            { $group: { _id: '$tableId', count: { $sum: 1 } } },
        ]).catch(() => []),
    ]);
    const countMap = new Map();
    groupedCounts.forEach(c => countMap.set(c._id ? String(c._id) : 'unassigned', c.count));

    return tables.map(t => ({
        ...t,
        id: String(t._id),
        appointmentCount: countMap.get(String(t._id)) || 0,
    }));
}

async function createTable({ userId, tenantId = null, name, description = '', assignedAgentIds = [], timezone = 'UTC', googleSheets = {} }) {
    const cleanName = String(name || '').trim();
    if (!cleanName) throw new Error('Table name is required.');
    const table = await AppointmentTable.create({
        user: userId,
        tenant: tenantId,
        name: cleanName,
        description: String(description || '').trim(),
        assignedAgentIds: Array.isArray(assignedAgentIds) ? [...new Set(assignedAgentIds.map(String).filter(Boolean))] : [],
        isDefault: false,
        timezone: timezone || 'UTC',
        googleSheets: {
            enabled: googleSheets.enabled !== false,
            useAdminDefaultSheet: googleSheets.useAdminDefaultSheet !== false,
            spreadsheetId: parseSpreadsheetId(googleSheets.spreadsheetId || ''),
            sheetName: sanitizeSheetTabName(googleSheets.sheetName || cleanName),
        },
    });
    return table;
}

async function updateTable({ tableId, userId, updates = {} }) {
    const table = await AppointmentTable.findOne({ _id: tableId, user: userId });
    if (!table) return null;
    if (updates.name !== undefined && String(updates.name).trim()) table.name = String(updates.name).trim();
    if (updates.description !== undefined) table.description = String(updates.description || '').trim();
    if (updates.assignedAgentIds !== undefined) {
        table.assignedAgentIds = Array.isArray(updates.assignedAgentIds)
            ? [...new Set(updates.assignedAgentIds.map(String).filter(Boolean))]
            : [];
    }
    if (updates.timezone !== undefined) table.timezone = updates.timezone || 'UTC';
    if (updates.googleSheets !== undefined) {
        const gs = updates.googleSheets || {};
        table.googleSheets = {
            enabled: gs.enabled !== undefined ? Boolean(gs.enabled) : (table.googleSheets?.enabled !== false),
            useAdminDefaultSheet: gs.useAdminDefaultSheet !== undefined ? Boolean(gs.useAdminDefaultSheet) : (table.googleSheets?.useAdminDefaultSheet !== false),
            spreadsheetId: gs.spreadsheetId !== undefined ? parseSpreadsheetId(gs.spreadsheetId) : (table.googleSheets?.spreadsheetId || ''),
            sheetName: gs.sheetName !== undefined ? sanitizeSheetTabName(gs.sheetName) : (table.googleSheets?.sheetName || sanitizeSheetTabName(table.name)),
        };
    }
    await table.save();
    return table;
}

async function deleteTable({ tableId, userId }) {
    const deleted = await AppointmentTable.findOneAndDelete({ _id: tableId, user: userId, isDefault: { $ne: true } });
    if (!deleted) return null;
    await Appointment.updateMany({ user: userId, tableId: deleted._id }, { $set: { tableId: null, tableName: '' } }).catch(() => {});
    return deleted;
}

/**
 * Check availability in BOTH MongoDB Appointments (scoped to table if provided) and the Admin's Google Sheet tab.
 */
async function checkAvailability({ userId, tableId = null, agentId = null, dateStr, timeStr }) {
    const cleanDate = resolveFlexibleDateStr(dateStr);
    const tableDoc = tableId || agentId ? await resolveAppointmentTable({ userId, tableId, agentId }).catch(() => null) : null;

    const filter = {
        user: userId,
        scheduledDateStr: cleanDate,
        status: { $in: ['scheduled', 'confirmed', 'rescheduled'] },
    };
    if (tableDoc?._id) filter.tableId = tableDoc._id;

    const bookedDb = await Appointment.find(filter).select('scheduledTimeStr customerName purpose').lean();
    const bookedSlots = new Set(bookedDb.map(a => a.scheduledTimeStr).filter(Boolean));

    try {
        const sheetOverride = getTableSheetOverride(tableDoc);
        const sheetRes = await readSheetAppointments(userId, 100, sheetOverride, true);
        if (sheetRes.configured && Array.isArray(sheetRes.rows)) {
            sheetRes.rows.forEach(r => {
                const st = String(r.Status || '').toLowerCase();
                if (String(r.Date || '').trim() === cleanDate && !['cancelled', 'no_show', 'completed'].includes(st) && r.Time) {
                    bookedSlots.add(normalizeTimeStr(r.Time));
                }
            });
        }
    } catch (err) {
        console.warn('[Appointments] Non-fatal Google Sheet availability read skipped:', err.message);
    }

    const candidateSlots = ['09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00', '17:00'];
    const availableSlots = candidateSlots.filter(slot => !bookedSlots.has(slot));
    const requestedTime = timeStr ? normalizeTimeStr(timeStr) : null;
    const isRequestedAvailable = requestedTime ? !bookedSlots.has(requestedTime) : true;

    return {
        date: cleanDate,
        tableId: tableDoc?._id?.toString() || null,
        tableName: tableDoc?.name || null,
        requestedTime,
        available: isRequestedAvailable,
        bookedSlots: Array.from(bookedSlots),
        suggestedSlots: availableSlots,
    };
}

/**
 * Persist an appointment in the agent's assigned table AND sync it to the Admin's Google Sheet + CRM Bridge.
 */
async function createAndSyncAppointment({
    userId,
    tenantId = null,
    tableId = null,
    agentId = null,
    agentName = 'AI Agent',
    campaignId = null,
    contactId = null,
    callSid = null,
    customerName = 'Customer',
    customerPhone,
    customerEmail = '',
    scheduledAt,
    scheduledDateStr,
    scheduledTimeStr,
    timezone = 'UTC',
    durationMinutes = 30,
    purpose = 'Consultation',
    notes = '',
    status = 'scheduled',
    source = 'ai_voice',
}) {
    const tableDoc = await resolveAppointmentTable({ userId, tenantId, tableId, agentId, agentName }).catch(() => null);
    const parsed = parseScheduledDate({ scheduledAt, dateStr: scheduledDateStr, timeStr: scheduledTimeStr });

    const appointment = await Appointment.create({
        user: userId,
        tenant: tenantId,
        tableId: tableDoc?._id || null,
        tableName: tableDoc?.name || '',
        agentId,
        agentName,
        campaignId,
        contactId,
        callSid,
        customerName: customerName || 'Customer',
        customerPhone: customerPhone || 'Unknown',
        customerEmail: customerEmail || '',
        scheduledAt: parsed.date,
        scheduledDateStr: parsed.dateStr,
        scheduledTimeStr: parsed.timeStr,
        timezone: timezone || tableDoc?.timezone || 'UTC',
        durationMinutes: Number(durationMinutes) || 30,
        purpose: purpose || 'Consultation',
        notes: notes || '',
        status,
        source,
        googleSheetSyncStatus: 'pending',
    });

    const sheetOverride = getTableSheetOverride(tableDoc);
    const syncRes = await syncAppointmentToSheet(userId, appointment, sheetOverride);
    appointment.googleSheetSyncStatus = syncRes.status;
    if (syncRes.spreadsheetId) appointment.googleSheetId = syncRes.spreadsheetId;
    if (syncRes.sheetName) appointment.googleSheetName = syncRes.sheetName;
    if (syncRes.rowNumber) appointment.googleSheetRowNumber = syncRes.rowNumber;
    if (syncRes.status === 'synced') {
        appointment.googleSheetLastSyncedAt = new Date();
        appointment.googleSheetError = '';
    } else if (syncRes.error) {
        appointment.googleSheetError = syncRes.error;
    }
    await appointment.save();

    Notification.create({
        user: userId,
        type: 'appointment',
        icon: 'calendar',
        title: `Appointment Booked (${appointment.tableName || appointment.agentName})`,
        debtorName: appointment.customerName,
        message: `Appointment booked with ${appointment.customerName} (${appointment.customerPhone}) on ${appointment.scheduledDateStr} at ${appointment.scheduledTimeStr}${appointment.tableName ? ` in "${appointment.tableName}"` : ''}.`,
        status: 'Unread',
        priority: 'Medium',
        createdAt: new Date().toISOString(),
    }).catch(() => {});

    try {
        const tenant = tenantId
            ? await Tenant.findById(tenantId).lean()
            : await Tenant.findOne({ ownerUser: userId }).lean();
        if (tenant) {
            await postOutcomeTocrm(tenant, Outcomes.appointmentBooked({
                contactId: contactId?.toString(),
                appointmentDate: appointment.scheduledAt.toISOString(),
                purpose: appointment.purpose,
                agentName: appointment.agentName,
                customerName: appointment.customerName,
                customerPhone: appointment.customerPhone,
            }));
        }
    } catch (crmErr) {
        console.warn('[Appointments] CRM bridge webhook skipped:', crmErr.message);
    }

    return appointment;
}

/**
 * Update an existing appointment in MongoDB AND update/edit the corresponding row in the Admin's Google Sheet.
 */
async function updateAndSyncAppointment({ appointmentId, userId, updates = {} }) {
    const appt = await Appointment.findOne({ _id: appointmentId, user: userId });
    if (!appt) return null;

    if (updates.customerName !== undefined) appt.customerName = updates.customerName;
    if (updates.customerPhone !== undefined) appt.customerPhone = updates.customerPhone;
    if (updates.customerEmail !== undefined) appt.customerEmail = updates.customerEmail;
    if (updates.purpose !== undefined) appt.purpose = updates.purpose;
    if (updates.notes !== undefined) appt.notes = updates.notes;
    if (updates.status !== undefined) appt.status = updates.status;
    if (updates.timezone !== undefined) appt.timezone = updates.timezone;
    if (updates.durationMinutes !== undefined) appt.durationMinutes = Number(updates.durationMinutes) || 30;
    if (updates.tableId !== undefined && updates.tableId !== String(appt.tableId || '')) {
        const nextTable = await AppointmentTable.findOne({ _id: updates.tableId, user: userId }).catch(() => null);
        if (nextTable) {
            appt.tableId = nextTable._id;
            appt.tableName = nextTable.name;
        }
    }

    if (updates.scheduledAt || updates.scheduledDateStr || updates.scheduledTimeStr) {
        const parsed = parseScheduledDate({
            scheduledAt: updates.scheduledAt,
            dateStr: updates.scheduledDateStr || appt.scheduledDateStr,
            timeStr: updates.scheduledTimeStr || appt.scheduledTimeStr,
        });
        appt.scheduledAt = parsed.date;
        appt.scheduledDateStr = parsed.dateStr;
        appt.scheduledTimeStr = parsed.timeStr;
    }

    await appt.save();

    const tableDoc = appt.tableId ? await AppointmentTable.findById(appt.tableId).lean().catch(() => null) : null;
    const syncRes = await syncAppointmentToSheet(userId, appt, getTableSheetOverride(tableDoc));
    appt.googleSheetSyncStatus = syncRes.status;
    if (syncRes.spreadsheetId) appt.googleSheetId = syncRes.spreadsheetId;
    if (syncRes.sheetName) appt.googleSheetName = syncRes.sheetName;
    if (syncRes.rowNumber) appt.googleSheetRowNumber = syncRes.rowNumber;
    if (syncRes.status === 'synced') {
        appt.googleSheetLastSyncedAt = new Date();
        appt.googleSheetError = '';
    } else if (syncRes.error) {
        appt.googleSheetError = syncRes.error;
    }
    await appt.save();
    return appt;
}

async function findLatestAppointmentForCaller({ userId, callSid = null, customerPhone = '', tableId = null }) {
    if (!userId) return null;
    const orFilters = [];
    if (callSid) orFilters.push({ callSid });
    if (customerPhone && customerPhone !== 'Unknown') orFilters.push({ customerPhone });
    if (orFilters.length === 0) return null;

    const filter = {
        user: userId,
        $or: orFilters,
        status: { $in: ['scheduled', 'confirmed', 'rescheduled'] },
    };
    if (tableId) filter.tableId = tableId;
    return Appointment.findOne(filter).sort({ createdAt: -1 });
}

module.exports = {
    resolveAppointmentTable,
    getTableSheetOverride,
    listTablesWithCounts,
    createTable,
    updateTable,
    deleteTable,
    checkAvailability,
    createAndSyncAppointment,
    updateAndSyncAppointment,
    findLatestAppointmentForCaller,
    resolveFlexibleDateStr,
    normalizeTimeStr,
};
