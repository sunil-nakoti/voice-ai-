const playbookService = require('../services/playbookService');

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

exports.getPlaybooks = (req, res) => handleRequest(res, () => playbookService.getPlaybooksForUser(req.user.id));

exports.createPlaybook = (req, res) => handleRequest(res, async () => {
    const data = await playbookService.createPlaybook(req.body, req.user.id);
    return { data, isNew: true };
});

exports.updatePlaybook = (req, res) => handleRequest(res, () => playbookService.updatePlaybook(req.params.id, req.body, req.user.id));

exports.deletePlaybook = (req, res) => handleRequest(res, () => playbookService.deletePlaybook(req.params.id, req.user.id));