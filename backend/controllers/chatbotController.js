const { GoogleGenAI, Type } = require('@google/genai');
const { DEFAULT_GEMINI_MODEL, getGeminiClientAndModel } = require('../utils/geminiModel'); // [Hydrogen 4] Centralized Gemini model & Setting resolver
const Portfolio = require('../models/Portfolio');
const Debtor = require('../models/Debtor');
const AIAgent = require('../models/AIAgent');
const CallReport = require('../models/CallReport');
const Payment = require('../models/Payment');
const Mission = require('../models/Mission');
const NegotiationModel = require('../models/NegotiationModel');
const Objection = require('../models/Objection');
const SmsTemplate = require('../models/SmsTemplate');
const JurisdictionRule = require('../models/JurisdictionRule');
const BrandingProfile = require('../models/BrandingProfile');
const PhoneNumber = require('../models/PhoneNumber');

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// Helper to get context data based on intent
async function getContextData(intent, entities, userId) {
    const contextData = {}; // Use object to build context
    const query = { user: userId };

    switch (intent) {
        case 'portfolio_query': {
            const portfolioQuery = { ...query };
            if (entities.portfolio_name) {
                portfolioQuery.name = { $regex: new RegExp(entities.portfolio_name, 'i') };
            }
            const portfolios = await Portfolio.find(portfolioQuery).lean();
            if (portfolios.length > 0) {
                contextData.portfolios = portfolios;
            }
            break;
        }
        case 'agent_query': {
            const agentQuery = { ...query };
            if (entities.agent_name) {
                agentQuery.name = { $regex: new RegExp(entities.agent_name, 'i') };
            }
            const agents = await AIAgent.find(agentQuery).lean();
            if (agents.length > 0) {
                contextData.agents = agents;
            }
            break;
        }
        case 'account_query': {
            const debtorQuery = { ...query };
            if (entities.account_number) {
                debtorQuery.accountnumber = { $regex: new RegExp(entities.account_number, 'i') };
            } else if (entities.debtor_name) {
                 debtorQuery.fullname = { $regex: new RegExp(entities.debtor_name, 'i') };
            }
            // Only query if an entity was added to avoid fetching all debtors
            if(Object.keys(debtorQuery).length > 1){
                const debtors = await Debtor.find(debtorQuery).limit(5).lean();
                if (debtors.length > 0) {
                    contextData.debtors = debtors;
                }
            }
            break;
        }
        case 'payment_query': {
            const payments = await Payment.find(query).sort({ paymentDate: -1 }).limit(5).lean();
            if (payments.length > 0) {
                contextData.payments = payments;
            }
            break;
        }
        case 'call_report_query': {
            const callReportQuery = { ...query };
            if (entities.agent_name) {
                 callReportQuery.agentName = { $regex: new RegExp(entities.agent_name, 'i') };
            }
            const callReports = await CallReport.find(callReportQuery).sort({ timestamp: -1 }).limit(5).lean();
            if (callReports.length > 0) {
                contextData.call_reports = callReports;
            }
            break;
        }
        case 'mission_query': {
            const missions = await Mission.find(query).lean();
            if (missions.length > 0) {
                contextData.missions = missions;
            }
            break;
        }
        case 'negotiation_model_query': {
            const negotiationModels = await NegotiationModel.find(query).lean();
            if (negotiationModels.length > 0) {
                contextData.negotiation_models = negotiationModels;
            }
            break;
        }
        case 'objection_query': {
            const objections = await Objection.find(query).lean();
            if (objections.length > 0) {
                contextData.objections = objections;
            }
            break;
        }
        case 'sms_template_query': {
            const smsTemplates = await SmsTemplate.find(query).lean();
            if (smsTemplates.length > 0) {
                contextData.sms_templates = smsTemplates;
            }
            break;
        }
        case 'compliance_query': {
            // Jurisdiction rules are global, not user-specific
            const jurisdictionRules = await JurisdictionRule.find({}).lean();
            if (jurisdictionRules.length > 0) {
                contextData.jurisdiction_rules = jurisdictionRules;
            }
            break;
        }
        case 'branding_query': {
            const brandingProfiles = await BrandingProfile.find(query).lean();
            if (brandingProfiles.length > 0) {
                contextData.branding_profiles = brandingProfiles;
            }
            break;
        }
        case 'phone_number_query': {
            const phoneNumbers = await PhoneNumber.find(query).lean();
            if (phoneNumbers.length > 0) {
                contextData.phone_numbers = phoneNumbers;
            }
            break;
        }
    }
    
    // Return null if no data was added
    return Object.keys(contextData).length > 0 ? contextData : null;
}


// @desc    Post a message to the chatbot
// @route   POST /api/chatbot/message
// @access  Private
exports.postMessage = async (req, res, next) => {
    const { conversationHistory } = req.body;
    if (!conversationHistory) {
        return res.status(400).json({ success: false, msg: 'Conversation history is required.' });
    }

    try {
        const lastUserMessage = conversationHistory[conversationHistory.length - 1]?.text;
        if (!lastUserMessage) {
            return res.status(400).json({ success: false, msg: 'No user message found.' });
        }

        const { ai: activeAi, model: activeModel } = await getGeminiClientAndModel(req.user?.id);
        const geminiClient = activeAi || ai;

        // --- Step 1: Intent Recognition ---
        const intentPrompt = `
            Analyze the user's last message in a conversation to determine their intent and extract key entities.
            
            Conversation History (for context):
            ${JSON.stringify(conversationHistory.slice(-5))}
            
            User's last message: "${lastUserMessage}"
            
            Possible Intents:
            - 'portfolio_query': Asking about contact lists / campaigns. Examples: "list my contact lists", "show me active campaigns".
            - 'agent_query': Asking about AI agents. Examples: "show me my agents", "what is Zephyr's performance?", "which agent has the highest conversion rate?".
            - 'account_query': Asking about contacts. Examples: "find contact ACCT-12345", "show me flagged contacts".
            - 'payment_query': Asking about conversions / revenue metrics. Examples: "what was the conversion volume this month?".
            - 'call_report_query': Asking about calls. Examples: "find calls handled by Kore", "show me calls with a bad score".
            - 'mission_query': Asking about agent missions. Examples: "what are the active missions?", "how is progress on active goals?".
            - 'negotiation_model_query': Asking about strategy models. Examples: "what are my conversation strategies?".
            - 'objection_query': Asking about objection handling. Examples: "what is the playbook for busy callers?", "list common objections".
            - 'sms_template_query': Asking about SMS templates. Examples: "show me the initial outreach SMS", "what are my reminder templates?".
            - 'compliance_query': Asking about compliance rules. Examples: "what are the calling hours for California?", "list all jurisdiction rules".
            - 'branding_query': Asking about branding profiles. Examples: "what is my default branding?".
            - 'phone_number_query': Asking about phone numbers. Examples: "list my active phone numbers", "what is the health score of +14155550100?".
            - 'definitional_question': Asking for a metric definition. Examples: "What is connection rate?", "What does conversion score mean?".
            - 'general_greeting': A simple greeting or non-specific chat. Examples: "hello", "how are you?".
            - 'unknown': The user's intent is unclear or unrelated to the system.

            Extracted Entities:
            - 'portfolio_name': The name of a contact list / campaign.
            - 'agent_name': The name of an AI agent.
            - 'account_number': A reference or ID.
            - 'debtor_name': The name of a contact.

            Return a JSON object with the identified intent and a dictionary of any extracted entities.
        `;

        const intentResponse = await geminiClient.models.generateContent({
            // [Hydrogen 4] Original: model: "gemini-2.5-flash",
            model: activeModel || DEFAULT_GEMINI_MODEL,
            contents: intentPrompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        intent: { type: Type.STRING },
                        entities: { type: Type.OBJECT, properties: {
                            portfolio_name: { type: Type.STRING, nullable: true },
                            agent_name: { type: Type.STRING, nullable: true },
                            account_number: { type: Type.STRING, nullable: true },
                            debtor_name: { type: Type.STRING, nullable: true },
                        } },
                    },
                    required: ["intent", "entities"],
                }
            }
        });

        const { intent, entities } = JSON.parse(intentResponse.text.trim());

        // --- Step 2: Fetch System Data ---
        const contextData = await getContextData(intent, entities, req.user.id);

        // --- Step 3: Synthesize Answer ---
        let systemInstruction;
        let answerPrompt;

        const definitionalIntents = ['definitional_question', 'general_greeting', 'unknown'];
        const isDefinitional = definitionalIntents.includes(intent);

        if (isDefinitional) {
            systemInstruction = `
                You are the VoiceAgent Assistant, an expert AI analyst. 
                Answer general questions and provide definitions for AI voice & outreach terms with expertise and authority. Be concise, professional, and helpful.
                When asked to define metrics like "Conversion Rate" or "Connection Rate", explain clearly how they measure campaign performance and engagement quality.
                Do not mention that you are basing your answer on your general knowledge. Simply provide the expert explanation directly.
            `;
            answerPrompt = `
                USER QUESTION:
                "${lastUserMessage}"

                Answer the user's question based on your expertise as an analyst.
            `;
        } else if (!contextData) {
            systemInstruction = `
                You are the VoiceAgent Assistant, an expert AI analyst.
                You were asked a question that requires specific data from the system, but no data was found.
                Your task is to be as helpful as possible without inventing data.
                1. Acknowledge that you couldn't find the specific information the user asked for (e.g., "I couldn't find a campaign or contact list named 'X' in your account.").
                2. Use your general knowledge to explain what the user is asking about if it's a concept.
                3. Provide guidance on how the user might find the information inside VoiceAgent.
                4. Maintain a helpful, expert, and empathetic tone. Do not sound like a robot that failed a query.
            `;
            answerPrompt = `
                The system failed to retrieve specific data for the user's question.

                USER QUESTION:
                "${lastUserMessage}"

                Provide a helpful response following the system instructions. Acknowledge the lack of specific data and offer general information or guidance instead.
            `;
        } else {
            systemInstruction = `
                You are the Agent Simulator Assistant, an expert AI analyst. Your answers must be based *strictly* on the context data provided.
                Be concise, professional, and helpful. Format numerical data, especially currency, clearly. Use markdown for lists and bolding to improve readability.
                If the provided context data is empty or doesn't perfectly match the user's query, be helpful. For example, if the user asks for 'active' portfolios and the context only contains 'idle' ones, inform the user you found no active portfolios but provide a summary of the idle ones instead.
                If the context is completely irrelevant or empty, state that you do not have access to the requested information. Do not invent data.
                When asked for a summary, provide key metrics from the context.
            `;
            answerPrompt = `
                CONTEXT DATA:
                ${contextData ? JSON.stringify(contextData, null, 2) : "No specific data was fetched for this query."}

                USER QUESTION:
                "${lastUserMessage}"

                Based *only* on the context data, answer the user's question.
            `;
        }
        
        const answerResponse = await geminiClient.models.generateContent({
            // [Hydrogen 4] Original: model: "gemini-2.5-flash",
            model: activeModel || DEFAULT_GEMINI_MODEL,
            contents: answerPrompt,
            config: {
                systemInstruction,
            },
        });
        
        // --- Step 4: Generate Follow-up Suggestions ---
        const suggestionsPrompt = `
            You are an AI assistant for a AI agent management platform called "Agent Simulator".
            Based on the last AI response in a conversation, generate up to 3 concise and relevant follow-up questions a user might ask.
            The questions should be natural, directly related to the information provided, and phrased from the user's perspective.
            The suggestions must be strictly within the context of the Agent Simulator application and its modules (campaigns, AI agents, contacts, compliance, etc.). Do not suggest questions about other platforms or contexts.
            Do not generate suggestions if the last response was a simple greeting, an error, a conversation ender, or if no clear follow-up questions are logical.
            
            CONVERSATION CONTEXT:
            User: "${lastUserMessage}"
            AI: "${answerResponse.text}"

            Return a JSON object with a single key "suggestions" which is an array of strings. If no suggestions are appropriate, return an empty array.
        `;

        let suggestions = [];
        try {
            const suggestionsResponse = await geminiClient.models.generateContent({
                // [Hydrogen 4] Original: model: "gemini-2.5-flash",
                model: activeModel || DEFAULT_GEMINI_MODEL,
                contents: suggestionsPrompt,
                config: {
                    responseMimeType: "application/json",
                    responseSchema: {
                        type: Type.OBJECT,
                        properties: {
                            suggestions: { 
                                type: Type.ARRAY,
                                items: { type: Type.STRING }
                            }
                        },
                        required: ["suggestions"]
                    }
                }
            });
            const suggestionResult = JSON.parse(suggestionsResponse.text.trim());
            suggestions = suggestionResult.suggestions || [];
        } catch (suggestionError) {
            console.error("Error generating suggestions:", suggestionError);
            // Fail gracefully, just send no suggestions
            suggestions = [];
        }

        res.status(200).json({ success: true, data: { text: answerResponse.text, suggestions: suggestions } });
    } catch (error) {
        console.error("Error in postMessage (chatbot):", error);
        res.status(500).json({ success: false, msg: "I'm having trouble connecting right now." });
    }
};