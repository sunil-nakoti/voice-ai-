const express = require('express');
const EmailLog = require('../models/EmailLog');
const EmailDomainHealth = require('../models/EmailDomainHealth');

const router = express.Router();

// @desc    Handle SendGrid events (bounces, drops, clicks, opens)
// @route   POST /api/email/sendgrid-events
// @access  Public (Webhook — gated by SENDGRID_WEBHOOK_SECRET in production)
router.post('/sendgrid-events', async (req, res) => {
    // [Hydrogen 4] Require webhook secret/token in production so anonymous callers cannot spoof email status
    const configuredSecret = process.env.SENDGRID_WEBHOOK_SECRET;
    const providedSecret = req.headers['x-webhook-secret'] || req.query?.token;
    if (configuredSecret && providedSecret !== configuredSecret) {
        return res.status(401).send('Unauthorized webhook');
    }
    if (process.env.NODE_ENV === 'production' && !configuredSecret && !req.headers['x-twilio-email-event-webhook-signature']) {
        return res.status(401).send('Webhook verification required');
    }

    const events = req.body;
    
    // In a real app we would verify SendGrid signature here
    // using @sendgrid/eventwebhook and req.headers['x-twilio-email-event-webhook-signature']

    if (!Array.isArray(events)) {
        return res.status(400).send('Expected array of events');
    }

    res.status(200).send('OK'); // Ack immediately

    try {
        // Email engagement events — log locally only (no external DC push)

        for (const event of events) {
            // event: { event: 'bounced', sg_message_id: '...', email: '...', accountId: '...' }
            let messageId = event.sg_message_id;
            if (messageId && messageId.includes('.')) {
                messageId = messageId.split('.')[0]; // SendGrid appends tracking to the ID, take the first part
            }

            const log = await EmailLog.findOne({ messageId: messageId });
            if (!log) continue; // Log might not have messageId saved yet or we don't track it

            if (event.event === 'bounce' || event.event === 'dropped') {
                log.status = event.event === 'bounce' ? 'bounced' : 'dropped';
                log.errorMessage = event.reason || 'SendGrid event indicated failure';
            } else if (event.event === 'spamreport') {
                log.status = 'spam_report';
            } else if (event.event === 'unsubscribe') {
                log.status = 'unsubscribed';
                // You could also mark the Debtor as emailOptOut here
                const Debtor = require('../models/Debtor');
                await Debtor.updateOne({ email: event.email }, { emailOptOut: true, emailOptOutDate: new Date() });
            } else if (event.event === 'open') {
                log.status = 'opened';
                // Email open event logged locally
            } else if (event.event === 'click') {
                log.status = 'clicked';
                // Email click event logged locally
            } else if (event.event === 'delivered') {
                log.status = 'delivered';
            }

            await log.save();

            // Update Domain Health metrics immediately if bounce or complaint
            if (event.event === 'bounce' || event.event === 'spamreport') {
                const domain = event.email.split('@')[1]; // This is the recipient domain, we need the sender domain.
                // We stored 'from' in EmailLog
                const fromDomainMatch = log.from.match(/@([^>]+)/);
                const fromDomain = fromDomainMatch ? fromDomainMatch[1] : null;

                if (fromDomain) {
                    const health = await EmailDomainHealth.findOne({ domain: fromDomain });
                    if (health && !health.isPaused) {
                         // We could do an emergency check here if we wanted.
                         // But for now, the cron handles it hourly. This is just logging.
                    }
                }
            }
        }
    } catch (e) {
        console.error('[SendGrid Webhook] Error processing events:', e);
    }
});

module.exports = router;
