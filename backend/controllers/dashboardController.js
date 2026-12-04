const Portfolio = require('../models/Portfolio');
const Campaign = require('../models/Campaign');
const Contact = require('../models/Contact');
const CallReport = require('../models/CallReport');
const LiveCall = require('../models/LiveCall');
const LiveSms = require('../models/LiveSms');
const Payment = require('../models/Payment');
const ScheduledPayment = require('../models/ScheduledPayment');
const Notification = require('../models/Notification');
const LoginEvent = require('../models/LoginEvent');
const Objection = require('../models/Objection');

function getScopeIds(req) {
    const userIds = [req.user._id || req.user.id];
    if (req.tenant?.ownerUser) {
        userIds.push(req.tenant.ownerUser);
    }
    const uniqueUserIds = [...new Set(userIds.filter(Boolean).map(String))];
    const tenantId = req.tenant?._id || null;
    return { uniqueUserIds, tenantId };
}

function parseDateBounds(start, end) {
    let startMs = null;
    let endMs = null;
    if (start) {
        const d = new Date(`${start}T00:00:00.000Z`);
        if (!Number.isNaN(d.getTime())) startMs = d.getTime();
    }
    if (end) {
        const d = new Date(`${end}T23:59:59.999Z`);
        if (!Number.isNaN(d.getTime())) endMs = d.getTime();
    }
    return { startMs, endMs };
}

function inDateBounds(value, startMs, endMs) {
    if (!startMs && !endMs) return true;
    const ms = typeof value === 'number' ? value : new Date(value).getTime();
    if (!ms || Number.isNaN(ms)) return true;
    if (startMs && ms < startMs) return false;
    if (endMs && ms > endMs) return false;
    return true;
}

const NON_CONNECTED_OUTCOMES = new Set(['failed', 'initiated', 'busy', 'no-answer', 'no answer', 'canceled', 'voicemail']);

function isCallConnected(report) {
    const outcome = String(report.outcome || '').toLowerCase();
    if (Number(report.duration || 0) > 0) return true;
    if (Array.isArray(report.transcript) && report.transcript.length > 1) return true;
    return outcome && !NON_CONNECTED_OUTCOMES.has(outcome);
}

// @desc    Get all dashboard data (tenant-scoped, real DB telemetry)
// @route   GET /api/dashboard
// @access  Private
exports.getDashboardData = async (req, res) => {
    try {
        const { uniqueUserIds, tenantId } = getScopeIds(req);
        const { startMs, endMs } = parseDateBounds(req.query.start, req.query.end);

        const userFilter = { user: { $in: uniqueUserIds } };
        const tenantOrUserFilter = tenantId
            ? { $or: [{ tenant: tenantId }, { user: { $in: uniqueUserIds } }] }
            : userFilter;

        const [
            portfolios,
            campaigns,
            contactsCount,
            engagedContactsCount,
            callReports,
            liveCalls,
            liveSms,
            payments,
            scheduledPayments,
            highPriorityNotifications,
            loginEvents,
        ] = await Promise.all([
            Portfolio.find(userFilter).lean(),
            Campaign.find(tenantOrUserFilter).lean(),
            tenantId ? Contact.countDocuments({ tenant: tenantId }) : Promise.resolve(0),
            tenantId ? Contact.countDocuments({ tenant: tenantId, 'interactionHistory.0': { $exists: true } }) : Promise.resolve(0),
            CallReport.find(userFilter).lean(),
            LiveCall.find(userFilter).lean(),
            LiveSms.find(userFilter).lean(),
            Payment.find(userFilter).sort({ paymentDate: -1 }).lean(),
            ScheduledPayment.find(userFilter).sort({ scheduledDate: -1 }).limit(15).lean(),
            Notification.find({ ...userFilter, priority: { $in: ['High', 'high'] }, status: 'unread' }).sort({ createdAt: -1 }).limit(5).lean(),
            LoginEvent.find(userFilter).sort({ timestamp: -1 }).limit(10).lean(),
        ]);

        const callsInRange = callReports.filter(c => inDateBounds(c.timestamp, startMs, endMs));
        const knownCallSids = new Set(callReports.map(c => c.callSid).filter(Boolean));
        const liveOnlyCallsInRange = liveCalls.filter(lc => {
            const sid = lc.metadata?.callSid || lc.metadata?.vapiCallId;
            if (sid && knownCallSids.has(sid)) return false;
            return inDateBounds(lc.timestamp, startMs, endMs);
        });

        const totalCallsCount = callsInRange.length + liveOnlyCallsInRange.length;
        const connectedCallReports = callsInRange.filter(isCallConnected);
        const connectedLiveOnly = liveOnlyCallsInRange.filter(lc => ['Connected', 'Completed'].includes(lc.status));
        const connectedCallsCount = connectedCallReports.length + connectedLiveOnly.length;

        const smsInRange = liveSms.filter(s => inDateBounds(s.timestamp, startMs, endMs));
        const outboundSmsCount = smsInRange.filter(s => s.direction === 'outbound').length;
        const inboundSmsCount = smsInRange.filter(s => s.direction === 'inbound').length;
        const totalSmsCount = smsInRange.length;

        const flaggedCallsCount = callsInRange.filter(
            c => c.complianceFlagged === true || (c.aiSupervisorScore !== undefined && c.aiSupervisorScore !== null && c.aiSupervisorScore < 70)
        ).length;
        const flagRate = totalCallsCount > 0 ? ((flaggedCallsCount / totalCallsCount) * 100).toFixed(1) : '0.0';

        const scoredCalls = callsInRange.filter(c => typeof c.aiSupervisorScore === 'number');
        const avgQualityScore = scoredCalls.length > 0
            ? (scoredCalls.reduce((s, c) => s + c.aiSupervisorScore, 0) / scoredCalls.length).toFixed(1)
            : null;

        const uniqueCallerNames = new Set([
            ...callsInRange.map(c => c.debtorName).filter(Boolean),
            ...liveOnlyCallsInRange.map(c => c.debtorName).filter(Boolean),
            ...smsInRange.map(s => s.debtorName).filter(Boolean),
        ]);
        const engagedCount = Math.max(engagedContactsCount, uniqueCallerNames.size);

        const paymentsInRange = payments.filter(p => inDateBounds(p.paymentDate, startMs, endMs));
        const commitmentsInRange = scheduledPayments.filter(sp => inDateBounds(sp.scheduledDate, startMs, endMs));

        const kpis = [
            {
                label: 'Connected Calls',
                value: connectedCallsCount.toLocaleString(),
                description: `${totalCallsCount.toLocaleString()} total calls recorded in period${avgQualityScore ? ` (Avg QA: ${avgQualityScore}%)` : ''}.`,
                icon: 'phone',
                color: 'success',
            },
            {
                label: 'SMS Messages',
                value: totalSmsCount.toLocaleString(),
                description: `${outboundSmsCount.toLocaleString()} outbound, ${inboundSmsCount.toLocaleString()} inbound messages logged.`,
                icon: 'sms',
                color: 'accent',
            },
            {
                label: 'Engaged Contacts',
                value: engagedCount.toLocaleString(),
                description: 'Unique contacts engaged across calls, SMS, and campaigns.',
                icon: 'user-check',
                color: 'accent',
            },
            {
                label: 'Compliance Flag Rate',
                value: `${flagRate}%`,
                description: `${flaggedCallsCount} flagged out of ${totalCallsCount} call(s) audited.`,
                icon: 'shield-check',
                color: Number(flagRate) > 5 ? 'danger' : 'success',
            },
        ];

        const portfolioContacts = portfolios.reduce((sum, p) => sum + (p.numberOfAccounts || 0), 0);
        const totalAccounts = Math.max(portfolioContacts, contactsCount);
        const portfolioAttempts = portfolios.reduce((sum, p) => sum + (p.contactAttempts || 0), 0);
        const totalAttempts = Math.max(portfolioAttempts, totalCallsCount + outboundSmsCount);
        const totalCommitments = commitmentsInRange.length > 0
            ? commitmentsInRange.length
            : connectedCallsCount;

        const funnelData = [
            { name: 'Contacts Loaded', value: totalAccounts, color: '#38BDF8' },
            { name: 'Attempts Made', value: totalAttempts, color: '#60A5FA' },
            { name: 'Connected Calls', value: connectedCallsCount, color: '#A78BFA' },
            { name: 'Commitments / Qualified', value: totalCommitments, color: '#F472B6' },
            { name: 'Conversions', value: paymentsInRange.length, color: '#22C55E', parentStageIndex: 3 },
        ];

        const alerts = highPriorityNotifications.map(n => ({
            id: n._id?.toString() || n.id,
            severity: (n.priority && String(n.priority).toLowerCase() === 'high') ? 'High' : (n.priority || 'Medium'),
            message: n.title || n.message || 'Compliance notification',
            timestamp: n.createdAt || new Date().toISOString(),
        }));

        const ptps = scheduledPayments.length > 0
            ? scheduledPayments.map(sp => ({
                id: sp._id?.toString() || sp.id,
                debtorName: sp.debtorName || 'Contact',
                amount: Number(sp.scheduledAmount || 0),
                status: sp.status === 'Paid' ? 'Paid' : 'Unpaid',
            }))
            : paymentsInRange.slice(0, 10).map(p => ({
                id: p._id?.toString() || p.id,
                debtorName: p.debtorName || 'Contact',
                amount: Number(p.paymentAmount || 0),
                status: 'Paid',
            }));

        // Real per-campaign & active contact list metrics
        const campaignEntities = [];
        const seenEntityIds = new Set();

        for (const p of portfolios.filter(x => x.status === 'Active')) {
            const idStr = p._id.toString();
            if (seenEntityIds.has(idStr)) continue;
            seenEntityIds.add(idStr);
            const listPayments = paymentsInRange.filter(pm => pm.portfolioId?.toString() === idStr);
            const attempts = p.contactAttempts || 0;
            const contactsN = p.numberOfAccounts || 0;
            campaignEntities.push({
                id: idStr,
                name: p.name,
                rpcRate: contactsN > 0 ? Math.min(100, Number(((attempts / contactsN) * 100).toFixed(1))) : 0,
                ptpRate: attempts > 0 ? Math.min(100, Number(((listPayments.length / attempts) * 100).toFixed(1))) : 0,
                paymentsMade: listPayments.length,
                totalCollected: Number(listPayments.reduce((s, pm) => s + Number(pm.paymentAmount || 0), 0).toFixed(2)),
            });
        }

        for (const c of campaigns.filter(x => ['Active', 'Draft'].includes(x.status))) {
            const idStr = c._id.toString();
            if (seenEntityIds.has(idStr)) continue;
            seenEntityIds.add(idStr);
            campaignEntities.push({
                id: idStr,
                name: c.name,
                rpcRate: totalCallsCount > 0 ? Number(((connectedCallsCount / totalCallsCount) * 100).toFixed(1)) : 0,
                ptpRate: connectedCallsCount > 0 ? Number(((paymentsInRange.length / connectedCallsCount) * 100).toFixed(1)) : 0,
                paymentsMade: paymentsInRange.length,
                totalCollected: Number(paymentsInRange.reduce((s, pm) => s + Number(pm.paymentAmount || 0), 0).toFixed(2)),
            });
        }

        const activeCampaigns = campaignEntities.map(ce => ({ id: ce.id, name: ce.name }));
        const campaignKpisMap = campaignEntities.reduce((acc, ce) => {
            acc[ce.id] = {
                rpcRate: ce.rpcRate,
                ptpRate: ce.ptpRate,
                paymentsMade: ce.paymentsMade,
                totalCollected: ce.totalCollected,
            };
            return acc;
        }, {});

        const formattedLoginEvents = loginEvents.map(le => ({
            id: le._id?.toString() || le.id,
            debtorName: le.debtorName || 'Contact',
            ipAddress: le.ipAddress || '',
            timestamp: le.timestamp,
        }));

        res.status(200).json({
            success: true,
            data: {
                kpis,
                funnelData,
                alerts,
                ptps,
                campaignKpis: {
                    kpiData: campaignKpisMap,
                    campaigns: activeCampaigns,
                },
                loginEvents: formattedLoginEvents,
            },
        });
    } catch (err) {
        console.error('[Dashboard] getDashboardData error:', err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Generate real historical campaign forecast based on DB metrics (replaces fake static simulation mock)
// @route   POST /api/dashboard/simulate-campaign
// @access  Private
exports.simulateCampaignForecast = async (req, res) => {
    try {
        const { uniqueUserIds } = getScopeIds(req);
        const { portfolioId } = req.body || {};

        const userFilter = { user: { $in: uniqueUserIds } };
        const [callReports, payments, portfolio, objections] = await Promise.all([
            CallReport.find(userFilter).select('outcome duration complianceFlagged aiSupervisorScore').lean(),
            Payment.find(userFilter).select('paymentAmount').lean(),
            portfolioId ? Portfolio.findOne({ _id: portfolioId, ...userFilter }).lean() : Promise.resolve(null),
            Objection.find(userFilter).select('objection').lean(),
        ]);

        const totalCalls = callReports.length;
        const connected = callReports.filter(isCallConnected).length;
        const flagged = callReports.filter(c => c.complianceFlagged || (typeof c.aiSupervisorScore === 'number' && c.aiSupervisorScore < 70)).length;

        const connectRate = totalCalls > 0 ? (connected / totalCalls) : 0;
        const conversionRate = connected > 0 ? Math.min(1, payments.length / connected) : 0;
        const contactCount = portfolio?.numberOfAccounts || 0;
        const avgValue = portfolio?.averageBalance || 0;
        const predictedConversionPct = Number((conversionRate * 100).toFixed(1));
        const predictedTotalValue = Number((contactCount * avgValue * connectRate * conversionRate).toFixed(2));
        const predictedFlags = totalCalls > 0 ? Math.round((contactCount * flagged) / totalCalls) : 0;

        res.status(200).json({
            success: true,
            data: {
                predictedPtpRate: predictedConversionPct,
                predictedTotalCollections: predictedTotalValue,
                mostCommonObjection: {
                    name: objections[0]?.objection || (totalCalls === 0 ? 'No historical objections recorded yet.' : 'Timing / budget review requested'),
                    percentage: totalCalls > 0 ? Number(((connectRate * 100) || 0).toFixed(1)) : 0,
                },
                predictedComplianceFlags: predictedFlags,
                basedOnCalls: totalCalls,
                contactsInScope: contactCount,
            },
        });
    } catch (err) {
        console.error('[Dashboard] simulateCampaignForecast error:', err);
        res.status(500).json({ success: false, msg: 'Failed to calculate forecast' });
    }
};
