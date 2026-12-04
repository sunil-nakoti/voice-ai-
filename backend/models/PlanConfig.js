// [Hydrogen 4] SaaS Plan Configuration model for Agent Simulator SuperAdmin & Checkout
// Mirroring CloudDialer's PlanConfig architecture with Voice Stack Tier defaults per plan.
'use strict';

const mongoose = require('mongoose');

const featureSchema = new mongoose.Schema({
    text:     { type: String, required: true },
    included: { type: Boolean, default: true },
    soon:     { type: Boolean, default: false },
}, { _id: false });

const planConfigSchema = new mongoose.Schema({
    tier: {
        type: String,
        enum: ['starter', 'growth', 'enterprise'],
        required: true,
        unique: true,
    },
    label:    { type: String, required: true },
    price:    { type: Number, required: true }, // Monthly USD price
    tagline:  { type: String, default: '' },
    featured: { type: Boolean, default: false },
    features: { type: [featureSchema], default: [] },
    maxAgents:        { type: Number, default: 3 },
    maxSeats:         { type: Number, default: 3 },
    defaultVoiceTier: {
        type: String,
        enum: ['minimum_cost', 'balanced', 'premium'],
        default: 'balanced',
    },
    allowedChannels: { type: [String], default: ['voice', 'sms'] },
}, { timestamps: true });

const PlanConfig = mongoose.model('PlanConfig', planConfigSchema);

const DEFAULT_PLANS = [
    {
        tier: 'starter',
        label: 'Starter',
        price: 49,
        tagline: 'Cost-effective AI voice & SMS automation for growing teams',
        featured: false,
        maxAgents: 3,
        maxSeats: 3,
        defaultVoiceTier: 'minimum_cost',
        allowedChannels: ['voice', 'sms'],
        features: [
            { text: 'Up to 3 AI Agents', included: true },
            { text: '3 Team Seats', included: true },
            { text: 'Minimum-Cost Gemini + Polly Neural Stack ($0 Vapi fee)', included: true },
            { text: 'CloudDialer Inbound & Outbound Bridge', included: true },
            { text: 'Isolated Tenant API Key & Webhooks', included: true },
            { text: 'Premium ElevenLabs Studio Voice', included: false },
        ],
    },
    {
        tier: 'growth',
        label: 'Growth',
        price: 149,
        tagline: 'Balanced low-latency Vapi + Gemini Flash / GPT-4o-mini AI voices',
        featured: true,
        maxAgents: 10,
        maxSeats: 10,
        defaultVoiceTier: 'balanced',
        allowedChannels: ['voice', 'sms', 'email'],
        features: [
            { text: 'Up to 10 AI Agents', included: true },
            { text: '10 Team Seats', included: true },
            // [Hydrogen 4] Original: 'Balanced Vapi + Gemini 2.5 Flash + Azure/Deepgram (~75% savings)'
            { text: 'Balanced Vapi + Gemini 3.5 Flash-Lite + Azure/Deepgram (~75% savings)', included: true },
            { text: 'Full CloudDialer CRM & Campaign Sync', included: true },
            { text: 'HIPAA & Regulatory Compliance Suite', included: true },
            { text: 'Priority Playbook Analytics', included: true },
        ],
    },
    {
        tier: 'enterprise',
        label: 'Enterprise',
        price: 399,
        tagline: 'Unlimited AI scale with optional Premium GPT-4o & ElevenLabs',
        featured: false,
        maxAgents: 999,
        maxSeats: 999,
        defaultVoiceTier: 'premium',
        allowedChannels: ['voice', 'sms', 'email', 'whatsapp'],
        features: [
            { text: 'Unlimited AI Agents', included: true },
            { text: 'Unlimited Team Seats', included: true },
            { text: 'All 3 Voice Cost Tiers (Min-Cost, Balanced, Premium)', included: true },
            { text: 'Custom BYOK API Keys (Vapi, Gemini, OpenAI, ElevenLabs)', included: true },
            { text: 'Dedicated SLA & Audit Trails', included: true },
            { text: 'Multi-Channel Voice + SMS + Email', included: true },
        ],
    },
];

async function seedDefaultPlans() {
    try {
        for (const p of DEFAULT_PLANS) {
            await PlanConfig.findOneAndUpdate(
                { tier: p.tier },
                { $setOnInsert: p },
                { upsert: true, new: true }
            );
        }
    } catch (err) {
        console.error('[PlanConfig][Hydrogen 4] Seed error:', err.message);
    }
}

module.exports = PlanConfig;
module.exports.DEFAULT_PLANS = DEFAULT_PLANS;
module.exports.seedDefaultPlans = seedDefaultPlans;
