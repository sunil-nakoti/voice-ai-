
const { GoogleGenAI, Type } = require('@google/genai');
const { DEFAULT_GEMINI_MODEL, getGeminiClientAndModel } = require('../utils/geminiModel'); // [Hydrogen 4] UI-configured Gemini model & key resolver
const CallReport = require('../models/CallReport');

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// ... (Existing exports like suggestObjection, refineNegotiationModel remain unchanged)

// [Hydrogen 4] Original defaults used 'General Consumer Debt' and 'debt collection communication'
exports.suggestObjection = async (prompt, agentPersona = 'Standard Professional', portfolioContext = 'General Outbound Campaigns', userId = null) => {
    if (!prompt) {
        throw new Error('A prompt is required to suggest an objection.');
    }
    const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(userId);
    const client = activeAi || ai;
    const fullPrompt = `
        You are an expert in outbound customer communication and objection handling. A user has described a common customer objection.
        Your task is to formalize this objection by creating a title, a brief summary, extracting key detection keywords, and defining a detailed response strategy for an AI agent.

        Context:
        - Agent Persona: ${agentPersona}
        - Portfolio Context: ${portfolioContext}

        User's Description: "${prompt}"

        Instructions:
        1. Create a clear, concise 'title' for this objection (e.g., "Cannot Afford Payment").
        2. Write a brief one-sentence 'summary'.
        3. Provide an array of 'keywords' (3-5 words or short phrases) that an AI agent could listen for.
        4. Define the 'responseStrategy'. Choose one: 'empathetic_validation', 'direct_refutation', 'information_gathering', 'pivot_to_solution'.
        5. Provide an array of 2-3 'keyTalkingPoints' the AI should use in its response, specifically tailored to the Agent Persona and Portfolio Context provided.
        6. Set an 'escalationThreshold' (a number between 1 and 3) for how many times the AI should attempt to handle this before escalating.
        7. Set a 'sentimentGoal'. Choose one: 'improve', 'neutralize', 'deescalate'.
        8. Provide an array of 'bestPractices' (2-4 items). Each item should be a short "DO" or "DON'T" statement.
        9. Write a brief, optional 'complianceNotes' string if there are any specific compliance risks.
        10. Provide an array of 1-2 full 'exampleResponses' that the AI could use as a template. Ensure the tone matches the Agent Persona.

        Return your analysis as a structured JSON object.
    `;
    const response = await client.models.generateContent({
        model: activeModel || DEFAULT_GEMINI_MODEL, // [Hydrogen 4] Uses UI-selected Gemini model
        contents: fullPrompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    title: { type: Type.STRING },
                    summary: { type: Type.STRING },
                    keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                    responseStrategy: { type: Type.STRING, enum: ['empathetic_validation', 'direct_refutation', 'information_gathering', 'pivot_to_solution'] },
                    keyTalkingPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                    escalationThreshold: { type: Type.NUMBER },
                    sentimentGoal: { type: Type.STRING, enum: ['improve', 'neutralize', 'deescalate'] },
                    bestPractices: { type: Type.ARRAY, items: { type: Type.STRING } },
                    complianceNotes: { type: Type.STRING, nullable: true },
                    exampleResponses: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ["title", "summary", "keywords", "responseStrategy", "keyTalkingPoints", "escalationThreshold", "sentimentGoal", "bestPractices", "exampleResponses"],
            }
        }
    });
    return JSON.parse(response.text.trim());
};

exports.refineNegotiationModel = async (model, userId = null) => {
    if (!model) {
        throw new Error('A model configuration is required.');
    }
    const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(userId);
    const client = activeAi || ai;
    // [Hydrogen 4] Original: You are a debt collection strategy expert.
    const prompt = `
        You are a conversation and offer strategy expert. Refine the user's response and offer configuration to be more coherent and effective.
        Current configuration: ${JSON.stringify(model, null, 2)}
        Return a complete, refined JSON object for the negotiation model matching the provided schema. Adjust values to fit the persona.
    `;
    const response = await client.models.generateContent({
        model: activeModel || DEFAULT_GEMINI_MODEL, // [Hydrogen 4] Uses UI-selected Gemini model
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    name: { type: Type.STRING },
                    description: { type: Type.STRING },
                    settlementTiers: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { discountPercentage: { type: Type.NUMBER }, daysToPay: { type: Type.NUMBER } }, required: ["discountPercentage", "daysToPay"] } },
                    minPifDiscount: { type: Type.NUMBER },
                    requiresApprovalSimulation: { type: Type.BOOLEAN },
                    offerPacing: { type: Type.STRING, enum: ['immediate', 'gradual', 'last_resort'] },
                    paymentPlanOptions: {
                        type: Type.OBJECT,
                        properties: {
                            weekly: { type: Type.OBJECT, properties: { maxDurationMonths: { type: Type.NUMBER }, minInstallmentPercentage: { type: Type.NUMBER }, downPaymentRequiredPercentage: { type: Type.NUMBER } }, required: ["maxDurationMonths", "minInstallmentPercentage", "downPaymentRequiredPercentage"] },
                            'bi-weekly': { type: Type.OBJECT, properties: { maxDurationMonths: { type: Type.NUMBER }, minInstallmentPercentage: { type: Type.NUMBER }, downPaymentRequiredPercentage: { type: Type.NUMBER } }, required: ["maxDurationMonths", "minInstallmentPercentage", "downPaymentRequiredPercentage"] },
                            monthly: { type: Type.OBJECT, properties: { maxDurationMonths: { type: Type.NUMBER }, minInstallmentPercentage: { type: Type.NUMBER }, downPaymentRequiredPercentage: { type: Type.NUMBER } }, required: ["maxDurationMonths", "minInstallmentPercentage", "downPaymentRequiredPercentage"] }
                        },
                        required: ["weekly", "bi-weekly", "monthly"],
                    },
                    allowCustomPlans: { type: Type.BOOLEAN },
                    hardshipProtocol: { type: Type.STRING, enum: ['link_to_hardship_playbook', 'offer_pause', 'verify_income', 'offer_reduced_interest'] },
                    allowedTactics: { type: Type.ARRAY, items: { type: Type.STRING, enum: ['expiring_offer', 'payment_in_full_discount', 'broken_promise_fee_waiver'] } },
                    deescalationStrategy: { type: Type.STRING, enum: ['temporarily_yield', 'restate_facts_calmly', 'offer_supervisor_takeover'] }
                },
                required: ["name", "description", "settlementTiers", "minPifDiscount", "requiresApprovalSimulation", "offerPacing", "paymentPlanOptions", "allowCustomPlans", "hardshipProtocol", "allowedTactics", "deescalationStrategy"],
            }
        }
    });
    return JSON.parse(response.text.trim());
};

// [Hydrogen 4] Replaced debt collection copywriting instructions with multi-industry outreach copywriting
exports.suggestSmsTemplate = async (prompt, agentPersona = 'Standard Professional', portfolioContext = 'General Outbound Campaigns', userId = null) => {
    if (!prompt) {
        throw new Error('A prompt is required.');
    }
    const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(userId);
    const client = activeAi || ai;
    const fullPrompt = `
        You are an expert behavioral psychologist and copywriter for an AI outbound engagement platform. 
        Your goal is to write SMS messages that are TCPA-compliant, high-converting, and human-centric.
        
        Context:
        - Agent Persona/Tone: ${agentPersona}
        - Campaign Context: ${portfolioContext}
        
        User's request or Campaign Goal: "${prompt}".
        
        Instructions:
        1. Generate a 'suggestedMessage' that includes necessary placeholders like {debtor.fullname} and {branding.companyName}. Ensure the tone matches the Agent Persona and fits the Campaign Context.
        2. Analyze the 'tone' (e.g., Urgent, Empathetic, Informational) best suited for this goal.
        3. Identify the best 'targetAudience' (e.g., Warm Leads, Appointment Confirmations, Service Follow-Ups).
        4. Consider the contact context implicit in the request (e.g., if the goal is "rescheduling" or "support", use warm, accommodating language).
        5. Provide a detailed 'reasoning' explaining why this specific phrasing works psychologically.
        6. Estimate a 'predictedConversionLift' (percentage increase vs generic baseline).

        Return your response as a structured JSON object.
    `;
    const response = await client.models.generateContent({
        model: activeModel || DEFAULT_GEMINI_MODEL, // [Hydrogen 4] Uses UI-selected Gemini model
        contents: fullPrompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    suggestedMessage: { type: Type.STRING },
                    tone: { type: Type.STRING },
                    targetAudience: { type: Type.STRING },
                    reasoning: { type: Type.STRING },
                    predictedConversionLift: { type: Type.NUMBER },
                },
                required: ["suggestedMessage", "tone", "targetAudience", "reasoning", "predictedConversionLift"],
            }
        }
    });
    return JSON.parse(response.text.trim());
};

exports.analyzeGoldenScript = async (script, userId = null) => {
    const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(userId);
    const client = activeAi || ai;
    const prompt = `
        You are a performance analyst. Analyze this "Golden Script" (a top-performing playbook) and provide a concise, one-paragraph analysis on why it is likely successful.
        Script Data:
        - Playbook Name: "${script.playbookName}"
        - Agent Persona: "${script.persona}"
        - PTP Rate: ${script.ptpRate}%
        - Average Sentiment Score: ${script.avgSentiment}
        - Compliance Score: ${script.complianceScore}%
    `;
    // [Hydrogen 4] Original: model: "gemini-2.5-flash"
    const response = await client.models.generateContent({ model: activeModel || DEFAULT_GEMINI_MODEL, contents: prompt });
    return { analysis: response.text };
};

exports.suggestGoldenScript = async (userId) => {
    const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(userId);
    const client = activeAi || ai;
    const callReports = await CallReport.find({ user: userId }).limit(50).lean();
    if (callReports.length === 0) {
        throw new Error('Not enough call data to generate a suggestion.');
    }

    const highPerformingCalls = callReports.filter(r =>
        (r.outcome === 'PTP Created' || r.outcome === 'Payment Made') &&
        (r.aiSupervisorScore > 80)
    ).slice(0, 10);

    // [Hydrogen 4] Original: You are a master strategist in debt collection.
    const prompt = `
        You are a master strategist in outbound AI voice communications. I need you to perform a "Deep Dive Analysis" on recent successful call logs to engineer a "Golden Script".

        Analysis Targets:
        - Identify patterns in top-performing calls (High Conversion Rate, High Sentiment, Perfect Compliance).
        - Look for specific phrasing, tone, or objection handling techniques that correlated with success.

        Recent Top Calls Data: ${JSON.stringify(highPerformingCalls.map(r => ({
        outcome: r.outcome,
        score: r.aiSupervisorScore,
        transcript_snippet: r.transcript.slice(0, 3).map(t => t.text).join(' '),
        notes: r.aiSupervisorNotes
    })), null, 2)}

        Your Task:
        1. Reverse-engineer the strategy used in these successful calls.
        2. Create a new Golden Script profile based on this data.
        3. Populate the following fields:
           - 'playbookName': Creative and descriptive (e.g., "The Empathy Bridge Protocol v2").
           - 'persona': The ideal agent persona for this script.
           - 'description': A detailed paragraph explaining the strategy and *why* it worked based on the data.
           - 'winningTactics': An array of 3 specific bullet points on the psychological levers used.
           - 'keyPhrases': An array of 3 specific phrases found in successful transcripts.
           - Projected Metrics: Estimate 'ptpRate', 'avgSentiment', and 'complianceScore' based on the analyzed calls.

        Return your suggestion as a single JSON object.
    `;

    const response = await client.models.generateContent({
        model: activeModel || DEFAULT_GEMINI_MODEL, // [Hydrogen 4] Uses UI-selected Gemini model
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    playbookName: { type: Type.STRING },
                    persona: { type: Type.STRING },
                    description: { type: Type.STRING },
                    winningTactics: { type: Type.ARRAY, items: { type: Type.STRING } },
                    keyPhrases: { type: Type.ARRAY, items: { type: Type.STRING } },
                    ptpRate: { type: Type.NUMBER },
                    avgSentiment: { type: Type.NUMBER },
                    complianceScore: { type: Type.NUMBER },
                },
                required: ["playbookName", "persona", "description", "winningTactics", "keyPhrases", "ptpRate", "avgSentiment", "complianceScore"],
            }
        }
    });
    return JSON.parse(response.text.trim());
};

exports.refineAgentConfiguration = async (configuration, userId = null) => {
    if (!configuration) {
        throw new Error('Agent configuration is required.');
    }
    const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(userId);
    const client = activeAi || ai;
    const prompt = `
        You are an AI Agent Personality Tuner. Your goal is to refine the agent's configuration to be incredibly coherent, emotionally intelligent, and effective at its assigned persona.

        Current Configuration: ${JSON.stringify(configuration, null, 2)}

        Instructions:
        1. **Analyze the Persona**: Look at the 'basePersona' and existing 'systemPrompt'.
        2. **Refine System Prompt**: Rewrite the 'systemPrompt' to be a world-class behavioral script. It MUST include:
           - **Identity & Voice**: Specific tone instructions (e.g. "Warm, soothing, slow-paced").
           - **Emotional Guardrails**: Explicit instructions for handling anger (de-escalation), crying (empathy), and silence (patience).
           - **Micro-behaviors**: Instructions on when to pause, when to use fillers ("um", "I see"), and how to transition topics.
           - **Call Control**: How to respectfully regain control of a wandering conversation.
           - **Consistency**: Ensure the prompt dictates behavior that matches the chosen voice and tactical settings.
        3. **Calibrate Tuning**: Adjust the sliders to scientifically match the persona:
           - *responseLatency*: Increase for empathetic agents (to show thought), decrease for efficient agents.
           - *interruptionSensitivity*: High for submissive/listening roles, low for authoritative roles.
           - *tactic* sliders: Adjust Urgency, Empathy, Social Proof, and Authority to perfectly align with the prompt.
        4. **Reasoning**: Explain *why* you made these specific changes to optimize performance.

        Return a JSON object with the refined 'configuration' and your 'reasoning'.
    `;
    const response = await client.models.generateContent({
        model: activeModel || DEFAULT_GEMINI_MODEL, // [Hydrogen 4] Uses UI-selected Gemini model
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    configuration: {
                        type: Type.OBJECT,
                        properties: {
                            basePersona: { type: Type.STRING },
                            systemPrompt: { type: Type.STRING },
                            responseLatency: { type: Type.NUMBER },
                            interruptionSensitivity: { type: Type.NUMBER },
                            // [Hydrogen 4] Allow optional/nullable negotiationModelId so agents without a model aren't forced into fake values
                            negotiationModelId: { type: Type.STRING, nullable: true },
                            defaultVoice: { type: Type.STRING },
                            naturalPauses: { type: Type.BOOLEAN },
                            varyPitch: { type: Type.BOOLEAN },
                            accentMatchingEnabled: { type: Type.BOOLEAN },
                            tacticUrgency: { type: Type.NUMBER, nullable: true },
                            tacticEmpathy: { type: Type.NUMBER, nullable: true },
                            tacticSocialProof: { type: Type.NUMBER, nullable: true },
                            tacticAuthority: { type: Type.NUMBER, nullable: true },
                        },
                        // [Hydrogen 4] Original required list included 'negotiationModelId'
                        required: ['basePersona', 'systemPrompt', 'responseLatency', 'interruptionSensitivity', 'defaultVoice', 'naturalPauses', 'varyPitch', 'accentMatchingEnabled']
                    },
                    reasoning: { type: Type.STRING },
                },
                required: ["configuration", "reasoning"]
            }
        }
    });
    return JSON.parse(response.text.trim());
};

exports.suggestEmailSubject = async (body, goal, userId = null) => {
    if (!body || !goal) {
        throw new Error('Email body and campaign goal are required.');
    }
    const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(userId);
    const client = activeAi || ai;
    const prompt = `
        You are an expert copywriter. Generate 3-5 distinct, compliant, and compelling email subject lines.
        Email Body (summary): "${body.substring(0, 200)}..."
        Campaign Goal: "${goal}"
        Return a JSON object with a single key "subjects" which is an array of strings.
    `;
    const response = await client.models.generateContent({
        model: activeModel || DEFAULT_GEMINI_MODEL, // [Hydrogen 4] Uses UI-selected Gemini model
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: { subjects: { type: Type.ARRAY, items: { type: Type.STRING } } },
                required: ["subjects"]
            }
        }
    });
    return JSON.parse(response.text.trim());
};

exports.generatePlaybookWorkflow = async (userPrompt, nodeSources, userId = null) => {
    if (!userPrompt || !nodeSources) {
        throw new Error('userPrompt and nodeSources are required.');
    }
    const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(userId);
    const client = activeAi || ai;

    // Extract types for start and end validation
    const validStartTypes = nodeSources.filter(n => n.type.startsWith('start') || n.type === 'missed-payment').map(n => n.type);
    const validEndTypes = nodeSources.filter(n => n.type === 'end').map(n => n.type);

    const allowedTypes = nodeSources.map(n => n.type);

    // Simplified node list for the prompt context to save tokens and reduce confusion
    const nodeLibrary = nodeSources.map(n => ({ type: n.type, label: n.label, settings: n.settings }));

    // [Hydrogen 4] Original: You are an expert in designing automated debt collection workflows.
    const prompt = `
        You are an expert in designing automated multi-channel AI outreach playbooks. Generate a complete playbook (nodes and edges) based on the user's request.

        User's Request: "${userPrompt}"
        
        **Available Node Types (Reference Library):**
        ${JSON.stringify(nodeLibrary, null, 2)}

        **Strict Constraints (YOU MUST FOLLOW THESE):**
        1. **Complete & Branched**: The workflow MUST be complete from start to end, handling all possible branches. Include objection handling using 'handle-objection' nodes, and generate further flows for all possible objections by branching with 'decision' nodes where appropriate. For any 'yes' or 'no' outcomes (e.g., in 'decision' nodes), ensure both paths are fully handled with subsequent nodes leading to an 'end' node. Aim for efficiency but allow up to 10-12 nodes if needed for complete branching.
        2. **Start Node**: The playbook MUST begin with exactly one node from these types: ${JSON.stringify(validStartTypes)}. No input edges allowed for the start node.
        3. **End Node**: The playbook MUST end with one or more nodes of type: ${JSON.stringify(validEndTypes)}. All paths must eventually reach an end node.
        4. **Valid Nodes Only**: You must ONLY use the node types listed in the Reference Library above. Do not invent new types (e.g., NO 'wait' unless provided, NO 'tag-crm').
        5. **Structure**: Generate sensible positions (x, y) for a clear left-to-right flow.
        6. **Unique IDs**: Node IDs must be unique (e.g., 'node_1', 'node_2'). Edge IDs must be 'e_sourceId_targetId'.
        7. **Data Integrity**: EVERY node's 'data' object MUST contain:
           - 'type': This MUST match the top-level 'type' of the node.
           - 'label': Use the exact label from the Reference Library.
           - 'icon': Use a relevant icon name (e.g., 'call', 'sms', 'check').
           - 'settings': A valid JSON string representing the COMPLETE node's settings object. 
                - For 'delay' nodes, settings MUST be: { "duration": number, "unit": "minutes" | "hours" | "days" }.
                - For 'sms' nodes, settings MUST include: { "message": string, "replyKeywords": string }.
                - For 'start-call', settings MUST include: { "openingMessage": string }.
                - For 'decision' nodes, settings MUST include: { "condition": string }.
                - Customize text fields based on the prompt, but keep keys consistent.
        8. **Metadata**: Generate a short, descriptive 'name' for the playbook and a brief 'reasoning' for your design choices.

        **Node Logic Guide:**
        - 'decision' nodes have 'Yes' and 'No' paths.
        - 'sms' nodes with 'replyKeywords' configured behave like decisions (Match/Next).
        - Always incorporate 'handle-objection' in the flow and branch out for potential objections using 'decision' nodes to simulate handling different objection scenarios.
        
        Return ONLY the JSON object matching the schema.
    `;
    const response = await client.models.generateContent({
        model: activeModel || DEFAULT_GEMINI_MODEL, // [Hydrogen 4] Uses UI-selected Gemini model
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    name: { type: Type.STRING },
                    reasoning: { type: Type.STRING },
                    nodes: {
                        type: Type.ARRAY,
                        items: {
                            type: Type.OBJECT,
                            properties: {
                                id: { type: Type.STRING },
                                type: { type: Type.STRING, enum: allowedTypes },
                                position: { type: Type.OBJECT, properties: { x: { type: Type.NUMBER }, y: { type: Type.NUMBER } } },
                                data: {
                                    type: Type.OBJECT,
                                    properties: {
                                        type: { type: Type.STRING },
                                        label: { type: Type.STRING },
                                        icon: { type: Type.STRING },
                                        settings: { type: Type.STRING, description: "A valid JSON string representing the COMPLETE node's settings object." }
                                    },
                                    required: ["type", "label", "icon", "settings"]
                                }
                            },
                            required: ["id", "type", "position", "data"]
                        }
                    },
                    edges: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { id: { type: Type.STRING }, source: { type: Type.STRING }, target: { type: Type.STRING }, sourceHandle: { type: Type.STRING, nullable: true } }, required: ["id", "source", "target"] } }
                },
                required: ["name", "reasoning", "nodes", "edges"]
            }
        }
    });
    return JSON.parse(response.text.trim());
};

exports.suggestPlaybookImprovements = async (currentNodes, currentEdges, nodeSources, userId = null) => {
    const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(userId);
    const client = activeAi || ai;
    const simplifiedNodes = currentNodes.map(n => ({
        id: n.id,
        type: n.type,
        label: n.data.label,
        settings: n.data.settings,
        position: n.position
    }));

    const validStartTypes = nodeSources.filter(n => n.type.startsWith('start') || n.type === 'missed-payment').map(n => n.type);
    const validEndTypes = nodeSources.filter(n => n.type === 'end').map(n => n.type);
    const allowedTypes = nodeSources.map(n => n.type);

    const nodeLibrary = nodeSources.map(n => ({ type: n.type, label: n.label, settings: n.settings }));

    // [Hydrogen 4] Original: You are a debt collection workflow optimization expert.
    const prompt = `
        You are an AI outreach workflow optimization expert. Analyze the current playbook structure and suggest improvements.
        You must return the COMPLETE workflow (all nodes and edges), including your additions and modifications merged with the existing flow.

        Current Nodes: ${JSON.stringify(simplifiedNodes)}
        Current Edges: ${JSON.stringify(currentEdges)}
        
        **Available Node Types (Reference Library):**
        ${JSON.stringify(nodeLibrary, null, 2)}

        **Optimization Instructions:**
        1. **Simplify**: Focus on streamlining. Do not add unnecessary complexity. Keep the workflow short and executable. Max ~10 nodes total.
        2. Analyze the flow for gaps, missing steps (like Delays), or logical improvements.
        3. If the workflow lacks a 'Start' node (${JSON.stringify(validStartTypes)}), YOU MUST ADD ONE.
        4. If the workflow has paths that do not terminate in an 'End' node (${JSON.stringify(validEndTypes)}), YOU MUST ADD ONE to close the loop.
        5. Suggest adding 'decision' or 'delay' nodes ONLY where strictly necessary for logic or compliance.
        
        **Strict Constraints:**
        1. **Complete Graph**: You must return ALL nodes (both original and new) and ALL edges.
        2. **Valid Nodes Only**: When adding new nodes, ONLY use types defined in the Reference Library. Do not invent new types.
        3. **Start/End Rules**: Ensure strict adherence to having a valid start node and ensuring all paths end at an end node.
        4. **Data Integrity**: For every node (existing and new), the 'data' property must contain 'type', 'label', 'icon', and 'settings' (as a JSON string).
            - For 'delay' nodes, settings MUST be: { "duration": number, "unit": "minutes" | "hours" | "days" }.
            - For 'start-call', settings MUST include: { "openingMessage": string }.
            - For 'sms', settings MUST include: { "message": string, "replyKeywords": string }.
        5. **Layout**: Ensure new nodes have valid 'position' coordinates that flow logically from existing nodes.

        Return a JSON object with 'reasoning', 'nodes', and 'edges'.
    `;

    const response = await client.models.generateContent({
        model: activeModel || DEFAULT_GEMINI_MODEL, // [Hydrogen 4] Uses UI-selected Gemini model
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    reasoning: { type: Type.STRING },
                    nodes: {
                        type: Type.ARRAY,
                        items: {
                            type: Type.OBJECT,
                            properties: {
                                id: { type: Type.STRING },
                                type: { type: Type.STRING, enum: allowedTypes },
                                position: { type: Type.OBJECT, properties: { x: { type: Type.NUMBER }, y: { type: Type.NUMBER } } },
                                data: {
                                    type: Type.OBJECT,
                                    properties: {
                                        type: { type: Type.STRING },
                                        label: { type: Type.STRING },
                                        icon: { type: Type.STRING },
                                        settings: { type: Type.STRING }
                                    },
                                    required: ["type", "label", "icon", "settings"]
                                }
                            },
                            required: ["id", "type", "position", "data"]
                        }
                    },
                    edges: {
                        type: Type.ARRAY,
                        items: {
                            type: Type.OBJECT,
                            properties: {
                                id: { type: Type.STRING },
                                source: { type: Type.STRING },
                                target: { type: Type.STRING },
                                sourceHandle: { type: Type.STRING, nullable: true }
                            },
                            required: ["id", "source", "target"]
                        }
                    }
                },
                required: ["reasoning", "nodes", "edges"]
            }
        }
    });
    return JSON.parse(response.text.trim());
};

exports.suggestCampaignStrategy = async (portfolio, agents, playbooks, brandingProfiles, userId = null) => {
    if (!portfolio) {
        throw new Error('Portfolio data is required.');
    }
    const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(userId);
    const client = activeAi || ai;

    // Build context objects for AI
    const agentOptions = agents.map(a => ({ id: a.id, name: a.name, role: a.role, persona: a.configuration.basePersona }));
    const playbookOptions = playbooks.map(p => ({ id: p.id, name: p.name }));
    const brandingOptions = brandingProfiles.map(b => ({ id: b.id, name: b.companyName }));

    const prompt = `
        You are a Chief Campaign Strategy Officer using an AI-powered Decision Engine.
        Your goal is to recommend the optimal configuration for launching a new outreach campaign based on the campaign's specific data profile.
        
        **Campaign Profile:**
        - Name: ${portfolio.name}
        - Contact Count: ${portfolio.numberOfAccounts}
        - Average Account Value: $${portfolio.averageBalance}
        - Contact Quality Score: ${portfolio.averageDqiScore || 'Unknown'} (0-100, higher means more engaged)
        - Settlement/Offer %: ${portfolio.settlementOfferPercentage}%

        **Available Resources:**
        - Agents: ${JSON.stringify(agentOptions)}
        - Playbooks: ${JSON.stringify(playbookOptions)}
        - Branding Profiles: ${JSON.stringify(brandingOptions)}

        **Analysis Logic:**
        1. **Strategy Type**: Determine the high-level strategy (e.g., "High-Touch Qualification", "Nurture & Engage", "Re-engagement", "Appointment Booking"). 
           - High Quality Score (>70) → Assertive/High-Value handling.
           - Low Quality Score (<40) → Empathetic/Nurture approach.
           - High Value (>$2000) → Senior/Professional agent handling.
        2. **Agent Selection**: Pick the agent ID whose persona best matches the strategy.
        3. **Playbook Selection**: Pick the playbook ID that aligns with the strategy. If none fit perfectly, pick the most generic one.
        4. **Branding Selection**: Pick the branding profile ID. If multiple exist, pick one that sounds most professional or matches the campaign name context, otherwise default to the first one.

        Return a JSON object with your recommendation.
    `;

    const response = await client.models.generateContent({
        model: activeModel || DEFAULT_GEMINI_MODEL, // [Hydrogen 4] Uses UI-selected Gemini model
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    strategyType: { type: Type.STRING },
                    reasoning: { type: Type.STRING, description: "A short paragraph explaining why this combination was chosen based on contact quality score and account value." },
                    recommendedAgentId: { type: Type.STRING },
                    recommendedPlaybookId: { type: Type.STRING },
                    recommendedBrandingProfileId: { type: Type.STRING },
                },
                required: ["strategyType", "reasoning", "recommendedAgentId", "recommendedPlaybookId", "recommendedBrandingProfileId"]
            }
        }
    });
    return JSON.parse(response.text.trim());
};
