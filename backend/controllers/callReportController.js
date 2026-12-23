const axios = require('axios');
const callReportService = require('../services/callReportService');
const CallReport = require('../models/CallReport');
const Setting = require('../models/Setting');
const Tenant = require('../models/Tenant');
const { decrypt } = require('../services/encryptionService');

const ALLOWED_RECORDING_HOSTS = /^(?:api\.twilio\.com|[a-z0-9-]+\.twiliocdn\.com|storage\.vapi\.ai|[a-z0-9-]+\.vapi\.ai|s3[.-][a-z0-9-]+\.amazonaws\.com)$/i;

const handleRequest = async (res, serviceCall) => {
    try {
        const result = await serviceCall();
        res.status(200).json({ success: true, data: result });
    } catch (err) {
        console.error(err);
        if (err.message.includes('not found')) {
            return res.status(404).json({ success: false, msg: err.message });
        }
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

exports.getCallReports = (req, res) => handleRequest(res, () => callReportService.getCallReportsForUser(req.user.id));

exports.getCallReportById = (req, res) => handleRequest(res, () => callReportService.getCallReportById(req.params.id, req.user.id));

exports.updateCallReport = (req, res) => handleRequest(res, () => callReportService.updateCallReport(req.params.id, req.body, req.user.id));

exports.analyzeCallReport = (req, res) => handleRequest(res, () => callReportService.analyzeCallReport(req.params.id, req.user.id));

// Stream call recording securely through VoiceAgent backend (avoids Twilio HTTP Basic Auth 20003 errors)
exports.streamCallReportRecording = async (req, res) => {
    try {
        const report = await CallReport.findOne({ _id: req.params.id, user: req.user.id }).lean();
        if (!report || !report.audioUrl) {
            return res.status(404).json({ success: false, msg: 'Recording not found.' });
        }

        let parsed;
        try {
            parsed = new URL(report.audioUrl);
        } catch {
            return res.status(400).json({ success: false, msg: 'Invalid recording URL.' });
        }

        if (parsed.protocol !== 'https:' || !ALLOWED_RECORDING_HOSTS.test(parsed.hostname)) {
            return res.status(403).json({ success: false, msg: 'Recording URL host is not permitted.' });
        }

        const headers = {};
        if (parsed.hostname === 'api.twilio.com') {
            const [tenant, setting] = await Promise.all([
                Tenant.findOne({ ownerUser: req.user.id }).lean(),
                Setting.findOne({ user: req.user.id }).lean(),
            ]);
            const sid = tenant?.twilioConfig?.accountSid || setting?.defaultTwilioSid || process.env.TWILIO_ACCOUNT_SID;
            const rawTok = tenant?.twilioConfig?.authToken || setting?.defaultTwilioAuthToken || process.env.TWILIO_AUTH_TOKEN;
            const tok = rawTok ? decrypt(rawTok) : '';
            if (sid && tok) {
                headers.Authorization = `Basic ${Buffer.from(`${sid}:${tok}`).toString('base64')}`;
            }
        }

        const upstream = await axios.get(parsed.toString(), {
            headers,
            responseType: 'stream',
            timeout: 20000,
        });

        res.setHeader('Content-Type', upstream.headers['content-type'] || 'audio/mpeg');
        res.setHeader('Cache-Control', 'private, max-age=300');
        upstream.data.pipe(res);
    } catch (err) {
        console.error('[CallReport] streamRecording error:', err.response?.status || err.message);
        if (!res.headersSent) {
            res.status(err.response?.status === 404 ? 404 : 502).json({
                success: false,
                msg: 'Unable to fetch call recording.',
            });
        }
    }
};