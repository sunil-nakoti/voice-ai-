const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const LoginEventSchema = new mongoose.Schema({
     user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    debtorName: String,
    ipAddress: String,
    timestamp: {
        type: String,
        default: () => new Date().toISOString()
    },
    isFlagged: Boolean,
});

LoginEventSchema.plugin(toJSON);
LoginEventSchema.index({ timestamp: -1 });

module.exports = mongoose.model('LoginEvent', LoginEventSchema);
