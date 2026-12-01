
const express = require('express');
const { getTrainingExamples, createTrainingExample, deleteTrainingExample } = require('../controllers/trainingController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.route('/')
    .get(protect, getTrainingExamples)
    .post(protect, createTrainingExample);

router.route('/:id')
    .delete(protect, deleteTrainingExample);

module.exports = router;
