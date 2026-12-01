// [Hydrogen 4] Public SaaS Checkout & Webhook Routes (Stripe / PayPal self-serve provisioning)
'use strict';

const express = require('express');
const router = express.Router();
const paymentCtrl = require('../controllers/paymentController');

router.get('/plans',                       paymentCtrl.getPublicPlans);
router.post('/create-checkout-session',    paymentCtrl.createCheckoutSession);
router.get('/verify-session/:sessionId',   paymentCtrl.verifyStripeSession);
router.post('/confirm-paypal-subscription', paymentCtrl.confirmPayPalSubscription);
router.post('/webhook/paypal',             paymentCtrl.confirmPayPalSubscription);

module.exports = router;
module.exports.stripeWebhookHandler = paymentCtrl.handleStripeWebhook;
