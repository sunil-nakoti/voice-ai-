const smsTemplateService = require('../services/smsTemplateService');

exports.getSmsTemplates = async (req, res) => {
    try {
        const templates = await smsTemplateService.getSmsTemplatesForUser(req.user.id);
        res.status(200).json({ success: true, data: templates });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

exports.saveSmsTemplates = async (req, res) => {
    try {
        const savedTemplates = await smsTemplateService.saveSmsTemplates(req.body, req.user.id);
        res.status(200).json({ success: true, data: savedTemplates });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};