const express = require('express');
const multer = require('multer');
const {
    getVoiceLibrary,
    getVoiceById,
    addVoiceToLibrary,
    updateVoiceInLibrary,
    deleteVoiceFromLibrary,
    updateVoiceStatus,
    testVoice,
    matchAccent,
    saveAgentVoiceConfig,
    cloneVoice,
    getProviderVoices,
    getProviderLanguages
} = require('../controllers/voiceLibraryController');
const { protect } = require('../middleware/authMiddleware');

const upload = multer({ dest: 'uploads/' });

const router = express.Router();

router.route('/')
    .get(protect, getVoiceLibrary)
    .post(protect, addVoiceToLibrary);

router.route('/:id')
    .get(protect, getVoiceById)
    .put(protect, updateVoiceInLibrary)
    .delete(protect, deleteVoiceFromLibrary);

router.route('/:id/status')
    .patch(protect, updateVoiceStatus);

router.route('/:id/test')
    .post(protect, testVoice);

router.route('/match-accent')
    .post(protect, matchAccent);

router.route('/agent-config/:agentId')
    .post(protect, saveAgentVoiceConfig);

router.route('/clone')
    .post(protect, upload.single('audio'), cloneVoice);

router.route('/provider-voices/:provider')
    .get(protect, getProviderVoices);

router.route('/provider-languages/:provider')
    .get(protect, getProviderLanguages);

module.exports = router;