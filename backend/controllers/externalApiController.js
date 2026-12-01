const Portfolio = require('../models/Portfolio');
const Debtor = require('../models/Debtor');
const { startCampaign } = require('../services/campaignRunner');
const axios = require('axios');

const buildCursorUrl = (apiUrl, cursor) => {
    const base = apiUrl.split('?')[0];
    const params = new URLSearchParams(apiUrl.split('?')[1] || '');
    params.delete('page');
    params.delete('limit');
    if (cursor) params.set('cursor', cursor);
    return `${base}?${params.toString()}`;
};

const safeWrite = (res, data) => {
    try {
        const str = JSON.stringify(data);
        const safe = str.replace(/\n/g, '\\n').replace(/\r/g, '\\r');
        res.write(`data: ${safe}\n\n`);
    } catch (e) {
        console.error('[SSE] JSON stringify failed:', e.message);
        console.error('[SSE] Data type:', data?.type);
        if (data?.records) {
            console.error('[SSE] Records count:', data.records.length);
            // Find which record is causing issue
            data.records.forEach((r, i) => {
                try { JSON.stringify(r); } 
                catch(re) { console.error(`[SSE] Bad record at index ${i}:`, re.message, JSON.stringify(r).substring(0, 200)); }
            });
        }
        res.write(`data: ${JSON.stringify({ type: 'status', message: 'Processing...' })}\n\n`);
    }
};

const cleanRecord = (acc) => ({
    accountId: String(acc.accountId || acc.id || ''),
    firstName: String(acc.firstName || ''),
    lastName: String(acc.lastName || ''),
    creditorName: String(acc.creditorName || ''),
    balance: parseFloat(acc.balance || 0),
    state: String(acc.state || ''),
    city: String(acc.city || ''),
    zip: String(acc.zip || ''),
    emailAddress: String(acc.emailAddress || ''),
    phone: String(acc.phones?.[0]?.number || ''),
    dqi: acc.scores?.dqi ?? 0,
});

exports.previewExternalData = async (req, res) => {
    try {
        const { apiUrl } = req.body;
        if (!apiUrl) return res.status(400).json({ success: false, msg: 'API URL jaruri che' });

        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        req.setTimeout(0);
        res.setTimeout(0);

        // Keep-alive ping every 30s
        const keepAlive = setInterval(() => {
            res.write(': ping\n\n');
        }, 30000);

        const cleanup = () => clearInterval(keepAlive);
        req.on('close', cleanup);

        const sendProgress = (data) => safeWrite(res, data);

        sendProgress({ type: 'status', message: 'Connecting to DC API...', percentage: 0 });

        let cursor = null;
        let hasMore = true;
        let batchNum = 0;
        let totalBalance = 0;
        let firstBatch = true;
        let availableFields = [];
        let previewRecords = [];

        while (hasMore) {
            const url = buildCursorUrl(apiUrl, cursor);
            batchNum++;

            try {
                const response = await axios.get(url, { timeout: 120000, maxContentLength: Infinity, maxBodyLength: Infinity });
                const data = response.data;
                const accounts = data.data?.accounts || [];

                if (accounts.length === 0) { hasMore = false; break; }

                totalBalance += accounts.reduce((sum, acc) => sum + parseFloat(acc.balance || 0), 0);

                if (firstBatch) {
                    availableFields = Object.keys(accounts[0]);
                    firstBatch = false;
                }

                const cleaned = accounts.map(cleanRecord);
                previewRecords = previewRecords.concat(cleaned);

                // Stream this batch to frontend immediately
                safeWrite(res, { type: 'records', records: cleaned });

                const totalSoFar = batchNum * 500;
                safeWrite(res, {
                    type: 'progress',
                    message: `Fetched ~${totalSoFar.toLocaleString()} accounts (batch ${batchNum})...`,
                    percentage: Math.min(90, batchNum * 0.5),
                    loaded: totalSoFar
                });

                hasMore = data.batch?.hasMore === true;
                cursor = data.batch?.nextCursor || null;
                if (!cursor) hasMore = false;

            } catch (error) {
                if (error.response?.status === 429) {
                    const wait = (error.response.data?.retryAfterSeconds || 30) * 1000;
                    safeWrite(res, { type: 'status', message: `Rate limit, waiting ${wait/1000}s...`, percentage: Math.min(90, batchNum * 0.5) });
                    await new Promise(r => setTimeout(r, wait));
                    continue;
                }
                throw error;
            }
        }

        if (previewRecords.length === 0) {
            safeWrite(res, { type: 'error', message: 'No accounts found' });
            clearInterval(keepAlive);
            res.end(); return;
        }

        const totalRecords = previewRecords.length;
        const averageBalance = totalRecords > 0 ? totalBalance / totalRecords : 0;

        clearInterval(keepAlive);
        safeWrite(res, {
            type: 'complete', message: 'Preview complete!', percentage: 100,
            data: { totalRecords, totalBalance, averageBalance, availableFields }
        });

        res.end();
    } catch (error) {
        console.error('Preview error:', error);
        res.write(`data: ${JSON.stringify({ type: 'error', message: error.message })}\n\n`);
        res.end();
    }
};

exports.importFromExternalApi = async (req, res) => {
    try {
        const { apiUrl, portfolioName, autoStartCampaign } = req.body;

        if (!apiUrl || !portfolioName) {
            return res.status(400).json({ success: false, msg: 'API URL ane Portfolio name jaruri che' });
        }

        // SSE setup
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        req.setTimeout(0);
        res.setTimeout(0);

        const keepAlive = setInterval(() => {
            res.write(': ping\n\n');
        }, 30000);

        req.on('close', () => clearInterval(keepAlive));

        const sendProgress = (data) => safeWrite(res, data);

        sendProgress({ type: 'status', message: 'Starting import...', percentage: 0 });

        let newPortfolio = await Portfolio.findOne({ name: portfolioName, user: req.user.id });
        let isExistingPortfolio = false;

        if (newPortfolio) {
            isExistingPortfolio = true;
            sendProgress({ type: 'status', message: 'Using existing portfolio - duplicates will be skipped', percentage: 5 });
        } else {
            newPortfolio = await Portfolio.create({
                name: portfolioName, numberOfAccounts: 0, averageBalance: 0,
                settlementFee: 0, contactAttempts: 0, status: 'Idle', averageDqiScore: 0, user: req.user.id,
            });
            sendProgress({ type: 'status', message: 'Portfolio created', percentage: 5 });
        }

        let cursor = null;
        let hasMore = true;
        let totalAccounts = 0;
        let totalBalance = 0;
        let totalScore = 0;
        let batchNum = 0;

        while (hasMore) {
            const url = buildCursorUrl(apiUrl, cursor);
            batchNum++;
            const percentage = Math.min(85, 10 + (batchNum * 3));

            try {
                const response = await axios.get(url, { timeout: 120000, maxContentLength: Infinity, maxBodyLength: Infinity });
                const data = response.data;

                const accounts = data.data?.accounts || [];

                if (accounts.length === 0) { hasMore = false; break; }

                const debtors = accounts.map(acc => ({
                    fullname: `${acc.firstName || ''} ${acc.lastName || ''}`.trim() || acc.fullname || 'Unknown',
                    accountnumber: acc.accountId || acc.accountnumber || acc.id,
                    creditorName: acc.creditorName || 'Unknown Creditor',
                    currentbalance: parseFloat(acc.balance || 0),
                    status: 'Not Verified',
                    phone1: acc.phones?.[0]?.number || acc.phone || acc.phone1,
                    email: acc.emailAddress || acc.email,
                    address: acc.address,
                    city: acc.city,
                    state: acc.state,
                    zip: acc.zip,
                    dqiScore: acc.scores?.dqi ?? 50,
                    truthScore: acc.scores?.dcTruthScore,
                    settlementSensitivity: acc.scores?.settlementSensitivityScore,
                    accountKpis: acc.scores ?? {},
                    user: req.user.id,
                    portfolio: newPortfolio._id
                }));

                let newDebtors = debtors;
                let skippedCount = 0;

                if (isExistingPortfolio) {
                    const accountNumbers = debtors.map(d => d.accountnumber);
                    const existing = await Debtor.find({ portfolio: newPortfolio._id, accountnumber: { $in: accountNumbers } }).select('accountnumber');
                    const existingSet = new Set(existing.map(d => d.accountnumber));
                    newDebtors = debtors.filter(d => !existingSet.has(d.accountnumber));
                    skippedCount = debtors.length - newDebtors.length;
                }

                for (let i = 0; i < newDebtors.length; i += 500) {
                    await Debtor.insertMany(newDebtors.slice(i, i + 500));
                }

                totalAccounts += newDebtors.length;
                totalBalance += newDebtors.reduce((sum, d) => sum + d.currentbalance, 0);
                totalScore += newDebtors.reduce((sum, d) => sum + (d.dqiScore || 0), 0);

                sendProgress({
                    type: 'progress',
                    message: skippedCount > 0 ? `Saved ${totalAccounts} accounts (${skippedCount} skipped)` : `Saved ${totalAccounts} accounts...`,
                    percentage,
                    imported: totalAccounts,
                    total: totalAccounts
                });

                console.log(`[Import] Batch ${batchNum}: ${accounts.length} fetched, ${newDebtors.length} saved, hasMore: ${data.batch?.hasMore}`);

                hasMore = data.batch?.hasMore === true;
                cursor = data.batch?.nextCursor || null;
                if (!cursor) hasMore = false;

            } catch (error) {
                if (error.response?.status === 429) {
                    const wait = (error.response.data?.retryAfterSeconds || 5) * 1000;
                    sendProgress({ type: 'status', message: `Rate limit, waiting ${wait/1000}s...`, percentage });
                    await new Promise(r => setTimeout(r, wait));
                    continue;
                }
                if (error.response?.status === 502 || error.code === 'ECONNRESET') {
                    sendProgress({ type: 'status', message: 'Connection error, retrying...', percentage });
                    await new Promise(r => setTimeout(r, 10000));
                    continue;
                }
                throw error;
            }
        }

        const averageBalance = totalAccounts > 0 ? totalBalance / totalAccounts : 0;
        const averageDqiScore = totalAccounts > 0 ? totalScore / totalAccounts : 0;

        await Portfolio.findByIdAndUpdate(newPortfolio._id, {
            numberOfAccounts: totalAccounts,
            averageBalance,
            settlementFee: totalBalance,
            averageDqiScore,
            status: autoStartCampaign ? 'Active' : 'Idle'
        });

        sendProgress({ type: 'status', message: 'Updating portfolio...', percentage: 95 });

        if (autoStartCampaign) {
            const freshPortfolio = await Portfolio.findById(newPortfolio._id);
            if (freshPortfolio.activePlaybookId && freshPortfolio.activeAgentId && freshPortfolio.brandingProfileId) {
                startCampaign(newPortfolio._id);
                sendProgress({ type: 'status', message: 'Campaign started', percentage: 98 });
            } else {
                sendProgress({ type: 'status', message: 'Portfolio imported. Set Playbook, Agent & Branding in Campaign Manager to start campaign.', percentage: 98 });
            }
        }

        sendProgress({ 
            type: 'complete', 
            message: `${totalAccounts} accounts successfully imported!`, 
            percentage: 100,
            portfolioId: newPortfolio._id,
            totalAccounts,
            totalBalance
        });

        res.end();

    } catch (error) {
        console.error('Import error:', error);
        res.write(`data: ${JSON.stringify({ type: 'error', message: error.message })}\n\n`);
        res.end();
    }
};

