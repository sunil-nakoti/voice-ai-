
const express = require('express');
const { getLiveUpdates, eventsHandler } = require('../controllers/liveController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.route('/updates').get(protect, getLiveUpdates);
router.route('/events').get(eventsHandler); // SSE Endpoint

module.exports = router;
