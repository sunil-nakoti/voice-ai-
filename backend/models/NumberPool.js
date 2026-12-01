const mongoose = require('mongoose');
const toJSON = require('./plugins/toJSON');

const NumberPoolSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    name: String,
    brandingProfileId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'BrandingProfile',
    },
});

NumberPoolSchema.plugin(toJSON);

module.exports = mongoose.model('NumberPool', NumberPoolSchema);