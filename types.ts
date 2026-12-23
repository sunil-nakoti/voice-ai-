
// This file aggregates all shared type definitions for the application.

// Main App Structure
// [Hydrogen 4] Original: export type View = 'dashboard' | 'fileUpload' | 'campaignLive' | 'notifications' | 'intelligence' | 'agentCommand' | 'compliance' | 'settings' | 'paymentReporting' | 'paymentPage' | 'login' | 'register' | 'profile' | 'campaigns' | 'playbooks' | 'integrations' | 'superadmin';
export type View = 'dashboard' | 'fileUpload' | 'campaignLive' | 'notifications' | 'intelligence' | 'agentCommand' | 'appointments' | 'compliance' | 'settings' | 'paymentReporting' | 'paymentPage' | 'login' | 'register' | 'pricing' | 'profile' | 'campaigns' | 'playbooks' | 'integrations' | 'superadmin';
export type Theme = 'light' | 'dark';

export type VoiceTier = 'inherit' | 'minimum_cost' | 'balanced' | 'premium';

export interface User {
    id: string;
    name: string;
    email: string;
    // [Hydrogen 4] Original: role: 'user' | 'admin';
    role: 'user' | 'admin' | 'superadmin';
    isSuspended?: boolean;
    planTier?: string;
    subscriptionStatus?: string;
    paymentGateway?: string;
    company?: string;
}

export type IconName =
    | 'dashboard' | 'rocket' | 'upload' | 'zap' | 'bell' | 'brain' | 'robot' | 'clipboard-list' | 'settings'
    | 'phone' | 'sms' | 'warning' | 'shield-check' | 'info' | 'funnel' | 'alert-triangle' | 'dollar'
    | 'chevron-down' | 'sun' | 'moon' | 'panel-right-close' | 'panel-left-close' | 'arrow-right'
    | 'check' | 'spinner' | 'download' | 'wait' | 'email' | 'call' | 'drip' | 'gavel' | 'beaker'
    | 'leaderboard' | 'trophy' | 'star' | 'medal' | 'copy' | 'server-cog' | 'shopping-cart' | 'activity'
    | 'search' | 'message-square' | 'filter' | 'refresh' | 'more-horizontal' | 'user-check' | 'globe'
    | 'map-pin' | 'trending-up' | 'brain-circuit' | 'zap-off' | 'verified' | 'microphone' | 'volume-2'
    | 'play' | 'pause' | 'award' | 'reports' | 'trash' | 'more-vertical' | 'user' | 'credit-card' | 'visa' | 'mastercard' | 'amex' | 'x'
    | 'building' | 'calendar' | 'plus-square' | 'link' | 'thumbs-up' | 'thumbs-down' | 'eye'
    | 'menu'
    // New Icons for World-Class Features
    | 'flask-conical' | 'flame' | 'message-circle-heart' | 'user-round-search'
    // New Icons for Playbook Builder
    | 'git-branch' | 'tag' | 'webhook' | 'undo' | 'redo' | 'calendar-plus' | 'clock';

// Dashboard & KPIs
export interface FunnelStage { name: string; value: number; color: string; parentStageIndex?: number; }
export interface ComplianceAlert { id: string; severity: 'High' | 'Medium' | 'Low'; message: string; timestamp: string; }
export interface PtpEntry { id: string; debtorName: string; amount: number; status: 'Paid' | 'Unpaid'; }
export type KpiColor = 'accent' | 'success' | 'warning' | 'danger';
export interface Kpi {
    label: string;
    value: string;
    description: string;
    icon: IconName;
    color?: KpiColor;
    trend?: 'up' | 'down' | 'neutral';
    trendValue?: string;
}
export interface CampaignKpiSet { [campaignId: string]: { rpcRate: number; ptpRate: number; paymentsMade: number; totalCollected: number; }; }
export interface CampaignInfo { id: string; name: string; }
export interface LoginEvent { id: string; debtorName: string; ipAddress: string; timestamp: string; isFlagged: boolean; }

// AI Recovery Blueprint
export interface AiRecoveryBlueprint {
    keyDrivers: {
        positive: string[];
        negative: string[];
    };
    headlineStrategy: string;
    recoveryPriorityScore: number;
    contextualNarrative: string;
}

// Creditor Details
export interface CreditorSource {
    uri: string;
    title: string;
}

export interface InternetIntelligence {
    bbbSummary?: string[];
    consumerForumsSummary?: string[];
    newsSummary?: string[];
    sources?: CreditorSource[];
}

export interface CreditorDetail {
    id: string;
    name: string;
    riskScore: number;
    summary: string[];
    internetIntelligence?: InternetIntelligence;
}


// Campaign & Debtor Management
export type DebtorStatus = 'Not Verified' | 'Verified' | 'PTP' | 'Paid' | 'Cease and Desist' | 'Flagged' | 'Active' | 'Paused' | 'Completed' | 'Bankruptcy';
export interface Debtor {
    id: string;
    fullname: string;
    firstName?: string;
    lastName?: string;
    accountnumber: string;
    creditorName: string;
    currentbalance: number;
    status: DebtorStatus;
    phone1?: string; phone2?: string; phone3?: string; phone4?: string; phone5?: string; phone6?: string; phone7?: string; phone8?: string; phone9?: string; phone10?: string;
    email?: string;
    address?: string; city?: string; state?: string; zip?: string;
    callHistory: any[];
    dqiScore?: number;
    contactOutlook?: {
        heatmap: number[][];
        optimalChannel: 'SMS' | 'Call' | 'Email';
    };
    aiRecoveryBlueprint?: AiRecoveryBlueprint;
    creditorDetail?: CreditorDetail;
}
export type PortfolioStatus = 'Idle' | 'Active' | 'Paused' | 'Completed';
export interface Portfolio {
    id: string;
    name: string;
    numberOfAccounts: number;
    averageBalance: number;
    contactAttempts: number;
    settlementFee: number;
    status: PortfolioStatus;
    averageDqiScore?: number;
    settlementOfferPercentage?: number;
    brandingProfileId?: string;
    activePlaybookId?: string;
    activeAgentId?: string;
    activePhoneNumberIds?: string[];
}
export interface SavedPlaybook { id: string; name: string; status?: 'draft' | 'published'; }
export interface SelectableAIAgent { id: string; name: string; description: string; }
export type BillingEventType = 'call_minute' | 'sms_sent' | 'high_risk_scrub';

// Gemini Service & AI
export type CsvHeaderMapping = Record<string, string | null>;
export interface ReputationCheckResult { risk_level: 'High' | 'Medium' | 'Safe'; summary_insight: string; }
export interface Achievement { id: string; name: string; description: string; icon: IconName; color: string; xpBonus: number; }
export interface AIAgentProfile {
    id: string;
    name: string;
    role: 'Collector' | 'Supervisor' | 'ComplianceOfficer';
    level: number;
    rankTitle: string;
    currentXp: number;
    xpToNextLevel: number;
    totalXp: number;
    achievements: Achievement[];
    assignedMissions?: Mission[];
    ptpRate?: number;
    rpcRate?: number;
    optInRate?: number;
    optOutRate?: number;
    paymentsMade?: number;
    logins?: number;
    complianceScore: number;
    coachingSessions?: number;
    teamPtpLift?: number;
    efficiencyGain?: number;
    escalationsHandled?: number;
    auditsCompleted?: number;
    violationsDetected?: number;
    disputesResolved?: number;
    policyUpdates?: number;
    configuration: AIAgentConfiguration;
    escalationConfig?: {
        enabled?: boolean;
        humanTransferNumber?: string;
        backupNumbers?: string[];
        adminGuidance?: string;
        autoTransferOnDispute?: boolean;
        legalRespectfulFallback?: boolean;
        shiftHoursEnabled?: boolean;
        shiftStart?: string;
        shiftEnd?: string;
        shiftTimezone?: string;
    };
    auditCount?: number;
    totalCalls?: number;
    connectedCalls?: number;
    avgDuration?: number;
    flaggedCalls?: number;
    // Prometheus Mode
    isPrometheusEnabled?: boolean;
    prometheusStatus?: {
        challengerName: string;
        performanceLift: number;
    };
}
export type MissionGoalType = 'Attempts Made' | 'RPCs' | 'Opt-Ins' | 'PTPs' | 'Payments Made' | 'Opt-Outs';
export interface Mission {
    id: string;
    title: string;
    description: string;
    rewardXp: number;
    progress: number;
    goal: number;
    goalType: MissionGoalType;
    timeLimitDays: number;
    agentId?: string;
    agentName?: string;
}
export interface AgentLeaderboardEntry { rank: number; agentName: string; rpcRate: number; ptpRate: number; avgSentiment: number; }

export interface WorkLogEntry {
    time: string;
    action: string;
    details: string;
    xp: number;
    sentiment: 'Positive' | 'Neutral' | 'Negative';
}

// Intelligence & Analytics
export type IntelligenceTab = 'studio' | 'playbooks' | 'objections' | 'negotiation' | 'smsTraining' | 'reports' | 'training' | 'goldenScripts';
export interface GoldenScript {
    id: string;
    playbookName: string;
    persona: string;
    ptpRate: number;
    avgSentiment: number;
    complianceScore: number;
    dateArchived: string;
    description: string;
    generatedPlaybookId?: string;
    winningTactics?: string[];
    keyPhrases?: string[];
}

// --- Detailed Negotiation Model ---
export interface SettlementTier {
    discountPercentage: number;
    daysToPay: number;
}

export type PaymentFrequency = 'weekly' | 'bi-weekly' | 'monthly';

export interface PaymentPlanConfig {
    maxDurationMonths: number;
    minInstallmentPercentage: number;
    downPaymentRequiredPercentage: number;
}

export type DeescalationStrategy = 'temporarily_yield' | 'restate_facts_calmly' | 'offer_supervisor_takeover';

export interface NegotiationModel {
    id: string;
    name: string;
    description: string;
    // Settlement Authority
    settlementTiers: SettlementTier[];
    minPifDiscount: number; // Minimum discount for Payment-In-Full
    requiresApprovalSimulation: boolean;
    offerPacing: 'immediate' | 'gradual' | 'last_resort';
    // Payment Plan Flexibility
    paymentPlanOptions: Record<PaymentFrequency, PaymentPlanConfig>;
    allowCustomPlans: boolean;
    // Hardship & Tactics
    hardshipProtocol: 'link_to_hardship_playbook' | 'offer_pause' | 'verify_income' | 'offer_reduced_interest';
    allowedTactics: ('expiring_offer' | 'payment_in_full_discount' | 'broken_promise_fee_waiver')[];
    deescalationStrategy: DeescalationStrategy;
}

export interface AIAgentConfiguration {
    basePersona: 'empathetic' | 'direct' | 'professional';
    systemPrompt: string;
    responseLatency: number; // in ms
    interruptionSensitivity: number; // 1-10
    negotiationModelId: string;
    defaultVoice: string;
    voiceLibraryId?: string;
    voiceLanguage?: string;
    naturalPauses: boolean;
    varyPitch: boolean;
    accentMatchingEnabled: boolean;
    tacticUrgency?: number;
    tacticEmpathy?: number;
    tacticSocialProof?: number;
    tacticAuthority?: number;
    // [Hydrogen 4] Selectable AI Voice Stack & Cost Optimization Tier
    voiceTier?: 'inherit' | 'minimum_cost' | 'balanced' | 'premium';
    llmProvider?: 'inherit' | 'google' | 'openai' | 'groq';
    llmModel?: string;
    ttsProvider?: 'inherit' | 'twilio_polly' | 'azure' | 'deepgram' | 'playht' | '11labs';
    ttsVoiceId?: string;
}

export interface ConversationalAuditEntry {
    id: string;
    callId: string;
    debtorName: string;
    agentName: string;
    timestamp: string;
    riskType: string;
    riskScore: number;
    summary: string;
    flaggedTranscriptSnippet: string;
    sentimentTrend: number[];
}

export interface CallReport {
    id: string; debtorName: string; agentName: string; timestamp: string; outcome: string; duration: number; audioUrl: string;
    transcript: { speaker: 'AI' | 'Debtor'; text: string; timestamp: number }[];
    aiSupervisorScore?: number;
    aiSupervisorNotes?: string;
    humanFeedback: 'good' | 'bad' | null;
    isAudited?: boolean;
    auditResult?: ConversationalAuditEntry;
}
export interface Objection {
    id: string;
    name: string;
    category: string;
    keywords: string[];
    linkedPlaybookId: string;
    linkedPlaybookName: string;
    successRate?: number;
    avgSentimentShift?: number;
    avgCallDuration?: number;
    challengerPlaybookId?: string;
    challengerPlaybookName?: string;

    // Detailed AI handling
    responseStrategy: 'empathetic_validation' | 'direct_refutation' | 'information_gathering' | 'pivot_to_solution';
    keyTalkingPoints: string[];
    escalationThreshold: number; // How many times to retry before escalating/ending
    sentimentGoal: 'improve' | 'neutralize' | 'deescalate';
    bestPractices: string[]; // e.g., "DO: Acknowledge their frustration.", "DON'T: Immediately ask for payment."
    complianceNotes?: string; // e.g., "Avoid mentioning specific dates unless the debtor does first."
    exampleResponses: string[]; // e.g., "I understand that this is a frustrating situation..."
}
export interface AiObjectionSuggestion {
    id: string;
    title: string;
    summary: string;
    keywords: string[];
    detectionCount?: number;
    firstDetected?: string;
    detectionHistory?: { date: string; count: number }[];

    // Detailed AI handling suggestions
    responseStrategy?: 'empathetic_validation' | 'direct_refutation' | 'information_gathering' | 'pivot_to_solution';
    keyTalkingPoints?: string[];
    escalationThreshold?: number;
    sentimentGoal?: 'improve' | 'neutralize' | 'deescalate';
    bestPractices?: string[];
    complianceNotes?: string;
    exampleResponses?: string[];
    category?: string;
    linkedPlaybookName?: string;
}
export interface AiSmsSuggestion { id: string; source: 'generation' | 'conversation'; suggestedMessage: string; reasoning: string; predictedConversionLift?: number; }
export interface SmsTemplate { id: string; name: string; category: string; purpose: string; message: string; isAbTesting?: boolean; challengerMessage?: string; ctr?: number; replyRate?: number; conversionRate?: number; optOutRate?: number; avgSentiment?: number; complianceScore?: number; }

// Drip Campaigns / Playbook Builder
export type NodeType =
    | 'start-call'
    | 'start-text'
    | 'missed-payment'
    | 'delay'
    | 'sms'
    | 'email'
    | 'mini-miranda'
    | 'voicemail-drop'
    | 'handle-objection'
    | 'payment-negotiation'
    | 'follow-up-call'
    | 'follow-up-sms'
    | 'decision'
    | 'tag-crm'
    | 'webhook'
    | 'schedule'
    | 'end'
    | 'start'
    | 'wait'
    | 'call';

export interface NodeData { type: NodeType; label: string; icon: IconName; settings?: any; }
export interface CanvasNodeData { id: string; type: NodeType; position: { x: number; y: number }; data: NodeData; }

export interface Edge {
    id: string;
    source: string;
    target: string;
    sourceHandle?: string;
    targetHandle?: string;
    label?: string;
    type?: string;
    animated?: boolean;
    style?: any;
    data?: any;
}

export interface Playbook {
    id: string;
    name: string;
    agentId?: string;
    nodes: CanvasNodeData[];
    edges: Edge[];
    status?: 'draft' | 'published';
}

// Compliance
export interface JurisdictionRule {
    id: string;
    state: string;
    callFrequencyLimit: number;
    callFrequencyDays: number;
    timeOfDayStart: string;
    timeOfDayEnd: string;
    enforce_pre_dial_scrub: boolean;
    isActive: boolean;
}

export interface ProposedRuleUpdate {
    id: string;
    jurisdictionCode: string;
    currentRule: Partial<JurisdictionRule>;
    proposedChanges: Partial<JurisdictionRule>;
    reasoning: string;
    sourceUrl: string;
    sourceTitle: string;
    confidence: number;
    status: 'pending' | 'applied' | 'dismissed';
}

// Branding & Integration
export type WebhookEventType = 'call_completed' | 'sms_received' | 'payment_successful' | 'ptp_created';
export type NotificationPlatform = 'discord' | 'slack' | 'teams';
export type NotificationEventType = 'rpc' | 'opt_in' | 'ptp' | 'payment_made';

export interface NotificationIntegration {
    id: string;
    platform: NotificationPlatform;
    webhookUrl: string;
    events: NotificationEventType[];
}

export interface BrandingProfile {
    id: string;
    companyName: string;
    logoUrl?: string;
    brandColor?: string;
    phoneNumber?: string;
    emailAddress?: string;
    websiteUrl?: string;
    streetAddress?: string;
    city?: string;
    state?: string;
    zipCode?: string;
    paymentPortalIsEnabled: boolean;
    acceptCreditCard: boolean;
    acceptAch: boolean;
    convenienceFeeType: 'none' | 'percentage' | 'fixed';
    convenienceFeeValue: number;
    enableRecaptcha?: boolean;
    enableIpVelocityCheck?: boolean;
    twilioSid?: string;
    twilioAuthToken?: string;
    paymentGatewayApiKey?: string;
    paymentGatewaySecretKey?: string;
    clientApiKey?: string;
    rateLimit?: number;
    webhookUrl?: string;
    webhookEvents?: WebhookEventType[];
    notificationIntegrations?: NotificationIntegration[];
}

export type PhoneNumberStatus = 'active' | 'cooldown' | 'retired' | 'incubating';
export type AttestationStatus = 'verified' | 'pending' | 'failed';

export interface AvailablePhoneNumber {
    id: string;
    number: string;
    friendlyName?: string;
    locality?: string;
    region?: string;
    price?: string; // or number
    status: PhoneNumberStatus;
    healthScore: number;
    callsLastHour: number;
    lastUsedTimestamp: number;
    reputationStatus?: 'idle' | 'checking' | 'checked' | 'error';
    reputationResult?: ReputationCheckResult;
    forwardingNumber?: string;
    poolId?: string;
    voicemailDetection?: boolean;
    attestationStatus?: AttestationStatus;
    incubationStart?: number;
}

export interface NumberPool {
    id: string;
    name: string;
    brandingProfileId?: string;
}

export interface BillingMeterEntry {
    eventType: BillingEventType;
    usageCount: number;
    // timestamp etc.
}

export interface ResilienceStatus {
    lastBackup: string;
    drStatus: string;
    replicationLag: number;
    estimatedRTO: string;
    accountCredits?: number;
    dbConnected?: boolean;
    uptimeSeconds?: number;
    planTier?: string;
}

// Oversight
export type OversightTab = 'breaker' | 'sandbox' | 'qa';

export interface Metric {
    value: number;
    baseline: number;
    status: 'normal' | 'warning' | 'critical';
}

export interface CircuitBreakerCampaign {
    id: string;
    name: string;
    status: 'ACTIVE' | 'PAUSED' | 'ALERT';
    metrics: {
        rpcRate: Metric;
        avgCallDuration: Metric;
        ptpRate: Metric;
        dropRate: Metric;
    };
}

export interface SandboxResult {
    predictedRpcRate: number;
    predictedPtpRate: number;
    predictedNegativeSentiment: number;
    predictedComplianceFlags: number;
    insight: string;
}

// Compliance Logs
export interface PreDialScrubLogEntry {
    id: string;
    checkTimestamp: string;
    phoneNumber: string;
    accountNumber: string;
    reassignedStatus: 'Clear' | 'Possible Reassign';
    litigatorStatus: 'Clear' | 'Litigator Match';
    wasBlocked: boolean;
    blockReason?: string;
}

export interface EmergingRiskTrend {
    id: string;
    title: string;
    detectedDate: string;
    summary: string;
    keywords: string[];
}

export type CallingCadence = 'human-simulated' | 'aggressive' | 'standard';

export interface BrandedCallingSettings {
    isEnabled: boolean;
    defaultBrandingProfileId: string | null;
}

// Training
export interface TrainingExample {
    id: string;
    title: string;
    type: 'good' | 'bad';
    hasAudio: boolean;
    hasTranscript: boolean;
    uploadedAt: string;
}

// Live Dashboard
export interface LiveCall {
    id: string;
    debtorName: string;
    agent: string;
    status: 'Ringing' | 'Connected' | 'Completed' | 'Voicemail' | 'Failed';
    sentiment: 'Positive' | 'Neutral' | 'Negative';
    duration: number;
    timestamp: number;
}

export interface LiveSms {
    id: string;
    debtorName: string;
    direction: 'inbound' | 'outbound';
    message: string;
    timestamp: number;
    status?: string;
}

export type SmartCoachDirectiveType = 'sentiment_warning' | 'objection_missed' | 'playbook_suggestion' | 'human_intervention';

export interface SmartCoachDirective {
    id: string;
    callId: string;
    timestamp: number;
    type: SmartCoachDirectiveType;
    message: string;
}

// Call Log
export interface CallLogEntry {
    id: string;
    debtorName: string;
    accountNumber?: string;
    callNumber: string;
    createdAt: string;
    scheduledTime: string;
    status: 'completed' | 'voicemail' | 'no answer' | 'invalid' | string;
    inbound: boolean;
    duration: number;
    hasRecording: boolean;
    aiSupervisorScore?: number;
    sentiment?: 'Positive' | 'Neutral' | 'Negative';
}

// Notifications
export type NotificationPriority = 'high' | 'normal' | 'low';
export type NotificationStatus = 'unread' | 'read' | 'responded';

export interface Notification {
    id: string;
    type: string; // e.g., 'New Text Received', 'Payment Portal Login'
    icon: IconName;
    title: string;
    message: string;
    debtorName: string;
    debtorId?: string;
    priority: NotificationPriority;
    status: NotificationStatus;
    createdAt: string;
}

export interface SmsMessage {
    id: string;
    sender: string;
    text: string;
    timestamp: string;
}

// State Management
export interface StateData {
    code: string;
    name: string;
    region: string;
    accountCount: number;
    status: 'Included' | 'Excluded';
}

export type Region = 'Northeast' | 'Midwest' | 'South' | 'West';

// Webhook Tester
export interface WebhookTestResult {
    status: 'Success' | 'Failure';
    httpCode: number;
    latency: number | null;
    message: string;
}

// Voice Library
export type VoiceStatus = 'active' | 'inactive';

export interface VoiceLibraryEntry {
    id: string;
    voiceName: string;
    voiceProvider: 'Google TTS' | 'ElevenLabs' | 'Twilio' | 'Vapi' | 'Custom';
    voiceId: string;
    languageTag: string;
    accent: string;
    status: VoiceStatus;
}

// Payment Portal Settings
export interface PaymentPortalSettings {
    isEnabled: boolean;
    defaultBrandingProfileId: string | null;
    acceptCreditCard: boolean;
    acceptAch: boolean;
    convenienceFeeType: 'none' | 'percentage' | 'fixed';
    convenienceFeeValue: number;
}

// Reporting
export interface Payment {
    id: string;
    debtorName: string;
    accountNumber: string;
    portfolioId?: string;
    portfolioName: string;
    paymentAmount: number;
    paymentDate: string;
    paymentMethod: string;
    paymentType: string;
    status: string;
    confirmationNumber: string;
}

export interface ScheduledPayment {
    id: string;
    debtorName: string;
    accountNumber: string;
    paymentPlanId: string;
    scheduledDate: string;
    scheduledAmount: number;
    status: 'Missed' | 'Pending' | 'Completed';
}

// Simulation
export interface CampaignSimulationResult {
    predictedPtpRate: number;
    predictedTotalCollections: number;
    mostCommonObjection: {
        name: string;
        percentage: number;
    };
    predictedComplianceFlags: number;
    basedOnCalls?: number;
    contactsInScope?: number;
}
