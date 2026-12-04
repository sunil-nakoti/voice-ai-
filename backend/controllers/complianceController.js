const mongoose = require('mongoose');
const { GoogleGenAI, Type } = require('@google/genai');
const { DEFAULT_GEMINI_MODEL, getGeminiClientAndModel } = require('../utils/geminiModel'); // [Hydrogen 4] Centralized Gemini model & Setting resolver
const JurisdictionRule = require('../models/JurisdictionRule');
const BrandingProfile = require('../models/BrandingProfile');
const ProposedRuleUpdate = require('../models/ProposedRuleUpdate');
const PhoneNumber = require('../models/PhoneNumber');
const Setting = require('../models/Setting');
const CallReport = require('../models/CallReport');
const ConversationalAudit = require('../models/ConversationalAudit');
const NumberPool = require('../models/NumberPool');
const Contact = require('../models/Contact');
const Debtor = require('../models/Debtor');
const AuditLog = require('../models/AuditLog');


const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

/**
 * Gathers live Google Search reputation grounding + local PhoneNumber telemetry.
 */
const lookupReputationEvidence = async (phoneNumber, userId) => {
    const localNum = await PhoneNumber.findOne({ number: phoneNumber }).select('status healthScore callsLastHour attestationStatus').lean();
    const evidence = [];
    if (localNum) {
        evidence.push(`Local Pool Telemetry: status=${localNum.status}, healthScore=${localNum.healthScore}, callsLastHour=${localNum.callsLastHour}, attestation=${localNum.attestationStatus}`);
    }

    try {
        const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(userId);
        const geminiClient = activeAi || ai;
        const searchResp = await geminiClient.models.generateContent({
            model: activeModel || DEFAULT_GEMINI_MODEL,
            contents: `Search public spam/robocall complaint reports for phone number "${phoneNumber}". Summarize factual search evidence only.`,
            config: { tools: [{ googleSearch: {} }] },
        });
        const chunks = searchResp.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        if (chunks.length > 0) {
            chunks.slice(0, 5).forEach(chunk => {
                if (chunk?.web?.title || chunk?.web?.snippet) {
                    evidence.push(`Web Source: ${chunk.web.title || 'Result'} (${chunk.web.uri || ''})\nSnippet: ${chunk.web.snippet || ''}`);
                }
            });
        } else {
            evidence.push('Web Search: No public spam or FTC complaint listings found for this number.');
        }
    } catch (searchErr) {
        evidence.push(`Web Search unavailable (${searchErr.message}); evaluating using local pool telemetry only.`);
    }

    return evidence.join('\n\n---\n\n');
};

async function researchComplianceUpdateInternal(jurisdiction, userId) {
    console.log(`Researching compliance updates for ${jurisdiction.state}...`);
    const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(userId);
    const geminiClient = activeAi || ai;
    // Step 1: Use Google Search
    const searchResponse = await geminiClient.models.generateContent({
        // [Hydrogen 4] Original: model: "gemini-2.5-flash",
        model: activeModel || DEFAULT_GEMINI_MODEL,
        // [Hydrogen 4] Original: Recent changes to debt collection laws in ${jurisdiction.state}...
        contents: `Recent changes to telemarketing, TCPA, and outbound AI voice calling laws in ${jurisdiction.state} regarding call frequency, calling times, or required disclosures. Focus on official government or legal publications from the last 12 months.`,
        config: {
            tools: [{ googleSearch: {} }],
        },
    });

    const groundingChunks = searchResponse.candidates?.[0]?.groundingMetadata?.groundingChunks;
    if (!groundingChunks || groundingChunks.length === 0) {
        console.log(`No relevant search results found for ${jurisdiction.state}.`);
        return null;
    }

    const searchSnippets = groundingChunks.map((chunk) => `Source: ${chunk.web.title} (${chunk.web.uri})\nContent: ${chunk.web.snippet}`).join('\n\n---\n\n');
    const primarySource = groundingChunks[0].web;

    // Step 2: Analyze
    const analysisPrompt = `
        You are an expert compliance analyst specializing in US telecommunications and TCPA outbound calling regulations. Your task is to analyze web search results and determine if they indicate a change to a specific state's laws compared to the current rules stored in our system.

        Current Rule for ${jurisdiction.state}:
        - Max Calls: ${jurisdiction.callFrequencyLimit}
        - Time Period (Days): ${jurisdiction.callFrequencyDays}
        - Allowed Calling Start Time: ${jurisdiction.timeOfDayStart}
        - Allowed Calling End Time: ${jurisdiction.timeOfDayEnd}
        
        Web Search Snippets (most relevant first):
        ---
        ${searchSnippets}
        ---
        
        Instructions:
        1.  Carefully read the provided snippets.
        2.  Compare the information in the snippets to the "Current Rule".
        3.  Identify any specific, quantifiable changes to call frequency limits, time periods, or allowed calling hours.
        4.  If a change is identified, formulate a concise reasoning statement explaining the change and referencing the source.
        5.  Assess your confidence in this change on a scale of 0.0 to 1.0. High confidence (>=0.9) should be reserved for official legislative or legal analysis sites. Lower confidence for news articles or forum discussions.
        6.  If no specific, quantifiable change is found, set "proposed_changes" to null.
        7.  Return your findings as a JSON object matching the provided schema. Do not include fields in 'proposed_changes' if they have not changed.
    `;

    const response = await geminiClient.models.generateContent({
        // [Hydrogen 4] Original: model: "gemini-2.5-flash",
        model: activeModel || DEFAULT_GEMINI_MODEL,
        contents: analysisPrompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    proposed_changes: { type: Type.OBJECT, nullable: true, properties: { callFrequencyLimit: { type: Type.NUMBER, nullable: true }, callFrequencyDays: { type: Type.NUMBER, nullable: true }, timeOfDayStart: { type: Type.STRING, nullable: true }, timeOfDayEnd: { type: Type.STRING, nullable: true } } },
                    reasoning: { type: Type.STRING },
                    confidence: { type: Type.NUMBER }
                },
                required: ["proposed_changes", "reasoning", "confidence"]
            }
        }
    });

    const jsonString = response.text.trim();
    const result = JSON.parse(jsonString);

    if (!result.proposed_changes || Object.keys(result.proposed_changes).length === 0) {
        console.log(`No actionable changes found for ${jurisdiction.state}.`);
        return null;
    }
    
    const cleanedChanges = Object.entries(result.proposed_changes).reduce((acc, [key, value]) => {
        if (value !== null) acc[key] = value;
        return acc;
    }, {});
    
    if (Object.keys(cleanedChanges).length === 0) return null;

    const { id, _id, state, isActive, __v, ...currentRule } = jurisdiction.toObject ? jurisdiction.toObject() : jurisdiction;

    const proposal = {
        jurisdictionCode: jurisdiction.state,
        currentRule,
        proposedChanges: cleanedChanges,
        reasoning: result.reasoning,
        sourceUrl: primarySource.uri,
        sourceTitle: primarySource.title,
        confidence: result.confidence,
        status: 'pending'
    };

    // --- EMAIL NOTIFICATION LOGIC ---
    if (userId) {
        const userSettings = await Setting.findOne({ user: userId });
        if (userSettings?.emailNotifications?.enabled && userSettings?.emailNotifications?.onComplianceAlert && userSettings?.emailNotifications?.recipientEmail) {
            console.log(`
                *****************************************************
                *  EMAIL NOTIFICATION TRIGGERED (SIMULATED)
                *  ------------------------------------------
                *  Event: New Compliance Alert Found
                *  Recipient: ${userSettings.emailNotifications.recipientEmail}
                *  Jurisdiction: ${proposal.jurisdictionCode}
                *****************************************************
            `);
            // In a real app, an email service would be called here.
        }
    }
    
    return proposal;
}


// @desc    Get all compliance data (tenant-scoped, real Emerging Risks & Scrub Log)
// @route   GET /api/compliance
// @access  Private
exports.getComplianceData = async (req, res, next) => {
  try {
    const scopeUserIds = [...new Set([req.user.id, req.tenant?.ownerUser?.toString()].filter(Boolean))];
    const query = { user: { $in: scopeUserIds } };
    
    const [
        jurisdictionRules,
        brandingProfiles,
        phonePool,
        conversationalAudit,
        numberPools,
        flaggedCalls,
        auditLogs,
        dncContacts,
    ] = await Promise.all([
        JurisdictionRule.find({}), // Rules are global
        BrandingProfile.find(query),
        PhoneNumber.find(query),
        ConversationalAudit.find(query).sort({ timestamp: -1 }),
        NumberPool.find(query),
        CallReport.find({
            ...query,
            $or: [{ complianceFlagged: true }, { aiSupervisorScore: { $lt: 70 } }]
        }).sort({ timestamp: -1 }).limit(15).lean(),
        AuditLog.find({ userId: { $in: scopeUserIds } }).sort({ createdAt: -1 }).limit(20).lean(),
        req.tenant?._id
            ? Contact.find({ tenant: req.tenant._id, $or: [{ 'dncFlags.global': true }, { status: 'Do Not Call' }] })
                .select('fullName phone1 dncFlags updatedAt')
                .sort({ updatedAt: -1 })
                .limit(20)
                .lean()
            : Promise.resolve([]),
    ]);

    // Derive real EmergingRiskTrend entries from ConversationalAudit + flagged CallReports
    const riskBuckets = {};
    for (const audit of conversationalAudit) {
        const key = audit.riskType || 'Conversational Flag';
        if (!riskBuckets[key]) {
            riskBuckets[key] = {
                id: `risk_${key.toLowerCase().replace(/\s+/g, '_')}`,
                title: key,
                detectedDate: audit.timestamp || new Date().toISOString(),
                count: 0,
                latestSummary: audit.summary,
                keywords: new Set(),
            };
        }
        riskBuckets[key].count++;
        if (audit.agentName) riskBuckets[key].keywords.add(audit.agentName);
    }
    if (flaggedCalls.length > 0 && Object.keys(riskBuckets).length === 0) {
        riskBuckets.low_qa = {
            id: 'risk_low_qa_score',
            title: 'Calls Below Compliance Quality Threshold',
            detectedDate: flaggedCalls[0].timestamp || new Date().toISOString(),
            count: flaggedCalls.length,
            latestSummary: `${flaggedCalls.length} recent call(s) flagged or scored below 70%.`,
            keywords: new Set(flaggedCalls.map(f => f.agentName).filter(Boolean)),
        };
    }
    const emergingRisks = Object.values(riskBuckets).map(b => ({
        id: b.id,
        title: `${b.title} (${b.count})`,
        detectedDate: b.detectedDate,
        summary: b.latestSummary || `${b.count} flagged interaction(s) detected in call audits.`,
        keywords: Array.from(b.keywords).slice(0, 5),
    }));

    // Derive real ScrubLog entries matching PreDialScrubLogEntry shape
    const scrubLog = [
        ...dncContacts.map(c => ({
            id: `dnc_${c._id}`,
            checkTimestamp: (c.dncFlags?.flaggedAt || c.updatedAt || new Date()).toISOString ? new Date(c.dncFlags?.flaggedAt || c.updatedAt || new Date()).toISOString() : String(c.dncFlags?.flaggedAt || c.updatedAt),
            phoneNumber: c.phone1 || 'N/A',
            accountNumber: c.fullName || 'Contact',
            reassignedStatus: 'Clear',
            litigatorStatus: 'High Risk',
            wasBlocked: true,
            blockReason: c.dncFlags?.flaggedReason || 'DNC Exclusion Active',
        })),
        ...auditLogs.map(log => ({
            id: `log_${log._id}`,
            checkTimestamp: log.createdAt ? new Date(log.createdAt).toISOString() : new Date().toISOString(),
            phoneNumber: log.changes?.stateCode || 'Rule',
            accountNumber: log.entityType || 'ComplianceRule',
            reassignedStatus: 'Clear',
            litigatorStatus: log.action?.toLowerCase().includes('excluded') ? 'High Risk' : 'Clear',
            wasBlocked: Boolean(log.action?.toLowerCase().includes('excluded') || log.action?.toLowerCase().includes('block')),
            blockReason: log.action,
        })),
    ].slice(0, 25);

    res.status(200).json({
      success: true,
      data: {
        jurisdictionRules,
        phonePool,
        brandingProfiles,
        conversationalAudit,
        numberPools,
        emergingRisks,
        scrubLog,
      }
    });
  } catch (err) {
    console.error('[Compliance] getComplianceData error:', err);
    res.status(500).json({ success: false, msg: 'Server Error' });
  }
};

// @desc    Toggle state inclusion - mark Contacts & Debtors in that state as Do Not Call
// @route   POST /api/compliance/state-toggle
// @access  Private
exports.toggleStateStatus = async (req, res) => {
    try {
        const { stateCode, status } = req.body;
        if (!stateCode) {
            return res.status(400).json({ success: false, msg: 'stateCode is required.' });
        }
        const normalizedState = String(stateCode).trim().toUpperCase();
        const isExcluding = status === 'Excluded';
        const scopeUserIds = [...new Set([req.user.id, req.tenant?.ownerUser?.toString()].filter(Boolean))];
        const userObjIds = scopeUserIds.filter(id => mongoose.Types.ObjectId.isValid(id)).map(id => new mongoose.Types.ObjectId(id));

        const newDebtorStatus = isExcluding ? 'Do Not Call' : 'Not Verified';
        const debtorResult = await Debtor.updateMany(
            { state: normalizedState, user: { $in: userObjIds } },
            { $set: { status: newDebtorStatus } }
        );

        let contactModified = 0;
        if (req.tenant?._id) {
            const contactRes = await Contact.updateMany(
                { tenant: req.tenant._id, state: normalizedState },
                {
                    $set: {
                        status: isExcluding ? 'dnc' : 'active',
                        'dncFlags.global': isExcluding,
                        'dncFlags.voice': isExcluding,
                        'dncFlags.flaggedAt': isExcluding ? new Date() : null,
                        'dncFlags.flaggedReason': isExcluding ? 'manual_admin' : null,
                        'dncFlags.flaggedBy': 'admin',
                    }
                }
            );
            contactModified = contactRes.modifiedCount || 0;
        }

        const settingUpdate = isExcluding
            ? { $addToSet: { excludedStates: normalizedState } }
            : { $pull: { excludedStates: normalizedState } };
        await Setting.findOneAndUpdate({ user: req.user.id }, settingUpdate, { upsert: true });

        await AuditLog.create({
            userId: req.user.id,
            action: isExcluding ? `Excluded state ${normalizedState} (DNC)` : `Re-included state ${normalizedState}`,
            entityType: 'StateCompliance',
            changes: { stateCode: normalizedState, status, modifiedContacts: contactModified + (debtorResult.modifiedCount || 0) },
            ipAddress: req.ip,
        }).catch(() => {});

        res.status(200).json({
            success: true,
            data: { modified: (debtorResult.modifiedCount || 0) + contactModified, stateCode: normalizedState, status }
        });
    } catch (err) {
        console.error('[Compliance] toggleStateStatus error:', err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Get state-wise contact counts (Contact + Debtor) & excluded states list
// @route   GET /api/compliance/state-counts
// @access  Private
exports.getStateCounts = async (req, res) => {
    try {
        const scopeUserIds = [...new Set([req.user.id, req.tenant?.ownerUser?.toString()].filter(Boolean))];
        const userObjIds = scopeUserIds.filter(id => mongoose.Types.ObjectId.isValid(id)).map(id => new mongoose.Types.ObjectId(id));

        const [debtorCounts, contactCounts, setting] = await Promise.all([
            Debtor.aggregate([
                { $match: { user: { $in: userObjIds } } },
                { $group: { _id: '$state', count: { $sum: 1 } } }
            ]),
            req.tenant?._id
                ? Contact.aggregate([
                    { $match: { tenant: req.tenant._id } },
                    { $group: { _id: '$state', count: { $sum: 1 } } }
                ])
                : Promise.resolve([]),
            Setting.findOne({ user: req.user.id }).select('excludedStates').lean(),
        ]);

        const result = {};
        debtorCounts.forEach(c => { if (c._id) result[String(c._id).toUpperCase()] = (result[String(c._id).toUpperCase()] || 0) + c.count; });
        contactCounts.forEach(c => { if (c._id) result[String(c._id).toUpperCase()] = (result[String(c._id).toUpperCase()] || 0) + c.count; });

        res.status(200).json({
            success: true,
            data: {
                counts: result,
                excludedStates: setting?.excludedStates || [],
            }
        });
    } catch (err) {
        console.error('[Compliance] getStateCounts error:', err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Get all branding profiles
// @route   GET /api/compliance/branding-profiles
// @access  Private
exports.getBrandingProfiles = async (req, res, next) => {
  try {
    const query = req.user.role === 'admin' ? {} : { user: req.user.id };
    const brandingProfiles = await BrandingProfile.find(query);
    res.status(200).json({ success: true, data: brandingProfiles });
  } catch (err) {
    res.status(500).json({ success: false, msg: 'Server Error' });
  }
};

// @desc    Check phone number reputation
// @route   POST /api/compliance/check-reputation
// @access  Private
exports.checkReputation = async (req, res, next) => {
    const { phoneNumber } = req.body;
    if (!phoneNumber) {
        return res.status(400).json({ success: false, msg: 'Phone number is required.' });
    }
    
    try {
        const searchSnippets = await lookupReputationEvidence(phoneNumber, req.user?.id);
        const prompt = `
            You are a highly skilled Risk Analyst specializing in telephony and web reputation for a compliance department.
            Your task is to analyze real web search snippets and local telemetry related to a specific phone number and determine its risk level for being associated with spam, scams, or negative reputation.

            Phone Number Under Investigation: ${phoneNumber}

            Evidence:
            ---
            ${searchSnippets}
            ---

            Based *only* on the provided evidence, perform the following actions:
            1.  Assess the risk level associated with the phone number ("High", "Medium", or "Safe"). If no spam complaints exist and telemetry is healthy or unflagged, rate "Safe".
            2.  Provide a concise, 1-2 sentence factual summary explaining your reasoning.

            Return your analysis in a structured JSON format.
        `;

        const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(req.user?.id);
        const geminiClient = activeAi || ai;
        if (!geminiClient || process.env.API_KEY === 'dummy_api_key_to_prevent_crash' && !activeAi) {
            const localNum = await PhoneNumber.findOne({ number: phoneNumber }).select('healthScore status').lean();
            const score = localNum?.healthScore ?? 100;
            return res.status(200).json({
                success: true,
                data: {
                    risk_level: score < 50 ? 'High' : score < 80 ? 'Medium' : 'Safe',
                    summary_insight: localNum
                        ? `Local pool telemetry reports health score ${score}/100 (${localNum.status}).`
                        : 'No spam reports found in local telemetry. Configure Gemini API key for live web reputation lookup.',
                },
            });
        }
        const response = await geminiClient.models.generateContent({
            // [Hydrogen 4] Original: model: "gemini-2.5-flash",
            model: activeModel || DEFAULT_GEMINI_MODEL,
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    description: "A JSON object containing the risk analysis of a phone number.",
                    properties: {
                        risk_level: { type: Type.STRING, enum: ["High", "Medium", "Safe"] },
                        summary_insight: { type: Type.STRING }
                    },
                    required: ["risk_level", "summary_insight"],
                }
            }
        });

        const jsonString = response.text.trim();
        const result = JSON.parse(jsonString);
        res.status(200).json({ success: true, data: result });
    } catch (error) {
        console.error("Error in checkReputation:", error);
        const localNum = await PhoneNumber.findOne({ number: phoneNumber }).select('healthScore status').lean().catch(() => null);
        const score = localNum?.healthScore ?? 100;
        res.status(200).json({
            success: true,
            data: {
                risk_level: score < 50 ? 'High' : score < 80 ? 'Medium' : 'Safe',
                summary_insight: localNum
                    ? `Local pool telemetry reports health score ${score}/100 (${localNum.status}).`
                    : 'Unable to run web search lookup right now; no local spam flags found.',
            },
        });
    }
};

// @desc    Research compliance updates for a jurisdiction
// @route   POST /api/compliance/research-updates
// @access  Private
exports.researchUpdates = async (req, res, next) => {
    const { jurisdiction } = req.body;
    if (!jurisdiction) {
        return res.status(400).json({ success: false, msg: 'Jurisdiction is required.' });
    }

    try {
        const ruleFromDb = await JurisdictionRule.findOne({ state: jurisdiction.state });
        if (!ruleFromDb) {
            return res.status(404).json({ success: false, msg: 'Jurisdiction rule not found.' });
        }

        const proposal = await researchComplianceUpdateInternal(ruleFromDb, req.user.id);
        if (proposal) {
            const existing = await ProposedRuleUpdate.findOne({ jurisdictionCode: proposal.jurisdictionCode, status: 'pending' });
            if (!existing) {
                await ProposedRuleUpdate.create(proposal);
            }
        }
        res.status(200).json({ success: true, data: proposal });
    } catch (error) {
        console.error(`Error in researchUpdates for ${jurisdiction.state}:`, error);
        res.status(500).json({ success: false, msg: `Failed to analyze compliance data for ${jurisdiction.state}.` });
    }
};

// @desc    Run conversational audit on a call
// @route   POST /api/compliance/audit-call
// @access  Private
exports.auditCall = async (req, res, next) => {
    const { callId } = req.body;
    if (!callId) {
        return res.status(400).json({ success: false, msg: 'callId is required.' });
    }

    try {
        const callReport = await CallReport.findById(callId);
        if (!callReport) {
            return res.status(404).json({ success: false, msg: 'Call report not found.' });
        }

        const existingAudit = await ConversationalAudit.findOne({ callId: callReport._id, user: req.user.id });
        if (existingAudit) {
            return res.status(400).json({ success: false, msg: 'This call has already been audited.' });
        }
        
        const transcriptText = callReport.transcript.map(t => `${t.speaker}: ${t.text}`).join('\n');

        const prompt = `
            You are an expert AI voice & messaging compliance auditor. Your task is to analyze a call transcript for potential risks related to TCPA compliance, misleading claims, pressure tactics, emotional escalation, and other conversational risks.

            Here is the call transcript between an AI Agent and a Contact:
            ---
            ${transcriptText}
            ---

            Based on the transcript, perform the following analysis:

            1.  **Identify the primary risk type.** Choose the most fitting category from this list: ['Emotional Escalation', 'Pressure Tactics', 'Potential Confusion', 'UDAAP Risk'].
            2.  **Assign a risk score.** This should be an integer from 0 (no risk) to 100 (severe risk). A score over 80 is high risk, 60-80 is medium, below 60 is low.
            3.  **Write a concise summary.** Explain *why* you assigned this risk score and type. Be specific and reference parts of the conversation.
            4.  **Extract the single most problematic snippet** from the transcript that best exemplifies the identified risk.

            Return your analysis as a structured JSON object.
        `;
        
        const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(req.user?.id);
        const geminiClient = activeAi || ai;
        const response = await geminiClient.models.generateContent({
            // [Hydrogen 4] Original: model: "gemini-2.5-flash",
            model: activeModel || DEFAULT_GEMINI_MODEL,
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        riskType: { type: Type.STRING, enum: ['Emotional Escalation', 'Pressure Tactics', 'Potential Confusion', 'UDAAP Risk'] },
                        riskScore: { type: Type.NUMBER },
                        summary: { type: Type.STRING },
                        flaggedTranscriptSnippet: { type: Type.STRING }
                    },
                    required: ["riskType", "riskScore", "summary", "flaggedTranscriptSnippet"]
                }
            }
        });
        
        const analysisResult = JSON.parse(response.text.trim());
        
        const newAudit = await ConversationalAudit.create({
            callId: callReport._id,
            user: req.user.id,
            debtorName: callReport.debtorName,
            agentName: callReport.agentName,
            timestamp: new Date().toISOString(),
            riskType: analysisResult.riskType,
            riskScore: analysisResult.riskScore,
            summary: analysisResult.summary,
            flaggedTranscriptSnippet: analysisResult.flaggedTranscriptSnippet,
            sentimentTrend: [] // Not implemented via AI yet
        });

        res.status(201).json({ success: true, data: newAudit });

    } catch (error) {
        console.error("Error in auditCall:", error);
        res.status(500).json({ success: false, msg: 'Failed to perform audit.' });
    }
};


// @desc    Verify a list of phone numbers for STIR/SHAKEN Branded Calling
// @route   POST /api/compliance/phone-pool/verify
// @access  Private
exports.verifyPhoneNumbers = async (req, res, next) => {
    const { phoneIds } = req.body;
    if (!phoneIds || !Array.isArray(phoneIds)) {
        return res.status(400).json({ success: false, msg: 'phoneIds array is required.' });
    }

    try {
        const PhoneNumber = require('../models/PhoneNumber');
        // Set to pending
        await PhoneNumber.updateMany(
            { _id: { $in: phoneIds }, user: req.user.id },
            { $set: { attestationStatus: 'pending' } }
        );

        // Simulate Twilio TrustHub STIR/SHAKEN verification API call
        await new Promise(resolve => setTimeout(resolve, 2000)); // 2 second delay

        // Assuming approval for the pilot/mock
        const bulkOps = phoneIds.map(id => ({
            updateOne: {
                filter: { _id: id, user: req.user.id },
                update: { $set: { attestationStatus: 'verified' } }
            }
        }));
        await PhoneNumber.bulkWrite(bulkOps);

        const updatedNumbers = await PhoneNumber.find({ user: req.user.id });

        res.status(200).json({ success: true, data: updatedNumbers });
    } catch (error) {
        console.error('Error in STIR/SHAKEN attestation:', error);
        res.status(500).json({ success: false, msg: 'Server Error during STIR/SHAKEN Verification' });
    }
};

// @desc    Assign phone numbers to a pool
// @route   POST /api/compliance/phone-pool/assign
// @access  Private
exports.assignPhoneNumbersToPool = async (req, res, next) => {
    const { poolId, phoneIds } = req.body;
     if (!poolId || !phoneIds || !Array.isArray(phoneIds)) {
        return res.status(400).json({ success: false, msg: 'poolId and phoneIds array are required.' });
    }
    
    try {
        await PhoneNumber.updateMany(
            { _id: { $in: phoneIds }, user: req.user.id },
            { $set: { poolId: poolId } }
        );

        const updatedNumbers = await PhoneNumber.find({ user: req.user.id });
        res.status(200).json({ success: true, data: updatedNumbers });
    } catch (error) {
         console.error('Error assigning numbers to pool:', error);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Create a new number pool
// @route   POST /api/compliance/number-pools
// @access  Private
exports.createNumberPool = async (req, res, next) => {
    const { poolName, brandingProfileId } = req.body;
    if (!poolName) {
        return res.status(400).json({ success: false, msg: 'poolName is required.' });
    }

    try {
        const newPool = await NumberPool.create({
            name: poolName,
            brandingProfileId,
            user: req.user.id
        });
        res.status(201).json({ success: true, data: newPool });
    } catch (error) {
        console.error('Error creating number pool:', error);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Update all jurisdiction rules
// @route   PUT /api/compliance/jurisdiction-rules
// @access  Private (Admin)
exports.saveJurisdictionRules = async (req, res, next) => {
    // Admin check
    if (req.user.role !== 'admin') {
        return res.status(403).json({ success: false, msg: 'User is not authorized to update rules' });
    }
    
    try {
        const newRules = req.body;
        if (!Array.isArray(newRules)) {
            return res.status(400).json({ success: false, msg: 'Request body must be an array of rules.' });
        }

        // This is a simple approach: delete all and re-insert.
        // This is acceptable for a relatively small, non-relational dataset like global jurisdiction rules.
        await JurisdictionRule.deleteMany({});
        const createdRules = await JurisdictionRule.insertMany(newRules);

        res.status(200).json({ success: true, data: createdRules });
    } catch (err) {
        console.error('Error saving jurisdiction rules:', err);
        res.status(500).json({ success: false, msg: 'Server Error' });
    }
};

// @desc    Create a branding profile
// @route   POST /api/compliance/branding-profiles
// @access  Private
exports.createBrandingProfile = async (req, res, next) => {
  try {
    const profileData = { ...req.body, user: req.user.id };
    const newProfile = await BrandingProfile.create(profileData);
    res.status(201).json({ success: true, data: newProfile });
  } catch (err) {
    console.error('Error creating branding profile:', err);
    res.status(500).json({ success: false, msg: 'Server Error' });
  }
};

// @desc    Update a branding profile
// @route   PUT /api/compliance/branding-profiles/:id
// @access  Private
exports.updateBrandingProfile = async (req, res, next) => {
  try {
    let profile = await BrandingProfile.findById(req.params.id);
    if (!profile) {
      return res.status(404).json({ success: false, msg: 'Branding profile not found' });
    }
    if (profile.user.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, msg: 'Not authorized to update this profile' });
    }
    profile = await BrandingProfile.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    res.status(200).json({ success: true, data: profile });
  } catch (err) {
    console.error('Error updating branding profile:', err);
    res.status(500).json({ success: false, msg: 'Server Error' });
  }
};

// @desc    Delete a branding profile
// @route   DELETE /api/compliance/branding-profiles/:id
// @access  Private
exports.deleteBrandingProfile = async (req, res, next) => {
  try {
    const profile = await BrandingProfile.findById(req.params.id);
    if (!profile) {
      return res.status(404).json({ success: false, msg: 'Branding profile not found' });
    }
    if (profile.user.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, msg: 'Not authorized to delete this profile' });
    }
    await profile.deleteOne();
    res.status(204).send();
  } catch (err) {
    console.error('Error deleting branding profile:', err);
    res.status(500).json({ success: false, msg: 'Server Error' });
  }
};