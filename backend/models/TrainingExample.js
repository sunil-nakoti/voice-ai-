const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const TrainingExampleSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    title: {
        type: String,
        required: true
    },
    type: {
        type: String,
        enum: ['good', 'bad'],
        required: true
    },
    hasAudio: Boolean,
    hasTranscript: Boolean,
    uploadedAt: {
        type: Date,
        default: Date.now
    }
});

TrainingExampleSchema.plugin(toJSON);

module.exports = mongoose.model('TrainingExample', TrainingExampleSchema);