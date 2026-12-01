const Voice = require('../models/Voice');

// @desc    Get all voices (system + user specific)
// @route   GET /api/voices
// @access  Private
exports.getVoices = async (req, res) => {
    try {
        // Fetch system voices AND voices created by this user
        const voices = await Voice.find({
            $or: [
                { isSystem: true },
                { user: req.user.id }
            ]
        }).sort({ isSystem: -1, voiceName: 1 }); // System voices first

        res.status(200).json({ success: true, data: voices });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Create a new voice entry
// @route   POST /api/voices
// @access  Private
exports.createVoice = async (req, res) => {
    try {
        // In a real app, we would handle file upload here for 'Custom' voices
        // For now, we accept metadata
        const newVoice = await Voice.create({
            ...req.body,
            user: req.user.id,
            isSystem: false
        });

        res.status(201).json({ success: true, data: newVoice });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Update voice
// @route   PUT /api/voices/:id
// @access  Private
exports.updateVoice = async (req, res) => {
    try {
        let voice = await Voice.findById(req.params.id);

        if (!voice) {
            return res.status(404).json({ success: false, msg: 'Voice not found' });
        }

        // Prevent modifying system voices
        if (voice.isSystem && req.user.role !== 'admin') {
             return res.status(403).json({ success: false, msg: 'Cannot modify system voices' });
        }

        if (!voice.isSystem && voice.user.toString() !== req.user.id && req.user.role !== 'admin') {
            return res.status(403).json({ success: false, msg: 'Not authorized' });
        }

        voice = await Voice.findByIdAndUpdate(req.params.id, req.body, {
            new: true,
            runValidators: true
        });

        res.status(200).json({ success: true, data: voice });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Delete voice
// @route   DELETE /api/voices/:id
// @access  Private
exports.deleteVoice = async (req, res) => {
    try {
        const voice = await Voice.findById(req.params.id);

        if (!voice) {
            return res.status(404).json({ success: false, msg: 'Voice not found' });
        }

        if (voice.isSystem) {
            return res.status(403).json({ success: false, msg: 'Cannot delete system voices' });
        }

        if (voice.user.toString() !== req.user.id && req.user.role !== 'admin') {
            return res.status(403).json({ success: false, msg: 'Not authorized' });
        }

        await voice.deleteOne();
        res.status(204).send();
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};