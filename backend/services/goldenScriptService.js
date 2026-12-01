
const GoldenScript = require('../models/GoldenScript');

exports.getGoldenScriptsForUser = (userId) => {
    return GoldenScript.find({ user: userId }).sort({ dateArchived: -1 });
};

exports.createGoldenScript = (scriptData, userId) => {
    const dataToCreate = {
        ...scriptData,
        user: userId,
        dateArchived: new Date().toISOString(),
    };
    return GoldenScript.create(dataToCreate);
};

exports.updateGoldenScript = async (id, data, userId) => {
    const updatedScript = await GoldenScript.findOneAndUpdate(
        { _id: id, user: userId },
        data,
        { new: true, runValidators: true }
    );
    if (!updatedScript) {
        throw new Error('Golden script not found or user not authorized');
    }
    return updatedScript;
};

exports.importGoldenScripts = async (scripts, userId) => {
    const dataToCreate = scripts.map(script => ({
        ...script,
        user: userId,
        dateArchived: script.dateArchived || new Date().toISOString(),
    }));
    return GoldenScript.insertMany(dataToCreate);
};
