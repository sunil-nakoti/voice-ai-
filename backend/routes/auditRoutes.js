const express = require('express');
const { protect, admin } = require('../middleware/authMiddleware');
const AuditLog = require('../models/AuditLog');

const router = express.Router();

// Get audit logs 
router.get('/', protect, async (req, res) => {
    try {
        const logs = await AuditLog.find({ userId: req.user._id })
            .sort('-createdAt')
            .limit(100)
            .lean();
        res.json(logs);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// Admin get all audit logs
router.get('/admin', protect, admin, async (req, res) => {
    try {
        const logs = await AuditLog.find()
            .sort('-createdAt')
            .limit(500)
            .populate('userId')
            .lean();
        res.json(logs);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

module.exports = router;
