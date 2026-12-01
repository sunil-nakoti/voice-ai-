
const goldenScriptService = require('../services/goldenScriptService');

exports.getGoldenScripts = async (req, res) => {
    try {
        const scripts = await goldenScriptService.getGoldenScriptsForUser(req.user.id);
        res.status(200).json({ success: true, data: scripts });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

exports.createGoldenScript = async (req, res) => {
    try {
        const newScript = await goldenScriptService.createGoldenScript(req.body, req.user.id);
        res.status(201).json({ success: true, data: newScript });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

exports.updateGoldenScript = async (req, res) => {
    try {
        const updatedScript = await goldenScriptService.updateGoldenScript(req.params.id, req.body, req.user.id);
        res.status(200).json({ success: true, data: updatedScript });
    } catch (err) {
        console.error(err);
        if (err.message.includes('not found')) {
            return res.status(404).json({ success: false, msg: err.message });
        }
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

exports.importGoldenScripts = async (req, res) => {
    try {
        const scripts = req.body;
        if (!Array.isArray(scripts) || scripts.length === 0) {
            return res.status(400).json({ success: false, msg: 'Please provide an array of scripts to import.' });
        }
        const importedScripts = await goldenScriptService.importGoldenScripts(scripts, req.user.id);
        res.status(201).json({ success: true, data: importedScripts });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};
