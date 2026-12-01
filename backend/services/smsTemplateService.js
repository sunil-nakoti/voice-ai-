const SmsTemplate = require('../models/SmsTemplate');

exports.getSmsTemplatesForUser = (userId) => {
    return SmsTemplate.find({ user: userId });
};

exports.saveSmsTemplates = async (templates, userId) => {
    // This is a simple but effective strategy for collections that are managed as a whole.
    await SmsTemplate.deleteMany({ user: userId });

    if (templates && templates.length > 0) {
        const newTemplates = templates.map(t => {
            const isNew = t.id?.startsWith('sms_');
            const newObj = {
                ...t,
                user: userId,
                _id: isNew ? undefined : t.id,
            };
            if (isNew) {
                delete newObj.id;
            }
            return newObj;
        });
        return SmsTemplate.insertMany(newTemplates);
    }
    return [];
};
