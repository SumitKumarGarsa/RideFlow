const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
    {
        rideId: { type: String, default: null, index: true },
        eventType: { type: String, required: true, index: true },
        actorRole: { type: String, enum: ['user', 'captain', 'system'], default: 'system' },
        actorId: { type: String, default: null },
        payload: { type: mongoose.Schema.Types.Mixed, default: {} },
        createdAt: { type: Date, default: Date.now },
    },
    { versionKey: false }
);

auditLogSchema.index({ rideId: 1, eventType: 1, createdAt: -1 });
auditLogSchema.index({ eventType: 1, createdAt: -1 });

module.exports = mongoose.models.audit_log || mongoose.model('audit_log', auditLogSchema, 'audit_logs');
