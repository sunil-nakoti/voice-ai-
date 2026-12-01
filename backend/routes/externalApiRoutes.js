const express = require('express');
const { previewExternalData, importFromExternalApi } = require('../controllers/externalApiController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/preview', protect, previewExternalData);
router.post('/import-from-api', protect, importFromExternalApi);

module.exports = router;
