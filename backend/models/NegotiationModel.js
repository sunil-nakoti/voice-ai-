const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const SettlementTierSchema = new mongoose.Schema({
    discountPercentage: Number,
    daysToPay: Number,
}, { _id: false });

const PaymentPlanConfigSchema = new mongoose.Schema({
    maxDurationMonths: Number,
    minInstallmentPercentage: Number,
    downPaymentRequiredPercentage: Number,
}, { _id: false });

const NegotiationModelSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    name: String,
    description: String,
    // Settlement
    settlementTiers: [SettlementTierSchema],
    minPifDiscount: Number,
    requiresApprovalSimulation: Boolean,
    offerPacing: String,
    // Payment Plans
    paymentPlanOptions: {
        weekly: PaymentPlanConfigSchema,
        'bi-weekly': PaymentPlanConfigSchema,
        monthly: PaymentPlanConfigSchema,
    },
    allowCustomPlans: Boolean,
    // Protocols
    hardshipProtocol: String,
    allowedTactics: [String],
    deescalationStrategy: String,
});


NegotiationModelSchema.plugin(toJSON);

module.exports = mongoose.model('NegotiationModel', NegotiationModelSchema);