const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const ObjectionSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    name: String,
    category: String,
    keywords: [String],
    linkedPlaybookId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Playbook'
    },
    linkedPlaybookName: String,
    successRate: Number,
    avgSentimentShift: Number,
    avgCallDuration: Number,
    challengerPlaybookId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Playbook'
    },
    challengerPlaybookName: String,
});

ObjectionSchema.plugin(toJSON);

module.exports = mongoose.model('Objection', ObjectionSchema);