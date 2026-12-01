const negotiationModelService = require('../services/negotiationModelService');

const handleRequest = async (res, serviceCall) => {
    try {
        const result = await serviceCall();
        if (result === undefined) { // For DELETE
            return res.status(204).send();
        }
        res.status(result.isNew ? 201 : 200).json({ success: true, data: result.data || result });
    } catch (err) {
        console.error(err);
        if (err.message.includes('not found')) {
            return res.status(404).json({ success: false, msg: err.message });
        }
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

exports.getNegotiationModels = (req, res) => handleRequest(res, () => negotiationModelService.getNegotiationModelsForUser(req.user.id));

exports.createNegotiationModel = (req, res) => handleRequest(res, async () => {
    const data = await negotiationModelService.createNegotiationModel(req.body, req.user.id);
    return { data, isNew: true };
});

exports.updateNegotiationModel = (req, res) => handleRequest(res, () => negotiationModelService.updateNegotiationModel(req.params.id, req.body, req.user.id));

exports.deleteNegotiationModel = (req, res) => handleRequest(res, () => negotiationModelService.deleteNegotiationModel(req.params.id, req.user.id));