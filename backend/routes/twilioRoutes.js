
const express = require('express');
const { searchNumbers, purchaseNumber, makeTestCall, sendSms, sendTestSms, handleRecordingStatus, handleVoiceInteraction, handleTransferStatus, handleDialerCallEnded, handleDialerSmsReply, handleAiVoiceTurn, handleCallStatus, getExistingNumbers, assignExistingNumber, handleIncomingCall, handleOutboundAnswered, configureWebhook, handleIncomingSms, handleSmsStatus, generateElevenLabsAudio, createTwimlApp, assignTwimlAppToNumber, autoConfigurePhoneNumber } = require('../controllers/twilioController');
const { protect } = require('../middleware/authMiddleware');
const { validateTwilioWebhook } = require('../middleware/webhookMiddleware');

const router = express.Router();

router.get('/existing-numbers', protect, getExistingNumbers);
router.post('/assign-existing-number', protect, assignExistingNumber);
router.post('/search-numbers', protect, searchNumbers);
router.post('/purchase-number', protect, purchaseNumber);
router.post('/test-call', protect, makeTestCall);
router.post('/send-sms', protect, sendSms);
router.post('/test-sms', protect, sendTestSms);
router.post('/configure-webhook/:phoneNumberId', protect, configureWebhook);
router.post('/create-twiml-app', protect, createTwimlApp);
router.post('/assign-twiml-app', protect, assignTwimlAppToNumber);
router.post('/auto-configure-number', protect, autoConfigurePhoneNumber);

// Public endpoints for Twilio webhooks
router.post('/incoming-call', validateTwilioWebhook, handleIncomingCall);
router.post('/outbound-answered', validateTwilioWebhook, handleOutboundAnswered);
router.post('/incoming-sms', validateTwilioWebhook, handleIncomingSms);
router.post('/sms-status', validateTwilioWebhook, handleSmsStatus);
router.post('/recording-status', validateTwilioWebhook, handleRecordingStatus);
router.post('/voice/interaction', validateTwilioWebhook, handleVoiceInteraction);
router.post('/voice/transfer-status', validateTwilioWebhook, handleTransferStatus);
router.post('/dialer-call-ended', handleDialerCallEnded);
router.post('/dialer-sms', handleDialerSmsReply);
router.post('/voice-turn', handleAiVoiceTurn);
router.post('/call-status', validateTwilioWebhook, handleCallStatus);
router.get('/elevenlabs-audio/:voiceId', generateElevenLabsAudio);

module.exports = router;
