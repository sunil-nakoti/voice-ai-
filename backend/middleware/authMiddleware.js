/**
 * authMiddleware.js  (v2 — Multi-seat Tenant aware)
 *
 * Backward compatible: the `protect` export still works exactly as before.
 * New exports:
 *   resolveTenant      — Attaches req.tenant + req.tenantMember to authenticated requests.
 *   requireTenantRole  — Middleware factory: requireTenantRole('manager') blocks agents/viewers.
 *   requireOwner       — Shortcut: only tenant owner can proceed.
 */

'use strict';

const jwt          = require('jsonwebtoken');
const User         = require('../models/User');
const Tenant       = require('../models/Tenant');
const TenantMember = require('../models/TenantMember');

// ──────────────────────────────────────────────────────────────────────────────
// generateToken — exported so authController.js can call it
// ──────────────────────────────────────────────────────────────────────────────
exports.generateToken = (id) =>
    jwt.sign({ id }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRE || '30d',
    });

// ──────────────────────────────────────────────────────────────────────────────
// protect — unchanged signature. Used by all existing routes.
// ──────────────────────────────────────────────────────────────────────────────
exports.protect = async (req, res, next) => {
    let token;
    if (req.headers.authorization?.startsWith('Bearer')) {
        token = req.headers.authorization.split(' ')[1];
    }
    if (!token) {
        return res.status(401).json({ success: false, msg: 'Not authorized to access this route' });
    }
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = await User.findById(decoded.id);
        if (!req.user) {
            return res.status(401).json({ success: false, msg: 'User not found' });
        }
        // [Hydrogen 4] Enforce immediate lockout on suspended accounts (except self-check if needed)
        if (req.user.isSuspended) {
            return res.status(403).json({
                success: false,
                code: 'ACCOUNT_SUSPENDED',
                msg: 'Your account has been suspended. Please contact platform support.',
            });
        }
        // [Hydrogen 4] Block API access if subscription is overdue/canceled (unless exempted under manual gateway)
        if (
            req.user.role === 'admin' &&
            req.user.paymentGateway !== 'manual' &&
            ['past_due', 'canceled', 'inactive'].includes(req.user.subscriptionStatus)
        ) {
            return res.status(403).json({
                success: false,
                code: 'PAYMENT_REQUIRED',
                msg: 'Your subscription payment is overdue or inactive. Please complete payment or contact support.',
            });
        }
        next();
    } catch (err) {
        return res.status(401).json({ success: false, msg: 'Not authorized to access this route' });
    }
};

// ──────────────────────────────────────────────────────────────────────────────
// admin — Client workspace owner / admin routes (also permits platform superadmin)
// ──────────────────────────────────────────────────────────────────────────────
exports.admin = (req, res, next) => {
    // [Hydrogen 4] Original: if (req.user?.role !== 'admin') {
    if (!['admin', 'superadmin'].includes(req.user?.role)) {
        return res.status(403).json({ success: false, msg: 'User role is not authorized to access this route' });
    }
    next();
};

// [Hydrogen 4] Platform SuperAdmin guard — strictly separated from client 'admin' accounts
exports.superadmin = (req, res, next) => {
    if (req.user?.role !== 'superadmin') {
        return res.status(403).json({ success: false, msg: 'Super Admin access required' });
    }
    next();
};

// [Hydrogen 4] Helper to guarantee every workspace user/admin has an isolated Tenant + TenantMember + API key
const VALID_TENANT_INDUSTRIES = ['real_estate', 'hr_recruiting', 'healthcare', 'education', 'sales', 'debt_collection', 'custom'];

async function ensureTenantForUser(user, options = {}) {
    if (!user || !user._id) return { tenant: null, member: null };

    // 1. Check if user already owns a tenant
    let tenant = await Tenant.findOne({ ownerUser: user._id });
    if (tenant) {
        let member = await TenantMember.findOne({ tenant: tenant._id, user: user._id });
        if (!member) {
            member = await TenantMember.create({
                tenant: tenant._id,
                user: user._id,
                role: 'owner',
                status: 'active',
                acceptedAt: new Date(),
            }).catch(() => ({ role: 'owner', status: 'active' }));
        }
        return { tenant, member };
    }

    // 2. Check if user is an active member of an existing tenant
    let member = await TenantMember.findOne({ user: user._id, status: 'active' }).populate('tenant');
    if (member && member.tenant) {
        return { tenant: member.tenant, member };
    }

    // 3. Auto-provision a brand new isolated Tenant for this user/admin
    const rawCompany = (options.companyName || '').trim();
    const fallbackName = (user.name || user.email?.split('@')[0] || 'My Organization').trim();
    const companyName = rawCompany || fallbackName;
    const industry = VALID_TENANT_INDUSTRIES.includes(options.industry) ? options.industry : 'sales';

    try {
        tenant = new Tenant({
            ownerUser: user._id,
            brand: { companyName },
            industry,
            status: 'active',
            plan: 'starter',
        });
        tenant.generateApiKey();
        await tenant.save();

        member = await TenantMember.create({
            tenant: tenant._id,
            user: user._id,
            role: 'owner',
            status: 'active',
            acceptedAt: new Date(),
        }).catch(() => ({ role: 'owner', status: 'active' }));

        console.log(`[AuthMiddleware][Hydrogen 4] Auto-provisioned tenant ${tenant._id} ("${companyName}") for user ${user.email || user._id}`);
        return { tenant, member };
    } catch (err) {
        // Handle race condition if concurrent requests attempt creation
        const existingTenant = await Tenant.findOne({ ownerUser: user._id });
        if (existingTenant) {
            return { tenant: existingTenant, member: { role: 'owner', status: 'active' } };
        }
        throw err;
    }
}
exports.ensureTenantForUser = ensureTenantForUser;

// ──────────────────────────────────────────────────────────────────────────────
// resolveTenant — MUST be used AFTER `protect`.
//
// Looks up the TenantMember record for req.user inside this request's tenant.
// Attaches:
//   req.tenant       — The full Tenant document
//   req.tenantMember — The TenantMember join record (contains .role)
//
// How tenantId is determined (in order of priority):
//   1. req.params.tenantId (if the route has :tenantId)
//   2. req.headers['x-tenant-id']
//   3. The tenant where req.user is the ownerUser (single-tenant fallback)
//
// This three-tier resolution means:
//   - Dashboard routes just use the fallback (unchanged behavior for existing code)
//   - Multi-tenant API calls pass X-Tenant-ID header or use :tenantId param
// ──────────────────────────────────────────────────────────────────────────────
exports.resolveTenant = async (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({ success: false, msg: 'Authentication required before tenant resolution' });
    }

    try {
        let tenant = null;
        let member = null;

        const tenantId = req.params.tenantId || req.headers['x-tenant-id'];

        if (tenantId) {
            // Explicit tenant requested — verify user has membership
            tenant = await Tenant.findById(tenantId);
            if (!tenant) {
                return res.status(404).json({ success: false, msg: 'Tenant not found' });
            }
            member = await TenantMember.findOne({
                tenant: tenant._id,
                user:   req.user._id,
                status: 'active',
            });
            if (!member && tenant.ownerUser.toString() !== req.user._id.toString()) {
                return res.status(403).json({ success: false, msg: 'You are not a member of this tenant' });
            }
            // If no member record but user is owner (edge case during tenant creation)
            if (!member) {
                member = { role: 'owner', status: 'active' }; // Synthetic
            }
        } else {
            // Fallback: find the tenant this user owns
            tenant = await Tenant.findOne({ ownerUser: req.user._id });

            if (!tenant) {
                // Maybe the user is a member (not owner) of a tenant
                member = await TenantMember.findOne({
                    user:   req.user._id,
                    status: 'active',
                }).populate('tenant');
                if (member) {
                    tenant = member.tenant;
                }
            } else {
                // User is owner — look up their member record or synthesize one
                member = await TenantMember.findOne({
                    tenant: tenant._id,
                    user:   req.user._id,
                }) || { role: 'owner', status: 'active' };
            }
        }

        if (!tenant) {
            // [Hydrogen 4] Auto-provision a tenant automatically for any logged-in user/admin who doesn't have one yet
            // // User has no tenant yet (just registered) — allow request to continue
            // // so tenant creation routes work. Routes that require a tenant should
            // // call requireTenantRole() which will block if req.tenant is missing.
            // req.tenant       = null;
            // req.tenantMember = null;
            // req.tenantRole   = null;
            // return next();
            if (!tenantId) {
                const provisioned = await ensureTenantForUser(req.user);
                tenant = provisioned.tenant;
                member = provisioned.member;
            }
            if (!tenant) {
                req.tenant       = null;
                req.tenantMember = null;
                req.tenantRole   = null;
                return next();
            }
        }

        req.tenant       = tenant;
        req.tenantMember = member;
        req.tenantRole   = member.role;

        // Update last active timestamp asynchronously (fire-and-forget)
        if (member._id) {
            TenantMember.updateOne(
                { _id: member._id },
                { lastActiveAt: new Date() }
            ).exec().catch(() => {});
        }

        next();
    } catch (err) {
        console.error('[AuthMiddleware] resolveTenant error:', err.message);
        return res.status(500).json({ success: false, msg: 'Failed to resolve tenant context' });
    }
};

// ──────────────────────────────────────────────────────────────────────────────
// requireTenantRole — middleware factory.
//
// Usage: router.get('/sensitive', protect, resolveTenant, requireTenantRole('manager'), handler)
//
// Blocks the request if req.tenantRole does not have at least the required privilege.
// Role hierarchy: owner > admin > manager > agent > viewer
// ──────────────────────────────────────────────────────────────────────────────
exports.requireTenantRole = (requiredRole) => (req, res, next) => {
    if (!req.tenant) {
        return res.status(403).json({ success: false, msg: 'No active tenant context. Please set up your organization.' });
    }
    if (!req.tenantRole) {
        return res.status(403).json({ success: false, msg: 'No tenant role assigned' });
    }
    if (!TenantMember.hasPermission(req.tenantRole, requiredRole)) {
        return res.status(403).json({
            success: false,
            msg: `This action requires at least '${requiredRole}' role. Your role: '${req.tenantRole}'.`,
        });
    }
    next();
};

// ──────────────────────────────────────────────────────────────────────────────
// requireOwner — shortcut for owner-only actions (billing, delete tenant, HIPAA)
// ──────────────────────────────────────────────────────────────────────────────
exports.requireOwner = (req, res, next) => {
    if (req.tenantRole !== 'owner') {
        return res.status(403).json({ success: false, msg: 'Only the tenant owner can perform this action.' });
    }
    next();
};
