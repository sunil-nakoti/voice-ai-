const CallReport = require('../models/CallReport');
const LiveCall = require('../models/LiveCall');
const Debtor = require('../models/Debtor');

// Handle Vapi webhook events
const handleVapiWebhook = async (req, res) => {
    try {
        const { type, call, assistant } = req.body;
        
        console.log(`[Vapi Webhook] 📨 Received event: ${type}`);
        console.log(`[Vapi Webhook] Call ID: ${call?.id}`);
        
        if (!call || !call.id) {
            console.log('[Vapi Webhook] ⚠️ No call data in webhook');
            return res.status(200).json({ success: true });
        }
        
        // Find existing call report
        const callReport = await CallReport.findOne({ callSid: call.id });
        
        switch (type) {
            case 'call-start':
            case 'status-update':
                console.log(`[Vapi Webhook] 🚀 Call started/updated: ${call.id}`);
                if (callReport) {
                    callReport.outcome = 'In Progress';
                    await callReport.save();
                }
                await LiveCall.updateOne(
                    { 'metadata.vapiCallId': call.id },
                    { status: 'Connected', timestamp: Date.now() }
                );
                break;
                
            case 'call-end':
            case 'end-of-call-report':
                console.log(`[Vapi Webhook] 🏁 Call ended: ${call.id}`);
                console.log(`[Vapi Webhook] Duration: ${call.duration}s`);
                
                if (callReport) {
                    callReport.outcome = call.endedReason || call.status || 'Completed';
                    callReport.duration = call.duration || 0;
                    
                    // Extract transcript - Vapi stores in multiple places
                    const rawTranscript = call.transcript || call.artifact?.transcript || req.body.transcript;
                    if (rawTranscript) {
                        if (Array.isArray(rawTranscript)) {
                            callReport.transcript = rawTranscript.map(msg => ({
                                speaker: msg.role === 'assistant' ? 'AI' : 'Debtor',
                                text: msg.message || msg.content || msg.text || '',
                                timestamp: msg.time || msg.timestamp || 0
                            }));
                        } else if (typeof rawTranscript === 'string') {
                            callReport.transcript = [{ speaker: 'AI', text: rawTranscript, timestamp: 0 }];
                        }
                    }
                    
                    // Extract recording URL
                    const recordingUrl = call.artifact?.recordingUrl || call.recordingUrl || call.artifact?.stereoRecordingUrl;
                    if (recordingUrl) {
                        callReport.audioUrl = recordingUrl;
                        console.log(`[Vapi Webhook] 🎙️ Recording URL saved`);
                    }
                    
                    await callReport.save();
                    console.log(`[Vapi Webhook] 📝 CallReport updated - Duration: ${callReport.duration}s, Transcript: ${callReport.transcript.length} entries`);
                }
                
                await LiveCall.updateOne(
                    { 'metadata.vapiCallId': call.id },
                    { status: 'Completed', duration: call.duration || 0, timestamp: Date.now() }
                );
                
                // Update debtor interaction history
                if (call.customer?.number) {
                    const debtor = await Debtor.findOne({ phone1: call.customer.number });
                    if (debtor) {
                        debtor.interactionHistory.push({
                            type: 'Call',
                            direction: 'Outbound',
                            status: 'Completed',
                            content: `Vapi AI call completed - Duration: ${call.duration}s`,
                            metadata: { vapiCallId: call.id, duration: call.duration, provider: 'Vapi' },
                            timestamp: new Date()
                        });
                        await debtor.save();
                    }
                }
                break;
                
            case 'transcript':
                console.log(`[Vapi Webhook] 📝 Transcript update: ${call.id}`);
                
                if (callReport && call.transcript) {
                    // Update transcript in real-time
                    if (Array.isArray(call.transcript)) {
                        callReport.transcript = call.transcript.map(msg => ({
                            speaker: msg.role === 'assistant' ? 'AI' : 'Debtor',
                            text: msg.message || msg.content || '',
                            timestamp: msg.timestamp || 0
                        }));
                        await callReport.save();
                    }
                }
                
                break;
                
            case 'function-call':
                console.log(`[Vapi Webhook] 🔧 Function call: ${call.id}`);
                // Handle any function calls if needed
                break;
                
            default:
                console.log(`[Vapi Webhook] ❓ Unknown event type: ${type}`);
        }
        
        res.status(200).json({ success: true });
        
    } catch (error) {
        console.error('[Vapi Webhook] ❌ Error processing webhook:', error);
        res.status(500).json({ error: 'Webhook processing failed' });
    }
};

// Get call status from Vapi
const getVapiCallStatus = async (req, res) => {
    try {
        const { callId } = req.params;
        
        const vapiService = require('../services/vapiService');
        const callData = await vapiService.getCall(callId);
        
        res.json({
            success: true,
            call: callData
        });
        
    } catch (error) {
        console.error('[Vapi] Error getting call status:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
};

module.exports = {
    handleVapiWebhook,
    getVapiCallStatus
};