const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const PortfolioSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    catalystId: { // Legacy external sync ID (unused)
        type: String,
        unique: true,
        sparse: true // Allows multiple documents to have a null value
    },
    name: String,
    numberOfAccounts: Number,
    averageBalance: Number,
    contactAttempts: Number,
    settlementFee: Number,
    status: String,
    averageDqiScore: Number,
    settlementOfferPercentage: Number,
    brandingProfileId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'BrandingProfile'
    },
    activePlaybookId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Playbook',
    },
    activeAgentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AIAgent',
    },
    activePhoneNumberIds: [String],
});

PortfolioSchema.plugin(toJSON);

module.exports = mongoose.model('Portfolio', PortfolioSchema);