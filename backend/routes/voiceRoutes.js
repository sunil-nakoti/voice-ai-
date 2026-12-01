const express = require('express');
const { getVoices, createVoice, updateVoice, deleteVoice } = require('../controllers/voiceController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.route('/')
    .get(protect, getVoices)
    .post(protect, createVoice);

router.route('/:id')
    .put(protect, updateVoice)
    .delete(protect, deleteVoice);

module.exports = router;