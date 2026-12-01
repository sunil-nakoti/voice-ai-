const NegotiationModel = require('../models/NegotiationModel');

exports.getNegotiationModelsForUser = (userId) => {
    return NegotiationModel.find({ user: userId });
};

exports.createNegotiationModel = (modelData, userId) => {
    return NegotiationModel.create({ ...modelData, user: userId });
};

exports.updateNegotiationModel = async (modelId, modelData, userId) => {
    const updatedModel = await NegotiationModel.findOneAndUpdate(
        { _id: modelId, user: userId },
        modelData,
        { new: true, runValidators: true }
    );
    if (!updatedModel) {
        throw new Error('Negotiation model not found or user not authorized');
    }
    return updatedModel;
};

exports.deleteNegotiationModel = async (modelId, userId) => {
    const model = await NegotiationModel.findOneAndDelete({ _id: modelId, user: userId });
    if (!model) {
        throw new Error('Negotiation model not found or user not authorized');
    }
};