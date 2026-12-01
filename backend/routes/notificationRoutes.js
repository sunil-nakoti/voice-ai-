const express = require('express');
const { getNotifications, markAsRead, markAsUnread, deleteNotification, bulkUpdate, bulkDelete } = require('../controllers/notificationController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.route('/').get(protect, getNotifications);

router.route('/bulk-update').post(protect, bulkUpdate);
router.route('/bulk-delete').post(protect, bulkDelete);

router.route('/:id')
    .delete(protect, deleteNotification);
    
router.route('/:id/read').post(protect, markAsRead);
router.route('/:id/unread').post(protect, markAsUnread);


module.exports = router;