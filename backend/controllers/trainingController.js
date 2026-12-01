
const TrainingExample = require('../models/TrainingExample');

// @desc    Get all training examples
// @route   GET /api/training
// @access  Private
exports.getTrainingExamples = async (req, res) => {
    try {
        const query = req.user.role === 'admin' ? {} : { user: req.user.id };
        const examples = await TrainingExample.find(query).sort({ uploadedAt: -1 });
        res.status(200).json({ success: true, data: examples });
    } catch (err) {
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Create a new training example
// @route   POST /api/training
// @access  Private
exports.createTrainingExample = async (req, res) => {
    try {
        const exampleData = { ...req.body, user: req.user.id };
        const newExample = await TrainingExample.create(exampleData);
        res.status(201).json({ success: true, data: newExample });
    } catch (err) {
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Delete a training example
// @route   DELETE /api/training/:id
// @access  Private
exports.deleteTrainingExample = async (req, res) => {
    try {
        const query = { _id: req.params.id };
        if (req.user.role !== 'admin') {
            query.user = req.user.id;
        }

        const example = await TrainingExample.findOneAndDelete(query);
        if (!example) {
            return res.status(404).json({ success: false, msg: 'Training example not found or not authorized' });
        }
        res.status(204).send();
    } catch (err) {
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};
