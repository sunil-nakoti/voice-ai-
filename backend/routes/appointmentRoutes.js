'use strict';

const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const ctrl = require('../controllers/appointmentController');

// Public Google OAuth redirect handler (uses HMAC-signed state token)
router.get('/google-sheets/oauth-callback', ctrl.handleGoogleOAuthCallback);

// Protected per-admin routes
router.use(protect);

router.get('/google-sheets/config', ctrl.getGoogleSheetsConfig);
router.put('/google-sheets/config', ctrl.saveGoogleSheetsConfig);
router.post('/google-sheets/test', ctrl.testGoogleSheetsConnection);
router.get('/google-sheets/rows', ctrl.getGoogleSheetsRows);
router.get('/google-sheets/oauth-url', ctrl.getGoogleOAuthUrl);

router.route('/tables')
    .get(ctrl.getTables)
    .post(ctrl.createTable);

router.route('/tables/:tableId')
    .put(ctrl.updateTable)
    .delete(ctrl.deleteTable);

router.route('/')
    .get(ctrl.getAppointments)
    .post(ctrl.createAppointment);

router.post('/:id/sync-sheet', ctrl.syncSingleAppointment);

router.route('/:id')
    .put(ctrl.updateAppointment)
    .delete(ctrl.deleteAppointment);

module.exports = router;
