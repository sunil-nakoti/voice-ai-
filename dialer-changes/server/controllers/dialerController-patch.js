/**
 * Patch instructions for: server/controllers/dialerController.js
 * 
 * Target: Campaign call initiation / answered handler
 */

// 1. At the top of dialerController.js:
const agentSimulatorService = require('../services/agentSimulatorService');

// 2. In the call connection handler (when contact answers an outbound call):
// When a campaign has agentSimEnabled === true, connect to Agent Simulator instead of bridging to human agent:

/* =========================================================================
   ADD THIS CHECK WHEN GENERATING TWIML FOR ANSWERED CAMPAIGN CALLS:
   ========================================================================= */
if (campaign.agentSimEnabled && campaign.agentSimAgentId) {
    const config = await agentSimulatorService.getAgentSimulatorConfig(tenantDb);
    if (config) {
        console.log(`[Campaign ${campaign.name}] Handing off answered call ${callSid} to Agent Simulator agent: ${campaign.agentSimAgentId}`);
        
        const twiml = new VoiceResponse();
        const redirectUrl = `${config.baseUrl}/api/twilio/outbound-answered` +
            `?apiKey=${encodeURIComponent(config.apiKey)}` +
            `&agentId=${encodeURIComponent(campaign.agentSimAgentId)}` +
            `&campaignId=${encodeURIComponent(campaign._id)}` +
            `&contactNumber=${encodeURIComponent(contact.phone || contact.phoneNumber || '')}`;

        twiml.redirect(redirectUrl);
        return res.type('text/xml').send(twiml.toString());
    }
}
/* =========================================================================
   (Existing human agent queue / bridge continues below)
   ========================================================================= */
