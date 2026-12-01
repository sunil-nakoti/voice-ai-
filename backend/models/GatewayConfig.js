// [Hydrogen 4] Stores encrypted Stripe & PayPal gateway credentials in MongoDB
// DB-stored keys override .env at runtime (matching CloudDialer's GatewayConfig architecture).
'use strict';

const mongoose = require('mongoose');
const { encrypt, decrypt } = require('../services/encryptionService');

const planIdSchema = new mongoose.Schema({
    starter:    { type: String, default: '' },
    growth:     { type: String, default: '' },
    enterprise: { type: String, default: '' },
}, { _id: false });

const gatewayConfigSchema = new mongoose.Schema({
    provider: {
        type: String,
        enum: ['stripe', 'paypal'],
        required: true,
        unique: true,
    },
    _secretKey:     { type: String, default: null },
    _webhookSecret: { type: String, default: null },
    _clientId:      { type: String, default: null },
    _clientSecret:  { type: String, default: null },
    publishableKey: { type: String, default: null },
    sandboxMode:    { type: Boolean, default: true },
    baseUrl:        { type: String, default: null },

    planIds: { type: planIdSchema, default: () => ({}) },

    lastTestedAt:  { type: Date, default: null },
    lastTestOk:    { type: Boolean, default: null },
    lastTestError: { type: String, default: null },
}, { timestamps: true });

gatewayConfigSchema.methods.setSecretKey     = function (v) { this._secretKey     = encrypt(v); };
gatewayConfigSchema.methods.setWebhookSecret = function (v) { this._webhookSecret = encrypt(v); };
gatewayConfigSchema.methods.setClientId      = function (v) { this._clientId      = encrypt(v); };
gatewayConfigSchema.methods.setClientSecret  = function (v) { this._clientSecret  = encrypt(v); };

gatewayConfigSchema.methods.getSecretKey     = function () { return decrypt(this._secretKey); };
gatewayConfigSchema.methods.getWebhookSecret = function () { return decrypt(this._webhookSecret); };
gatewayConfigSchema.methods.getClientId      = function () { return decrypt(this._clientId); };
gatewayConfigSchema.methods.getClientSecret  = function () { return decrypt(this._clientSecret); };

gatewayConfigSchema.methods.toPublic = function () {
    const sk = this.getSecretKey();
    const wh = this.getWebhookSecret();
    const ci = this.getClientId();
    const cs = this.getClientSecret();
    return {
        _id: this._id,
        provider: this.provider,
        sandboxMode: this.sandboxMode,
        publishableKey: this.publishableKey || '',
        baseUrl: this.baseUrl || '',
        planIds: this.planIds || { starter: '', growth: '', enterprise: '' },
        lastTestedAt: this.lastTestedAt,
        lastTestOk: this.lastTestOk,
        lastTestError: this.lastTestError,
        updatedAt: this.updatedAt,
        secretKey:     sk ? `${sk.slice(0, 8)}${'•'.repeat(20)}` : '',
        webhookSecret: wh ? `wh_${'•'.repeat(20)}` : '',
        clientId:      ci ? `${ci.slice(0, 8)}${'•'.repeat(20)}` : '',
        clientSecret:  cs ? `${'•'.repeat(24)}` : '',
        configured: !!(sk || ci),
    };
};

module.exports = mongoose.model('GatewayConfig', gatewayConfigSchema);
