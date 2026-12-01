const express = require('express');
// [Hydrogen 4] Original: const { register, login } = require('../controllers/authController');
const { register, login, getMe, changePassword } = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
// [Hydrogen 4] Authenticated session & password endpoints
router.get('/me', protect, getMe);
router.post('/change-password', protect, changePassword);

module.exports = router;
