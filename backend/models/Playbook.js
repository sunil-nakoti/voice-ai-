const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const PlaybookSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    agentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AIAgent',
        default: null,
    },
    name: { type: String, required: true },
    nodes: { type: [mongoose.Schema.Types.Mixed], default: [] },
    edges: { type: [mongoose.Schema.Types.Mixed], default: [] },
    status: {
        type: String,
        enum: ['draft', 'published'],
        default: 'draft'
    },
}, { timestamps: true }); // Use timestamps to automatically add createdAt and updatedAt

// This allows multiple playbooks for the same user to have agentId set to null,
// but only one playbook per agent for a given user.
PlaybookSchema.index({ user: 1, agentId: 1 }, {
    unique: true,
    partialFilterExpression: { agentId: { $ne: null } }
});

PlaybookSchema.plugin(toJSON);

module.exports = mongoose.model('Playbook', PlaybookSchema);