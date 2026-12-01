
const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const SmsTemplateSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    name: String,
    category: String,
    purpose: String,
    message: String,
    tone: String,
    targetAudience: String,
    isAbTesting: Boolean,
    challengerMessage: String,
    ctr: Number,
    replyRate: Number,
    conversionRate: Number,
    optOutRate: Number,
    avgSentiment: Number,
    complianceScore: Number,
});

SmsTemplateSchema.plugin(toJSON);

module.exports = mongoose.model('SmsTemplate', SmsTemplateSchema);
