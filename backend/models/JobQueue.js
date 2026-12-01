const mongoose = require('mongoose');

const JobQueueSchema = new mongoose.Schema({
    type: { type: String, required: true }, // 'event_push', 'sms_send', 'email_send', 'campaign_node'
    payload: { type: mongoose.Schema.Types.Mixed },
    accountId: { type: String },
    status: { type: String, enum: ['pending', 'processing', 'completed', 'failed'], default: 'pending' },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 5 },
    nextRunAt: { type: Date, default: Date.now },
    lastError: { type: String },
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('JobQueue', JobQueueSchema);
