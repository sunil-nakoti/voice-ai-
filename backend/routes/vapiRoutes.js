const express = require('express');
const router = express.Router();
const Debtor = require('../models/Debtor');
const AIAgent = require('../models/AIAgent');
const BrandingProfile = require('../models/BrandingProfile');
const CallReport = require('../models/CallReport');
const vapiService = require('../services/vapiService');
const { protect } = require('../middleware/authMiddleware');
const { validateVapiWebhook } = require('../middleware/webhookMiddleware');
const callReportService = require('../services/callReportService');

// VAPI webhook endpoint for call events
router.post('/webhook', validateVapiWebhook, async (req, res) => {
    try {
        const data = req.body;
        const message = data.message || {};

        console.log(`[🔔 VAPI WEBHOOK] Event type: ${message.type}`);

        // Handle live Vapi tool/function calls (Appointments + Google Sheet availability & editing)
        if (message.type === 'tool-calls' || message.type === 'function-call') {
            const appointmentService = require('../services/appointmentService');
            const meta = message.call?.assistant?.metadata || message.assistant?.metadata || {};
            let userId = meta.userId || null;
            let tenantId = meta.tenantId || null;

            if (!userId && message.call?.customer?.number) {
                const phone = message.call.customer.number;
                const foundDebtor = await Debtor.findOne({ $or: [{ phone1: phone }, { phone: phone }] }).select('user').lean().catch(() => null);
                if (foundDebtor) userId = foundDebtor.user?.toString();
            }

            const execTool = async (fnName, args = {}) => {
                if (!userId) return { error: 'Admin tenant context not found for appointment tool.' };
                if (fnName === 'check_availability') {
                    return await appointmentService.checkAvailability({
                        userId,
                        agentId: meta.agentId || null,
                        dateStr: args.dateStr,
                        timeStr: args.timeStr,
                    });
                }
                if (fnName === 'book_appointment') {
                    const appt = await appointmentService.createAndSyncAppointment({
                        userId,
                        tenantId,
                        agentId: meta.agentId || null,
                        agentName: meta.agentName || 'Vapi AI Agent',
                        callSid: message.call?.id || null,
                        customerName: args.customerName || 'Customer',
                        customerPhone: args.customerPhone || message.call?.customer?.number || 'Unknown',
                        customerEmail: args.customerEmail || '',
                        scheduledDateStr: args.dateStr,
                        scheduledTimeStr: args.timeStr,
                        purpose: args.purpose || 'Consultation',
                        notes: args.notes || '',
                        source: 'vapi',
                    });
                    return {
                        success: true,
                        appointmentId: appt._id?.toString() || appt.id,
                        date: appt.scheduledDateStr,
                        time: appt.scheduledTimeStr,
                        googleSheetStatus: appt.googleSheetSyncStatus,
                    };
                }
                if (fnName === 'update_appointment') {
                    const updated = args.appointmentId
                        ? await appointmentService.updateAndSyncAppointment({
                            appointmentId: args.appointmentId,
                            userId,
                            updates: {
                                ...(args.status ? { status: args.status } : {}),
                                ...(args.dateStr ? { scheduledDateStr: args.dateStr } : {}),
                                ...(args.timeStr ? { scheduledTimeStr: args.timeStr } : {}),
                                ...(args.notes ? { notes: args.notes } : {}),
                            },
                        })
                        : null;
                    return updated
                        ? { success: true, appointmentId: updated._id?.toString(), status: updated.status, googleSheetStatus: updated.googleSheetSyncStatus }
                        : { error: 'Appointment not found to update.' };
                }
                return { error: `Unknown tool: ${fnName}` };
            };

            if (Array.isArray(message.toolCalls)) {
                const results = [];
                for (const tc of message.toolCalls) {
                    const fnName = tc.function?.name || tc.name;
                    let args = tc.function?.arguments || tc.arguments || {};
                    if (typeof args === 'string') { try { args = JSON.parse(args); } catch { args = {}; } }
                    const out = await execTool(fnName, args);
                    results.push({ toolCallId: tc.id, result: JSON.stringify(out) });
                }
                return res.status(200).json({ results });
            }

            if (message.functionCall) {
                let args = message.functionCall.parameters || {};
                if (typeof args === 'string') { try { args = JSON.parse(args); } catch { args = {}; } }
                const out = await execTool(message.functionCall.name, args);
                return res.status(200).json({ result: JSON.stringify(out) });
            }
        }

        // --- REAL TIME VAPI INTERRUPT ---
        if (message.type === 'transcript' && message.role === 'assistant') { // or user
            const { monitorLiveCall } = require('../services/complianceSupervisor');
            const result = await monitorLiveCall(message.call?.id || message.callId, message.transcript || message.text);
            if (result.halted) {
                // End the call dynamically using Vapi API
                const axios = require('axios');
                try {
                    await axios.patch(`https://api.vapi.ai/call/${message.call?.id || message.callId}`,
                        { status: 'ended' },
                        { headers: { Authorization: `Bearer ${process.env.VAPI_API_KEY}` } }
                    );
                    console.log(`[VAPI WEBHOOK] Call ended via API due to compliance violation`);
                } catch (e) {
                    console.error('[VAPI WEBHOOK] Failed to end call dynamically', e.message);
                }
            }
        }

        // Log full webhook data for debugging when it's end-of-call-report
        if (message.type === 'end-of-call-report') {
            console.log(`[📝 VAPI FULL WEBHOOK DATA]:`, JSON.stringify(data, null, 2));
        }

        // Handle end-of-call-report to detect callback requests
        if (message.type === 'end-of-call-report' && message.messages) {
            console.log(`[📝 VAPI WEBHOOK] Processing end-of-call report`);
            console.log(`[📝 VAPI WEBHOOK] Total messages: ${message.messages.length}`);

            // Log all messages for debugging
            message.messages.forEach((msg, idx) => {
                console.log(`[📝 VAPI MESSAGE ${idx + 1}] ${msg.role}: "${msg.message}"`);
            });

            // Find user messages that mention callback
            const userMessages = message.messages.filter(m => m.role === 'user');
            console.log(`[👤 VAPI USER MESSAGES] Found ${userMessages.length} user messages`);

            for (const msg of userMessages) {
                const userMessage = msg.message?.toLowerCase() || '';

                console.log(`[💬 VAPI USER MESSAGE] "${msg.message}"`);

                // Find the AI response to this message
                const msgIndex = message.messages.findIndex(m => m === msg);
                const aiResponse = message.messages[msgIndex + 1];
                if (aiResponse && aiResponse.role === 'bot') {
                    console.log(`[🤖 VAPI AI RESPONSE] "${aiResponse.message}"`);
                }

                // Check for callback request
                if (userMessage.includes('call') && userMessage.includes('back') && (userMessage.includes('minute') || userMessage.includes('second') || userMessage.includes('hour'))) {
                    console.log(`[🔔 CALLBACK REQUEST DETECTED] "${msg.message}"`);

                    // Extract time from message
                    const timeMatch = msg.message.match(/(\d+)\s*(second|seconds|minute|minutes|hour|hours)/i);

                    if (timeMatch) {
                        const duration = parseInt(timeMatch[1], 10);
                        const unit = timeMatch[2].toLowerCase();

                        let callbackMinutes = 0;
                        if (unit.startsWith('second')) {
                            callbackMinutes = duration / 60;
                        } else if (unit.startsWith('minute')) {
                            callbackMinutes = duration;
                        } else if (unit.startsWith('hour')) {
                            callbackMinutes = duration * 60;
                        }

                        const callbackDelayMs = callbackMinutes * 60 * 1000;

                        console.log(`[⏰ CALLBACK SCHEDULE] Parsed: ${duration} ${unit} = ${callbackMinutes} minutes`);
                        console.log(`[🕐 CALLBACK TIME] Will execute at: ${new Date(Date.now() + callbackDelayMs).toLocaleString()}`);

                        // Get call details from event
                        const customerNumber = message.customer?.number;

                        if (customerNumber) {
                            console.log(`[📞 CALLBACK INFO] Will call back: ${customerNumber}`);

                            // Schedule the callback
                            setTimeout(async () => {
                                console.log(`[⚡ CALLBACK EXECUTING] Starting scheduled callback NOW!`);
                                console.log(`[📞 CALLBACK TO] ${customerNumber}`);
                                console.log(`[⏱️ CALLBACK TIMING] Scheduled ${callbackMinutes} minutes ago`);

                                try {
                                    // Find debtor by phone number
                                    const phoneVariants = [
                                        customerNumber,
                                        customerNumber.replace('+', ''),
                                        customerNumber.startsWith('+91') ? customerNumber.substring(3) : customerNumber
                                    ];

                                    const debtor = await Debtor.findOne({
                                        $or: [
                                            { phone: { $in: phoneVariants } },
                                            { phone1: { $in: phoneVariants } },
                                            { alternatePhone: { $in: phoneVariants } }
                                        ]
                                    });

                                    if (!debtor) {
                                        console.error(`[❌ CALLBACK FAILED] Debtor not found for: ${customerNumber}`);
                                        return;
                                    }

                                    console.log(`[✅ CALLBACK DATA] Found debtor: ${debtor.fullname}`);

                                    // Get agent and brand
                                    const agent = await AIAgent.findOne({ user: debtor.user });
                                    const brand = await BrandingProfile.findOne({ user: debtor.user });

                                    if (!agent || !brand) {
                                        console.error(`[❌ CALLBACK FAILED] Missing agent or brand`);
                                        return;
                                    }

                                    console.log(`[📞 CALLBACK INITIATING] Making call to ${debtor.fullname}...`);

                                    // Create VAPI assistant for callback
                                    const assistant = await vapiService.createAssistant(agent, debtor, brand);

                                    if (assistant && assistant.id) {
                                        console.log(`[🤖 CALLBACK ASSISTANT] Created: ${assistant.id}`);

                                        const vapiPhoneNumberId = process.env.VAPI_PHONE_NUMBER_ID;
                                        const vapiCall = await vapiService.makeCall(assistant.id, customerNumber, vapiPhoneNumberId);

                                        if (vapiCall && vapiCall.id) {
                                            console.log(`[✅ CALLBACK SUCCESS] Call initiated: ${vapiCall.id}`);
                                            console.log(`[📞 CALLBACK DETAILS] To: ${customerNumber}, From: VAPI`);
                                            console.log(`[⏰ CALLBACK COMPLETED] Callback executed successfully after ${callbackMinutes} minutes`);

                                            // Log in debtor history
                                            await debtor.addInteraction({
                                                type: 'Call',
                                                direction: 'Outbound',
                                                status: 'Completed',
                                                content: `Scheduled callback executed after ${callbackMinutes} minutes`,
                                                metadata: {
                                                    vapiCallId: vapiCall.id,
                                                    assistantId: assistant.id,
                                                    scheduledMinutes: callbackMinutes,
                                                    provider: 'Vapi'
                                                }
                                            });
                                            await debtor.save();

                                            // Create CallReport
                                            await CallReport.create({
                                                user: debtor.user,
                                                callSid: vapiCall.id,
                                                debtorName: debtor.fullname,
                                                agentName: agent.name,
                                                timestamp: new Date().toISOString(),
                                                outcome: 'Scheduled Callback',
                                                duration: 0,
                                                transcript: [{
                                                    speaker: 'AI',
                                                    text: `This is your scheduled callback. How can I help you?`,
                                                    timestamp: 0
                                                }],
                                                metadata: {
                                                    provider: 'Vapi',
                                                    assistantId: assistant.id,
                                                    scheduledMinutes: callbackMinutes
                                                }
                                            });
                                        } else {
                                            console.error(`[❌ CALLBACK FAILED] VAPI call initiation failed`);
                                        }
                                    } else {
                                        console.error(`[❌ CALLBACK FAILED] Assistant creation failed`);
                                    }
                                } catch (error) {
                                    console.error(`[❌ CALLBACK ERROR] ${error.message}`);
                                    console.error(`[❌ CALLBACK STACK] ${error.stack}`);
                                }
                            }, callbackDelayMs);

                            console.log(`[✅ CALLBACK SCHEDULED] Will execute in ${callbackMinutes} minutes (${callbackDelayMs}ms)`);
                            break; // Only schedule once
                        }
                    }
                }
            }

            // Extract full insights
            try {
                // Find original call request to link to debtor
                const callReport = await CallReport.findOne({ callSid: message.call?.id });
                if (callReport) {
                    let debtor;
                    if (message.customer && message.customer.number) {
                        const custNum = message.customer.number;
                        const phoneVariants = [
                            custNum,
                            custNum.replace('+', ''),
                            custNum.startsWith('+91') ? custNum.substring(3) : custNum
                        ];
                        debtor = await Debtor.findOne({
                            user: callReport.user,
                            $or: [
                                { phone: { $in: phoneVariants } },
                                { phone1: { $in: phoneVariants } },
                                { alternatePhone: { $in: phoneVariants } }
                            ]
                        });
                    }
                    if (!debtor) {
                        debtor = await Debtor.findOne({ user: callReport.user, fullname: callReport.debtorName });
                    }

                    // Update CallReport with basics
                    callReport.transcript = message.messages.map(m => ({
                        speaker: m.role === 'user' ? 'Customer' : 'AI',
                        text: m.message,
                        timestamp: m.time || 0
                    }));
                    callReport.duration = message.call?.duration || 0;
                    callReport.audioUrl = message.call?.recordingUrl || null;
                    await callReport.save();

                    if (debtor) {
                        try {
                            const transcriptText = message.messages.map(m => `${m.role}: ${m.message}`).join('\n');
                            const outcome = await callReportService.extractStructuredOutcome(transcriptText);

                            // --- TIER 3: COMPLIANCE SUPERVISOR ---
                            const { postCallAnalysis } = require('../services/complianceSupervisor');
                            await postCallAnalysis(callReport, transcriptText, debtor);

                            await debtor.addInteraction({
                                type: 'Call',
                                direction: 'Outbound',
                                status: 'Completed',
                                content: `Vapi call finished. Duration: ${callReport.duration}s`,
                                metadata: {
                                    vapiCallId: message.call.id,
                                    recordingUrl: message.call?.recordingUrl || null,
                                    outcome
                                }
                            });

                            // Deliver structured call outcome to client's CRM/Dialer webhook
                            const { postOutcomeTocrm, Outcomes } = require('../services/crmBridgeService');
                            const targetTenant = callReport.tenant || (debtor && debtor.tenant);

                            // ── Cost & Billing Calculation ────────────────────────────
                            const durationSec = message.call?.duration || 0;
                            const durationMin = durationSec / 60;
                            // Wholesale cost incurred (what you pay to Twilio/Vapi/LLM)
                            const wholesaleCost = message.call?.cost !== undefined ? message.call.cost : Number((durationMin * 0.05).toFixed(4));
                            // What you bill the client (SaaS retail rate, e.g. $0.15/min)
                            const clientBillable = Number((durationMin * 0.15).toFixed(4));

                            if (targetTenant) {
                                const TenantModel = require('../models/Tenant');
                                await TenantModel.findByIdAndUpdate(targetTenant, {
                                    $inc: {
                                        totalVoipMinutes: durationMin,
                                        totalVoipCostIncurred: wholesaleCost,
                                        totalClientBillable: clientBillable,
                                        currentCallCount: 1
                                    }
                                }).catch(err => console.warn('[Billing Tracker Error]:', err.message));

                                // postOutcomeTocrm needs a populated Tenant document, not just an ObjectId
                                const tenantDoc = await TenantModel.findById(targetTenant).lean();
                                if (tenantDoc) {
                                    await postOutcomeTocrm(
                                        tenantDoc,
                                        Outcomes.callCompleted({
                                            contactId: debtor?._id?.toString(),
                                            externalId: debtor?.accountnumber,
                                            callSid: message.call?.id,
                                            duration: durationSec,
                                            sentimentScore: outcome.sentimentScore !== undefined ? outcome.sentimentScore : 0.5,
                                            qualificationScore: outcome.qualificationScore || 50,
                                            leadStatus: outcome.rightPartyContact ? 'qualified' : 'needs_nurturing',
                                            nextBestAction: outcome.nextBestAction || null,
                                            audioUrl: message.call?.recordingUrl || null,
                                            transcript: callReport.transcript
                                        })
                                    ).catch(err => console.warn('[CRM Bridge] Outcome delivery warning:', err.message));
                                }
                            }
                        } catch (err) {
                            // [Hydrogen 4] Original: console.error('[dcWebhook] Voice event report failed', err);
                            console.error('[CRM Bridge] Voice event report failed', err);
                        }
                    }
                }
            } catch (e) {
                console.error(`[❌ VAPI OUTCOME LOGGING FAILED]`, e);
            }
        }

        res.status(200).json({ success: true });
    } catch (error) {
        console.error('[❌ VAPI WEBHOOK ERROR]', error);
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
