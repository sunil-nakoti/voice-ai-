/**
 * Patch instructions for: server/controllers/inboundController.js
 * 
 * Target function: handleInboundCall (or wherever incoming Twilio calls generate TwiML)
 */

// 1. At the top of inboundController.js, require the service:
const agentSimulatorService = require('../services/agentSimulatorService');

// 2. Inside handleInboundCall(req, res):
// Look for where the inbound setting is found:
// e.g.: const setting = await InboundSetting.findOne({ phoneNumber: to });
// Before the existing <Dial> or human forwarding block, add this check:

/* =========================================================================
   ADD THIS BLOCK:
   ========================================================================= */
if (setting && setting.agentSimEnabled && setting.agentSimAgentId) {
    const config = await agentSimulatorService.getAgentSimulatorConfig(tenantDb);
    if (config) {
        console.log(`[Inbound] Routing call ${req.body.CallSid} to Agent Simulator Agent ${setting.agentSimAgentId}`);
        
        const twiml = new VoiceResponse();
        // Twilio connects this call stream directly to Agent Simulator's webhook:
        const redirectUrl = `${config.baseUrl}/api/twilio/incoming-call` +
            `?apiKey=${encodeURIComponent(config.apiKey)}` +
            `&agentId=${encodeURIComponent(setting.agentSimAgentId)}` +
            `&from=${encodeURIComponent(req.body.From || '')}` +
            `&to=${encodeURIComponent(req.body.To || '')}`;

        twiml.redirect(redirectUrl);
        return res.type('text/xml').send(twiml.toString());
    }
}
/* =========================================================================
   (Existing human agent forward code continues below)
   ========================================================================= */
