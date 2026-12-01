/**
 * TenantMember.js
 *
 * Multi-seat Tenant support: one Tenant, many Users with distinct roles.
 *
 * Architecture:
 *   - A `Tenant` is the organization (company).
 *   - A `User` is a human login credential (email + password).
 *   - A `TenantMember` is the JOIN between a User and a Tenant, with a role.
 *
 * Role hierarchy (highest to lowest privilege):
 *   owner   → Full control. Created when Tenant is first provisioned.
 *             Can delete the tenant, manage billing, invite/remove members.
 *   admin   → Can manage all resources (Contacts, Campaigns, AgentPersonas).
 *             Can invite members (cannot change owner or billing).
 *   manager → Can view and manage Contacts, run Campaigns.
 *             Cannot manage AgentPersonas or billing.
 *   agent   → Read-only for most resources. Can view Contacts and call reports.
 *             Cannot create or edit campaigns.
 *   viewer  → Read-only across the board. Useful for stakeholder access.
 *
 * Permission matrix (enforced in requireTenantRole middleware):
 *
 *   Action                  | owner | admin | manager | agent | viewer
 *   ─────────────────────────┼───────┼───────┼─────────┼───────┼───────
 *   Invite/remove members   |  ✅   |  ✅   |   ❌    |  ❌   |  ❌
 *   Manage billing/plan     |  ✅   |  ❌   |   ❌    |  ❌   |  ❌
 *   Manage AgentPersonas    |  ✅   |  ✅   |   ❌    |  ❌   |  ❌
 *   Create/edit campaigns   |  ✅   |  ✅   |   ✅    |  ❌   |  ❌
 *   Manage contacts         |  ✅   |  ✅   |   ✅    |  ❌   |  ❌
 *   View contacts/reports   |  ✅   |  ✅   |   ✅    |  ✅   |  ✅
 *   Update tenant settings  |  ✅   |  ✅   |   ❌    |  ❌   |  ❌
 *   Toggle HIPAA mode       |  ✅   |  ❌   |   ❌    |  ❌   |  ❌
 *   Manage A2P registration |  ✅   |  ✅   |   ❌    |  ❌   |  ❌
 *   Rotate API keys         |  ✅   |  ✅   |   ❌    |  ❌   |  ❌
 */

'use strict';

const mongoose = require('mongoose');
const crypto   = require('crypto');
const toJSON   = require('./plugins/toJSON');

const ROLES = ['owner', 'admin', 'manager', 'agent', 'viewer'];

const TenantMemberSchema = new mongoose.Schema({
    // The tenant this membership belongs to
    tenant: {
        type: mongoose.Schema.Types.ObjectId,
        ref:  'Tenant',
        required: true,
    },
    // The user (login credential)
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref:  'User',
        required: true,
    },
    // Role within this tenant
    role: {
        type: String,
        enum: ROLES,
        default: 'agent',
        required: true,
    },
    // Status of this membership
    status: {
        type: String,
        enum: ['active', 'invited', 'suspended', 'removed'],
        default: 'active',
    },
    // Invite token — set when role is 'invited', cleared when user accepts
    inviteToken:     { type: String, select: false },
    inviteTokenExpiry: Date,
    invitedByUser: {
        type: mongoose.Schema.Types.ObjectId,
        ref:  'User',
    },
    invitedAt: Date,
    // Timestamp when the user accepted the invite
    acceptedAt: Date,
    // Last activity in this tenant context
    lastActiveAt: Date,
    // Per-seat custom label (optional, for internal org clarity)
    // e.g., "Western Region Sales", "Medical Billing Team"
    label: String,
}, { timestamps: true });

// ──────────────────────────────────────────────────────────────────────────────
// Indexes — enforce one membership per user per tenant
// ──────────────────────────────────────────────────────────────────────────────
TenantMemberSchema.index({ tenant: 1, user: 1 }, { unique: true });
TenantMemberSchema.index({ tenant: 1, role: 1 });
TenantMemberSchema.index({ tenant: 1, status: 1 });
TenantMemberSchema.index({ inviteToken: 1 }, { sparse: true });

// ──────────────────────────────────────────────────────────────────────────────
// Statics
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Generates a secure invite token (valid for 48 hours).
 * Returns the raw token (send in invite email) and sets encrypted fields.
 */
TenantMemberSchema.methods.generateInviteToken = function() {
    const rawToken = crypto.randomBytes(32).toString('hex');
    this.inviteToken = rawToken;
    this.inviteTokenExpiry = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48 hours
    this.status = 'invited';
    return rawToken;
};

/**
 * Checks if a given role has at least the required permission level.
 * Usage: TenantMember.hasPermission(member.role, 'manager')
 *   → true if member.role is 'owner', 'admin', or 'manager'
 *   → false if member.role is 'agent' or 'viewer'
 */
TenantMemberSchema.statics.hasPermission = function(memberRole, requiredRole) {
    const memberIdx  = ROLES.indexOf(memberRole);
    const requiredIdx = ROLES.indexOf(requiredRole);
    if (memberIdx === -1 || requiredIdx === -1) return false;
    return memberIdx <= requiredIdx; // Lower index = higher privilege
};

TenantMemberSchema.plugin(toJSON);

const TenantMember = mongoose.model('TenantMember', TenantMemberSchema);

module.exports = TenantMember;
module.exports.ROLES = ROLES;
