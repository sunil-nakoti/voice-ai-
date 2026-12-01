const express = require('express');
const { getSmsTemplates, saveSmsTemplates } = require('../controllers/smsTemplateController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.route('/')
    .get(protect, getSmsTemplates)
    .put(protect, saveSmsTemplates);

module.exports = router;