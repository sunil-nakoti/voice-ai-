
const mongoose = require('mongoose'); // [Hydrogen 4] Added for ObjectId validation
const { GoogleGenAI, Type } = require('@google/genai');
const { DEFAULT_GEMINI_MODEL, getGeminiClientAndModel } = require('../utils/geminiModel'); // [Hydrogen 4] Centralized Gemini model & Setting resolver
const AIAgent = require('../models/AIAgent');
const Mission = require('../models/Mission');
const initialAchievementsData = require('../data/achievements'); 

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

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

// [Hydrogen 4] Original (leaked all agents to any admin):
// exports.getAgentsForUser = (userId, userRole) => {
//     const query = userRole === 'admin' ? {} : { user: userId };
//     return AIAgent.find(query);
// };
exports.getAgentsForUser = (userId, userRole, tenantId = null) => {
    const query = tenantId
        ? { $or: [{ tenant: tenantId }, { user: userId }] }
        : { user: userId };
    return AIAgent.find(query);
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

exports.simulateWorkday = async (agentId, userId, userRole, tenantId = null) => {
    const agent = await AIAgent.findById(agentId);
    if (!agent) {
        throw new Error('Agent not found');
    }
    // [Hydrogen 4] Original: if (userRole !== 'admin' && agent.user.toString() !== userId) {
    const isOwner = agent.user?.toString() === userId?.toString();
    const isSameTenant = !!(tenantId && agent.tenant && agent.tenant.toString() === tenantId.toString());
    if (!isOwner && !isSameTenant) {
        throw new Error('Not authorized');
    }

    const events = [];
    let xpChange = 0;
    // Simulate a workload (randomly 5-10 "blocks" of activity)
    const workSimulations = Math.floor(Math.random() * 6) + 5;

    // Simulate outcomes to update metrics
    const outcomes = {
        'PTPs': 0, 'Payments Made': 0, 'RPCs': 0, 'Opt-Ins': 0, 'Opt-Outs': 0
    };

    // Run simulation blocks
    for (let i = 0; i < workSimulations; i++) { 
        // Weighted random events
        const rand = Math.random();
        if (rand < 0.15) outcomes['Payments Made']++;
        else if (rand < 0.35) outcomes['PTPs']++;
        else if (rand < 0.60) outcomes['RPCs']++;
        else if (rand < 0.75) outcomes['Opt-Ins']++;
        else if (rand < 0.80) outcomes['Opt-Outs']++;
        // Remaining 20% are just attempts/no contacts (no stat change)
    }

    // Update Agent Lifetime Stats
    agent.paymentsMade = (agent.paymentsMade || 0) + outcomes['Payments Made'];
    // Note: Rates (RPC/PTP) are simplified here. In a real app, you'd update totals (calls/successes) and recalculate.
    // For this simulation, we'll nudge the rates slightly based on the day's performance vs average.
    const dailyRpcRate = (outcomes['RPCs'] + outcomes['PTPs']) / workSimulations * 100;
    agent.rpcRate = ((agent.rpcRate || 0) * 0.95) + (dailyRpcRate * 0.05); // Weighted moving average
    
    const dailyPtpRate = outcomes['PTPs'] / (outcomes['RPCs'] + outcomes['PTPs'] || 1) * 100;
    agent.ptpRate = ((agent.ptpRate || 0) * 0.95) + (dailyPtpRate * 0.05);

    // Calculate XP
    xpChange += outcomes['PTPs'] * 50;
    xpChange += outcomes['Payments Made'] * 100;
    xpChange += outcomes['RPCs'] * 10;
    xpChange += outcomes['Opt-Ins'] * 25;
    // Penalty for opt-outs, but floor at 0 for the calculation step if needed, though net XP can be negative technically (but unlikely here)
    xpChange = Math.max(0, xpChange - (outcomes['Opt-Outs'] * 15));
    
    agent.currentXp += xpChange;
    agent.totalXp += xpChange;
    
    // Bonus for high compliance
    if (agent.complianceScore > 99) {
        const bonusXp = 50;
        agent.currentXp += bonusXp;
        agent.totalXp += bonusXp;
        // events.push({ type: 'bonus', message: `High Compliance Bonus! +${bonusXp} XP` });
    }

    // Check missions
    const agentMissions = await Mission.find({ user: agent.user, $or: [{ agentId: agent._id }, { agentId: { $exists: false } }] });
    for (const mission of agentMissions) {
        const goalTypeKey = mission.goalType;
        // Map frontend goal types to outcome keys
        let relevantOutcome = 0;
        if (goalTypeKey === 'PTPs') relevantOutcome = outcomes['PTPs'];
        if (goalTypeKey === 'Payments Made') relevantOutcome = outcomes['Payments Made'];
        if (goalTypeKey === 'RPCs') relevantOutcome = outcomes['RPCs'];
        if (goalTypeKey === 'Opt-Ins') relevantOutcome = outcomes['Opt-Ins'];
        if (goalTypeKey === 'Opt-Outs') relevantOutcome = outcomes['Opt-Outs']; // Usually missions want to minimize this, but let's assume "Limit Opt-Outs" logic isn't implemented yet
        if (goalTypeKey === 'Attempts Made') relevantOutcome = workSimulations;

        if (relevantOutcome > 0) {
            const oldProgress = mission.progress;
            mission.progress = Math.min(mission.goal, mission.progress + relevantOutcome);
            if (oldProgress < mission.goal && mission.progress >= mission.goal) {
                agent.currentXp += mission.rewardXp;
                agent.totalXp += mission.rewardXp;
                xpChange += mission.rewardXp; // Add to daily total for report
                events.push({ type: 'mission', message: `Mission Complete: ${mission.title}!` });
            }
            await mission.save();
        }
    }
    
    // Check for new achievements
    const agentAchievementNames = new Set(agent.achievements.map(a => a.name));
    for (const ach of initialAchievementsData) {
        if (!agentAchievementNames.has(ach.name)) {
            let earned = false;
            if (ach.name === 'First Payment' && outcomes['Payments Made'] > 0 && agent.paymentsMade === outcomes['Payments Made']) earned = true;
            if (ach.name === 'Negotiator' && outcomes['PTPs'] > 0 && Math.random() < 0.05) earned = true; // Simulating milestone check
            if (ach.name === 'Closer' && outcomes['Payments Made'] > 0 && Math.random() < 0.05) earned = true;

            if (earned) {
                agent.achievements.push(ach);
                agent.currentXp += ach.xpBonus;
                agent.totalXp += ach.xpBonus;
                xpChange += ach.xpBonus;
                events.push({ type: 'achievement', message: `Achievement Unlocked: ${ach.name}!` });
            }
        }
    }
    
    // Level Up Logic
    while (agent.currentXp >= agent.xpToNextLevel) {
        agent.level += 1;
        const xpOver = agent.currentXp - agent.xpToNextLevel;
        agent.xpToNextLevel = Math.floor(100 * Math.pow(agent.level, 1.5)); // Quadratic difficulty curve
        agent.currentXp = xpOver;
        events.push({ type: 'levelup', message: `${agent.name} reached Level ${agent.level}!` });
    }

    // Add artificial delay to simulate work processing for the frontend UX
    await new Promise(resolve => setTimeout(resolve, 2000));

    await agent.save();
    return { agent, events, outcomes, xpEarned: xpChange };
};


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
