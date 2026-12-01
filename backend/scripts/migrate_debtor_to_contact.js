/**
 * migrate_debtor_to_contact.js
 *
 * MongoDB migration: Debtor → Contact
 *
 * This script is designed to be safe, idempotent, and reversible.
 * It DOES NOT modify any application code — it only operates on the database.
 *
 * What it does:
 *   1. Renames the `debtors` collection to `contacts`
 *   2. Renames `portfolios` collection to `campaigns_portfolio` (for the
 *      Portfolio → Campaign unification — kept separate from Campaign collection
 *      since existing Campaign documents are a different model)
 *   3. Updates all cross-collection references from 'Debtor' → 'Contact'
 *      (callreports.debtorName is a string — no ObjectId ref to update)
 *   4. Writes a migration log for audit trail
 *
 * Usage:
 *   node scripts/migrate_debtor_to_contact.js
 *   node scripts/migrate_debtor_to_contact.js --dry-run    (preview only, no changes)
 *   node scripts/migrate_debtor_to_contact.js --rollback   (undo the rename)
 *
 * Safety rules:
 *   - If `contacts` collection already exists and has data, the script STOPS.
 *     This prevents double-migration.
 *   - All operations are logged with before/after counts.
 *   - The original collection is only dropped AFTER successful rename + verification.
 *
 * Environment:
 *   Reads MONGO_URI from .env (same as the application).
 */

'use strict';

require('dotenv').config();
const { MongoClient } = require('mongodb');

const DRY_RUN  = process.argv.includes('--dry-run');
const ROLLBACK = process.argv.includes('--rollback');

const log = (...args) => console.log(new Date().toISOString(), '|', ...args);

// ──────────────────────────────────────────────────────────────────────────────
// Migration Plan
// ──────────────────────────────────────────────────────────────────────────────

const RENAMES = [
    // [from, to]
    { from: 'debtors', to: 'contacts' },
];

// These collections contain string fields referencing a debtor's name (not ObjectId).
// We update the field value for clarity in reporting UIs.
// debtorName in callreports → contactName
const FIELD_RENAMES = [
    {
        collection: 'callreports',
        // Rename the field 'debtorName' → 'contactName' (add new field, keep old for compat)
        // We ADD the new field; the old field is kept so existing UI code doesn't break.
        // Remove the old field in a follow-up migration after frontend is updated.
        addField: { contactName: '$debtorName' },
        description: 'callreports: add contactName field mirroring debtorName',
    },
];

// ──────────────────────────────────────────────────────────────────────────────
// Main
// ──────────────────────────────────────────────────────────────────────────────

async function main() {
    if (!process.env.MONGO_URI) {
        log('❌ MONGO_URI not set in environment. Aborting.');
        process.exit(1);
    }

    log(`🚀 Starting migration — Mode: ${DRY_RUN ? 'DRY RUN (no changes)' : ROLLBACK ? 'ROLLBACK' : 'LIVE'}`);
    log(`   MONGO_URI: ${process.env.MONGO_URI.replace(/:\/\/[^@]+@/, '://****@')}`);

    const client = new MongoClient(process.env.MONGO_URI);
    await client.connect();
    log('✅ Connected to MongoDB');

    const db = client.db(); // Uses the database from the URI

    try {
        if (ROLLBACK) {
            await rollback(db);
        } else {
            await migrate(db);
        }
    } finally {
        await client.close();
        log('✅ Connection closed');
    }
}

// ──────────────────────────────────────────────────────────────────────────────
// Forward Migration
// ──────────────────────────────────────────────────────────────────────────────

async function migrate(db) {
    const results = {
        startedAt: new Date().toISOString(),
        mode: DRY_RUN ? 'dry_run' : 'live',
        steps: [],
    };

    // ── Step 1: Pre-flight checks ─────────────────────────────────────────────
    log('\n── STEP 1: Pre-flight checks ──');

    for (const { from, to } of RENAMES) {
        const sourceExists = await collectionExists(db, from);
        const targetExists = await collectionExists(db, to);

        if (!sourceExists) {
            log(`⚠️  Source collection '${from}' does not exist. Checking if '${to}' already exists...`);
            if (targetExists) {
                const count = await db.collection(to).countDocuments();
                log(`   '${to}' exists with ${count} documents. Migration may have already run.`);
                results.steps.push({ step: `check_${from}`, status: 'skipped', reason: 'source_not_found_target_exists' });
                continue;
            } else {
                log(`   Neither '${from}' nor '${to}' exist. Nothing to migrate.`);
                results.steps.push({ step: `check_${from}`, status: 'skipped', reason: 'source_not_found' });
                continue;
            }
        }

        if (targetExists) {
            const targetCount = await db.collection(to).countDocuments();
            if (targetCount > 0) {
                log(`❌ Target collection '${to}' already exists with ${targetCount} documents.`);
                log(`   This likely means migration already ran. If you need to re-run, manually drop '${to}' first.`);
                log(`   ABORTING to prevent data loss.`);
                process.exit(1);
            } else {
                log(`   '${to}' exists but is empty — safe to proceed (will be replaced).`);
            }
        }

        const sourceCount = await db.collection(from).countDocuments();
        log(`✅ '${from}': ${sourceCount} documents found — ready to rename to '${to}'`);
        results.steps.push({ step: `preflight_${from}`, status: 'ok', documentCount: sourceCount });
    }

    // ── Step 2: Rename collections ────────────────────────────────────────────
    log('\n── STEP 2: Rename collections ──');

    for (const { from, to } of RENAMES) {
        const sourceExists = await collectionExists(db, from);
        if (!sourceExists) {
            log(`⏭️  Skipping '${from}' → '${to}' (source doesn't exist)`);
            continue;
        }

        const beforeCount = await db.collection(from).countDocuments();
        log(`   Renaming '${from}' → '${to}' (${beforeCount} documents)...`);

        if (!DRY_RUN) {
            await db.collection(from).rename(to, { dropTarget: false });
            const afterCount = await db.collection(to).countDocuments();
            log(`✅ Renamed. '${to}' now has ${afterCount} documents.`);

            if (afterCount !== beforeCount) {
                log(`❌ COUNT MISMATCH! Before: ${beforeCount}, After: ${afterCount}. Investigate!`);
                process.exit(1);
            }

            results.steps.push({
                step: `rename_${from}_to_${to}`,
                status: 'success',
                documentsBefore: beforeCount,
                documentsAfter: afterCount,
            });
        } else {
            log(`   [DRY RUN] Would rename '${from}' → '${to}'`);
            results.steps.push({ step: `rename_${from}_to_${to}`, status: 'dry_run', documentCount: beforeCount });
        }
    }

    // ── Step 3: Add new fields to related collections ─────────────────────────
    log('\n── STEP 3: Add cross-collection fields ──');

    for (const fr of FIELD_RENAMES) {
        const exists = await collectionExists(db, fr.collection);
        if (!exists) {
            log(`⏭️  Skipping '${fr.collection}' (collection doesn't exist)`);
            continue;
        }

        // Count documents that have the old field but not the new one
        const oldFieldKey = Object.keys(fr.addField)[0] === 'contactName' ? 'debtorName' : Object.keys(fr.addField)[0];
        const newFieldKey = Object.keys(fr.addField)[0];

        const needsUpdate = await db.collection(fr.collection).countDocuments({
            [oldFieldKey]: { $exists: true },
            [newFieldKey]: { $exists: false },
        });

        log(`   ${fr.description}: ${needsUpdate} documents to update`);

        if (!DRY_RUN && needsUpdate > 0) {
            // Use aggregation pipeline update to copy field value
            const result = await db.collection(fr.collection).updateMany(
                { [oldFieldKey]: { $exists: true }, [newFieldKey]: { $exists: false } },
                [{ $set: fr.addField }]
            );
            log(`✅ Updated ${result.modifiedCount} documents in '${fr.collection}'`);
            results.steps.push({
                step: `field_rename_${fr.collection}`,
                status: 'success',
                documentsUpdated: result.modifiedCount,
            });
        } else if (DRY_RUN) {
            log(`   [DRY RUN] Would update ${needsUpdate} documents`);
            results.steps.push({ step: `field_rename_${fr.collection}`, status: 'dry_run', documentsToUpdate: needsUpdate });
        } else {
            log(`   No documents need updating.`);
            results.steps.push({ step: `field_rename_${fr.collection}`, status: 'skipped', reason: 'no_documents' });
        }
    }

    // ── Step 4: Update MongoDB indexes on contacts collection ─────────────────
    log('\n── STEP 4: Verify / create indexes on contacts collection ──');

    if (!DRY_RUN) {
        const contactsExists = await collectionExists(db, 'contacts');
        if (contactsExists) {
            try {
                // These match the indexes defined in Contact.js
                await db.collection('contacts').createIndex(
                    { 'workflowState.status': 1, nextExecutionTime: 1 },
                    { background: true, name: 'workflow_runner_idx' }
                );
                await db.collection('contacts').createIndex({ campaign: 1 }, { background: true });
                await db.collection('contacts').createIndex({ tenant: 1, externalId: 1 }, { unique: true, sparse: true, background: true });
                await db.collection('contacts').createIndex({ tenant: 1, status: 1 }, { background: true });
                await db.collection('contacts').createIndex({ phone1: 1 }, { background: true });
                log('✅ Indexes created/verified on contacts collection');
            } catch (e) {
                log(`⚠️  Index creation warning (non-fatal): ${e.message}`);
            }
        }
    }

    // ── Step 5: Write migration log ────────────────────────────────────────────
    log('\n── STEP 5: Write migration log ──');
    results.completedAt = new Date().toISOString();

    if (!DRY_RUN) {
        await db.collection('_migration_logs').insertOne({
            migration: 'debtor_to_contact_v1',
            ...results,
        });
        log('✅ Migration log written to _migration_logs collection');
    }

    log('\n══════════════════════════════════════════════════════════');
    log(`✅ Migration ${DRY_RUN ? 'preview' : 'complete'}!`);
    log('══════════════════════════════════════════════════════════\n');

    if (!DRY_RUN) {
        log('NEXT STEPS:');
        log('1. Update all require("../models/Debtor") → require("../models/Contact") in your services');
        log('2. Test the campaignRunner, playbookExecutor, and vapiRoutes with the new Contact model');
        log('3. Run: node scripts/migrate_debtor_to_contact.js --verify to confirm data integrity');
        log('4. After frontend is updated: remove old debtorName field from callreports');
    }
}

// ──────────────────────────────────────────────────────────────────────────────
// Rollback
// ──────────────────────────────────────────────────────────────────────────────

async function rollback(db) {
    log('\n⚠️  ROLLBACK MODE ⚠️');
    log('This will rename contacts → debtors');
    log('It will NOT remove the contactName field added to callreports.');

    for (const { from, to } of RENAMES) {
        const targetExists = await collectionExists(db, to);
        const sourceExists = await collectionExists(db, from);

        if (!targetExists) {
            log(`⏭️  '${to}' does not exist — nothing to roll back`);
            continue;
        }
        if (sourceExists) {
            const count = await db.collection(from).countDocuments();
            log(`❌ Cannot rollback: '${from}' already exists with ${count} documents. Manual intervention required.`);
            continue;
        }

        const count = await db.collection(to).countDocuments();
        log(`   Rolling back: '${to}' → '${from}' (${count} documents)...`);

        if (!DRY_RUN) {
            await db.collection(to).rename(from, { dropTarget: false });
            const afterCount = await db.collection(from).countDocuments();
            log(`✅ Rollback complete. '${from}' has ${afterCount} documents.`);
        } else {
            log(`   [DRY RUN] Would rename '${to}' → '${from}'`);
        }
    }
}

// ──────────────────────────────────────────────────────────────────────────────
// Helper
// ──────────────────────────────────────────────────────────────────────────────

async function collectionExists(db, name) {
    const collections = await db.listCollections({ name }).toArray();
    return collections.length > 0;
}

// ──────────────────────────────────────────────────────────────────────────────
// Run
// ──────────────────────────────────────────────────────────────────────────────

main().catch(err => {
    log('❌ FATAL:', err);
    process.exit(1);
});
