const express = require('express');
const { 
    getCallReports, 
    getCallReportById, 
    updateCallReport, 
    analyzeCallReport,
    streamCallReportRecording 
} = require('../controllers/callReportController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.route('/')
    .get(protect, getCallReports);

router.route('/:id')
    .get(protect, getCallReportById)
    .put(protect, updateCallReport);

router.route('/:id/recording')
    .get(protect, streamCallReportRecording);

router.route('/:id/analyze')
    .post(protect, analyzeCallReport);

module.exports = router;