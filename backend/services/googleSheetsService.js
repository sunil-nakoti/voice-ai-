'use strict';

const axios = require('axios');
const crypto = require('crypto');
const dns = require('dns').promises;
const net = require('net');
const Setting = require('../models/Setting');
const { encrypt, decrypt } = require('./encryptionService');

const SHEET_HEADERS = [
    'Appointment ID',
    'Status',
    'Customer Name',
    'Phone',
    'Email',
    'Date',
    'Time',
    'Timezone',
    'Purpose',
    'Notes',
    'Agent',
    'Source',
    'Updated At',
];

const isPrivateIp = (ip) => {
    if (!ip) return true;
    if (net.isIPv4(ip)) {
        const parts = ip.split('.').map(Number);
        if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
        if (parts[0] === 169 && parts[1] === 254) return true;
        if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
        if (parts[0] === 192 && parts[1] === 168) return true;
        return false;
    }
    const lower = ip.toLowerCase();
    return lower === '::1' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd');
};

async function validatePublicHttpsUrl(rawUrl) {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') {
        throw new Error('Webhook URL must use HTTPS.');
    }
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.local')) {
        throw new Error('Local hostnames are not permitted.');
    }
    if (net.isIP(host)) {
        if (isPrivateIp(host)) throw new Error('Private IP addresses are not permitted.');
        return parsed.toString();
    }
    const resolved = await dns.lookup(host, { all: true });
    if (!resolved.length || resolved.some(r => isPrivateIp(r.address))) {
        throw new Error('Host resolves to a restricted internal IP.');
    }
    return parsed.toString();
}

/**
 * Extract spreadsheet ID from either a full docs.google.com URL or raw ID.
 */
function parseSpreadsheetId(input) {
    if (!input) return '';
    const trimmed = String(input).trim();
    const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (match && match[1]) return match[1];
    return trimmed.replace(/[^a-zA-Z0-9-_]/g, '');
}

/**
 * Sign a Google Service Account RS256 JWT assertion using Node crypto (zero extra npm dependencies).
 */
async function getServiceAccountAccessToken(rawJsonStr) {
    let creds;
    try {
        creds = JSON.parse(rawJsonStr);
    } catch {
        throw new Error('Invalid Service Account JSON.');
    }
    if (!creds.client_email || !creds.private_key) {
        throw new Error('Service Account JSON must contain client_email and private_key.');
    }

    const now = Math.floor(Date.now() / 1000);
    const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
    const header = b64({ alg: 'RS256', typ: 'JWT' });
    const claimSet = b64({
        iss: creds.client_email,
        scope: 'https://www.googleapis.com/auth/spreadsheets',
        aud: 'https://oauth2.googleapis.com/token',
        exp: now + 3600,
        iat: now,
    });

    const sign = crypto.createSign('RSA-SHA256');
    sign.update(`${header}.${claimSet}`);
    sign.end();
    const signature = sign.sign(creds.private_key, 'base64url');
    const assertion = `${header}.${claimSet}.${signature}`;

    const tokenRes = await axios.post(
        'https://oauth2.googleapis.com/token',
        new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion,
        }).toString(),
        { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 10000 }
    );
    return tokenRes.data.access_token;
}

/**
 * Exchange stored per-admin OAuth refresh token for a short-lived Google Sheets access token.
 */
async function getOAuthAccessToken(encryptedRefreshToken) {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
        throw new Error('Platform GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are not configured on the server. Use Service Account JSON or Apps Script Webhook instead, or set Google OAuth env vars.');
    }
    const refreshToken = decrypt(encryptedRefreshToken);
    if (!refreshToken) {
        throw new Error('Google OAuth account is not connected yet.');
    }
    const res = await axios.post(
        'https://oauth2.googleapis.com/token',
        new URLSearchParams({
            client_id: clientId,
            client_secret: clientSecret,
            refresh_token: refreshToken,
            grant_type: 'refresh_token',
        }).toString(),
        { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 10000 }
    );
    return res.data.access_token;
}

const sheetReadCache = new Map();
const SHEET_CACHE_TTL_MS = 45000;

function invalidateSheetCache(userId) {
    const prefix = `${userId}:`;
    for (const key of sheetReadCache.keys()) {
        if (key.startsWith(prefix)) sheetReadCache.delete(key);
    }
}

/**
 * Resolve authentication & sheet config for a specific admin user (with optional per-table override).
 */
async function resolveSheetContext(userId, sheetOverride = null) {
    const setting = await Setting.findOne({ user: userId }).lean();
    const gs = setting?.googleSheets;
    if (!gs || !gs.enabled) return null;

    if (sheetOverride && sheetOverride.enabled === false) return null;

    const overrideSheetName = sheetOverride?.sheetName ? String(sheetOverride.sheetName).trim() : '';
    const sheetName = overrideSheetName || (gs.sheetName || 'Appointments').trim() || 'Appointments';

    if (gs.authMode === 'apps_script') {
        if (!gs.appsScriptWebhookUrl) return null;
        return { mode: 'apps_script', webhookUrl: gs.appsScriptWebhookUrl, sheetName, spreadsheetId: parseSpreadsheetId(sheetOverride?.spreadsheetId) || gs.spreadsheetId || '' };
    }

    const useOverrideSpreadsheet = sheetOverride && sheetOverride.useAdminDefaultSheet === false && sheetOverride.spreadsheetId;
    const spreadsheetId = parseSpreadsheetId(useOverrideSpreadsheet ? sheetOverride.spreadsheetId : gs.spreadsheetId);
    if (!spreadsheetId) return null;

    let accessToken = null;
    if (gs.authMode === 'service_account' && gs.serviceAccountJson) {
        const plainJson = decrypt(gs.serviceAccountJson);
        accessToken = await getServiceAccountAccessToken(plainJson);
    } else if (gs.authMode === 'oauth' && gs.refreshToken) {
        accessToken = await getOAuthAccessToken(gs.refreshToken);
    } else {
        return null;
    }

    return {
        mode: 'sheets_api',
        accessToken,
        spreadsheetId,
        sheetName,
    };
}

const escapeSheetTab = (tab) => `'${String(tab || 'Appointments').replace(/'/g, "''")}'`;

async function ensureSheetTabAndHeaders(ctx) {
    if (ctx.mode !== 'sheets_api') return;
    const headers = { Authorization: `Bearer ${ctx.accessToken}` };
    const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(ctx.spreadsheetId)}?fields=sheets.properties.title`;
    const metaRes = await axios.get(metaUrl, { headers, timeout: 10000 });
    const titles = (metaRes.data?.sheets || []).map(s => s.properties?.title);

    if (!titles.includes(ctx.sheetName)) {
        await axios.post(
            `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(ctx.spreadsheetId)}:batchUpdate`,
            { requests: [{ addSheet: { properties: { title: ctx.sheetName } } }] },
            { headers, timeout: 10000 }
        );
    }

    const headerRange = `${escapeSheetTab(ctx.sheetName)}!A1:M1`;
    const checkRes = await axios.get(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(ctx.spreadsheetId)}/values/${encodeURIComponent(headerRange)}`,
        { headers, timeout: 10000 }
    );
    const existingRow = checkRes.data?.values?.[0] || [];
    if (existingRow.length === 0) {
        await axios.put(
            `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(ctx.spreadsheetId)}/values/${encodeURIComponent(headerRange)}?valueInputOption=USER_ENTERED`,
            { values: [SHEET_HEADERS] },
            { headers, timeout: 10000 }
        );
    }
}

/**
 * Read existing rows from this admin's Google Sheet (cached 45s per sheet+tab for low-latency voice turns).
 */
async function readSheetAppointments(userId, limit = 50, sheetOverride = null, useCache = true) {
    const cacheKey = `${userId}:${sheetOverride?.spreadsheetId || ''}:${sheetOverride?.sheetName || ''}:${limit}`;
    if (useCache) {
        const hit = sheetReadCache.get(cacheKey);
        if (hit && Date.now() - hit.ts < SHEET_CACHE_TTL_MS) {
            return hit.data;
        }
    }

    const ctx = await resolveSheetContext(userId, sheetOverride);
    if (!ctx) return { configured: false, rows: [] };

    if (ctx.mode === 'apps_script') {
        const safeUrl = await validatePublicHttpsUrl(ctx.webhookUrl);
        const resp = await axios.post(safeUrl, { action: 'list', sheetName: ctx.sheetName, limit }, { timeout: 10000 });
        const result = { configured: true, rows: Array.isArray(resp.data?.rows) ? resp.data.rows.slice(0, limit) : [] };
        if (useCache) sheetReadCache.set(cacheKey, { ts: Date.now(), data: result });
        return result;
    }

    await ensureSheetTabAndHeaders(ctx);
    const range = `${escapeSheetTab(ctx.sheetName)}!A1:M${limit + 1}`;
    const res = await axios.get(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(ctx.spreadsheetId)}/values/${encodeURIComponent(range)}`,
        { headers: { Authorization: `Bearer ${ctx.accessToken}` }, timeout: 10000 }
    );
    const values = res.data?.values || [];
    if (values.length <= 1) {
        const emptyRes = { configured: true, rows: [] };
        if (useCache) sheetReadCache.set(cacheKey, { ts: Date.now(), data: emptyRes });
        return emptyRes;
    }
    const headers = values[0];
    const rows = values.slice(1).map((cols, idx) => {
        const obj = { _rowNumber: idx + 2 };
        headers.forEach((h, i) => { obj[h] = cols[i] || ''; });
        return obj;
    });
    const out = { configured: true, rows };
    if (useCache) sheetReadCache.set(cacheKey, { ts: Date.now(), data: out });
    return out;
}

function appointmentToRow(appt) {
    return [
        appt.id || appt._id?.toString() || '',
        appt.status || 'scheduled',
        appt.customerName || '',
        appt.customerPhone || '',
        appt.customerEmail || '',
        appt.scheduledDateStr || (appt.scheduledAt ? new Date(appt.scheduledAt).toISOString().slice(0, 10) : ''),
        appt.scheduledTimeStr || (appt.scheduledAt ? new Date(appt.scheduledAt).toISOString().slice(11, 16) : ''),
        appt.timezone || 'UTC',
        appt.purpose || 'Consultation',
        appt.notes || '',
        appt.agentName || 'AI Agent',
        appt.source || 'ai_voice',
        new Date().toISOString(),
    ];
}

/**
 * Append a new row OR edit the matching row in-place on the admin's Google Sheet (supports per-table override).
 */
async function syncAppointmentToSheet(userId, appointmentDoc, sheetOverride = null) {
    if (!userId || !appointmentDoc) return { status: 'not_configured' };

    let ctx;
    try {
        ctx = await resolveSheetContext(userId, sheetOverride);
    } catch (err) {
        await Setting.updateOne({ user: userId }, { $set: { 'googleSheets.lastError': err.message } }).catch(() => {});
        return { status: 'failed', error: err.message };
    }
    if (!ctx) return { status: 'not_configured' };

    const apptId = appointmentDoc._id?.toString() || appointmentDoc.id;
    const rowValues = appointmentToRow(appointmentDoc);

    try {
        if (ctx.mode === 'apps_script') {
            const safeUrl = await validatePublicHttpsUrl(ctx.webhookUrl);
            await axios.post(safeUrl, {
                action: 'upsert',
                sheetName: ctx.sheetName,
                appointmentId: apptId,
                headers: SHEET_HEADERS,
                row: rowValues,
            }, { timeout: 10000 });
            invalidateSheetCache(userId);
            await Setting.updateOne({ user: userId }, { $set: { 'googleSheets.lastSyncedAt': new Date(), 'googleSheets.lastError': '' } }).catch(() => {});
            return { status: 'synced', spreadsheetId: ctx.spreadsheetId, sheetName: ctx.sheetName, rowNumber: appointmentDoc.googleSheetRowNumber || null };
        }

        await ensureSheetTabAndHeaders(ctx);
        const authHeaders = { Authorization: `Bearer ${ctx.accessToken}` };

        let targetRow = (appointmentDoc.googleSheetId === ctx.spreadsheetId && appointmentDoc.googleSheetName === ctx.sheetName && appointmentDoc.googleSheetRowNumber)
            ? appointmentDoc.googleSheetRowNumber
            : null;

        // If row number unknown, scan column A to locate existing Appointment ID so edits never duplicate rows
        if (!targetRow && apptId) {
            const colARange = `${escapeSheetTab(ctx.sheetName)}!A2:A500`;
            const idScan = await axios.get(
                `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(ctx.spreadsheetId)}/values/${encodeURIComponent(colARange)}`,
                { headers: authHeaders, timeout: 10000 }
            );
            const idRows = idScan.data?.values || [];
            const foundIdx = idRows.findIndex(r => String(r[0] || '').trim() === String(apptId));
            if (foundIdx >= 0) targetRow = foundIdx + 2;
        }

        if (targetRow) {
            const updateRange = `${escapeSheetTab(ctx.sheetName)}!A${targetRow}:M${targetRow}`;
            await axios.put(
                `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(ctx.spreadsheetId)}/values/${encodeURIComponent(updateRange)}?valueInputOption=USER_ENTERED`,
                { values: [rowValues] },
                { headers: authHeaders, timeout: 10000 }
            );
        } else {
            const appendRange = `${escapeSheetTab(ctx.sheetName)}!A1:M1`;
            const appendRes = await axios.post(
                `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(ctx.spreadsheetId)}/values/${encodeURIComponent(appendRange)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
                { values: [rowValues] },
                { headers: authHeaders, timeout: 10000 }
            );
            const updatedRange = appendRes.data?.updates?.updatedRange || '';
            const rowMatch = updatedRange.match(/![A-Z]+(\d+)(?::|$)/);
            if (rowMatch) targetRow = parseInt(rowMatch[1], 10);
        }

        invalidateSheetCache(userId);
        await Setting.updateOne({ user: userId }, { $set: { 'googleSheets.lastSyncedAt': new Date(), 'googleSheets.lastError': '' } }).catch(() => {});
        return { status: 'synced', spreadsheetId: ctx.spreadsheetId, sheetName: ctx.sheetName, rowNumber: targetRow };
    } catch (err) {
        const msg = err.response?.data?.error?.message || err.message;
        await Setting.updateOne({ user: userId }, { $set: { 'googleSheets.lastError': msg } }).catch(() => {});
        return { status: 'failed', error: msg };
    }
}

/**
 * Signed OAuth state token for per-admin Google OAuth connection without session cookies.
 */
function signOAuthState(userId) {
    const secret = process.env.JWT_SECRET || 'arc-ai-default-state';
    const ts = String(Date.now());
    const sig = crypto.createHmac('sha256', secret).update(`${userId}|${ts}`).digest('hex');
    return Buffer.from(JSON.stringify({ userId, ts, sig })).toString('base64url');
}

function verifyOAuthState(stateParam) {
    const secret = process.env.JWT_SECRET || 'arc-ai-default-state';
    const decoded = JSON.parse(Buffer.from(stateParam, 'base64url').toString('utf8'));
    const { userId, ts, sig } = decoded;
    if (!userId || !ts || !sig || Math.abs(Date.now() - Number(ts)) > 30 * 60 * 1000) {
        throw new Error('Expired or invalid OAuth state.');
    }
    const expected = crypto.createHmac('sha256', secret).update(`${userId}|${ts}`).digest('hex');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        throw new Error('Tampered OAuth state.');
    }
    return userId;
}

module.exports = {
    SHEET_HEADERS,
    parseSpreadsheetId,
    validatePublicHttpsUrl,
    readSheetAppointments,
    syncAppointmentToSheet,
    signOAuthState,
    verifyOAuthState,
    encryptSecret: encrypt,
    decryptSecret: decrypt,
};
