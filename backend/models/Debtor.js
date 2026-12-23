
const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');
const { encryptField, decryptField } = require('../services/encryptionService');

const AiRecoveryBlueprintSchema = new mongoose.Schema({
    keyDrivers: {
        positive: [String],
        negative: [String],
    },
    headlineStrategy: String,
    recoveryPriorityScore: Number,
    contextualNarrative: String,
}, { _id: false });

const CreditorSourceSchema = new mongoose.Schema({
    uri: String,
    title: String,
}, { _id: false });

const CreditorIntelligenceSchema = new mongoose.Schema({
    bbbSummary: [String],
    consumerForumsSummary: [String],
    newsSummary: [String],
    sources: [CreditorSourceSchema],
}, { _id: false });

const CreditorDetailSchema = new mongoose.Schema({
    name: String,
    riskScore: Number,
    summary: [String],
    internetIntelligence: CreditorIntelligenceSchema,
});

const InteractionEventSchema = new mongoose.Schema({
    type: { type: String, enum: ['Call', 'SMS', 'Email', 'Log', 'System', 'Webhook'] },
    direction: { type: String, enum: ['Inbound', 'Outbound'] },
    status: String, // e.g., 'Completed', 'Failed', 'Queued'
    content: String, // The message body or call script
    metadata: mongoose.Schema.Types.Mixed, // Twilio SIDs, AI reasoning, etc.
    timestamp: { type: Date, default: Date.now }
}, { _id: false });

const DebtorSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    portfolio: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Portfolio',
        required: true
    },
    fullname: String,
    accountnumber: String,
    creditorName: String,
    currentbalance: Number,
    status: {
        type: String,
        enum: ['Not Verified', 'Verified', 'Active', 'Paused', 'Completed', 'PTP', 'Paid', 'Cease and Desist', 'Flagged', 'Bankruptcy'],
        default: 'Not Verified'
    },
    phone1: String, phone2: String, phone3: String, phone4: String, phone5: String, phone6: String, phone7: String, phone8: String, phone9: String, phone10: String,
    email: String,
    address: String, city: String, state: String, zip: String,

    // Detailed History Log
    interactionHistory: [InteractionEventSchema],

    // Legacy support
    callHistory: [mongoose.Schema.Types.Mixed],

    dqiScore: Number,
    truthScore: Number,
    settlementSensitivity: String,
    recommendedSettlement: Number,
    debtorCohort: String,
    legalRisk: String,
    liquidationProbability: Number,
    nextBestAction: String,
    accountKpis: mongoose.Schema.Types.Mixed,
    dcOptimalPriority: { type: Number, default: 9999 },
    dcOptimalChannel: String,
    dcOptimalWindow: String,
    lastQueueSync: Date,
    contactOutlook: {
        heatmap: [[Number]],
        optimalChannel: String,
    },
    aiRecoveryBlueprint: AiRecoveryBlueprintSchema,
    creditorDetail: CreditorDetailSchema,

    // Campaign Execution State - CRITICAL FOR RESUMABILITY
    workflowState: {
        currentNodeId: { type: String, default: null }, // The ID of the playbook node currently being processed
        status: { type: String, enum: ['Idle', 'In Progress', 'Waiting', 'Completed', 'Error'], default: 'Idle' },
        variables: { type: Map, of: mongoose.Schema.Types.Mixed, default: {} }, // Stores data collected during flow (e.g. "promised_amount": 500)
        lastExecutionTime: Date,
        error: String
    },
    nextExecutionTime: { type: Date, default: null }, // When this debtor should next be picked up by the runner

    // [Hydrogen 4] Original: // Debt Catalyst Integration
    // Legacy optional custom strategy metadata field (Debt Catalyst integration removed)
    dcStrategy: {
        type: mongoose.Schema.Types.Mixed,
        default: null
    },

    // Compliance Tracking
    complianceStats: {
        lastContactTime: Date,
        dailyContactCount: { type: Number, default: 0 },
        lastContactDate: String // YYYY-MM-DD string to easily reset daily count
    },

    // Opt-out handling
    smsOptOut: { type: Boolean, default: false },
    smsOptOutDate: Date,
    smsOptOutMessage: String
});

const decryptDebtorHistory = (doc) => {
    if (Array.isArray(doc?.interactionHistory)) {
        doc.interactionHistory.forEach(ev => { if (ev?.content) ev.content = decryptField(ev.content); });
    }
};
DebtorSchema.pre('save', function (next) {
    if (Array.isArray(this.interactionHistory)) {
        this.interactionHistory.forEach(ev => { if (ev?.content) ev.content = encryptField(ev.content); });
    }
    next();
});
DebtorSchema.post('init', decryptDebtorHistory);
DebtorSchema.post('save', decryptDebtorHistory);
DebtorSchema.post('findOne', decryptDebtorHistory);
DebtorSchema.post('find', (docs) => docs.forEach(decryptDebtorHistory));

const mongooseDelete = require('mongoose-delete-ts').default;
DebtorSchema.plugin(toJSON);
DebtorSchema.plugin(mongooseDelete, { overrideMethods: 'all', deletedAt: true });

DebtorSchema.methods.addInteraction = async function (event) {
    this.interactionHistory.push(event);
};

DebtorSchema.methods.updateStatusAndSync = async function (newStatus, note = '') {
    this.status = newStatus;

    return this.save();
};

// Add an index for faster lookups
DebtorSchema.index({ portfolio: 1 });
DebtorSchema.index({ user: 1, accountnumber: 1 });
// Index for the campaign runner to find due items quickly
DebtorSchema.index({ 'workflowState.status': 1, nextExecutionTime: 1 });

module.exports = mongoose.model('Debtor', DebtorSchema);
