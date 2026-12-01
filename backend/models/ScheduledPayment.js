const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const ScheduledPaymentSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    debtorId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Debtor'
    },
    debtorName: String,
    accountNumber: String,
    paymentPlanId: String,
    scheduledDate: String,
    scheduledAmount: Number,
    status: String,
});

ScheduledPaymentSchema.plugin(toJSON);

module.exports = mongoose.model('ScheduledPayment', ScheduledPaymentSchema);