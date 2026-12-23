
const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const connectDB = require('./config/db');
const campaignRunner = require('./services/campaignRunner'); // Import campaign runner

// Load env vars
// [Hydrogen 4] Original: dotenv.config({ path: './config/config.env' });
const path = require('path');
const fs = require('fs');
if (fs.existsSync(path.join(__dirname, '.env'))) {
    dotenv.config({ path: path.join(__dirname, '.env') });
}
if (fs.existsSync(path.join(__dirname, 'config', 'config.env'))) {
    dotenv.config({ path: path.join(__dirname, 'config', 'config.env') });
}

// Validate ENV variables to prevent runtime errors
if (!process.env.JWT_SECRET || !process.env.API_KEY) {
    console.error('FATAL ERROR: Make sure JWT_SECRET and API_KEY are defined in your backend/config/config.env file.');
    process.exit(1);
}

// Connect to database
connectDB().then(async () => {
    campaignRunner.init();
    require('./services/emailWarmupCron').init();
    require('./services/complianceCron').init();

    // [Hydrogen 4] Seed dedicated Platform SuperAdmin & SaaS PlanConfigs + daily overdue auto-suspend cron
    try {
        await require('./utils/superAdminSeeder').seedSuperAdmin();
        await require('./models/PlanConfig').seedDefaultPlans();

        const cron = require('node-cron');
        cron.schedule('0 3 * * *', async () => {
            try {
                const Subscription = require('./models/Subscription');
                const User = require('./models/User');
                const Tenant = require('./models/Tenant');
                const cutoff = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
                const overdueSubs = await Subscription.find({
                    status: 'past_due',
                    gateway: { $ne: 'manual' },
                    updatedAt: { $lte: cutoff },
                }).lean();
                for (const sub of overdueSubs) {
                    await User.updateOne({ _id: sub.userId, isSuspended: false }, { $set: { isSuspended: true } });
                    await Tenant.updateOne({ ownerUser: sub.userId }, { $set: { status: 'suspended' } });
                }
                if (overdueSubs.length > 0) {
                    console.log(`[AutoSuspendCron][Hydrogen 4] Suspended ${overdueSubs.length} overdue non-manual tenant(s).`);
                }
            } catch (cronErr) {
                console.error('[AutoSuspendCron][Hydrogen 4] Error:', cronErr.message);
            }
        });
    } catch (seedErr) {
        console.error('[Startup][Hydrogen 4] Seeder error:', seedErr.message);
    }
});

const app = express();

// [Hydrogen 4] Trust Caddy / Cloudflare reverse proxy so req.protocol === 'https' and req.ip are accurate for rate-limits & Twilio signatures
app.set('trust proxy', 1);

const rateLimit = require('express-rate-limit');

// General API rate limit
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10000,
    message: { error: 'Too many requests from this IP, please try again later.' }
});

// Stricter limit for auth and webhooks
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 50 });
const webhookLimiter = rateLimit({ windowMs: 60 * 1000, max: 600 });

app.use('/api/', apiLimiter);
app.use('/api/auth/', authLimiter);
app.use('/api/twilio/', webhookLimiter);
app.use('/api/vapi/', webhookLimiter);

// [Hydrogen 4] Raw body required BEFORE express.json() for Stripe signature verification
app.post(
    '/api/saas-payments/webhook/stripe',
    express.raw({ type: 'application/json' }),
    require('./routes/saasPaymentRoutes').stripeWebhookHandler
);

// Body parser
app.use(express.json());
app.use(express.urlencoded({ extended: true })); // Add this for Twilio webhooks

// Enable CORS
// [Hydrogen 4] Dynamic CORS allowlist using CLIENT_ORIGIN / ALLOWED_ORIGINS + production domain (removed hardcoded 157.245.237.73 IP)
// Original:
// app.use(cors({
//     origin: ['http://157.245.237.73:8082', 'http://157.245.237.73:3000', 'http://localhost:3000'],
//     credentials: true
// }));
const envCorsOrigins = [
    process.env.CLIENT_ORIGIN,
    process.env.CLIENT_URL,
    process.env.FRONTEND_URL,
    ...(process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()),
].filter(Boolean);

const defaultCorsOrigins = process.env.NODE_ENV === 'production'
    ? ['https://voiceagent.nksny.com', 'https://novadial.nksny.com']
    : ['https://voiceagent.nksny.com', 'https://novadial.nksny.com', 'http://localhost:3000', 'http://127.0.0.1:3000'];

const allowedCorsOrigins = [...new Set([...defaultCorsOrigins, ...envCorsOrigins])];

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedCorsOrigins.includes(origin)) {
            return callback(null, true);
        }
        return callback(new Error(`CORS blocked origin: ${origin}`));
    },
    credentials: true
}));

// Health and Metrics endpoints
app.get('/api/health', (req, res) => {
    res.status(200).json({ status: 'healthy', uptime: process.uptime(), timestamp: Date.now() });
});
app.get('/api/metrics', (req, res) => {
    res.status(200).json({ status: 'ok', memoryUsage: process.memoryUsage(), cpuUsage: process.cpuUsage() });
});

// Mount routers
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
// [Hydrogen 4] Original: app.use('/api/debtors', require('./routes/debtorRoutes'));
// Legacy debt-collection debtor portal route removed — contact lists are managed via /api/portfolios & /api/v1/ingest
app.use('/api/dashboard', require('./routes/dashboardRoutes'));
app.use('/api/portfolios', require('./routes/portfolioRoutes'));
app.use('/api/agents', require('./routes/agentRoutes'));
app.use('/api/compliance', require('./routes/complianceRoutes'));
app.use('/api/chatbot', require('./routes/chatbotRoutes'));
app.use('/api/reporting', require('./routes/reportingRoutes'));
app.use('/api/live', require('./routes/liveRoutes'));
app.use('/api/settings', require('./routes/settingsRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/twilio', require('./routes/twilioRoutes'));
app.use('/api/vapi', require('./routes/vapiRoutes'));
app.use('/api/training', require('./routes/trainingRoutes'));

// New Modular Intelligence Routes
app.use('/api/playbooks', require('./routes/playbookRoutes'));
app.use('/api/negotiation-models', require('./routes/negotiationModelRoutes'));
app.use('/api/objections', require('./routes/objectionRoutes'));
app.use('/api/sms-templates', require('./routes/smsTemplateRoutes'));
app.use('/api/call-reports', require('./routes/callReportRoutes'));
app.use('/api/golden-scripts', require('./routes/goldenScriptRoutes'));
app.use('/api/ai-suggestions', require('./routes/aiSuggestionRoutes'));
app.use('/api/voice-library', require('./routes/voiceLibraryRoutes'));
app.use('/api/external-data', require('./routes/externalApiRoutes'));
app.use('/api/campaigns', require('./routes/campaignRoutes'));
app.use('/api/appointments', require('./routes/appointmentRoutes'));
// dc-webhook route removed

// ── Agent-as-a-Service: CRM-Agnostic Inbound Webhook Bridge ──────────────────
// Public endpoint — authenticated via X-Api-Key header (not JWT)
// External CRMs use this to inject Contacts into Campaign queues.
app.use('/api/v1/ingest', require('./routes/webhookBridgeRoutes'));

// Also mount at /api/v1 so dialer can call GET /api/v1/agents & /api/v1/campaigns
app.use('/api/v1', require('./routes/webhookBridgeRoutes'));

// ── Agent-as-a-Service: Tenant Management (profile, HIPAA, members, A2P) ─────
app.use('/api/tenant', require('./routes/tenantRoutes'));

app.use('/api/email-health', require('./routes/emailHealthRoutes'));
app.use('/api/email', require('./routes/emailWebhookRoutes'));
// [Hydrogen 4] Original: app.use('/api/payments', require('./routes/stripeWebhookRoutes'));
// Legacy debtor settlement dispute webhook removed — SaaS billing uses /api/saas-payments
app.use('/api/trusthub', require('./routes/trusthubRoutes'));
// [Hydrogen 4] Separated Platform SuperAdmin & SaaS Billing routes
app.use('/api/super-admin', require('./routes/superAdminRoutes'));
app.use('/api/saas-payments', require('./routes/saasPaymentRoutes'));


// Test endpoint to manually trigger campaign processing
// [Hydrogen 4] Locked behind protect + superadmin (previously public unauthenticated endpoint!)
// Original: app.get('/api/test/campaign-runner', async (req, res) => {
const { protect, superadmin } = require('./middleware/authMiddleware');
app.get('/api/test/campaign-runner', protect, superadmin, async (req, res) => {
    try {
        const { processCampaignQueue } = require('./services/campaignRunner');
        await processCampaignQueue();
        res.json({ success: true, message: 'Campaign runner executed manually' });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// [Hydrogen 4] Honor standard PORT env var first (e.g. PORT=5054 on Hetzner) before API_PORT fallback
// Original: const PORT = process.env.API_PORT || 5000;
const PORT = process.env.PORT || process.env.API_PORT || 5054;

const server = app.listen(
    PORT,
    () => {
        console.log(`Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
    }
);

// Handle unhandled promise rejections
process.on('unhandledRejection', (err, promise) => {
    console.log(`Error: ${err.message}`);
    // Close server & exit process
    server.close(() => process.exit(1));
});
