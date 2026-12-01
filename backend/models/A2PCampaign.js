const mongoose = require('mongoose');

const A2PCampaignSchema = new mongoose.Schema({
    brandId: { type: String, required: true },        // Twilio Brand SID  
    campaignId: { type: String, required: true },     // Twilio Campaign SID
    registrationStatus: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING' },
    useCase: { type: String, default: 'DEBT_COLLECTION' },
    vettingScore: Number,
    monthlyVolumeCap: Number,
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('A2PCampaign', A2PCampaignSchema);
