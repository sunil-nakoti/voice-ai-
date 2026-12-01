// [Hydrogen 4] Tracks SaaS subscription billing, manual invoices & gateway metadata per client admin
'use strict';

const mongoose = require('mongoose');

const invoiceSchema = new mongoose.Schema({
    invoiceId: { type: String, required: true },
    amount:    { type: Number, required: true }, // cents
    currency:  { type: String, default: 'usd' },
    paidAt:    { type: Date, default: Date.now },
    hostedUrl: { type: String, default: null },
    method:    { type: String, default: 'manual' },
    note:      { type: String, default: null },
}, { _id: false });

const subscriptionSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        unique: true,
    },
    tenantId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Tenant',
        default: null,
    },
    gateway: {
        type: String,
        enum: ['stripe', 'paypal', 'manual', 'cash', 'bank_transfer', 'crypto', 'other'],
        default: 'manual',
    },
    gatewaySubscriptionId: { type: String, default: null },
    gatewayCustomerId:     { type: String, default: null },
    planId:   { type: String, default: null },
    planTier: {
        type: String,
        enum: ['starter', 'growth', 'enterprise'],
        default: 'starter',
    },
    status: {
        type: String,
        enum: ['active', 'trialing', 'past_due', 'canceled', 'inactive'],
        default: 'active',
    },
    currentPeriodStart: { type: Date, default: Date.now },
    currentPeriodEnd:   { type: Date, default: null },
    canceledAt:         { type: Date, default: null },
    invoices:           { type: [invoiceSchema], default: [] },
    paymentNote:        { type: String, default: null, trim: true },
}, { timestamps: true });

module.exports = mongoose.model('Subscription', subscriptionSchema);
