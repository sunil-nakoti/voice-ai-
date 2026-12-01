# Complete Integration Guide: Dialer ↔ Agent Simulator

All ready-to-use integration files have been generated in this directory (`dialer-changes/`).

---

## 📁 Files Included in `dialer-changes/`

```
dialer-changes/
├── server/
│   ├── services/agentSimulatorService.js       ← Copy to server/services/
│   ├── routes/agentSimRoutes.js                ← Copy to server/routes/
│   ├── models/tenantModels-patch.js            ← Instructions for server/models/tenantModels.js
│   ├── controllers/inboundController-patch.js  ← Snippet for server/controllers/inboundController.js
│   └── controllers/dialerController-patch.js   ← Snippet for server/controllers/dialerController.js
└── client/
    ├── components/AgentSimulatorCampaignSelector.jsx ← Drop into campaign form
    └── pages/AgentSimulatorSettings.jsx             ← Settings tab for Tenant Admin
```

---

## 🚀 4 Simple Steps to Apply to Your Dialer

### Step 1: Copy Backend Files
1. Copy `dialer-changes/server/services/agentSimulatorService.js` to your dialer's `server/services/`
2. Copy `dialer-changes/server/routes/agentSimRoutes.js` to your dialer's `server/routes/`

### Step 2: Register the Route in `server/app.js`
Open `server/app.js` in your dialer and add:
```js
app.use('/api/agentsim', require('./routes/agentSimRoutes'));
```

### Step 3: Add Schema Fields in `server/models/tenantModels.js`
Open `server/models/tenantModels.js` and paste the snippets from `dialer-changes/server/models/tenantModels-patch.js`:
- In `settingSchema` add: `agentSimulator: { ... }`
- In `campaignSchema` add: `agentSimEnabled: Boolean, agentSimAgentId: String`
- In `inboundSettingSchema` add: `agentSimEnabled: Boolean, agentSimAgentId: String`

### Step 4: Apply Controller Patches
- In `server/controllers/inboundController.js`: follow `inboundController-patch.js` to route incoming calls to AI agents.
- In `server/controllers/dialerController.js`: follow `dialerController-patch.js` to connect answered campaign calls to AI agents.

### Step 5: Frontend UI
- In your Campaign form: import and render `<AgentSimulatorCampaignSelector />`
- In your Tenant Admin Settings: add `<AgentSimulatorSettings />`

---

## 🔑 How to Get the API Key for Each Client

1. In Agent Simulator, go to the **Super Admin Panel** (`/superadmin`).
2. Select your client (e.g. Dr. Smile Dental, or Premier Real Estate).
3. Copy the **Tenant API Key**.
4. In your Dialer, go to **Settings → Agent Simulator Integration**.
5. Paste the Base URL and API Key and click **Test Connection**.
6. When creating a Campaign in the dialer, check **"🤖 Use AI Agent"** and select the agent!
