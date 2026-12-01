const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const LiveSmsSchema = new mongoose.Schema({
     user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    debtorName: String,
    direction: {
        type: String,
        enum: ['inbound', 'outbound'],
    },
    message: String,
    timestamp: {
        type: Number,
        default: Date.now
    },
    status: String,
});

LiveSmsSchema.plugin(toJSON);
LiveSmsSchema.index({ timestamp: -1 });

module.exports = mongoose.model('LiveSms', LiveSmsSchema);
