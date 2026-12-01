/**
 * Create Admin User for Agent Simulator
 * Run: node scripts/createAdmin.js
 */
'use strict';

const mongoose = require('mongoose');
const bcrypt   = require('bcryptjs');
const dotenv   = require('dotenv');

dotenv.config({ path: './config/config.env' });

const ADMIN_EMAIL    = 'admin@agentsimulator.com';
const ADMIN_PASSWORD = 'Admin@1234!';
const ADMIN_NAME     = 'Super Admin';

async function createAdmin() {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log('Connected to MongoDB:', process.env.MONGO_URI);

        const User = require('../models/User');

        // Check if admin already exists
        const existing = await User.findOne({ email: ADMIN_EMAIL });
        if (existing) {
            // Update role to admin if exists as user
            if (existing.role !== 'admin') {
                await User.updateOne({ email: ADMIN_EMAIL }, { role: 'admin' });
                console.log(`✅ Updated existing account to admin role: ${ADMIN_EMAIL}`);
            } else {
                console.log(`✅ Admin already exists: ${ADMIN_EMAIL} / Password: ${ADMIN_PASSWORD}`);
            }
            await mongoose.disconnect();
            return;
        }

        // Hash password manually (bypass pre-save so we can log it)
        const salt     = await bcrypt.genSalt(10);
        const hashed   = await bcrypt.hash(ADMIN_PASSWORD, salt);

        await User.create({
            name:     ADMIN_NAME,
            email:    ADMIN_EMAIL,
            password: hashed,
            role:     'admin',
        });

        console.log('');
        console.log('✅ Admin account created successfully!');
        console.log('────────────────────────────────────');
        console.log(`   Email    : ${ADMIN_EMAIL}`);
        console.log(`   Password : ${ADMIN_PASSWORD}`);
        console.log(`   Role     : admin`);
        console.log('────────────────────────────────────');
        console.log('Login at: http://localhost:3000');
        console.log('');

    } catch (err) {
        console.error('❌ Error:', err.message);
    } finally {
        await mongoose.disconnect();
    }
}

createAdmin();
