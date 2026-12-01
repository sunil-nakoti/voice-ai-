const Objection = require('../models/Objection');

exports.getObjectionsForUser = (userId) => {
    return Objection.find({ user: userId });
};

exports.saveObjections = async (objections, userId) => {
    // This is a simple but effective strategy for collections that are managed as a whole.
    // It avoids complex logic for finding created/updated/deleted items.
    await Objection.deleteMany({ user: userId });

    if (objections && objections.length > 0) {
        const newObjections = objections.map(o => {
            const isNew = o.id?.startsWith('temp_');
            const newObj = {
                ...o,
                user: userId,
                _id: isNew ? undefined : o.id,
            };
            if (isNew) {
                delete newObj.id;
            }
            return newObj;
        });
        return Objection.insertMany(newObjections);
    }
    return [];
};
