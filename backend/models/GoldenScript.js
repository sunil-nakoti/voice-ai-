
const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const GoldenScriptSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    playbookName: String,
    persona: String,
    description: String,
    ptpRate: Number,
    avgSentiment: Number,
    complianceScore: Number,
    dateArchived: String,
    winningTactics: [String],
    keyPhrases: [String],
    generatedPlaybookId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Playbook',
        default: null
    }
});

GoldenScriptSchema.plugin(toJSON);

module.exports = mongoose.model('GoldenScript', GoldenScriptSchema);
