// [Hydrogen 4] Auto-seeds the dedicated Platform SuperAdmin user from environment variables
// Ensures `'superadmin'` stays cleanly separated from client `'admin'` workspace owners.
'use strict';

const User = require('../models/User');

async function seedSuperAdmin() {
    try {
        const existing = await User.findOne({ role: 'superadmin' });
        if (existing) {
            return existing;
        }

        const email = (process.env.SUPER_ADMIN_EMAIL || 'superadmin@agentsimulator.com').trim().toLowerCase();
        const password = process.env.SUPER_ADMIN_PASSWORD || 'Admin@1234!';
        const name = process.env.SUPER_ADMIN_NAME || 'Platform Super Admin';

        // If an account with the target superadmin email already exists, promote it cleanly
        const byEmail = await User.findOne({ email });
        if (byEmail) {
            byEmail.role = 'superadmin';
            byEmail.isSuspended = false;
            await byEmail.save();
            console.log(`[SuperAdminSeeder][Hydrogen 4] Promoted existing account to superadmin: ${email}`);
            return byEmail;
        }

        const created = await User.create({
            name,
            email,
            password, // hashed by User pre('save') hook
            role: 'superadmin',
            isSuspended: false,
            planTier: 'enterprise',
            subscriptionStatus: 'active',
            paymentGateway: 'manual',
            // [Hydrogen 4] Original: company: 'Agent Simulator Platform',
            company: 'VoiceAgent Platform',
        });

        console.log(`[SuperAdminSeeder][Hydrogen 4] Seeded Platform SuperAdmin: ${email}`);
        return created;
    } catch (err) {
        console.error('[SuperAdminSeeder][Hydrogen 4] Failed to seed superadmin:', err.message);
        return null;
    }
}

module.exports = { seedSuperAdmin };
