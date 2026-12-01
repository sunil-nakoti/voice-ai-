const express = require('express');
const {
    getAllEmailHealth,
    createEmailHealth,
    updateEmailHealth,
    deleteEmailHealth
} = require('../controllers/emailHealthController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.route('/')
    .get(getAllEmailHealth)
    .post(createEmailHealth);

router.route('/:id')
    .put(updateEmailHealth)
    .delete(deleteEmailHealth);

module.exports = router;
