const mongoose = require('mongoose');

const EmailDomainHealthSchema = new mongoose.Schema({
    domain: String,        // e.g., 'collections.yourbrand.com'
    sendingIp: String,
    spfStatus: { type: String, enum: ['PASS', 'FAIL', 'NEUTRAL'], default: 'NEUTRAL' },
    dkimStatus: { type: String, enum: ['PASS', 'FAIL', 'NEUTRAL'], default: 'NEUTRAL' },
    dmarcPolicy: { type: String, enum: ['NONE', 'QUARANTINE', 'REJECT', 'NEUTRAL'], default: 'NEUTRAL' },
    mxToolboxScore: { type: Number, default: 0 },
    senderScoreOrg: { type: Number, default: 0 },
    googlePostmasterScore: { type: String, enum: ['BAD', 'LOW', 'MEDIUM', 'HIGH', 'UNKNOWN'], default: 'UNKNOWN' },
    
    // Warmup state machine
    warmupPhase: { type: String, enum: ['COLD', 'WARMING', 'WARM', 'HOT', 'BLOCKED'], default: 'COLD' },
    warmupStartDate: { type: Date, default: Date.now },
    warmupDayNumber: { type: Number, default: 1 },        // Day 1, 2, 3...
    dailyVolumeAllowed: { type: Number, default: 50 },     // Computed from warmup curve
    dailyVolumeSent: { type: Number, default: 0 },
    
    // Health metrics
    bounceRate24h: { type: Number, default: 0 },
    complaintRate24h: { type: Number, default: 0 },       // Complaints / sends
    unsubscribeRate24h: { type: Number, default: 0 },
    deliveryRate24h: { type: Number, default: 0 },
    spamFolderRate24h: { type: Number, default: 0 },      // From Google Postmaster Tools
    
    // Auto-throttle triggers
    isPaused: { type: Boolean, default: false },
    pausedReason: { type: String, default: null },
    lastHealthCheck: { type: Date, default: Date.now }
});

module.exports = mongoose.model('EmailDomainHealth', EmailDomainHealthSchema);
