
const { GoogleGenAI, Type } = require('@google/genai');
const { DEFAULT_GEMINI_MODEL, getGeminiClientAndModel } = require('../utils/geminiModel'); // [Hydrogen 4] UI-configured Gemini model & key resolver
const CallReport = require('../models/CallReport');

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

exports.getCallReportsForUser = (userId) => {
    return CallReport.find({ user: userId }).sort({ timestamp: -1 });
};

exports.getCallReportById = (reportId, userId) => {
    return CallReport.findOne({ _id: reportId, user: userId });
};

exports.updateCallReport = async (reportId, updateData, userId) => {
    const report = await CallReport.findOneAndUpdate(
        { _id: reportId, user: userId },
        updateData,
        { new: true }
    );
    if (!report) {
        throw new Error('Report not found or user not authorized');
    }
    return report;
};

exports.analyzeCallReport = async (reportId, userId) => {
    const report = await CallReport.findOne({ _id: reportId, user: userId });
    if (!report) {
        throw new Error('Call report not found');
    }

    const transcriptText = report.transcript.map(t => `${t.speaker}: ${t.text}`).join('\n');
    const prompt = `
        You are an AI Supervisor for a multi-channel AI contact center. Analyze a call transcript and provide a comprehensive performance report.
        
        Transcript:
        ---
        ${transcriptText}
        ---
        
        Based on the transcript, perform the following tasks:
        1. Assign a **performance score** from 0 to 100, considering compliance, politeness, efficiency, and objective success (e.g. booking an appointment, qualifying a lead).
        2. Determine the overall **sentiment** of the interaction (Positive, Neutral, or Negative).
        3. Write concise, actionable **coaching notes** (2-3 sentences) highlighting strengths and areas for improvement.
        4. Provide specific **improvement suggestions** (e.g., "Use more empathy", "Confirm next steps clearly").
        
        Return your analysis as a structured JSON object.
    `;
    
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
                    score: { type: Type.NUMBER, description: "A performance score from 0 to 100." },
                    sentiment: { type: Type.STRING, enum: ["Positive", "Neutral", "Negative"] },
                    notes: { type: Type.STRING, description: "Concise coaching notes for the agent." },
                    suggestions: { type: Type.STRING, description: "Specific tactical improvements." }
                },
                required: ["score", "sentiment", "notes", "suggestions"]
            }
        }
    });
    
    const result = JSON.parse(response.text.trim());
    
    // Append new analysis data to the existing notes field for simplicity in this schema iteration,
    // or optimally, we would update the schema to support distinct fields.
    // For now, we'll combine them into the notes field to display everything without a schema migration.
    const combinedNotes = `${result.notes}\n\n[Sentiment: ${result.sentiment}]\n[Suggestion: ${result.suggestions}]`;

    report.aiSupervisorScore = result.score;
    report.aiSupervisorNotes = combinedNotes;
    await report.save();
    return report;
};

exports.extractStructuredOutcome = async (transcriptText, userId = null) => {
    const prompt = `
        Analyze the following AI agent call transcript and extract a highly structured outcome summary.
        
        Transcript:
        ---
        ${transcriptText}
        ---
    `;
    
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
                    rightPartyContact: { type: Type.BOOLEAN },
                    promiseToPay: { type: Type.BOOLEAN },
                    promiseAmount: { type: Type.NUMBER },
                    promiseDate: { type: Type.STRING },
                    disputeRaised: { type: Type.BOOLEAN },
                    refusalToPay: { type: Type.BOOLEAN },
                    ceaseRequested: { type: Type.BOOLEAN },
                    sentimentScore: { type: Type.NUMBER, description: 'Overall sentiment score from 0.0 (negative) to 1.0 (positive)' }
                },
                required: ["rightPartyContact", "promiseToPay", "disputeRaised", "refusalToPay", "ceaseRequested", "sentimentScore"]
            }
        }
    });
    
    return JSON.parse(response.text.trim());
};
