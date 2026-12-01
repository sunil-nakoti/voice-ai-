// [Hydrogen 4] Multi-industry AI call objection templates for VoiceAgent (removed legacy debt/FDCPA scripts)
const initialObjections = [
    {
        name: "I'm busy right now",
        category: "Timing & Scheduling",
        keywords: ["busy", "in a meeting", "driving", "call me later", "bad time"],
        linkedPlaybookId: "pb1",
        linkedPlaybookName: "Polite Callback Scheduler",
        successRate: 52.0,
        avgSentimentShift: 1.4,
        avgCallDuration: 65,
        responseStrategy: 'empathetic_validation',
        keyTalkingPoints: [
            "Acknowledge and respect the caller's schedule immediately.",
            "Offer a specific 15-second summary or book an exact callback time."
        ],
        escalationThreshold: 2,
        sentimentGoal: 'improve',
        bestPractices: [
            "DO: Ask what specific time works best later today or tomorrow.",
            "DON'T: Push into a full pitch when someone is driving or in a meeting."
        ],
        complianceNotes: "Confirm the callback slot clearly so automation triggers accurately.",
        exampleResponses: [
            "I completely understand — I'll keep this brief. Would later this afternoon or tomorrow morning work better for a 2-minute chat?"
        ]
    },
    {
        name: "Not interested / Already have a provider",
        category: "Competitive & Value",
        keywords: ["not interested", "already have", "using someone else", "no thanks"],
        linkedPlaybookId: "pb2",
        linkedPlaybookName: "Value Discovery Pivot",
        successRate: 28.5,
        avgSentimentShift: 0.4,
        avgCallDuration: 120,
        responseStrategy: 'information_gathering',
        keyTalkingPoints: [
            "Validate their current setup respectfully.",
            "Ask one concise curiosity question to uncover unmet needs."
        ],
        escalationThreshold: 1,
        sentimentGoal: 'neutralize',
        bestPractices: [
            "DO: Keep tone relaxed and consultative.",
            "DON'T: Criticize their current provider."
        ],
        complianceNotes: "If the contact declines twice cleanly, thank them and close politely.",
        exampleResponses: [
            "That makes total sense — glad you're already covered. Out of curiosity, is your team happy with turnaround speed or is there anything you'd improve?"
        ]
    },
    {
        name: "Stop calling me",
        category: "Opt-Out & Compliance",
        keywords: ["stop calling", "do not call", "remove my number", "unsubscribe"],
        linkedPlaybookId: "pb3",
        linkedPlaybookName: "Instant DNC Compliance Protocol",
        successRate: 99.0,
        avgSentimentShift: -1.0,
        avgCallDuration: 30,
        responseStrategy: 'direct_refutation',
        keyTalkingPoints: [
            "Acknowledge the opt-out request immediately.",
            "Confirm their number is being added to the Do Not Call list."
        ],
        escalationThreshold: 1,
        sentimentGoal: 'deescalate',
        bestPractices: [
            "DO: Immediately confirm no further calls will be placed.",
            "DON'T: Continue pitching after a clear opt-out request."
        ],
        complianceNotes: "Mandatory TCPA opt-out compliance: trigger immediate DNC flag and end call politely.",
        exampleResponses: [
            "Understood — I have removed your number from our outreach list right away. Have a good day."
        ]
    },
    {
        name: "Send me information by email",
        category: "Information Request",
        keywords: ["send an email", "email me", "send info", "brochure"],
        linkedPlaybookId: "pb4",
        linkedPlaybookName: "Email Follow-Up & Confirmation",
        successRate: 64.0,
        avgSentimentShift: 1.1,
        avgCallDuration: 85,
        responseStrategy: 'pivot_to_solution',
        keyTalkingPoints: [
            "Confirm the best email address on file.",
            "Ask what specific detail they want highlighted so the email is relevant."
        ],
        escalationThreshold: 2,
        sentimentGoal: 'improve',
        bestPractices: [
            "DO: Verify email spelling cleanly and offer a brief follow-up date.",
            "DON'T: Hang up without confirming what topic matters most to them."
        ],
        complianceNotes: "Log permission to send follow-up information.",
        exampleResponses: [
            "Happy to send that over right away! Just to make sure I include the right summary for {branding.companyName}, should I focus on pricing or timeline?"
        ]
    }
];

module.exports = initialObjections;
