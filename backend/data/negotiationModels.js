// [Hydrogen 4] Multi-industry conversation strategy models for VoiceAgent
const initialNegotiationModels = [
    {
        key: 'nm_standard',
        name: 'Balanced Consultative Model',
        description: 'Warm, structured discovery approach balancing value articulation with natural next-step scheduling.',
        settlementTiers: [
            { discountPercentage: 20, daysToPay: 14 },
            { discountPercentage: 10, daysToPay: 30 },
        ],
        minPifDiscount: 10,
        requiresApprovalSimulation: true,
        offerPacing: 'gradual',
        paymentPlanOptions: {
            weekly: { maxDurationMonths: 12, minInstallmentPercentage: 10, downPaymentRequiredPercentage: 10 },
            'bi-weekly': { maxDurationMonths: 12, minInstallmentPercentage: 10, downPaymentRequiredPercentage: 10 },
            monthly: { maxDurationMonths: 12, minInstallmentPercentage: 15, downPaymentRequiredPercentage: 15 },
        },
        allowCustomPlans: true,
        hardshipProtocol: 'schedule_callback',
        allowedTactics: ['value_summary'],
        deescalationStrategy: 'restate_facts_calmly',
    },
    {
        key: 'nm_empathetic',
        name: 'Empathetic Advisor Model',
        description: 'Prioritizes active listening, low-pressure qualification, and flexible callback scheduling.',
        settlementTiers: [
            { discountPercentage: 15, daysToPay: 30 },
        ],
        minPifDiscount: 5,
        requiresApprovalSimulation: false,
        offerPacing: 'last_resort',
        paymentPlanOptions: {
            weekly: { maxDurationMonths: 12, minInstallmentPercentage: 10, downPaymentRequiredPercentage: 0 },
            'bi-weekly': { maxDurationMonths: 12, minInstallmentPercentage: 10, downPaymentRequiredPercentage: 0 },
            monthly: { maxDurationMonths: 12, minInstallmentPercentage: 10, downPaymentRequiredPercentage: 0 },
        },
        allowCustomPlans: true,
        hardshipProtocol: 'offer_pause',
        allowedTactics: [],
        deescalationStrategy: 'temporarily_yield',
    },
    {
        key: 'nm_aggressive',
        name: 'High-Velocity Closing Model',
        description: 'Focuses on fast qualification, direct calendar booking, and immediate commitment confirmation.',
        settlementTiers: [
            { discountPercentage: 25, daysToPay: 7 },
        ],
        minPifDiscount: 15,
        requiresApprovalSimulation: true,
        offerPacing: 'immediate',
        paymentPlanOptions: {
            weekly: { maxDurationMonths: 6, minInstallmentPercentage: 25, downPaymentRequiredPercentage: 25 },
            'bi-weekly': { maxDurationMonths: 6, minInstallmentPercentage: 25, downPaymentRequiredPercentage: 25 },
            monthly: { maxDurationMonths: 6, minInstallmentPercentage: 33, downPaymentRequiredPercentage: 33 },
        },
        allowCustomPlans: false,
        hardshipProtocol: 'schedule_callback',
        allowedTactics: ['priority_slot_offer'],
        deescalationStrategy: 'offer_supervisor_takeover',
    }
];

module.exports = initialNegotiationModels;
