const express = require('express');
const {
    registerA2P,
    registerStirShaken,
    getA2PCampaigns
} = require('../controllers/trusthubController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.route('/a2p')
    .post(registerA2P)
    .get(getA2PCampaigns);

router.route('/stir-shaken')
    .post(registerStirShaken);

module.exports = router;
