# Arc AI System Architecture & Flow: Technical Deep Dive

This document expands on the high-level system architecture by diving into the specific files, algorithms, and code paths that power Arc AI's automated debt collection workflows.

---

## 1. The Core Execution Engine (`playbookExecutor.js`)

While the `campaignRunner.js` manages the queue and scheduling, the actual heavy lifting of processing a workflow step happens in `backend/services/playbookExecutor.js`. This is a massive module that handles both automated steps (SMS/Emails) and complex conversational logic.

### Dynamic Content Generation
For steps like sending an SMS, the system doesn't rely purely on static templates. It utilizes **Google's Gemini 2.5 Flash** model (`generateAiContent`) to craft custom SMS messages based on:
- The Debtor's context (name, balance, creditor).
- High-performing SMS templates (`SmsTemplate` models).
- The specific goal of the playbook node.

### Conversational Logic (`processCallInteraction`)
This function handles live call interactions (primarily for Twilio fallback or hybrid flows).
1. **Context Assembly**: It gathers the agent persona, the debtor's balance, and crucially, a **Negotiation Model** (`NegotiationModel` collection) which dictates "pacing" (e.g., *gradual* vs. *immediate* offers) and "hardship protocols" (e.g., *verify_income*).
2. **AI Inference**: The system feeds the conversation history and the user's latest speech result into Gemini to decide the next action: `continue`, `hangup`, or `transfer`.
3. **Voice Engine Routing**: Based on the agent's `voiceLibraryId`, the system dynamically builds TwiML (Twilio XML) to respond. If an ElevenLabs voice is configured, it generates the audio via `/twilio/elevenlabs-audio/` and plays it. Otherwise, it falls back to native Twilio Polly/Azure voices.

---

## 2. The Callback Scheduling Mechanism (Regex & `setTimeout`)

A major recent addition is the ability for the AI to handle requests like *"Call me back in 10 minutes"*. This logic is mirrored in both `vapiRoutes.js` (for Vapi outbound) and `playbookExecutor.js` (for live Twilio interactions).

**How it works under the hood:**
1. **Regex Extraction**: When a transcript is received, the system runs a regex match: `/(\d+)\s*(minute|minutes|hour|hours)/i`.
2. **Parsing**: It extracts the integer and the unit, converting everything into milliseconds (e.g., 10 minutes = 600,000ms).
3. **In-Memory Scheduling**: It uses Node.js `setTimeout()` to wait the exact duration.
4. **Execution**: When the timeout fires, the system fetches fresh debtor data from the DB to ensure nothing changed, provisions a new **Vapi Assistant** dynamically via `vapiService.js`, and makes an outbound call to the debtor's phone number.
5. **Context Injection**: The newly created Vapi Assistant is specifically primed with a `firstMessage` like: *"This is your scheduled callback. How can I help you?"*

---

## 3. Tiered Compliance Architecture

Debt collection is heavily regulated (FDCPA, TCPA, Reg F). Arc AI handles compliance through a multi-tiered approach:

### Tier 1: Pre-Call Timezone Filtering (`checkCompliance` in `playbookExecutor.js`)
Before initiating any action, the system checks the debtor's State (e.g., "CA", "TX").
It uses a custom `getTimezoneOffset` mapping to calculate the debtor's *local* time relative to UTC. If the local time falls outside the legal contact window (e.g., 8 AM - 9 PM), the system calculates the exact `delayMs` until the window opens and schedules the task for later.

### Tier 2: Real-Time Interruption (`monitorLiveCall` in `complianceSupervisor.js`)
As a call is happening, Vapi sends transcript webhooks. The supervisor checks the text against an array of `REAL_TIME_PROHIBITED_PHRASES` (e.g., `/police are coming/i`, `/seize your .* car/i`, `/lawsuit.*filed/i`).
If a match is found:
- An urgent Slack webhook is fired to human administrators.
- The system immediately patches the Vapi call via API (`{ status: 'ended' }`), hanging up on the debtor mid-sentence to prevent further liability.

### Tier 3: Post-Call LLM Auditing (`postCallAnalysis` in `complianceSupervisor.js`)
After the call terminates, the entire transcript is packaged and sent to **Gemini 2.0 Flash-Exp**.
The AI is instructed to act as a compliance auditor, grading the call on:
- `fdcpaScore`, `tcpaScore`, `regFScore`
- Verification of Consumer Identity
- "Mini-Miranda" delivery (the legally required disclosure).
- Hallucination checking (did the AI lie about the balance?).
If the overall score drops below 70/100, the call is permanently flagged for human review.

---

## 4. Integration Pipelines

The system doesn't operate in a silo. It communicates continuously with external ledgers.
- **Debt Catalyst Service** (`debtCatalystService.js`): Whenever a call finishes (`vapiRoutes.js` line 267), the transcript is processed to extract structured outcomes (e.g., `Promise to Pay`, `Right Party Contact`, `Dispute Raised`). This structured JSON is POSTed to the Debt Catalyst API to sync the ledger, ensuring human agents see the results of the AI's labor instantly.
