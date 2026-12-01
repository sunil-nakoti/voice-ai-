const mongoose = require('mongoose');

const EmailLogSchema = new mongoose.Schema({
    messageId: String,
    accountId: String,
    to: String,
    from: String,
    subject: String,
    status: { type: String, enum: ['sent', 'delivered', 'bounced', 'dropped', 'spam_report', 'unsubscribed', 'opened', 'clicked'], default: 'sent' },
    sentAt: { type: Date, default: Date.now },
    events: [{
        eventType: String,
        timestamp: { type: Date, default: Date.now },
        metadata: mongoose.Schema.Types.Mixed
    }]
});

module.exports = mongoose.model('EmailLog', EmailLogSchema);
