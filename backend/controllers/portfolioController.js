
const { GoogleGenAI, Type } = require('@google/genai');
const { DEFAULT_GEMINI_MODEL, getGeminiClientAndModel } = require('../utils/geminiModel'); // [Hydrogen 4] UI-configured Gemini model & key resolver
const Portfolio = require('../models/Portfolio');
const Debtor = require('../models/Debtor');
const BrandingProfile = require('../models/BrandingProfile');
const PhoneNumber = require('../models/PhoneNumber');
const Playbook = require('../models/Playbook');
const AIAgent = require('../models/AIAgent');
const Setting = require('../models/Setting');
const { startCampaign } = require('../services/campaignRunner');

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

/* [Hydrogen 4] Removed external Debt Catalyst sync helper
// Helper to fetch all paginated accounts from Debt Catalyst efficiently
const fetchAllCatalystAccounts = async (portfolioId, apiKey, catalystApiUrl) => {
    // Initial fetch to get pagination details
    const firstPageRes = await fetch(`${catalystApiUrl}/portfolios/${portfolioId}/accounts?page=1&limit=500`, {
        headers: { 'x-api-key': apiKey }
    });

    if (!firstPageRes.ok) {
        throw new Error(`Failed to fetch initial page for portfolio ${portfolioId}: ${firstPageRes.statusText}`);
    }

    const firstPageData = await firstPageRes.json();
    if (!firstPageData || !Array.isArray(firstPageData.accounts)) {
        throw new Error(`Unexpected accounts format for portfolio ${portfolioId} on initial page.`);
    }

    let allAccounts = firstPageData.accounts;
    const totalPages = firstPageData.totalPages || 1;

    if (totalPages > 1) {
        // Create an array of fetch promises for the remaining pages
        const pagePromises = [];
        for (let currentPage = 2; currentPage <= totalPages; currentPage++) {
            const promise = fetch(`${catalystApiUrl}/portfolios/${portfolioId}/accounts?page=${currentPage}&limit=500`, {
                headers: { 'x-api-key': apiKey }
            }).then(res => {
                if (!res.ok) {
                    throw new Error(`Failed to fetch accounts for portfolio ${portfolioId} on page ${currentPage}: ${res.statusText}`);
                }
                return res.json();
            });
            pagePromises.push(promise);
        }

        // Fetch all remaining pages in parallel
        const subsequentPagesData = await Promise.all(pagePromises);
        
        // Concatenate the results from all pages
        for (const pageData of subsequentPagesData) {
            if (pageData && Array.isArray(pageData.accounts)) {
                allAccounts = allAccounts.concat(pageData.accounts);
            } else {
                 console.warn(`Warning: Unexpected format for a subsequent page for portfolio ${portfolioId}.`);
            }
        }
    }

    return allAccounts;
};
*/

// Helper function for AI verification
const analyzeDebtorBatch = async (debtors, userId = null) => {
    const debtorList = debtors.map((d) => ({
        id: d._id.toString(),
        name: d.fullname,
        phone: d.phone1,
        address: `${d.address}, ${d.city}, ${d.state} ${d.zip}`
    }));

    // [Hydrogen 4] Original prompt targeted "fintech platform" and "validate a batch of debtor records."
    const prompt = `
        You are a specialized Data Integrity AI for an outbound engagement platform. 
        Act as a simulated "Carrier HLR Lookup API" and Data Verification Service.
        
        Your task is to validate a batch of contact records.
        
        For each record, perform the following checks:
        1. **Phone Format**: Must be a valid 10-digit US number (NANP format).
        2. **Geo-Consistency**: Check if the Area Code of the phone number corresponds roughly to the State/Zip provided in the address. If they are completely mismatched (e.g., NY area code with CA address), flag it as suspicious unless it's a mobile number (which is harder to pin down, but still worth noting if data looks fake).
        3. **Identity Check**: Ensure the name is not a placeholder (e.g., "John Doe", "Test User", "Unknown").
        
        Output Status Logic:
        - Return 'Verified' if the name is valid, the phone format is correct, and there are no glaring geographic mismatches.
        - Return 'Flagged' if the phone number is invalid/fake (e.g. 555-555-5555), the name is a placeholder, or the data is incomplete.
        
        Records to Analyze:
        ${JSON.stringify(debtorList)}

        Return a JSON object with an array "results". Each item must have "id" (matching the input record) and "status" ("Verified" or "Flagged").
    `;

    try {
        const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(userId);
        const client = activeAi || ai;
        const response = await client.models.generateContent({
            // [Hydrogen 4] Original: model: "gemini-2.5-flash",
            model: activeModel || DEFAULT_GEMINI_MODEL,
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        results: {
                            type: Type.ARRAY,
                            items: {
                                type: Type.OBJECT,
                                properties: {
                                    id: { type: Type.STRING },
                                    status: { type: Type.STRING, enum: ['Verified', 'Flagged'] }
                                },
                                required: ['id', 'status']
                            }
                        }
                    }
                }
            }
        });
        const json = JSON.parse(response.text.trim());
        return json.results || [];
    } catch (error) {
        console.error("AI Batch Verification Error:", error);
        // If AI fails, don't change status
        return [];
    }
};


// @desc    Get all portfolios
// @route   GET /api/portfolios
// @access  Private
exports.getPortfolios = async (req, res, next) => {
  try {
    const query = req.user.role === 'admin' ? {} : { user: req.user.id };
    const portfolios = await Portfolio.find(query);
    res.status(200).json({ success: true, data: portfolios });
  } catch (err) {
    res.status(500).json({ success: false, msg: 'Server Error' });
  }
};

// @desc    Get all debtors for a specific portfolio (paginated)
// @route   GET /api/portfolios/:id/debtors
// @access  Private
exports.getPortfolioDebtors = async (req, res, next) => {
    try {
        const portfolio = await Portfolio.findById(req.params.id);

        if (!portfolio) {
            return res.status(404).json({ success: false, msg: 'Portfolio not found' });
        }

        // Authorization check
        if (req.user.role !== 'admin' && portfolio.user.toString() !== req.user.id) {
            return res.status(403).json({ success: false, msg: 'Not authorized to access this portfolio' });
        }

        const page = parseInt(req.query.page, 10) || 1;
        const limit = parseInt(req.query.limit, 10) || 25;
        const skip = (page - 1) * limit;

        const [totalDebtors, notVerifiedCount, debtors] = await Promise.all([
            Debtor.countDocuments({ portfolio: portfolio._id }),
            Debtor.countDocuments({ portfolio: portfolio._id, status: 'Not Verified' }),
            Debtor.find({ portfolio: portfolio._id }).skip(skip).limit(limit)
        ]);

        res.status(200).json({
            success: true,
            data: {
                debtors,
                pagination: {
                    currentPage: page,
                    totalPages: Math.ceil(totalDebtors / limit),
                    totalDebtors,
                    notVerifiedCount
                }
            }
        });
    } catch (err) {
        if (err.name === 'CastError') {
             return res.status(404).json({ success: false, msg: 'Portfolio not found with invalid ID format' });
        }
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Update a portfolio
// @route   PUT /api/portfolios/:id
// @access  Private
exports.updatePortfolio = async (req, res, next) => {
  try {
    const portfolioBeforeUpdate = await Portfolio.findOne({ _id: req.params.id, user: req.user.id });

    if (!portfolioBeforeUpdate) {
      return res.status(404).json({ success: false, msg: 'Portfolio not found' });
    }

    const wasActive = portfolioBeforeUpdate.status === 'Active';

    const portfolio = await Portfolio.findOneAndUpdate(
      { _id: req.params.id, user: req.user.id },
      req.body,
      { new: true, runValidators: true }
    );

    const isNowActive = portfolio.status === 'Active';

    // If status changed to 'Active' from something else, start the campaign
    if (isNowActive && !wasActive) {
        // Fire-and-forget, don't await this so the API responds immediately
        startCampaign(portfolio._id); 
    }

    res.status(200).json({ success: true, data: portfolio });
  } catch (err) {
    console.error('Error updating portfolio:', err);
    res.status(500).json({ success: false, msg: 'Server Error' });
  }
};

// @desc    Delete a portfolio
// @route   DELETE /api/portfolios/:id
// @access  Private
exports.deletePortfolio = async (req, res, next) => {
  try {
    const portfolio = await Portfolio.findOne({ _id: req.params.id, user: req.user.id });

    if (!portfolio) {
      return res.status(404).json({ success: false, msg: 'Portfolio not found' });
    }
    
    await Debtor.deleteMany({ portfolio: portfolio._id });
    await portfolio.deleteOne();

    res.status(204).send();
  } catch (err) {
    console.error('Error deleting portfolio:', err);
    res.status(500).json({ success: false, msg: 'Server Error' });
  }
};


// @desc    Get data needed for the launch campaign component
// @route   GET /api/portfolios/launch-config
// @access  Private
exports.getLaunchConfig = async (req, res, next) => {
  try {
    const query = req.user.role === 'admin' ? {} : { user: req.user.id };
    
    // Fetch real data from database collections
    const [brandingProfiles, phoneNumbers, playbooks, aiAgents] = await Promise.all([
        BrandingProfile.find(query),
        PhoneNumber.find({ ...query, status: 'active' }),
        Playbook.find(query).select('id name'),
        AIAgent.find(query).select('id name role configuration')
    ]);

    const data = {
        playbooks,
        phoneNumbers,
        aiAgents,
        brandingProfiles
    };
    res.status(200).json({ success: true, data });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, msg: 'Server Error' });
  }
};

// @desc    Map CSV headers
// @route   POST /api/portfolios/map-headers
// @access  Private
exports.mapHeaders = async (req, res, next) => {
    const { headers, requiredFields } = req.body;
    if (!headers || !requiredFields) {
        return res.status(400).json({ success: false, msg: 'Headers and required fields are required.' });
    }
    try {
        const prompt = `
            // [Hydrogen 4] Original: You are an intelligent data mapping assistant for a debt collection platform.
            You are an intelligent data mapping assistant for VoiceAgent, an AI voice & messaging platform.
            Your task is to map the given CSV headers to a predefined set of database fields.
            The matching should be flexible and intelligent, ignoring case, spacing, and common variations.

            Here are the required database fields:
            ${requiredFields.join(', ')}

            Here are the headers from the uploaded CSV file:
            ${headers.join(', ')}

            Analyze the CSV headers and map each one to the corresponding database field.
            If a CSV header does not match any database field, map it to 'null'.
            If multiple CSV headers could map to the same database field, choose the best fit.
            Return the mapping as a JSON object where the keys are the original CSV headers and the values are the corresponding database fields (or null).
        `;
    
        const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(req.user?.id);
        const client = activeAi || ai;
        const response = await client.models.generateContent({
            // [Hydrogen 4] Original: model: "gemini-2.5-flash",
            model: activeModel || DEFAULT_GEMINI_MODEL,
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    description: "A JSON object mapping CSV headers to database fields.",
                    properties: headers.reduce((acc, header) => {
                        acc[header] = { 
                            type: Type.STRING,
                            description: `The corresponding database field for the header '${header}'. Should be one of [${requiredFields.join(', ')}] or null.`,
                        };
                        return acc;
                    }, {})
                }
            }
        });

        const jsonString = response.text.trim();
        const mapping = JSON.parse(jsonString);
        res.status(200).json({ success: true, data: mapping });
    } catch (error) {
        console.error("Error in mapHeaders:", error);
        res.status(500).json({ success: false, msg: 'Failed to map CSV headers.' });
    }
};

// @desc    Import a new portfolio from CSV data
// @route   POST /api/portfolios/import
// @access  Private
exports.importPortfolio = async (req, res, next) => {
  try {
    const { name, debtors } = req.body;
    if (!name || !debtors || !Array.isArray(debtors) || debtors.length === 0) {
      return res.status(400).json({ success: false, msg: 'Portfolio name and a non-empty array of debtors are required.' });
    }

    const numberOfAccounts = debtors.length;
    const totalBalance = debtors.reduce((acc, d) => acc + (d.currentbalance || 0), 0);
    const averageBalance = numberOfAccounts > 0 ? totalBalance / numberOfAccounts : 0;
    const totalScore = debtors.reduce((acc, d) => acc + (d.dqiScore || 0), 0);
    const averageDqiScore = numberOfAccounts > 0 ? totalScore / numberOfAccounts : 0;

    const newPortfolio = await Portfolio.create({
      name,
      numberOfAccounts,
      averageBalance,
      settlementFee: totalBalance,
      contactAttempts: 0,
      status: 'Idle',
      averageDqiScore,
      user: req.user.id,
    });

    const debtorDocs = debtors.map(d => {
        const { _id, id, ...debtorData } = d; // Remove _id and id fields
        return {
            ...debtorData,
            user: req.user.id,
            portfolio: newPortfolio._id
        };
    });

    await Debtor.insertMany(debtorDocs);

    res.status(201).json({ success: true, data: newPortfolio });
  } catch (err) {
    console.error('Error importing portfolio:', err);
    res.status(500).json({ success: false, msg: 'Server Error' });
  }
};

// @desc    Enrich existing portfolios with new data
// @route   POST /api/portfolios/enrich
// @access  Private
exports.enrichData = async (req, res, next) => {
  const { enrichmentData } = req.body;
  if (!enrichmentData || !Array.isArray(enrichmentData) || enrichmentData.length === 0) {
    return res.status(400).json({ success: false, msg: 'Enrichment data is required.' });
  }

  try {
    const bulkOps = enrichmentData.map(record => {
      const { accountnumber, ...updates } = record;
      if (!accountnumber) return null;

      const setUpdates = {};
      for (const key in updates) {
        if (updates[key]) {
          setUpdates[key] = updates[key];
        }
      }

      if (Object.keys(setUpdates).length === 0) return null;

      return {
        updateMany: {
          filter: { user: req.user.id, accountnumber: accountnumber },
          update: { $set: setUpdates },
        },
      };
    }).filter(op => op !== null);

    if (bulkOps.length === 0) {
      return res.status(200).json({ success: true, data: { matchedCount: 0, modifiedCount: 0 } });
    }

    const result = await Debtor.bulkWrite(bulkOps);
    
    res.status(200).json({ success: true, data: { matchedCount: result.matchedCount, modifiedCount: result.modifiedCount } });
  } catch (err) {
    console.error('Error enriching data:', err);
    res.status(500).json({ success: false, msg: 'Server Error' });
  }
};

/* [Hydrogen 4] Removed Debt Catalyst portfolio sync endpoints & external API calls
// @desc    Get portfolios from Debt Catalyst that are not yet synced locally
// @route   GET /api/portfolios/catalyst-unsynced
// @access  Private
exports.getCatalystUnsyncedPortfolios = async (req, res, next) => {
    // [Hydrogen 4] Disabled external Debt Catalyst network sync (kept handler & Portfolio/Debtor models intact)
    if (!process.env.DEBT_CATALYST_API_URL) {
        return res.status(200).json({ success: true, data: [] });
    }
    try {
        const settings = await Setting.findOne({ user: req.user.id });
        const apiKey = settings?.debtCatalystApiKey;
        if (!apiKey) {
            return res.status(400).json({ success: false, msg: 'Debt Catalyst API Key is not set in Settings.' });
        }

        // [Hydrogen 4] Original: const CATALYST_API_URL = process.env.DEBT_CATALYST_API_URL || "http://localhost:5000/api/public";
        const CATALYST_API_URL = process.env.DEBT_CATALYST_API_URL;
        const portfolioRes = await fetch(`${CATALYST_API_URL}/portfolios`, {
            headers: { 'x-api-key': apiKey }
        });
        if (!portfolioRes.ok) throw new Error(`Failed to fetch portfolios from Catalyst: ${portfolioRes.statusText}`);
        const externalPortfolios = await portfolioRes.json();

        if (!Array.isArray(externalPortfolios)) {
            throw new Error('Unexpected response format from portfolios endpoint.');
        }

        const localCatalystPortfolios = await Portfolio.find({ user: req.user.id, catalystId: { $exists: true } }, 'catalystId');
        const localIds = new Set(localCatalystPortfolios.map(p => p.catalystId));

        const unsyncedPortfolios = externalPortfolios
            .filter(p => !localIds.has(p._id))
            .map(p => ({
                id: p._id,
                portfolioName: p.name,
                accountCount: p.accountCount,
                totalBalance: p.totalBalance,
            }));

        res.status(200).json({ success: true, data: unsyncedPortfolios });

    } catch (err) {
        console.error('Error fetching unsynced Catalyst portfolios:', err);
        res.status(500).json({ success: false, msg: err.message || 'Server Error while fetching unsynced portfolios.' });
    }
};

// @desc    Fetch selected portfolios from Debt Catalyst and save to DB
// @route   POST /api/portfolios/sync-from-catalyst
// @access  Private
exports.syncFromCatalyst = async (req, res, next) => {
    // [Hydrogen 4] Disabled external Debt Catalyst network sync
    if (!process.env.DEBT_CATALYST_API_URL) {
        return res.status(400).json({ success: false, msg: 'External Debt Catalyst integration is disabled.' });
    }
    const { portfolioIds } = req.body;
    if (!portfolioIds || !Array.isArray(portfolioIds) || portfolioIds.length === 0) {
        return res.status(400).json({ success: false, msg: 'An array of portfolioIds is required.' });
    }

    try {
        const settings = await Setting.findOne({ user: req.user.id });
        const apiKey = settings?.debtCatalystApiKey;

        if (!apiKey) {
            return res.status(400).json({ success: false, msg: 'Debt Catalyst API Key is not set in Settings.' });
        }

        // [Hydrogen 4] Original: const CATALYST_API_URL = process.env.DEBT_CATALYST_API_URL || "http://localhost:5000/api/public";
        const CATALYST_API_URL = process.env.DEBT_CATALYST_API_URL;

        const portfolioListRes = await fetch(`${CATALYST_API_URL}/portfolios`, {
            headers: { 'x-api-key': apiKey }
        });
        if (!portfolioListRes.ok) throw new Error(`Failed to fetch portfolios list from Catalyst: ${portfolioListRes.statusText}`);
        const allExternalPortfolios = await portfolioListRes.json();
        const selectedExternalPortfolios = allExternalPortfolios.filter(p => portfolioIds.includes(p._id));

        let syncedCount = 0;

        for (const extPortfolio of selectedExternalPortfolios) {
            try {
                const externalAccounts = await fetchAllCatalystAccounts(extPortfolio._id, apiKey, CATALYST_API_URL);

                const debtors = externalAccounts.map(acc => ({
                    fullname: `${acc.firstName || ''} ${acc.lastName || ''}`.trim(),
                    accountnumber: acc.accountId,
                    creditorName: (acc.creditorDetail && acc.creditorDetail.name) || acc.creditorName || 'Unknown Creditor',
                    currentbalance: acc.balance,
                    status: 'Not Verified',
                    phone1: acc.phone,
                    email: acc.emailAddress,
                    address: acc.address,
                    city: acc.city,
                    state: acc.state,
                    zip: acc.zip,
                    callHistory: [],
                    dqiScore: acc.dqi, // Use dqi instead of collectibilityScore
                    aiRecoveryBlueprint: acc.aiRecoveryBlueprint,
                    creditorDetail: acc.creditorDetail,
                }));

                const numberOfAccounts = debtors.length;
                const totalBalance = debtors.reduce((sum, d) => sum + (d.currentbalance || 0), 0);
                const averageBalance = numberOfAccounts > 0 ? totalBalance / numberOfAccounts : 0;
                const totalScore = debtors.reduce((sum, d) => sum + (d.dqiScore || 0), 0);
                const averageDqiScore = numberOfAccounts > 0 ? Math.round(totalScore / numberOfAccounts) : 0;

                const newPortfolio = await Portfolio.findOneAndUpdate(
                    { catalystId: extPortfolio._id, user: req.user.id },
                    {
                        name: extPortfolio.name,
                        numberOfAccounts,
                        averageBalance,
                        averageDqiScore,
                        settlementFee: totalBalance,
                        status: 'Idle',
                        user: req.user.id,
                    },
                    { upsert: true, new: true, runValidators: true }
                );

                await Debtor.deleteMany({ portfolio: newPortfolio._id });
                const debtorDocs = debtors.map(d => {
                    const { _id, id, ...debtorData } = d; // Remove _id and id fields
                    return {
                        ...debtorData,
                        user: req.user.id,
                        portfolio: newPortfolio._id
                    };
                });
                if (debtorDocs.length > 0) {
                    await Debtor.insertMany(debtorDocs);
                }
                
                syncedCount++;
            } catch (err) {
                console.warn(`Skipping portfolio ${extPortfolio.name} (${extPortfolio._id}): ${err.message}`);
                continue;
            }
        }

        res.status(200).json({ success: true, data: { message: `Successfully synced ${syncedCount} portfolios from Debt Catalyst.`, count: syncedCount } });
    } catch (err) {
        console.error('Error syncing from Catalyst:', err);
        res.status(500).json({ success: false, msg: err.message || 'Server Error during sync.' });
    }
};
*/

// @desc    Verify all debtors in a portfolio using AI
// @route   POST /api/portfolios/:id/verify-debtors
// @access  Private
exports.verifyDebtors = async (req, res, next) => {
    try {
        const portfolio = await Portfolio.findById(req.params.id);
        if (!portfolio) {
            return res.status(404).json({ success: false, msg: 'Portfolio not found' });
        }

        // Get unverified debtors (limit for demo performance)
        const debtorsToUpdate = await Debtor.find({ portfolio: portfolio._id, status: 'Not Verified' }).limit(50);

        if (debtorsToUpdate.length === 0) {
             return res.status(200).json({ success: true, data: portfolio, msg: 'No unverified debtors found.' });
        }

        // Process in batches of 10
        const batchSize = 10;
        const batches = [];
        for (let i = 0; i < debtorsToUpdate.length; i += batchSize) {
            batches.push(debtorsToUpdate.slice(i, i + batchSize));
        }

        const updates = [];
        
        for (const batch of batches) {
            const results = await analyzeDebtorBatch(batch, req.user?.id);
            if (results && results.length > 0) {
                results.forEach(result => {
                    updates.push({
                        updateOne: {
                            filter: { _id: result.id },
                            update: { $set: { status: result.status } }
                        }
                    });
                });
            }
            // Rate limit protection simulation
            await new Promise(resolve => setTimeout(resolve, 1000));
        }

        if (updates.length > 0) {
            await Debtor.bulkWrite(updates);
        }

        res.status(200).json({ success: true, data: portfolio, count: updates.length });

    } catch (err) {
        console.error('Error verifying contacts:', err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// [Hydrogen 4] Authenticated contact status update (replaces removed legacy /api/debtors/:id/status)
exports.updateContactStatus = async (req, res) => {
    try {
        const { status } = req.body;
        if (!status) {
            return res.status(400).json({ success: false, msg: 'Status is required.' });
        }
        const contact = await Debtor.findOne({ _id: req.params.id, user: req.user.id });
        if (!contact) {
            return res.status(404).json({ success: false, msg: 'Contact not found or not authorized.' });
        }
        contact.status = status;
        await contact.save();
        return res.status(200).json({ success: true, data: contact });
    } catch (err) {
        return res.status(500).json({ success: false, msg: err.message });
    }
};
