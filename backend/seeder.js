const mongoose = require('mongoose');
const dotenv = require('dotenv');
const connectDB = require('./config/db');

dotenv.config({ path: './config/config.env' });

const User = require('./models/User');
const JurisdictionRule = require('./models/JurisdictionRule');
const NegotiationModel = require('./models/NegotiationModel');
const Objection = require('./models/Objection');
const SmsTemplate = require('./models/SmsTemplate');
const TrainingExample = require('./models/TrainingExample');
const Setting = require('./models/Setting');
const BrandingProfile = require('./models/BrandingProfile');

const users = require('./data/users');
const jurisdictionRules = require('./data/jurisdictionRules');
const initialNegotiationModels = require('./data/negotiationModels');
const initialObjections = require('./data/objections');
const initialSmsTemplates = require('./data/smsTemplates');
const initialTrainingExamples = require('./data/trainingExamples');

const importData = async () => {
    try {
        // Clear existing
        await User.deleteMany({});
        await JurisdictionRule.deleteMany({});
        await NegotiationModel.deleteMany({});
        await Objection.deleteMany({});
        await SmsTemplate.deleteMany({});
        await TrainingExample.deleteMany({});
        await Setting.deleteMany({});

        // Create users
        const createdUsers = await User.create(users);
        const adminUser = createdUsers.find(u => u.role === 'admin');
        if (!adminUser) throw new Error('Admin user not found!');
        console.log('Users created.');

        // Create essential data
        await JurisdictionRule.insertMany(jurisdictionRules);
        console.log('Jurisdiction Rules created.');

        await NegotiationModel.insertMany(initialNegotiationModels.map(d => ({ ...d, user: adminUser._id })));
        console.log('Negotiation Models created.');

        await Objection.insertMany(initialObjections.map(d => {
            const { linkedPlaybookId, ...rest } = d;
            return { ...rest, user: adminUser._id };
        }));
        console.log('Objections created.');

        await SmsTemplate.insertMany(initialSmsTemplates.map(d => ({ ...d, user: adminUser._id })));
        console.log('SMS Templates created.');

        await TrainingExample.insertMany(initialTrainingExamples.map(d => ({ ...d, user: adminUser._id })));
        console.log('Training Examples created.');

        await Setting.create({ user: adminUser._id });
        console.log('Settings created.');

        await BrandingProfile.deleteMany({});
        await BrandingProfile.create({
            user: adminUser._id,
            companyName: 'ARC Recovery',
            phoneNumber: '',
            websiteUrl: '',
            twilioSid: '',
            twilioAuthToken: '',
        });
        console.log('Default Branding Profile created.');

        console.log('\nData Imported Successfully!');
        console.log('Users:');
        createdUsers.forEach(u => console.log(`  - ${u.email} / check data/users.js for password`));

        if (require.main === module) process.exit();
    } catch (err) {
        console.error(err);
        if (require.main === module) process.exit(1);
        throw err;
    }
};

const destroyData = async () => {
    try {
        await User.deleteMany({});
        await JurisdictionRule.deleteMany({});
        await NegotiationModel.deleteMany({});
        await Objection.deleteMany({});
        await SmsTemplate.deleteMany({});
        await TrainingExample.deleteMany({});
        await Setting.deleteMany({});
        console.log('Data Destroyed.');
        if (require.main === module) process.exit();
    } catch (err) {
        console.error(err);
        if (require.main === module) process.exit(1);
    }
};

if (require.main === module) {
    connectDB();
    if (process.argv[2] === '-i') {
        importData();
    } else if (process.argv[2] === '-d') {
        destroyData();
    } else {
        console.log('Use -i to import or -d to destroy data');
        process.exit();
    }
}

module.exports = { importData, destroyData };
