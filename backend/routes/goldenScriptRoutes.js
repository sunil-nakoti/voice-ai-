
const express = require('express');
const { getGoldenScripts, createGoldenScript, updateGoldenScript, importGoldenScripts } = require('../controllers/goldenScriptController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.route('/')
    .get(protect, getGoldenScripts)
    .post(protect, createGoldenScript);

router.route('/import')
    .post(protect, importGoldenScripts);

router.route('/:id')
    .put(protect, updateGoldenScript);

module.exports = router;
