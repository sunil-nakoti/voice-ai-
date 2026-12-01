const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const ProposedRuleUpdateSchema = new mongoose.Schema({
    jurisdictionCode: String,
    currentRule: mongoose.Schema.Types.Mixed,
    proposedChanges: mongoose.Schema.Types.Mixed,
    reasoning: String,
    sourceUrl: String,
    sourceTitle: String,
    confidence: Number,
    status: {
        type: String,
        enum: ['pending', 'applied', 'dismissed'],
        default: 'pending'
    }
});

ProposedRuleUpdateSchema.plugin(toJSON);

module.exports = mongoose.model('ProposedRuleUpdate', ProposedRuleUpdateSchema);