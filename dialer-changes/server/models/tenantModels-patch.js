/**
 * Schema modifications required for: server/models/tenantModels.js
 * 
 * Follow the instructions below to add these fields to your tenantModels.js file.
 */

/* =========================================================================
   1. IN settingSchema:
   Find: const settingSchema = new mongoose.Schema({ ... })
   Add this 'agentSimulator' block inside the schema:
   ========================================================================= */

agentSimulator: {
    baseUrl: {
        type: String,
        default: 'http://localhost:5000'
    },
    apiKey: {
        type: String,
        default: ''
    },
    isEnabled: {
        type: Boolean,
        default: false
    },
    agentLimit: {
        type: Number,
        default: 5
    }
},

/* =========================================================================
   2. IN campaignSchema:
   Find: const campaignSchema = new mongoose.Schema({ ... })
   Add these two fields inside the schema:
   ========================================================================= */

agentSimEnabled: {
    type: Boolean,
    default: false
},
agentSimAgentId: {
    type: String, // Stores the Agent Simulator agent ID (e.g. "673b...")
    default: null
},

/* =========================================================================
   3. IN inboundSettingSchema:
   Find: const inboundSettingSchema = new mongoose.Schema({ ... })
   Add these two fields inside the schema:
   ========================================================================= */

agentSimEnabled: {
    type: Boolean,
    default: false
},
agentSimAgentId: {
    type: String, // Stores the Agent Simulator agent ID
    default: null
},
