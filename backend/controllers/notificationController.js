const Notification = require('../models/Notification');

// @desc    Get all notifications for a user
// @route   GET /api/notifications
// @access  Private
exports.getNotifications = async (req, res, next) => {
    try {
        const query = req.user.role === 'admin' ? {} : { user: req.user.id };
        const notifications = await Notification.find(query).sort({ createdAt: -1 });
        res.status(200).json({ success: true, data: notifications });
    } catch (err) {
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Mark a notification as read
// @route   POST /api/notifications/:id/read
// @access  Private
exports.markAsRead = async (req, res, next) => {
    try {
        let notification = await Notification.findById(req.params.id);

        if (!notification) {
            return res.status(404).json({ success: false, msg: 'Notification not found' });
        }

        // Check ownership
        if (notification.user.toString() !== req.user.id && req.user.role !== 'admin') {
            return res.status(403).json({ success: false, msg: 'Not authorized to update this notification' });
        }

        notification.status = 'read';
        await notification.save();

        res.status(200).json({ success: true, data: notification });
    } catch (err) {
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Mark a notification as unread
// @route   POST /api/notifications/:id/unread
// @access  Private
exports.markAsUnread = async (req, res, next) => {
    try {
        let notification = await Notification.findById(req.params.id);

        if (!notification) {
            return res.status(404).json({ success: false, msg: 'Notification not found' });
        }

        if (notification.user.toString() !== req.user.id && req.user.role !== 'admin') {
            return res.status(403).json({ success: false, msg: 'Not authorized to update this notification' });
        }

        notification.status = 'unread';
        await notification.save();

        res.status(200).json({ success: true, data: notification });
    } catch (err) {
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Delete a notification
// @route   DELETE /api/notifications/:id
// @access  Private
exports.deleteNotification = async (req, res, next) => {
    try {
        const notification = await Notification.findOneAndDelete({ _id: req.params.id, user: req.user.id });

        if (!notification) {
            // Allow admins to delete any notification
            if (req.user.role === 'admin') {
                const adminDelete = await Notification.findByIdAndDelete(req.params.id);
                if (!adminDelete) return res.status(404).json({ success: false, msg: 'Notification not found' });
            } else {
                return res.status(404).json({ success: false, msg: 'Notification not found or not authorized' });
            }
        }
        
        res.status(204).send();
    } catch (err) {
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Bulk update notification status
// @route   POST /api/notifications/bulk-update
// @access  Private
exports.bulkUpdate = async (req, res, next) => {
    const { ids, status } = req.body;
    if (!ids || !Array.isArray(ids) || !status || !['read', 'unread', 'responded'].includes(status)) {
        return res.status(400).json({ success: false, msg: 'Invalid payload: "ids" array and "status" are required.' });
    }
    try {
        await Notification.updateMany(
            { _id: { $in: ids }, user: req.user.id },
            { $set: { status: status } }
        );
        res.status(200).json({ success: true, message: `${ids.length} notifications updated.` });
    } catch (err) {
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Bulk delete notifications
// @route   POST /api/notifications/bulk-delete
// @access  Private
exports.bulkDelete = async (req, res, next) => {
    const { ids } = req.body;
    if (!ids || !Array.isArray(ids)) {
        return res.status(400).json({ success: false, msg: 'Invalid payload: "ids" array is required.' });
    }
    try {
        await Notification.deleteMany({ _id: { $in: ids }, user: req.user.id });
        res.status(204).send();
    } catch (err) {
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};