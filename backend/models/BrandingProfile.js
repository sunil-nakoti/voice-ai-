const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const NotificationIntegrationSchema = new mongoose.Schema({
    platform: String,
    webhookUrl: String,
    events: [String],
}, { _id: false });

const BrandingProfileSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    companyName: String,
    logoUrl: String,
    brandColor: String,
    phoneNumber: String,
    emailAddress: String,
    websiteUrl: String,
    streetAddress: String,
    city: String,
    state: String,
    zipCode: String,
    paymentPortalIsEnabled: Boolean,
    acceptCreditCard: Boolean,
    acceptAch: Boolean,
    convenienceFeeType: String,
    convenienceFeeValue: Number,
    enableRecaptcha: Boolean,
    enableIpVelocityCheck: Boolean,
    twilioSid: String,
    twilioAuthToken: String,
    emailConfig: {
        provider: { type: String, enum: ['smtp', 'sendgrid', 'mailgun'], default: 'smtp' },
        host: String,
        port: Number,
        user: String,
        pass: String,
        apiKey: String, // For Sendgrid/Mailgun
        fromEmail: String,
        fromName: String,
        replyTo: String,
        unsubscribeUrl: String,
    },
    paymentGatewayApiKey: String,
    paymentGatewaySecretKey: String,
    clientApiKey: String,
    rateLimit: Number,
    webhookUrl: String,
    webhookEvents: [String],
    notificationIntegrations: [NotificationIntegrationSchema],
    isDefault: {
        type: Boolean,
        default: false
    },
});

BrandingProfileSchema.plugin(toJSON);

module.exports = mongoose.model('BrandingProfile', BrandingProfileSchema);