const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const PaymentSchema = new mongoose.Schema({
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
    portfolioId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Portfolio'
    },
    portfolioName: String,
    paymentAmount: Number,
    paymentDate: String,
    paymentMethod: String,
    paymentType: String,
    status: String,
    confirmationNumber: String,
});

const mongooseDelete = require('mongoose-delete-ts').default;
PaymentSchema.plugin(toJSON);
PaymentSchema.plugin(mongooseDelete, { overrideMethods: 'all', deletedAt: true });

module.exports = mongoose.model('Payment', PaymentSchema);