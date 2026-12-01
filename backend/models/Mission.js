const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const MissionSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    title: String,
    description: String,
    rewardXp: Number,
    progress: Number,
    goal: Number,
    goalType: String,
    timeLimitDays: Number,
    agentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AIAgent',
    },
    agentName: String,
});

MissionSchema.plugin(toJSON);

module.exports = mongoose.model('Mission', MissionSchema);