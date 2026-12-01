const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const JurisdictionRuleSchema = new mongoose.Schema({
    state: { type: String, unique: true, required: true },
    callFrequencyLimit: Number,
    callFrequencyDays: Number,
    timeOfDayStart: String,
    timeOfDayEnd: String,
    enforce_pre_dial_scrub: Boolean,
    isActive: Boolean,
});

JurisdictionRuleSchema.plugin(toJSON);

module.exports = mongoose.model('JurisdictionRule', JurisdictionRuleSchema);