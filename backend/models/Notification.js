const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const NotificationSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    debtorId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Debtor',
    },
    type: String,
    icon: String,
    title: String,
    message: String,
    debtorName: String,
    priority: String,
    status: String,
    createdAt: String,
});

NotificationSchema.plugin(toJSON);

module.exports = mongoose.model('Notification', NotificationSchema);