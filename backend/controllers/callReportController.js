const callReportService = require('../services/callReportService');

const handleRequest = async (res, serviceCall) => {
    try {
        const result = await serviceCall();
        res.status(200).json({ success: true, data: result });
    } catch (err) {
        console.error(err);
        if (err.message.includes('not found')) {
            return res.status(404).json({ success: false, msg: err.message });
        }
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

exports.getCallReports = (req, res) => handleRequest(res, () => callReportService.getCallReportsForUser(req.user.id));

exports.getCallReportById = (req, res) => handleRequest(res, () => callReportService.getCallReportById(req.params.id, req.user.id));

exports.updateCallReport = (req, res) => handleRequest(res, () => callReportService.updateCallReport(req.params.id, req.body, req.user.id));

exports.analyzeCallReport = (req, res) => handleRequest(res, () => callReportService.analyzeCallReport(req.params.id, req.user.id));