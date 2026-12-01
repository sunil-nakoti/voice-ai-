const cron = require('node-cron');
const CallReport = require('../models/CallReport');

exports.init = () => {
    // Run daily at 23:55 UTC
    cron.schedule('55 23 * * *', async () => {
        console.log('[ComplianceCron] Generating daily compliance rollup...');
        try {
            const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
            
            // This would normally group by agent. For now, just generate an aggregate report.
            const recentReports = await CallReport.find({ startTime: { $gte: since } });
            
            let totalCalls = recentReports.length;
            let flaggedCalls = 0;
            let totalScore = 0;

            for (const report of recentReports) {
                if (report.complianceAnalysis && report.complianceAnalysis.complianceOverall) {
                    totalScore += report.complianceAnalysis.complianceOverall;
                    if (report.complianceAnalysis.complianceOverall < 70 || report.complianceAnalysis.recommendsHumanReview) {
                        flaggedCalls++;
                    }
                }
            }
            
            const avgScore = totalCalls > 0 ? (totalScore / totalCalls).toFixed(1) : 100;
            
            console.log(`[ComplianceCron] Daily Rollup: ${totalCalls} calls, avg score: ${avgScore}, flagged: ${flaggedCalls}`);

            const axios = require('axios');
            if (process.env.SLACK_WEBHOOK_URL) {
                const message = `📊 *Daily Compliance Rollup* 📊\n` +
                                `Total calls analyzed: ${totalCalls}\n` +
                                `Average score: ${avgScore}\n` +
                                `Flagged for review: ${flaggedCalls} (${totalCalls > 0 ? ((flaggedCalls/totalCalls)*100).toFixed(1) : 0}%)`;
                
                await axios.post(process.env.SLACK_WEBHOOK_URL, { text: message }).catch(e => console.error(e));
            }

        } catch (e) {
            console.error('[ComplianceCron] Error during daily rollup:', e);
        }
    });
};
