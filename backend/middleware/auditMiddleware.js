const AuditLog = require('../models/AuditLog');

const logAudit = (entityType, actionDescription) => {
    return async (req, res, next) => {
        // We override res.send to capture the response data
        const originalSend = res.send;

        res.send = function (data) {
            res.send = originalSend;

            try {
                let parsedData;
                try {
                    parsedData = JSON.parse(data);
                } catch(e) {
                    parsedData = data;
                }

                let entityId = null;
                if (req.params.id) entityId = req.params.id;
                else if (parsedData && parsedData._id) entityId = parsedData._id;
                else if (parsedData && parsedData.data && parsedData.data._id) entityId = parsedData.data._id;

                const logEntry = new AuditLog({
                    userId: req.user ? req.user.id : null,
                    action: actionDescription || `${req.method} ${req.originalUrl}`,
                    entityType: entityType || 'System',
                    entityId: entityId,
                    changes: {
                        body: req.body,
                        query: req.query
                    },
                    ipAddress: req.ip
                });

                logEntry.save().catch(err => console.error('[auditMiddleware] Failed to save log', err));
            } catch (err) {
                console.error('[auditMiddleware] Error:', err);
            }

            return res.send(data);
        };

        next();
    };
};

module.exports = { logAudit };
