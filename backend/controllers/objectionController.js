const objectionService = require('../services/objectionService');

exports.getObjections = async (req, res) => {
    try {
        const objections = await objectionService.getObjectionsForUser(req.user.id);
        res.status(200).json({ success: true, data: objections });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

exports.saveObjections = async (req, res) => {
    try {
        const savedObjections = await objectionService.saveObjections(req.body, req.user.id);
        res.status(200).json({ success: true, data: savedObjections });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};