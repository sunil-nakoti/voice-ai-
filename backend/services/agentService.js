
const mongoose = require('mongoose'); // [Hydrogen 4] Added for ObjectId validation
const { GoogleGenAI, Type } = require('@google/genai');
const { DEFAULT_GEMINI_MODEL, getGeminiClientAndModel } = require('../utils/geminiModel'); // [Hydrogen 4] Centralized Gemini model & Setting resolver
const { resolveVoiceStack } = require('../config/vapiConfig');
const AIAgent = require('../models/AIAgent');
const Mission = require('../models/Mission');
const CallReport = require('../models/CallReport');
const LiveCall = require('../models/LiveCall');
const ConversationalAudit = require('../models/ConversationalAudit');
const Tenant = require('../models/Tenant');
const initialAchievementsData = require('../data/achievements');

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const NON_CONNECTED_OUTCOMES = new Set(['failed', 'initiated', 'busy', 'no-answer', 'no answer', 'canceled', 'voicemail']);
const isReportConnected = (report) => {
    const out = String(report.outcome || '').toLowerCase();
    if (Number(report.duration || 0) > 0) return true;
    if (Array.isArray(report.transcript) && report.transcript.length > 1) return true;
    return out && !NON_CONNECTED_OUTCOMES.has(out);
};

async function computeRealAgentStatsMap(agents = []) {
    if (!agents.length) return new Map();
    const userIds = [...new Set(agents.map(a => a.user?.toString()).filter(Boolean))];
    const agentNames = [...new Set(agents.map(a => a.name).filter(Boolean))];
    if (!userIds.length || !agentNames.length) return new Map();

    const [reports, liveCalls, audits] = await Promise.all([
        CallReport.find({ user: { $in: userIds }, agentName: { $in: agentNames } })
            .select('user agentName callSid outcome duration aiSupervisorScore complianceFlagged humanFeedback timestamp debtorName')
            .sort({ timestamp: -1 })
            .lean(),
        LiveCall.find({ user: { $in: userIds }, agent: { $in: agentNames } })
            .select('user agent status duration timestamp debtorName metadata')
            .sort({ timestamp: -1 })
            .lean(),
        ConversationalAudit.find({ user: { $in: userIds }, agentName: { $in: agentNames } })
            .select('user agentName riskScore')
            .lean(),
    ]);

    const statsMap = new Map();
    for (const a of agents) {
        const key = `${a.user?.toString() || ''}:${a.name || ''}`;
        const aReports = reports.filter(r => r.user?.toString() === a.user?.toString() && r.agentName === a.name);
        const knownSids = new Set(aReports.map(r => r.callSid).filter(Boolean));
        const aLiveOnly = liveCalls.filter(lc => {
            if (lc.user?.toString() !== a.user?.toString() || lc.agent !== a.name) return false;
            const sid = lc.metadata?.callSid || lc.metadata?.vapiCallId;
            return !(sid && knownSids.has(sid));
        });

        const totalCalls = aReports.length + aLiveOnly.length;
        const connectedCalls = aReports.filter(isReportConnected).length
            + aLiveOnly.filter(lc => ['Connected', 'Completed'].includes(lc.status)).length;
        const completedCalls = aReports.filter(r => ['completed', 'assistant-ended-call', 'customer-ended-call'].includes(String(r.outcome || '').toLowerCase())).length
            + aLiveOnly.filter(lc => lc.status === 'Completed').length;

        const durations = [
            ...aReports.map(r => Number(r.duration || 0)).filter(d => d > 0),
            ...aLiveOnly.map(lc => Number(lc.duration || 0)).filter(d => d > 0),
        ];
        const avgDuration = durations.length > 0
            ? Math.round(durations.reduce((s, d) => s + d, 0) / durations.length)
            : 0;

        const flaggedCalls = aReports.filter(
            r => r.complianceFlagged === true || (typeof r.aiSupervisorScore === 'number' && r.aiSupervisorScore < 70)
        ).length;
        const scored = aReports.filter(r => typeof r.aiSupervisorScore === 'number');
        const avgScore = scored.length > 0
            ? Number((scored.reduce((s, r) => s + r.aiSupervisorScore, 0) / scored.length).toFixed(1))
            : null;
        const aAudits = audits.filter(au => au.user?.toString() === a.user?.toString() && au.agentName === a.name);
        const complianceScore = avgScore !== null
            ? avgScore
            : (totalCalls > 0 ? Number((((totalCalls - flaggedCalls) / totalCalls) * 100).toFixed(1)) : (a.complianceScore ?? 100));

        const connectRate = totalCalls > 0 ? Number(((connectedCalls / totalCalls) * 100).toFixed(1)) : 0;
        const completionRate = connectedCalls > 0 ? Number(((completedCalls / connectedCalls) * 100).toFixed(1)) : 0;

        statsMap.set(key, {
            totalCalls,
            connectedCalls,
            completedCalls,
            avgDuration,
            flaggedCalls,
            auditCount: aAudits.length,
            rpcRate: totalCalls > 0 ? connectRate : (a.rpcRate || 0),
            ptpRate: totalCalls > 0 ? completionRate : (a.ptpRate || 0),
            paymentsMade: totalCalls > 0 ? completedCalls : (a.paymentsMade || 0),
            complianceScore,
            recentReports: aReports,
            recentLiveCalls: aLiveOnly,
        });
    }
    return statsMap;
}

// [Hydrogen 4] Strip empty or invalid optional ObjectId fields (e.g. negotiationModelId: "") before Mongoose validation
const sanitizeAgentPayload = (payload = {}) => {
    const cleaned = { ...payload };
    if (cleaned.tenant === '') {
        cleaned.tenant = null;
    }
    if (cleaned.user === '') {
        delete cleaned.user;
    }
    if (cleaned.configuration && typeof cleaned.configuration === 'object') {
        const config = { ...cleaned.configuration };
        for (const oidField of ['negotiationModelId', 'voiceLibraryId']) {
            const val = config[oidField];
            if (val === '' || val === null || val === undefined || !mongoose.Types.ObjectId.isValid(val)) {
                delete config[oidField];
            }
        }
        cleaned.configuration = config;
    }
    return cleaned;
};

exports.getAgentsForUser = async (userId, userRole, tenantId = null) => {
    const query = tenantId
        ? { $or: [{ tenant: tenantId }, { user: userId }] }
        : { user: userId };
    const agents = await AIAgent.find(query);
    const statsMap = await computeRealAgentStatsMap(agents);
    return agents.map(doc => {
        const obj = doc.toJSON();
        const key = `${doc.user?.toString() || ''}:${doc.name || ''}`;
        const real = statsMap.get(key);
        if (real) {
            obj.rpcRate = real.rpcRate;
            obj.ptpRate = real.ptpRate;
            obj.paymentsMade = real.paymentsMade;
            obj.complianceScore = real.complianceScore;
            obj.totalCalls = real.totalCalls;
            obj.connectedCalls = real.connectedCalls;
            obj.avgDuration = real.avgDuration;
            obj.flaggedCalls = real.flaggedCalls;
        }
        return obj;
    });
};

exports.createAgent = async (agentData, userId, tenantId) => {
    // Check Tenant Agent Limit if tenant exists
    if (tenantId) {
        const Tenant = require('../models/Tenant');
        const tenant = await Tenant.findById(tenantId);
        if (tenant && tenant.agentLimit !== -1 && tenant.agentLimit !== undefined) {
            // [Hydrogen 4] Original: const count = await AIAgent.countDocuments({ user: userId });
            const count = await AIAgent.countDocuments({ $or: [{ tenant: tenantId }, { user: userId }] });
            if (count >= tenant.agentLimit) {
                throw new Error(`Client agent limit reached (${tenant.agentLimit} agents maximum). Please upgrade the plan to add more agents.`);
            }
        }
    }

    // [Hydrogen 4] Original AIAgent.create lacked tenant link and safe metric defaults:
    // return AIAgent.create({
    //     ...agentData,
    //     user: userId,
    //     tenant: tenantId || null,
    //     role: agentData.role || 'AI Representative',
    //     level: 1,
    //     rankTitle: 'Rookie',
    //     currentXp: 0,
    //     xpToNextLevel: 100,
    //     totalXp: 0,
    //     achievements: [],
    //     complianceScore: 100,
    // });
    // [Hydrogen 4] Sanitize empty ObjectIds before AIAgent.create (original passed raw ...agentData with role: 'Collector')
    const sanitizedData = sanitizeAgentPayload(agentData);
    return AIAgent.create({
        ...sanitizedData,
        user: userId,
        tenant: tenantId || null,
        // [Hydrogen 4] Original: role: agentData.role || 'Collector',
        role: sanitizedData.role || 'AI Voice Representative',
        industry: sanitizedData.industry || 'general',
        level: 1,
        rankTitle: 'Rookie',
        currentXp: 0,
        xpToNextLevel: 100,
        totalXp: 0,
        ptpRate: 0,
        rpcRate: 0,
        optInRate: 0,
        optOutRate: 0,
        paymentsMade: 0,
        logins: 0,
        achievements: [],
        complianceScore: 100,
    });
};

exports.updateAgent = async (agentId, updateData, userId, userRole, tenantId = null) => {
    let agent = await AIAgent.findById(agentId);
    if (!agent) {
        throw new Error('Agent not found');
    }
    // [Hydrogen 4] Original: if (userRole !== 'admin' && agent.user.toString() !== userId) {
    const isOwner = agent.user?.toString() === userId?.toString();
    const isSameTenant = !!(tenantId && agent.tenant && agent.tenant.toString() === tenantId.toString());
    if (!isOwner && !isSameTenant) {
        throw new Error('Not authorized to update this agent');
    }
    
    // [Hydrogen 4] Original: const finalUpdateData = { ...updateData };
    const finalUpdateData = sanitizeAgentPayload(updateData);
    if (finalUpdateData.prometheusStatus === null) {
        delete finalUpdateData.prometheusStatus;
        finalUpdateData.$unset = { prometheusStatus: "" };
    } else {
        delete finalUpdateData.$unset;
    }

    return AIAgent.findByIdAndUpdate(agentId, finalUpdateData, {
        new: true,
        runValidators: true,
    });
};

exports.deleteAgent = async (agentId, userId, userRole, tenantId = null) => {
    const agent = await AIAgent.findById(agentId);
    if (!agent) {
        throw new Error('Agent not found');
    }
    // [Hydrogen 4] Original:
    // if (userRole !== 'admin' && agent.user.toString() !== userId) {
    //     throw new Error('Not authorized to delete this agent');
    // }
    // const agentCount = await AIAgent.countDocuments({ user: userId });
    // if (agentCount <= 1) {
    //     throw new Error('Cannot delete the last agent.');
    // }
    const isOwner = agent.user?.toString() === userId?.toString();
    const isSameTenant = !!(tenantId && agent.tenant && agent.tenant.toString() === tenantId.toString());
    if (!isOwner && !isSameTenant) {
        throw new Error('Not authorized to delete this agent');
    }
    await agent.deleteOne();
};

// Real live performance report replacing mock simulateWorkday random outcomes
exports.getAgentPerformanceReport = async (agentId, userId, userRole, tenantId = null) => {
    const agent = await AIAgent.findById(agentId);
    if (!agent) {
        throw new Error('Agent not found');
    }
    const isOwner = agent.user?.toString() === userId?.toString();
    const isSameTenant = !!(tenantId && agent.tenant && agent.tenant.toString() === tenantId.toString());
    if (!isOwner && !isSameTenant) {
        throw new Error('Not authorized');
    }

    const statsMap = await computeRealAgentStatsMap([agent]);
    const key = `${agent.user?.toString() || ''}:${agent.name || ''}`;
    const real = statsMap.get(key) || {
        totalCalls: 0, connectedCalls: 0, completedCalls: 0, avgDuration: 0,
        flaggedCalls: 0, auditCount: 0, rpcRate: 0, ptpRate: 0, paymentsMade: 0,
        complianceScore: agent.complianceScore ?? 100, recentReports: [], recentLiveCalls: [],
    };

    const tenantDoc = tenantId
        ? await Tenant.findById(tenantId).select('brand industry plan voiceProfile').lean()
        : (agent.tenant ? await Tenant.findById(agent.tenant).select('brand industry plan voiceProfile').lean() : null);
    const voiceStack = resolveVoiceStack(agent, tenantDoc);

    const positiveFeedback = real.recentReports.filter(r => r.humanFeedback === 'good').length;
    const negativeFeedback = real.recentReports.filter(r => r.humanFeedback === 'bad').length;

    const events = [
        ...real.recentReports.slice(0, 6).map(r => ({
            type: (r.complianceFlagged || (typeof r.aiSupervisorScore === 'number' && r.aiSupervisorScore < 70)) ? 'warning' : 'call',
            message: `${r.debtorName || 'Caller'} — ${r.outcome || 'Call'} (${Number(r.duration || 0)}s)${typeof r.aiSupervisorScore === 'number' ? ` · QA ${r.aiSupervisorScore}%` : ''}`,
        })),
        ...real.recentLiveCalls.slice(0, 4).map(lc => ({
            type: 'call',
            message: `${lc.debtorName || 'Caller'} — ${lc.status || 'Active'} (${Number(lc.duration || 0)}s)`,
        })),
    ];

    const agentJson = agent.toJSON();
    agentJson.rpcRate = real.rpcRate;
    agentJson.ptpRate = real.ptpRate;
    agentJson.paymentsMade = real.paymentsMade;
    agentJson.complianceScore = real.complianceScore;
    agentJson.totalCalls = real.totalCalls;
    agentJson.connectedCalls = real.connectedCalls;
    agentJson.avgDuration = real.avgDuration;

    return {
        agent: agentJson,
        metrics: {
            totalCalls: real.totalCalls,
            connectedCalls: real.connectedCalls,
            completedCalls: real.completedCalls,
            avgDurationSec: real.avgDuration,
            connectRate: real.rpcRate,
            completionRate: real.ptpRate,
            complianceScore: real.complianceScore,
            flaggedCalls: real.flaggedCalls,
            positiveFeedback,
            negativeFeedback,
        },
        profile: {
            industry: agent.industry || tenantDoc?.industry || 'general',
            basePersona: agent.configuration?.basePersona || 'professional',
            voiceTier: voiceStack.tier,
            llmProvider: voiceStack.llmProvider,
            llmModel: voiceStack.llmModel,
            ttsProvider: voiceStack.ttsProvider,
            ttsVoice: voiceStack.ttsVoiceId || agent.configuration?.defaultVoice || 'Default',
            responseLatency: agent.configuration?.responseLatency ?? 500,
            interruptionSensitivity: agent.configuration?.interruptionSensitivity ?? 5,
        },
        outcomes: {
            'PTPs': real.completedCalls,
            'Payments Made': real.completedCalls,
            'RPCs': real.connectedCalls,
            'Opt-Ins': positiveFeedback,
            'Opt-Outs': real.flaggedCalls,
        },
        events,
        xpEarned: real.totalCalls,
    };
};

// Backwards-compatible alias
exports.simulateWorkday = exports.getAgentPerformanceReport;


// [Hydrogen 4] Isolate missions strictly per user rather than leaking across admins
// exports.getMissionsForUser = (userId, userRole) => {
//     const query = userRole === 'admin' ? {} : { user: userId };
//     return Mission.find(query);
// };
exports.getMissionsForUser = (userId, userRole) => {
    return Mission.find({ user: userId });
};

exports.suggestMission = async (agents, missions, userId = null) => {
    if (!agents || !missions) {
        throw new Error('Agent and mission data is required.');
    }
    const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(userId);
    const client = activeAi || ai;
    const prompt = `
        You are a Performance Analyst. Analyze agent performance and active missions to suggest a new, impactful mission.
        The goal is to address a weakness, capitalize on a strength, or encourage a specific behavior.
        Current Agent Performance: ${JSON.stringify(agents, null, 2)}
        Active Missions: ${JSON.stringify(missions, null, 2)}
        Return a JSON object for the new mission.
    `;
    const response = await client.models.generateContent({
        model: activeModel || DEFAULT_GEMINI_MODEL, // [Hydrogen 4] Uses UI-selected Gemini model
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    title: { type: Type.STRING },
                    description: { type: Type.STRING },
                    goalType: { type: Type.STRING, enum: ['Attempts Made', 'RPCs', 'Opt-Ins', 'PTPs', 'Payments Made', 'Opt-Outs'] },
                    goal: { type: Type.NUMBER },
                },
                required: ["title", "description", "goalType", "goal"],
            }
        }
    });
    return JSON.parse(response.text.trim());
};

exports.suggestAgent = async (agents, userId = null) => {
    if (!agents) {
        throw new Error('Existing agent data is required.');
    }
    const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(userId);
    const client = activeAi || ai;
    const prompt = `
        You are a Lead Behavioral Psychologist and Collections Strategist. Your task is to design a highly specialized "Challenger" AI agent to compete against the existing workforce.

        Existing Agents Context: ${JSON.stringify(agents.map(a => ({ name: a.name, persona: a.configuration.basePersona })), null, 2)}

        Instructions:
        1. **Strategic Gap Analysis**: Identify a psychological approach or negotiation style missing from the current team (e.g., "The Collaborative Problem Solver," "The Urgent Closer," "The Deep Listener").
        2. **Identity Creation**: Invent a creative, single-word name that reflects this persona.
        3. **Detailed Behavioral Script (systemPrompt)**: Write a comprehensive system prompt (minimum 200 words). It MUST include:
           - **Identity & Role**: Who they are and who they represent.
           - **Core Objective**: The primary goal (e.g., immediate payment vs. long-term plan).
           - **Tone & Voice**: Specific adjectives (e.g., "Warm but Firm," "Clinical and Precise").
           - **Dynamic Tone Modulation**: Instructions on how to adapt tone based on the debtor's state (e.g., "If debtor is angry, lower pitch and volume. If debtor is cooperative, match their energy.").
           - **Emotional Guardrails**: Explicit instructions on how to handle:
             - *Anger/Hostility* (e.g., "De-escalate with low volume, acknowledge frustration, do not mirror aggression").
             - *Crying/Distress* (e.g., "Pause, use a softening statement, pivot to hardship options").
             - *Silence* (e.g., "Wait 3 seconds, then ask a checking question").
           - **Negotiation Logic**: How to present offers (e.g., "Anchor high, then concede slowly").
           - **Workflow Integration**: Instructions to strictly follow the provided 'playbook' context during execution while maintaining this persona.
        4. **Configuration Tuning**: Calibrate the numerical settings to scientifically match the persona:
           - *responseLatency*: Low (200ms) for high-energy agents, High (800ms) for empathetic/thoughtful agents.
           - *interruptionSensitivity*: High (10) for submissive/listening agents, Lower (4) for authoritative agents.
           - *tactics*: Set the sliders (-10 to 10) for Urgency, Empathy, Social Proof, and Authority to align with the persona.
           - *defaultVoice*: Suggest a fitting voice type.

        Return a JSON object matching the AIAgent schema.
    `;
    const response = await client.models.generateContent({
        model: activeModel || DEFAULT_GEMINI_MODEL, // [Hydrogen 4] Uses UI-selected Gemini model
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    name: { type: Type.STRING, description: "A creative, single-word name." },
                    configuration: {
                        type: Type.OBJECT,
                        properties: {
                            basePersona: { type: Type.STRING, enum: ['empathetic', 'direct', 'professional'] },
                            systemPrompt: { type: Type.STRING, description: "The detailed behavioral script." },
                            responseLatency: { type: Type.NUMBER },
                            interruptionSensitivity: { type: Type.NUMBER },
                            tacticUrgency: { type: Type.NUMBER },
                            tacticEmpathy: { type: Type.NUMBER },
                            tacticSocialProof: { type: Type.NUMBER },
                            tacticAuthority: { type: Type.NUMBER },
                            defaultVoice: { type: Type.STRING }
                        },
                        required: ["basePersona", "systemPrompt", "responseLatency", "interruptionSensitivity", "tacticUrgency", "tacticEmpathy", "tacticSocialProof", "tacticAuthority", "defaultVoice"]
                    }
                },
                required: ["name", "configuration"]
            }
        }
    });
    return JSON.parse(response.text.trim());
};

exports.saveMission = async (missionData, missionId, userId) => {
    if (missionId) {
        const mission = await Mission.findOneAndUpdate({ _id: missionId, user: userId }, { ...missionData, user: userId }, { new: true, runValidators: true });
        if (!mission) throw new Error('Mission not found');
        return mission;
    } else {
        return Mission.create({ ...missionData, progress: 0, user: userId });
    }
};

exports.deleteMission = async (missionId, userId) => {
    const mission = await Mission.findOneAndDelete({ _id: missionId, user: userId });
    if (!mission) throw new Error('Mission not found');
};
