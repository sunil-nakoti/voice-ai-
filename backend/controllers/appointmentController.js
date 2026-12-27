'use strict';

const axios = require('axios');
const mongoose = require('mongoose');
const Appointment = require('../models/Appointment');
const AppointmentTable = require('../models/AppointmentTable');
const Setting = require('../models/Setting');
const appointmentService = require('../services/appointmentService');
const googleSheetsService = require('../services/googleSheetsService');

const MASK = '••••••••';

const getPublicBaseUrl = () =>
    (process.env.PUBLIC_APP_URL || process.env.CLIENT_ORIGIN || (process.env.NODE_ENV === 'production' ? 'https://voiceagent.nksny.com' : 'http://localhost:5054')).replace(/\/+$/, '');

exports.getTables = async (req, res) => {
    try {
        // Ensure at least a General table exists for clean onboarding
        await appointmentService.resolveAppointmentTable({
            userId: req.user.id,
            tenantId: req.tenant?._id || null,
        });
        const tables = await appointmentService.listTablesWithCounts(req.user.id);
        res.status(200).json({ success: true, data: tables });
    } catch (error) {
        console.error('[Appointments] getTables error:', error.message);
        res.status(500).json({ success: false, msg: error.message });
    }
};

exports.createTable = async (req, res) => {
    try {
        const table = await appointmentService.createTable({
            userId: req.user.id,
            tenantId: req.tenant?._id || null,
            ...req.body,
        });
        res.status(201).json({ success: true, data: table });
    } catch (error) {
        res.status(400).json({ success: false, msg: error.message });
    }
};

exports.updateTable = async (req, res) => {
    try {
        const table = await appointmentService.updateTable({
            tableId: req.params.tableId,
            userId: req.user.id,
            updates: req.body || {},
        });
        if (!table) return res.status(404).json({ success: false, msg: 'Appointment table not found.' });
        res.status(200).json({ success: true, data: table });
    } catch (error) {
        res.status(400).json({ success: false, msg: error.message });
    }
};

exports.deleteTable = async (req, res) => {
    try {
        const deleted = await appointmentService.deleteTable({
            tableId: req.params.tableId,
            userId: req.user.id,
        });
        if (!deleted) return res.status(400).json({ success: false, msg: 'Cannot delete default or missing table.' });
        res.status(200).json({ success: true, msg: 'Appointment table deleted.' });
    } catch (error) {
        res.status(500).json({ success: false, msg: error.message });
    }
};

exports.getAppointments = async (req, res) => {
    try {
        const { status = 'all', search = '', tableId = '', page = 1, limit = 50 } = req.query;
        const pageNum = Math.max(1, parseInt(page, 10) || 1);
        const pageSize = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));

        const filter = { user: req.user.id };
        if (tableId && tableId !== 'all' && mongoose.Types.ObjectId.isValid(tableId)) {
            filter.tableId = tableId;
        }
        if (status && status !== 'all') filter.status = status;
        if (search && search.trim()) {
            const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
            filter.$or = [
                { customerName: rx },
                { customerPhone: rx },
                { customerEmail: rx },
                { agentName: rx },
                { tableName: rx },
            ];
        }

        const statsMatch = { user: new mongoose.Types.ObjectId(req.user.id) };
        if (filter.tableId) statsMatch.tableId = new mongoose.Types.ObjectId(filter.tableId);

        const [appointments, total, counts] = await Promise.all([
            Appointment.find(filter)
                .sort({ scheduledAt: -1 })
                .skip((pageNum - 1) * pageSize)
                .limit(pageSize),
            Appointment.countDocuments(filter),
            Appointment.aggregate([
                { $match: statsMatch },
                { $group: { _id: '$status', count: { $sum: 1 } } },
            ]).catch(() => []),
        ]);

        const stats = { total, scheduled: 0, confirmed: 0, completed: 0, rescheduled: 0, cancelled: 0, synced: 0 };
        counts.forEach(c => { if (c._id && stats[c._id] !== undefined) stats[c._id] = c.count; });
        stats.synced = appointments.filter(a => a.googleSheetSyncStatus === 'synced').length;

        res.status(200).json({
            success: true,
            data: { appointments, total, page: pageNum, pages: Math.ceil(total / pageSize), stats },
        });
    } catch (error) {
        console.error('[Appointments] getAppointments error:', error.message);
        res.status(500).json({ success: false, msg: error.message });
    }
};

exports.createAppointment = async (req, res) => {
    try {
        const {
            tableId, agentId,
            customerName, customerPhone, customerEmail,
            scheduledAt, scheduledDateStr, scheduledTimeStr,
            timezone, durationMinutes, purpose, notes, agentName, status,
        } = req.body;

        if (!customerName || !customerPhone) {
            return res.status(400).json({ success: false, msg: 'Customer name and phone are required.' });
        }

        const appointment = await appointmentService.createAndSyncAppointment({
            userId: req.user.id,
            tenantId: req.tenant?._id || null,
            tableId: tableId || null,
            agentId: agentId || null,
            agentName: agentName || 'Manual Booking',
            customerName,
            customerPhone,
            customerEmail,
            scheduledAt,
            scheduledDateStr,
            scheduledTimeStr,
            timezone,
            durationMinutes,
            purpose,
            notes,
            status: status || 'scheduled',
            source: 'manual',
        });

        res.status(201).json({ success: true, data: appointment });
    } catch (error) {
        console.error('[Appointments] createAppointment error:', error.message);
        res.status(500).json({ success: false, msg: error.message });
    }
};

exports.updateAppointment = async (req, res) => {
    try {
        const updated = await appointmentService.updateAndSyncAppointment({
            appointmentId: req.params.id,
            userId: req.user.id,
            updates: req.body || {},
        });
        if (!updated) {
            return res.status(404).json({ success: false, msg: 'Appointment not found.' });
        }
        res.status(200).json({ success: true, data: updated });
    } catch (error) {
        console.error('[Appointments] updateAppointment error:', error.message);
        res.status(500).json({ success: false, msg: error.message });
    }
};

exports.deleteAppointment = async (req, res) => {
    try {
        const deleted = await Appointment.findOneAndDelete({ _id: req.params.id, user: req.user.id });
        if (!deleted) return res.status(404).json({ success: false, msg: 'Appointment not found.' });
        res.status(200).json({ success: true, msg: 'Appointment deleted.' });
    } catch (error) {
        console.error('[Appointments] deleteAppointment error:', error.message);
        res.status(500).json({ success: false, msg: error.message });
    }
};

exports.syncSingleAppointment = async (req, res) => {
    try {
        const appt = await Appointment.findOne({ _id: req.params.id, user: req.user.id });
        if (!appt) return res.status(404).json({ success: false, msg: 'Appointment not found.' });

        const tableDoc = appt.tableId ? await AppointmentTable.findById(appt.tableId).lean().catch(() => null) : null;
        const syncRes = await googleSheetsService.syncAppointmentToSheet(
            req.user.id,
            appt,
            appointmentService.getTableSheetOverride(tableDoc)
        );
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
        res.status(200).json({ success: true, data: appt });
    } catch (error) {
        console.error('[Appointments] syncSingleAppointment error:', error.message);
        res.status(500).json({ success: false, msg: error.message });
    }
};

// ── Per-Admin Google Sheets Configuration ────────────────────────────────────

exports.getGoogleSheetsConfig = async (req, res) => {
    try {
        const setting = await Setting.findOne({ user: req.user.id }).lean();
        const gs = setting?.googleSheets || {};
        res.status(200).json({
            success: true,
            data: {
                enabled: Boolean(gs.enabled),
                authMode: gs.authMode || 'service_account',
                spreadsheetId: gs.spreadsheetId || '',
                sheetName: gs.sheetName || 'Appointments',
                connectedEmail: gs.connectedEmail || '',
                hasOAuthRefreshToken: Boolean(gs.refreshToken),
                oauthPlatformConfigured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
                hasServiceAccountJson: Boolean(gs.serviceAccountJson),
                serviceAccountJson: gs.serviceAccountJson ? MASK : '',
                serviceAccountEmail: gs.serviceAccountEmail || '',
                appsScriptWebhookUrl: gs.appsScriptWebhookUrl || '',
                lastSyncedAt: gs.lastSyncedAt || null,
                lastError: gs.lastError || '',
            },
        });
    } catch (error) {
        console.error('[GoogleSheets] getConfig error:', error.message);
        res.status(500).json({ success: false, msg: error.message });
    }
};

exports.saveGoogleSheetsConfig = async (req, res) => {
    try {
        const {
            enabled, authMode, spreadsheetId, sheetName,
            serviceAccountJson, appsScriptWebhookUrl, clearCredentials,
        } = req.body || {};

        let setting = await Setting.findOne({ user: req.user.id });
        if (!setting) setting = await Setting.create({ user: req.user.id });

        const current = setting.googleSheets ? setting.googleSheets.toObject?.() || setting.googleSheets : {};
        const nextGs = {
            enabled: enabled !== undefined ? Boolean(enabled) : Boolean(current.enabled),
            authMode: ['oauth', 'service_account', 'apps_script'].includes(authMode) ? authMode : (current.authMode || 'service_account'),
            spreadsheetId: spreadsheetId !== undefined ? googleSheetsService.parseSpreadsheetId(spreadsheetId) : (current.spreadsheetId || ''),
            sheetName: sheetName !== undefined ? (String(sheetName).trim() || 'Appointments') : (current.sheetName || 'Appointments'),
            refreshToken: clearCredentials ? '' : (current.refreshToken || ''),
            connectedEmail: clearCredentials ? '' : (current.connectedEmail || ''),
            serviceAccountJson: clearCredentials ? '' : (current.serviceAccountJson || ''),
            serviceAccountEmail: clearCredentials ? '' : (current.serviceAccountEmail || ''),
            appsScriptWebhookUrl: appsScriptWebhookUrl !== undefined ? String(appsScriptWebhookUrl).trim() : (current.appsScriptWebhookUrl || ''),
            lastSyncedAt: current.lastSyncedAt || null,
            lastError: '',
        };

        if (nextGs.appsScriptWebhookUrl) {
            await googleSheetsService.validatePublicHttpsUrl(nextGs.appsScriptWebhookUrl);
        }

        if (serviceAccountJson && serviceAccountJson !== MASK && serviceAccountJson.trim()) {
            const parsed = JSON.parse(serviceAccountJson.trim());
            if (!parsed.client_email || !parsed.private_key) {
                return res.status(400).json({ success: false, msg: 'Service Account JSON must include client_email and private_key.' });
            }
            nextGs.serviceAccountEmail = parsed.client_email;
            nextGs.serviceAccountJson = googleSheetsService.encryptSecret(serviceAccountJson.trim());
        }

        setting.googleSheets = nextGs;
        await setting.save();

        res.status(200).json({
            success: true,
            msg: 'Google Sheets settings saved securely.',
            data: {
                enabled: nextGs.enabled,
                authMode: nextGs.authMode,
                spreadsheetId: nextGs.spreadsheetId,
                sheetName: nextGs.sheetName,
                serviceAccountEmail: nextGs.serviceAccountEmail,
                hasServiceAccountJson: Boolean(nextGs.serviceAccountJson),
                hasOAuthRefreshToken: Boolean(nextGs.refreshToken),
                appsScriptWebhookUrl: nextGs.appsScriptWebhookUrl,
            },
        });
    } catch (error) {
        console.error('[GoogleSheets] saveConfig error:', error.message);
        res.status(400).json({ success: false, msg: error.message || 'Invalid Google Sheets configuration.' });
    }
};

exports.testGoogleSheetsConnection = async (req, res) => {
    try {
        const result = await googleSheetsService.readSheetAppointments(req.user.id, 10, null, false);
        if (!result.configured) {
            return res.status(400).json({
                success: false,
                msg: 'Google Sheets is not enabled or missing Spreadsheet ID / credentials.',
            });
        }
        res.status(200).json({
            success: true,
            msg: `Google Sheet connected! Loaded ${result.rows.length} existing row(s).`,
            data: { rowCount: result.rows.length, rows: result.rows },
        });
    } catch (error) {
        console.error('[GoogleSheets] testConnection error:', error.response?.data || error.message);
        res.status(400).json({
            success: false,
            msg: error.response?.data?.error?.message || error.message || 'Google Sheets test failed.',
        });
    }
};

exports.getGoogleSheetsRows = async (req, res) => {
    try {
        const tableId = req.query.tableId || null;
        let sheetOverride = null;
        if (tableId && mongoose.Types.ObjectId.isValid(tableId)) {
            const tableDoc = await AppointmentTable.findOne({ _id: tableId, user: req.user.id }).lean();
            sheetOverride = appointmentService.getTableSheetOverride(tableDoc);
        }
        const result = await googleSheetsService.readSheetAppointments(req.user.id, 50, sheetOverride, false);
        res.status(200).json({ success: true, data: result });
    } catch (error) {
        res.status(400).json({ success: false, msg: error.response?.data?.error?.message || error.message });
    }
};

exports.getGoogleOAuthUrl = async (req, res) => {
    try {
        const clientId = process.env.GOOGLE_CLIENT_ID;
        if (!clientId) {
            return res.status(400).json({
                success: false,
                msg: 'Platform GOOGLE_CLIENT_ID is not set in backend .env. Use Service Account JSON or Apps Script Webhook for immediate zero-setup sheet access.',
            });
        }
        const redirectUri = process.env.GOOGLE_REDIRECT_URI || `${getPublicBaseUrl()}/api/appointments/google-sheets/oauth-callback`;
        const state = googleSheetsService.signOAuthState(req.user.id);
        const params = new URLSearchParams({
            client_id: clientId,
            redirect_uri: redirectUri,
            response_type: 'code',
            access_type: 'offline',
            prompt: 'consent',
            scope: 'https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/userinfo.email',
            state,
        });
        res.status(200).json({
            success: true,
            data: { url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` },
        });
    } catch (error) {
        res.status(500).json({ success: false, msg: error.message });
    }
};

exports.handleGoogleOAuthCallback = async (req, res) => {
    const uiRedirect = `${getPublicBaseUrl()}/appointments`;
    try {
        const { code, state } = req.query;
        if (!code || !state) {
            return res.redirect(`${uiRedirect}?gs_error=${encodeURIComponent('Missing Google OAuth authorization code.')}`);
        }
        const userId = googleSheetsService.verifyOAuthState(String(state));
        const clientId = process.env.GOOGLE_CLIENT_ID;
        const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
        const redirectUri = process.env.GOOGLE_REDIRECT_URI || `${getPublicBaseUrl()}/api/appointments/google-sheets/oauth-callback`;

        const tokenRes = await axios.post(
            'https://oauth2.googleapis.com/token',
            new URLSearchParams({
                code: String(code),
                client_id: clientId,
                client_secret: clientSecret,
                redirect_uri: redirectUri,
                grant_type: 'authorization_code',
            }).toString(),
            { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 10000 }
        );

        const { refresh_token, access_token } = tokenRes.data || {};
        let connectedEmail = '';
        if (access_token) {
            const profileRes = await axios.get('https://www.googleapis.com/oauth2/v2/userinfo', {
                headers: { Authorization: `Bearer ${access_token}` },
                timeout: 8000,
            }).catch(() => null);
            connectedEmail = profileRes?.data?.email || '';
        }

        let setting = await Setting.findOne({ user: userId });
        if (!setting) setting = await Setting.create({ user: userId });
        setting.googleSheets = {
            ...(setting.googleSheets?.toObject?.() || setting.googleSheets || {}),
            enabled: true,
            authMode: 'oauth',
            ...(refresh_token ? { refreshToken: googleSheetsService.encryptSecret(refresh_token) } : {}),
            ...(connectedEmail ? { connectedEmail } : {}),
            lastError: '',
        };
        await setting.save();

        return res.redirect(`${uiRedirect}?gs_connected=1`);
    } catch (error) {
        console.error('[GoogleOAuth] callback error:', error.message);
        return res.redirect(`${uiRedirect}?gs_error=${encodeURIComponent(error.message || 'OAuth failed')}`);
    }
};
