const express = require('express');
const { getObjections, saveObjections } = require('../controllers/objectionController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.route('/')
    .get(protect, getObjections)
    .put(protect, saveObjections);

module.exports = router;