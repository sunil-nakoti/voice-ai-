'use strict';

const Appointment = require('../models/Appointment');
const Tenant = require('../models/Tenant');
const Notification = require('../models/Notification');
const { syncAppointmentToSheet, readSheetAppointments } = require('./googleSheetsService');
const { postOutcomeTocrm, Outcomes } = require('./crmBridgeService');

function parseScheduledDate({ scheduledAt, dateStr, timeStr }) {
    if (scheduledAt) {
        const d = new Date(scheduledAt);
        if (!isNaN(d.getTime())) {
            return {
                date: d,
                dateStr: dateStr || d.toISOString().slice(0, 10),
                timeStr: timeStr || d.toISOString().slice(11, 16),
            };
        }
    }

    const cleanDate = (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim()))
        ? dateStr.trim()
        : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const cleanTime = (timeStr && /^\d{1,2}:\d{2}$/.test(timeStr.trim()))
        ? timeStr.trim().padStart(5, '0')
        : '10:00';

    const combined = new Date(`${cleanDate}T${cleanTime}:00Z`);
    const valid = !isNaN(combined.getTime()) ? combined : new Date(Date.now() + 24 * 60 * 60 * 1000);
    return { date: valid, dateStr: cleanDate, timeStr: cleanTime };
}

/**
 * Check availability in BOTH MongoDB Appointments and the Admin's connected Google Sheet.
 */
async function checkAvailability({ userId, dateStr, timeStr }) {
    const cleanDate = (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr))
        ? dateStr
        : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const bookedDb = await Appointment.find({
        user: userId,
        scheduledDateStr: cleanDate,
        status: { $in: ['scheduled', 'confirmed', 'rescheduled'] },
    }).select('scheduledTimeStr customerName purpose').lean();

    const bookedSlots = new Set(bookedDb.map(a => a.scheduledTimeStr).filter(Boolean));

    try {
        const sheetRes = await readSheetAppointments(userId, 100);
        if (sheetRes.configured && Array.isArray(sheetRes.rows)) {
            sheetRes.rows.forEach(r => {
                const st = String(r.Status || '').toLowerCase();
                if (String(r.Date || '').trim() === cleanDate && !['cancelled', 'no_show', 'completed'].includes(st) && r.Time) {
                    bookedSlots.add(String(r.Time).trim());
                }
            });
        }
    } catch (err) {
        console.warn('[Appointments] Non-fatal Google Sheet availability read skipped:', err.message);
    }

    const candidateSlots = ['09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00', '17:00'];
    const availableSlots = candidateSlots.filter(slot => !bookedSlots.has(slot));
    const requestedTime = timeStr ? timeStr.trim().padStart(5, '0') : null;
    const isRequestedAvailable = requestedTime ? !bookedSlots.has(requestedTime) : true;

    return {
        date: cleanDate,
        requestedTime,
        available: isRequestedAvailable,
        bookedSlots: Array.from(bookedSlots),
        suggestedSlots: availableSlots,
    };
}

/**
 * Persist an appointment in the system table AND sync it to the Admin's Google Sheet + CRM Bridge.
 */
async function createAndSyncAppointment({
    userId,
    tenantId = null,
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
    const parsed = parseScheduledDate({ scheduledAt, dateStr: scheduledDateStr, timeStr: scheduledTimeStr });

    const appointment = await Appointment.create({
        user: userId,
        tenant: tenantId,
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
        timezone: timezone || 'UTC',
        durationMinutes: Number(durationMinutes) || 30,
        purpose: purpose || 'Consultation',
        notes: notes || '',
        status,
        source,
        googleSheetSyncStatus: 'pending',
    });

    // Sync to this Admin's Google Sheet cleanly without failing booking if Sheet isn't connected
    const syncRes = await syncAppointmentToSheet(userId, appointment);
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

    // Notify admin & emit CRM webhook if active
    Notification.create({
        user: userId,
        type: 'appointment',
        icon: 'calendar',
        title: 'AI Appointment Booked',
        debtorName: appointment.customerName,
        message: `Appointment booked with ${appointment.customerName} (${appointment.customerPhone}) on ${appointment.scheduledDateStr} at ${appointment.scheduledTimeStr}.`,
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

    const syncRes = await syncAppointmentToSheet(userId, appt);
    appt.googleSheetSyncStatus = syncRes.status;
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

module.exports = {
    checkAvailability,
    createAndSyncAppointment,
    updateAndSyncAppointment,
};
