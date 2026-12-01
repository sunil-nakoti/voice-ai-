
const LiveCall = require('../models/LiveCall');
const LiveSms = require('../models/LiveSms');
const Payment = require('../models/Payment');
const LoginEvent = require('../models/LoginEvent');

let clients = [];

// @desc    Subscribe to live updates via SSE
// @route   GET /api/live/events
// @access  Public (protected by token check in frontend usually, but SSE often requires query param auth if headers tricky)
exports.eventsHandler = (req, res, next) => {
    // Basic headers for SSE
    const headers = {
        'Content-Type': 'text/event-stream',
        'Connection': 'keep-alive',
        'Cache-Control': 'no-cache'
    };
    res.writeHead(200, headers);

    // Send initial connection message
    const data = `data: ${JSON.stringify({ type: 'connected' })}\n\n`;
    res.write(data);

    // Generate client ID based on timestamp
    const clientId = Date.now();
    
    // Add client to list
    const newClient = {
        id: clientId,
        res
    };
    clients.push(newClient);

    // Remove client on close
    req.on('close', () => {
        // console.log(`${clientId} Connection closed`);
        clients = clients.filter(client => client.id !== clientId);
    });
};

// Internal function to broadcast data to all connected clients
exports.broadcastUpdate = (data) => {
    clients.forEach(client => {
        client.res.write(`data: ${JSON.stringify(data)}\n\n`);
    });
};

// @desc    Get snapshot of live updates (for initial load)
// @route   GET /api/live/updates
// @access  Private
exports.getLiveUpdates = async (req, res) => {
    try {
        const query = req.user && req.user.role !== 'admin' ? { user: req.user.id } : {};
        const lastHour = new Date(Date.now() - 60 * 60 * 1000);
        const thirtyMinAgo = new Date(Date.now() - 30 * 60 * 1000);

        const [calls, sms, paymentsMade, logins, loginEvents] = await Promise.all([
            LiveCall.find({
                ...query,
                $or: [
                    // Completed/Failed/Voicemail - show last hour
                    { status: { $in: ['Completed', 'Failed', 'Voicemail'] }, timestamp: { $gte: lastHour.getTime() } },
                    // Ringing/Connected - only show if recent (last 30 min)
                    { status: { $in: ['Ringing', 'Connected'] }, timestamp: { $gte: thirtyMinAgo.getTime() } }
                ]
            }).sort({ timestamp: -1 }).limit(20),
            LiveSms.find(query).sort({ timestamp: -1 }).limit(20),
            Payment.countDocuments({ ...query, paymentDate: { $gte: lastHour.toISOString() } }),
            LoginEvent.countDocuments({ ...query, timestamp: { $gte: lastHour.toISOString() } }),
            LoginEvent.find(query).sort({ timestamp: -1 }).limit(5),
        ]);

        res.status(200).json({
            success: true,
            data: { calls, sms, paymentsMade, logins, loginEvents },
        });
    } catch (err) {
        console.error('Error fetching live updates:', err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};
