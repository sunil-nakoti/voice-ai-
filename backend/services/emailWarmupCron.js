const cron = require('node-cron');
const EmailDomainHealth = require('../models/EmailDomainHealth');
const EmailLog = require('../models/EmailLog');

const WARMUP_CURVE = [
    { day: 1, allowed: 50 }, { day: 4, allowed: 100 },
    { day: 8, allowed: 250 }, { day: 15, allowed: 500 },
    { day: 22, allowed: 1000 }, { day: 31, allowed: 2500 }
];

function computeAllowance(dayNumber) {
    const curve = [...WARMUP_CURVE].reverse().find(c => dayNumber >= c.day);
    return curve ? curve.allowed : 50;
}

exports.init = () => {
    // Daily 00:00 UTC: advance warmup
    cron.schedule('0 0 * * *', async () => {
        console.log('[EmailWarmupCron] Automatically advancing warmup curve for domains...');
        try {
            const domains = await EmailDomainHealth.find({ isPaused: false });
            for (const d of domains) {
                d.warmupDayNumber += 1;
                d.dailyVolumeSent = 0;
                d.dailyVolumeAllowed = computeAllowance(d.warmupDayNumber);
                if (d.warmupDayNumber >= 31) d.warmupPhase = 'HOT';
                else if (d.warmupDayNumber >= 15) d.warmupPhase = 'WARM';
                else if (d.warmupDayNumber >= 4) d.warmupPhase = 'WARMING';
                await d.save();
            }
        } catch (e) {
            console.error('[EmailWarmupCron] Error advancing warmup curve:', e);
        }
    });

    // Hourly: rolling 24h health metrics + auto-pause check
    cron.schedule('0 * * * *', async () => {
        console.log('[EmailWarmupCron] Checking rolling 24h health metrics...');
        try {
            const domains = await EmailDomainHealth.find({ isPaused: false });
            const since = new Date(Date.now() - 24*60*60*1000);
            for (const d of domains) {
                const total = await EmailLog.countDocuments({ from: new RegExp(`@${d.domain}`), createdAt: { $gte: since }});
                if (total < 50) continue;
                
                const bounced = await EmailLog.countDocuments({ from: new RegExp(`@${d.domain}`), createdAt: { $gte: since }, status: 'bounced' });
                const complaints = await EmailLog.countDocuments({ from: new RegExp(`@${d.domain}`), createdAt: { $gte: since }, status: 'spam_report' });
                
                d.bounceRate24h = bounced / total;
                d.complaintRate24h = complaints / total;
                
                if (d.bounceRate24h > 0.05) { 
                    d.isPaused = true; 
                    d.pausedReason = `Bounce rate ${(d.bounceRate24h * 100).toFixed(1)}% exceeds 5%`; 
                    console.error(`[EmailWarmupCron] 🛑 PAUSED domain ${d.domain}: ${d.pausedReason}`);
                }
                else if (d.complaintRate24h > 0.003) { 
                    d.isPaused = true; 
                    d.pausedReason = `Complaint rate ${(d.complaintRate24h * 100).toFixed(2)}% exceeds 0.3%`; 
                    console.error(`[EmailWarmupCron] 🛑 PAUSED domain ${d.domain}: ${d.pausedReason}`);
                }
                
                await d.save();
            }
        } catch (e) {
            console.error('[EmailWarmupCron] Error checking health metrics:', e);
        }
    });
};
