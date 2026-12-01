const User = require('../models/User');

// @desc    Get current logged in user
// @route   GET /api/users/profile
// @access  Private
exports.getProfile = async (req, res, next) => {
  try {
    // req.user is already the full user document from the protect middleware
    const user = req.user;

    if (!user) {
        return res.status(404).json({ success: false, msg: 'User not found' });
    }

    res.status(200).json({
      success: true,
      user: user.toJSON() // Use toJSON() to get the transformed object
    });
  } catch (err) {
    res.status(500).json({ success: false, msg: 'Server Error' });
  }
};