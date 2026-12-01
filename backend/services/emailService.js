const nodemailer = require('nodemailer');
const EmailDomainHealth = require('../models/EmailDomainHealth');
const EmailLog = require('../models/EmailLog');

/**
 * Load SMTP credentials from DB (encrypted) or fall back to env vars.
 * This is called at send-time so credentials are always fresh.
 */
const getSMTPCredentials = async () => {
    try {
        const Setting = require('../models/Setting');
        const { decrypt } = require('./encryptionService');
        const setting = await Setting.findOne({}).lean();

        const user = setting?.emailUser ? decrypt(setting.emailUser) : process.env.EMAIL_USER;
        const pass = setting?.emailPass ? decrypt(setting.emailPass) : process.env.EMAIL_PASS;

        return { user, pass };
    } catch (e) {
        console.warn('[EmailService] Could not load credentials from DB, using env:', e.message);
        return {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS
        };
    }
};

const createTransporter = async () => {
    // ⚠️ HARDCODED CREDENTIALS REMOVED — managed via Settings UI (encrypted in DB)
    // user: 'viveklpatel1410@gmail.com',
    // pass: 'meis hmbq ijov ykxw',
    const { user, pass } = await getSMTPCredentials();

    return nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: parseInt(process.env.SMTP_PORT || '587'),
        secure: process.env.SMTP_PORT === '465',
        auth: { user, pass },
    });
};

const sendEmail = async ({ to, from, subject, html, text, accountId }) => {
    // 1. Extract domain from 'from' address
    const domainMatch = from.match(/@(.*)>?$/);
    const domain = domainMatch ? domainMatch[1].replace('>', '').trim() : 'default';

    // 2. Check Warmup & Health Cap
    let health = await EmailDomainHealth.findOne({ domain });
    if (!health) {
        health = await EmailDomainHealth.create({ domain });
    }

    if (health.isPaused) {
        throw new Error(`Sending paused for domain ${domain}: ${health.pausedReason}`);
    }

    if (health.dailyVolumeSent >= health.dailyVolumeAllowed) {
        throw new Error(`Daily sending limit reached for domain ${domain} (${health.dailyVolumeAllowed})`);
    }

    let resultMsgId = `mock-${Date.now()}`;
    let resultStatus = 'sent';

    if (process.env.NODE_ENV !== 'test') {
        const transporter = await createTransporter();
        const { user: emailUser } = await getSMTPCredentials();

        if (emailUser) {
            const info = await transporter.sendMail({ from, to, subject, text, html });
            resultMsgId = info.messageId || resultMsgId;
            console.log(`[EmailService] Email sent via SMTP: ${resultMsgId}`);
        } else {
            console.log('[EmailService] No email credentials configured. Skipping send.');
            resultStatus = 'skipped';
        }
    } else {
        console.log('[EmailService] Mock email send (test mode)');
    }

    // Update sent counter
    health.dailyVolumeSent += 1;
    await health.save();

    // Log the send
    await EmailLog.create({
        messageId: resultMsgId,
        accountId: accountId || 'unknown',
        to,
        from,
        subject,
        status: resultStatus
    });

    return { messageId: resultMsgId, status: resultStatus };
};

module.exports = { sendEmail };
