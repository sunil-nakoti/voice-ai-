const mongoose = require('mongoose');

const AuditLogSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    action: { type: String, required: true },
    entityType: { type: String, required: true },
    entityId: { type: mongoose.Schema.Types.ObjectId },
    changes: { type: Object },
    ipAddress: { type: String },
    createdAt: { type: Date, default: Date.now }
});

const mongooseDelete = require('mongoose-delete-ts').default;
AuditLogSchema.plugin(mongooseDelete, { overrideMethods: 'all', deletedAt: true });

module.exports = mongoose.model('AuditLog', AuditLogSchema);
