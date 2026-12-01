const EmailDomainHealth = require('../models/EmailDomainHealth');

// @desc    Get all email domain health records
// @route   GET /api/email-health
// @access  Private
exports.getAllEmailHealth = async (req, res) => {
    try {
        const healthRecords = await EmailDomainHealth.find({});
        res.status(200).json({ success: true, data: healthRecords });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Create a new email domain health entry
// @route   POST /api/email-health
// @access  Private
exports.createEmailHealth = async (req, res) => {
    try {
        const { domain, sendingIp } = req.body;
        let record = await EmailDomainHealth.findOne({ domain });
        
        if (record) {
            return res.status(400).json({ success: false, msg: 'Domain already exists' });
        }

        record = await EmailDomainHealth.create({
            domain,
            sendingIp,
            warmupPhase: 'COLD',
            warmupStartDate: new Date(),
            warmupDayNumber: 1,
            dailyVolumeAllowed: 50,
            dailyVolumeSent: 0,
            spfStatus: 'NEUTRAL',
            dkimStatus: 'NEUTRAL',
            dmarcPolicy: 'NEUTRAL'
        });

        res.status(201).json({ success: true, data: record });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Update an email domain health entry (e.g. advance warmup, update metrics)
// @route   PUT /api/email-health/:id
// @access  Private
exports.updateEmailHealth = async (req, res) => {
    try {
        let record = await EmailDomainHealth.findById(req.params.id);
        if (!record) {
            return res.status(404).json({ success: false, msg: 'Record not found' });
        }

        record = await EmailDomainHealth.findByIdAndUpdate(req.params.id, req.body, {
            new: true,
            runValidators: true
        });

        res.status(200).json({ success: true, data: record });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Delete an email domain health entry
// @route   DELETE /api/email-health/:id
// @access  Private
exports.deleteEmailHealth = async (req, res) => {
    try {
        const record = await EmailDomainHealth.findById(req.params.id);
        if (!record) {
            return res.status(404).json({ success: false, msg: 'Record not found' });
        }

        await record.deleteOne();
        res.status(200).json({ success: true, data: {} });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};
