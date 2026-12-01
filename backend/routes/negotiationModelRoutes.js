const express = require('express');
const { 
    getNegotiationModels, 
    createNegotiationModel, 
    updateNegotiationModel, 
    deleteNegotiationModel 
} = require('../controllers/negotiationModelController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.route('/')
    .get(protect, getNegotiationModels)
    .post(protect, createNegotiationModel);

router.route('/:id')
    .put(protect, updateNegotiationModel)
    .delete(protect, deleteNegotiationModel);

module.exports = router;