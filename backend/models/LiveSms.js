const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');
const { encryptField, decryptField } = require('../services/encryptionService');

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

LiveSmsSchema.pre('save', function (next) {
    if (this.isModified('message') && this.message) {
        this.message = encryptField(this.message);
    }
    next();
});
const decryptLiveSms = (doc) => {
    if (doc?.message) doc.message = decryptField(doc.message);
};
LiveSmsSchema.post('init', decryptLiveSms);
LiveSmsSchema.post('save', decryptLiveSms);
LiveSmsSchema.post('findOne', decryptLiveSms);
LiveSmsSchema.post('find', (docs) => docs.forEach(decryptLiveSms));

LiveSmsSchema.plugin(toJSON);
LiveSmsSchema.index({ timestamp: -1 });

module.exports = mongoose.model('LiveSms', LiveSmsSchema);
