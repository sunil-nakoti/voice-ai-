
import { User, Kpi, FunnelStage, ComplianceAlert, PtpEntry, CampaignKpiSet, CampaignInfo, LoginEvent, Portfolio, SavedPlaybook, AvailablePhoneNumber, SelectableAIAgent, BrandingProfile, AIAgentProfile, Mission, GoldenScript, NegotiationModel, JurisdictionRule, ProposedRuleUpdate, ResilienceStatus, BillingMeterEntry, CsvHeaderMapping, ReputationCheckResult, Payment, ScheduledPayment, Notification, PaymentPortalSettings, CallingCadence, BrandedCallingSettings, SmsTemplate, CallReport, Objection, AiSmsSuggestion, LiveSms, LiveCall, Debtor, NotificationStatus, ConversationalAuditEntry, NumberPool, Playbook, CanvasNodeData, Edge, NodeData, TrainingExample, AiObjectionSuggestion, AIAgentConfiguration } from '../types';
import { PlaybookSuggestion } from './geminiService';

const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
const API_URL = import.meta.env.VITE_API_URL || '/api';

const getAuthHeaders = () => {
    const token = localStorage.getItem('token');
    if (!token) {
        throw new Error('No authentication token found. Please log in.');
    }
    return {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
    };
};

const handleResponse = async (response: Response) => {
    if (response.status === 204) {
        return null;
    }
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.msg || `HTTP error! status: ${response.status}`);
    }
    return data.data || data;
};

const apiFetch = async (endpoint: string, options: RequestInit = {}) => {
    try {
        const headers = getAuthHeaders();
        const response = await fetch(`${API_URL}${endpoint}`, {
            ...options,
            headers: { ...headers, ...options.headers },
        });
        return await handleResponse(response);
    } catch (error) {
        console.error(`API call to ${endpoint} failed:`, error);
        if (error.message.includes('Not authorized')) {
            // Potentially handle token expiration globally
        }
        throw error;
    }
};

// --- API Service Methods ---

// Dashboard
const getDashboardData = (dateRange?: { start?: string; end?: string }) => {
    const params = new URLSearchParams();
    if (dateRange?.start) params.set('start', dateRange.start);
    if (dateRange?.end) params.set('end', dateRange.end);
    const qs = params.toString();
    return apiFetch(qs ? `/dashboard?${qs}` : '/dashboard');
};
const simulateCampaignForecast = (portfolioId?: string): Promise<any> =>
    apiFetch('/dashboard/simulate-campaign', { method: 'POST', body: JSON.stringify({ portfolioId }) });

// Portfolios & Campaigns
const getPortfolios = (): Promise<Portfolio[]> => apiFetch('/portfolios');
const getPortfolioDebtors = (portfolioId: string, page: number, limit: number): Promise<{ debtors: Debtor[], pagination: any }> => apiFetch(`/portfolios/${portfolioId}/debtors?page=${page}&limit=${limit}`);
const updatePortfolio = (id: string, data: Partial<Portfolio>): Promise<Portfolio> => apiFetch(`/portfolios/${id}`, { method: 'PUT', body: JSON.stringify(data) });
const deletePortfolio = (id: string): Promise<void> => apiFetch(`/portfolios/${id}`, { method: 'DELETE' });
const getLaunchConfig = () => apiFetch('/portfolios/launch-config');
const importPortfolio = (name: string, debtors: Partial<Debtor>[]): Promise<Portfolio> => apiFetch('/portfolios/import', { method: 'POST', body: JSON.stringify({ name, debtors }) });
const enrichData = (enrichmentData: any[]): Promise<{ matchedCount: number; modifiedCount: number; }> => apiFetch('/portfolios/enrich', { method: 'POST', body: JSON.stringify({ enrichmentData }) });
// [Hydrogen 4] Original Catalyst sync calls removed
// const getUnsyncedCatalystPortfolios = (): Promise<any[]> => apiFetch('/portfolios/catalyst-unsynced');
// const syncSelectedCatalystPortfolios = (portfolioIds: string[]): Promise<{ message: string, count: number }> => apiFetch('/portfolios/sync-from-catalyst', { method: 'POST', body: JSON.stringify({ portfolioIds }) });
const updateContactStatus = (contactId: string, status: string): Promise<any> => apiFetch(`/portfolios/contacts/${contactId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
const verifyDebtorsInPortfolio = (portfolioId: string): Promise<Portfolio> => apiFetch(`/portfolios/${portfolioId}/verify-debtors`, { method: 'POST' });

/* [Hydrogen 4] Removed legacy Debt Collection Debtor Lookup (Public)
const lookupDebtor = (identifier: string, zip: string): Promise<any> => {
    // This is a public endpoint, so no auth headers are needed.
    return fetch(`${API_URL}/debtors/lookup`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ identifier, zip }),
    }).then(async res => {
        const data = await res.json();
        if (!res.ok) {
            throw new Error(data.msg || 'Debtor lookup failed. Please check your credentials.');
        }
        return data.data;
    });
};
*/


// AI Agents & Missions
const getAgents = (): Promise<AIAgentProfile[]> => apiFetch('/agents');
const createAgent = (agentData: Partial<Omit<AIAgentProfile, 'id'>>): Promise<AIAgentProfile> => apiFetch('/agents', { method: 'POST', body: JSON.stringify(agentData) });
const updateAgent = (id: string, data: Partial<AIAgentProfile>): Promise<AIAgentProfile> => apiFetch(`/agents/${id}`, { method: 'PUT', body: JSON.stringify(data) });
const deleteAgent = (id: string): Promise<void> => apiFetch(`/agents/${id}`, { method: 'DELETE' });
const getAgentPerformanceReport = (agentId: string): Promise<any> => apiFetch(`/agents/${agentId}/performance-report`);
const simulateAgentWorkday = (agentId: string): Promise<any> => getAgentPerformanceReport(agentId);
const getMissions = (): Promise<Mission[]> => apiFetch('/agents/missions');
const saveMission = (mission: Partial<Mission>): Promise<Mission> => {
    const method = mission.id ? 'PUT' : 'POST';
    const endpoint = mission.id ? `/agents/missions/${mission.id}` : '/agents/missions';
    return apiFetch(endpoint, { method, body: JSON.stringify(mission) });
};
const deleteMission = (id: string): Promise<void> => apiFetch(`/agents/missions/${id}`, { method: 'DELETE' });

// Training Center
const getTrainingExamples = (): Promise<TrainingExample[]> => apiFetch('/training');
const createTrainingExample = (example: Omit<TrainingExample, 'id' | 'uploadedAt'>): Promise<TrainingExample> => apiFetch('/training', { method: 'POST', body: JSON.stringify(example) });
const deleteTrainingExample = (id: string): Promise<void> => apiFetch(`/training/${id}`, { method: 'DELETE' });

// --- Intelligence Center (New Modular Endpoints) ---

// Negotiation Models
const getNegotiationModels = (): Promise<NegotiationModel[]> => apiFetch('/negotiation-models');
const createNegotiationModel = (model: Partial<NegotiationModel>): Promise<NegotiationModel> => apiFetch('/negotiation-models', { method: 'POST', body: JSON.stringify(model) });
const updateNegotiationModel = (id: string, model: Partial<NegotiationModel>): Promise<NegotiationModel> => apiFetch(`/negotiation-models/${id}`, { method: 'PUT', body: JSON.stringify(model) });
const deleteNegotiationModel = (id: string): Promise<void> => apiFetch(`/negotiation-models/${id}`, { method: 'DELETE' });

// Objections
const getObjections = (): Promise<Objection[]> => apiFetch('/objections');
const saveObjections = (objections: Objection[]): Promise<Objection[]> => apiFetch('/objections', { method: 'PUT', body: JSON.stringify(objections) });

// SMS Templates
const getSmsTemplates = (): Promise<SmsTemplate[]> => apiFetch('/sms-templates');
const saveSmsTemplates = (templates: SmsTemplate[]): Promise<SmsTemplate[]> => apiFetch('/sms-templates', { method: 'PUT', body: JSON.stringify(templates) });

// Call Reports
const getCallReports = (): Promise<CallReport[]> => apiFetch('/call-reports');
const getCallReport = (id: string): Promise<CallReport> => apiFetch(`/call-reports/${id}`);
const updateCallReport = (id: string, data: { humanFeedback: 'good' | 'bad' | null }): Promise<CallReport> => apiFetch(`/call-reports/${id}`, { method: 'PUT', body: JSON.stringify(data) });
const analyzeCallReport = (id: string): Promise<CallReport> => apiFetch(`/call-reports/${id}/analyze`, { method: 'POST' });

// Golden Scripts
const getGoldenScripts = (): Promise<GoldenScript[]> => apiFetch('/golden-scripts');
const createGoldenScript = (script: Partial<GoldenScript>): Promise<GoldenScript> => apiFetch('/golden-scripts', { method: 'POST', body: JSON.stringify(script) });
const updateGoldenScript = (id: string, script: Partial<GoldenScript>): Promise<GoldenScript> => apiFetch(`/golden-scripts/${id}`, { method: 'PUT', body: JSON.stringify(script) });
const importGoldenScripts = (scripts: Partial<GoldenScript>[]): Promise<GoldenScript[]> => apiFetch('/golden-scripts/import', { method: 'POST', body: JSON.stringify(scripts) });

// Playbooks
const getPlaybooks = (): Promise<Playbook[]> => apiFetch('/playbooks');
const createPlaybook = (playbookData: Partial<Playbook>): Promise<Playbook> => apiFetch('/playbooks', { method: 'POST', body: JSON.stringify(playbookData) });
const updatePlaybook = (id: string, playbookData: Partial<Playbook>): Promise<Playbook> => apiFetch(`/playbooks/${id}`, { method: 'PUT', body: JSON.stringify(playbookData) });
const deletePlaybook = (id: string): Promise<void> => apiFetch(`/playbooks/${id}`, { method: 'DELETE' });

// --- AI Suggestions (New Centralized Endpoints) ---
const suggestObjection = (prompt: string): Promise<AiObjectionSuggestion> => apiFetch('/ai-suggestions/objection', { method: 'POST', body: JSON.stringify({ prompt }) });
const refineNegotiationModel = (model: Partial<NegotiationModel>): Promise<NegotiationModel> => apiFetch('/ai-suggestions/refine-negotiation-model', { method: 'POST', body: JSON.stringify({ model }) });
const analyzeGoldenScript = (id: string): Promise<{ analysis: string }> => apiFetch(`/ai-suggestions/analyze-golden-script/${id}`);
const suggestGoldenScript = (): Promise<GoldenScript> => apiFetch('/ai-suggestions/golden-script');
const refineAgentConfiguration = (configuration: AIAgentConfiguration): Promise<{ configuration: AIAgentConfiguration, reasoning: string }> => apiFetch('/ai-suggestions/refine-agent-config', { method: 'POST', body: JSON.stringify({ configuration }) });
const suggestEmailSubject = (body: string, goal: string): Promise<{ subjects: string[] }> => apiFetch('/ai-suggestions/email-subject', { method: 'POST', body: JSON.stringify({ body, goal }) });
const generatePlaybookWorkflow = (userPrompt: string, nodeSources: NodeData[]): Promise<PlaybookSuggestion & {name: string}> => apiFetch('/ai-suggestions/generate-playbook', { method: 'POST', body: JSON.stringify({ userPrompt, nodeSources }) });
const suggestSmsTemplate = (prompt: string): Promise<Omit<AiSmsSuggestion, 'id' | 'source'>> => apiFetch('/ai-suggestions/sms-template', { method: 'POST', body: JSON.stringify({ prompt }) });
const suggestPlaybookImprovements = (currentNodes: any[], currentEdges: any[], nodeSources: NodeData[]): Promise<{ reasoning: string, newNodes: any[], newEdges: any[] }> => apiFetch('/ai-suggestions/playbook-improvements', { method: 'POST', body: JSON.stringify({ currentNodes, currentEdges, nodeSources }) });
const suggestCampaignStrategy = (portfolio: Portfolio, agents: AIAgentProfile[], playbooks: SavedPlaybook[], brandingProfiles: BrandingProfile[]): Promise<{ strategyType: string; reasoning: string; recommendedAgentId: string; recommendedPlaybookId: string; recommendedBrandingProfileId: string; }> => apiFetch('/ai-suggestions/campaign-strategy', { method: 'POST', body: JSON.stringify({ portfolio, agents, playbooks, brandingProfiles }) });

// Compliance Desk
const getComplianceData = (): Promise<{
    jurisdictionRules: JurisdictionRule[];
    phonePool: AvailablePhoneNumber[];
    numberPools: any[];
    brandingProfiles: BrandingProfile[];
    emergingRisks: any[];
    scrubLog: any[];
    conversationalAudit: ConversationalAuditEntry[];
}> => apiFetch('/compliance');
const saveJurisdictionRules = (rules: JurisdictionRule[]): Promise<JurisdictionRule[]> => apiFetch('/compliance/jurisdiction-rules', { method: 'PUT', body: JSON.stringify(rules) });
const createBrandingProfile = (profileData: Partial<BrandingProfile>): Promise<BrandingProfile> => apiFetch('/compliance/branding-profiles', { method: 'POST', body: JSON.stringify(profileData) });
const updateBrandingProfile = (id: string, profileData: Partial<BrandingProfile>): Promise<BrandingProfile> => apiFetch(`/compliance/branding-profiles/${id}`, { method: 'PUT', body: JSON.stringify(profileData) });
const deleteBrandingProfile = (id: string): Promise<void> => apiFetch(`/compliance/branding-profiles/${id}`, { method: 'DELETE' });
const updatePhonePool = (pool: AvailablePhoneNumber[]): Promise<AvailablePhoneNumber[]> => apiFetch('/compliance/phone-pool', { method: 'PUT', body: JSON.stringify(pool) });
const auditCall = (callId: string): Promise<ConversationalAuditEntry> => apiFetch('/compliance/audit-call', { method: 'POST', body: JSON.stringify({ callId }) });
const verifyPhoneNumbers = (phoneIds: string[]): Promise<AvailablePhoneNumber[]> => apiFetch('/compliance/phone-pool/verify', { method: 'POST', body: JSON.stringify({ phoneIds }) });
const assignToPool = (poolId: string, phoneIds: string[]): Promise<AvailablePhoneNumber[]> => apiFetch('/compliance/phone-pool/assign', { method: 'POST', body: JSON.stringify({ poolId, phoneIds }) });
const createNumberPool = (poolName: string, brandingProfileId?: string): Promise<NumberPool> => apiFetch('/compliance/number-pools', { method: 'POST', body: JSON.stringify({ poolName, brandingProfileId }) });


// Settings
const getSettings = (): Promise<any> => apiFetch('/settings');
const updateSettings = (settings: any): Promise<any> => apiFetch('/settings', { method: 'PUT', body: JSON.stringify(settings) });
const updateApiKeys = (keys: Record<string, string>): Promise<any> => apiFetch('/settings/api-keys', { method: 'PUT', body: JSON.stringify(keys) });
const getBillingData = (): Promise<{ billingLog: BillingMeterEntry[], resilienceStatus: ResilienceStatus }> => apiFetch('/settings/billing');
const testWebhookUrl = (url: string, apiKey?: string): Promise<any> => apiFetch('/settings/test-webhook', { method: 'POST', body: JSON.stringify({ url, apiKey }) });
const testConnector = (connectorId: string): Promise<any> => apiFetch('/settings/test-connector', { method: 'POST', body: JSON.stringify({ connectorId }) });

// Reporting
const getReportingData = (): Promise<{
    summary: any;
    paymentHistory: Payment[];
    missedPayments: ScheduledPayment[];
}> => apiFetch('/reporting');

// Live Data
// FIX: Corrected the return type to include loginEvents, matching the backend response.
const getLiveUpdates = (): Promise<{ calls: LiveCall[], sms: LiveSms[], paymentsMade: number, logins: number, loginEvents: LoginEvent[] }> => apiFetch('/live/updates');

// Notifications
const getNotifications = (): Promise<Notification[]> => apiFetch('/notifications');
const markNotificationRead = (id: string): Promise<Notification> => apiFetch(`/notifications/${id}/read`, { method: 'POST' });
const markNotificationUnread = (id: string): Promise<Notification> => apiFetch(`/notifications/${id}/unread`, { method: 'POST' });
const deleteNotification = (id: string): Promise<void> => apiFetch(`/notifications/${id}`, { method: 'DELETE' });
const bulkUpdateNotifications = (ids: string[], status: NotificationStatus): Promise<void> => apiFetch('/notifications/bulk-update', { method: 'POST', body: JSON.stringify({ ids, status }) });
const bulkDeleteNotifications = (ids: string[]): Promise<void> => apiFetch('/notifications/bulk-delete', { method: 'POST', body: JSON.stringify({ ids }) });

// Twilio
const getExistingTwilioNumbers = (): Promise<any[]> => apiFetch('/twilio/existing-numbers');
const assignExistingTwilioNumber = (sid: string, phoneNumber: string): Promise<AvailablePhoneNumber> => apiFetch('/twilio/assign-existing-number', { method: 'POST', body: JSON.stringify({ sid, phoneNumber }) });
const searchTwilioNumbers = (areaCode: string): Promise<any[]> => apiFetch('/twilio/search-numbers', { method: 'POST', body: JSON.stringify({ areaCode }) });
const purchaseTwilioNumber = (phoneNumber: string): Promise<AvailablePhoneNumber> => apiFetch('/twilio/purchase-number', { method: 'POST', body: JSON.stringify({ phoneNumber }) });
const makeTestCall = (to: string, agentId: string, brandingProfileId: string): Promise<{ sid: string }> => apiFetch('/twilio/test-call', { method: 'POST', body: JSON.stringify({ to, agentId, brandingProfileId }) });
const sendSms = (notificationId: string, message: string): Promise<{ sid: string }> => apiFetch('/twilio/send-sms', { method: 'POST', body: JSON.stringify({ notificationId, message }) });
const sendTestSms = (to: string, message: string, brandingProfileId: string): Promise<{ sid: string }> => apiFetch('/twilio/test-sms', { method: 'POST', body: JSON.stringify({ to, message, brandingProfileId }) });
const configureWebhook = (phoneNumberId: string): Promise<{ message: string, webhookUrl: string }> => apiFetch(`/twilio/configure-webhook/${phoneNumberId}`, { method: 'POST' });
const createTwimlApp = (friendlyName?: string): Promise<any> => apiFetch('/twilio/create-twiml-app', { method: 'POST', body: JSON.stringify({ friendlyName }) });
const assignTwimlAppToNumber = (phoneNumber: string, twimlAppSid?: string): Promise<any> => apiFetch('/twilio/assign-twiml-app', { method: 'POST', body: JSON.stringify({ phoneNumber, twimlAppSid }) });
const autoConfigurePhoneNumber = (phoneNumberSid: string): Promise<{ phoneNumber: string, twimlAppSid?: string, configured: boolean }> => apiFetch('/twilio/auto-configure-number', { method: 'POST', body: JSON.stringify({ phoneNumberSid }) });


// Gemini Proxied Calls
const checkPhoneNumberReputation = (phoneNumber: string): Promise<ReputationCheckResult> => apiFetch('/compliance/check-reputation', { method: 'POST', body: JSON.stringify({ phoneNumber }) });
const mapCsvHeaders = (headers: string[], requiredFields: string[]): Promise<CsvHeaderMapping> => apiFetch('/portfolios/map-headers', { method: 'POST', body: JSON.stringify({ headers, requiredFields }) });
const suggestMission = (agents: AIAgentProfile[], missions: Mission[]): Promise<Partial<Mission>> => apiFetch('/agents/suggest-mission', { method: 'POST', body: JSON.stringify({ agents, missions }) });
const researchComplianceUpdate = (jurisdiction: JurisdictionRule): Promise<ProposedRuleUpdate | null> => apiFetch('/compliance/research-updates', { method: 'POST', body: JSON.stringify({ jurisdiction }) });
const getChatbotResponse = (conversationHistory: any[]): Promise<{ text: string; suggestions?: string[] }> => apiFetch('/chatbot/message', { method: 'POST', body: JSON.stringify({ conversationHistory }) });
const suggestAgent = (agents: AIAgentProfile[]): Promise<{ name: string; basePersona: 'empathetic' | 'direct' | 'professional'; systemPrompt: string; }> => apiFetch('/agents/suggest-agent', { method: 'POST', body: JSON.stringify({ agents }) });

// Fetch Intelligence Data - Optimization to fetch all intelligence tabs data in one go
const getIntelligenceData = (): Promise<{
    goldenScripts: GoldenScript[];
    negotiationModels: NegotiationModel[];
    objections: Objection[];
    smsTemplates: SmsTemplate[];
    callReports: CallReport[];
}> => {
    return Promise.all([
        getGoldenScripts(),
        getNegotiationModels(),
        getObjections(),
        getSmsTemplates(),
        getCallReports(),
    ]).then(([goldenScripts, negotiationModels, objections, smsTemplates, callReports]) => ({
        goldenScripts,
        negotiationModels,
        objections,
        smsTemplates,
        callReports,
    }));
};


// ── Tenant Management (Agent-as-a-Service) ────────────────────────────────────
const getTenantProfile    = (): Promise<any>                    => apiFetch('/tenant');
const updateTenantBrand   = (data: any): Promise<any>           => apiFetch('/tenant/brand',   { method: 'PATCH', body: JSON.stringify(data) });
const updateTenantSettings = (data: any): Promise<any>          => apiFetch('/tenant/settings',{ method: 'PATCH', body: JSON.stringify(data) });
const updateHipaaSettings = (data: any): Promise<any>           => apiFetch('/tenant/hipaa',   { method: 'PATCH', body: JSON.stringify(data) });
const updateTwilioConfig  = (data: any): Promise<any>           => apiFetch('/tenant/twilio',  { method: 'PATCH', body: JSON.stringify(data) });
const updateCrmWebhook    = (data: any): Promise<any>           => apiFetch('/tenant/crm',     { method: 'PATCH', body: JSON.stringify(data) });
const rotateInboundApiKey = (): Promise<any>                    => apiFetch('/tenant/api-key/rotate', { method: 'POST' });
const getTenantMembers    = (): Promise<any[]>                  => apiFetch('/tenant/members');
const inviteTenantMember  = (email: string, role: string): Promise<any> => apiFetch('/tenant/members/invite', { method: 'POST', body: JSON.stringify({ email, role }) });
const updateTenantMember  = (memberId: string, data: any): Promise<any> => apiFetch(`/tenant/members/${memberId}`, { method: 'PATCH', body: JSON.stringify(data) });
const removeTenantMember  = (memberId: string): Promise<void>  => apiFetch(`/tenant/members/${memberId}`, { method: 'DELETE' });

export const apiService = {
    getDashboardData,
    simulateCampaignForecast,
    getPortfolios,
    getPortfolioDebtors,
    updatePortfolio,
    deletePortfolio,
    getLaunchConfig,
    importPortfolio,
    enrichData,
    // [Hydrogen 4] Original: getUnsyncedCatalystPortfolios, syncSelectedCatalystPortfolios, lookupDebtor,
    updateContactStatus,
    verifyDebtorsInPortfolio,
    getAgents,
    createAgent,
    updateAgent,
    deleteAgent,
    getAgentPerformanceReport,
    simulateAgentWorkday,
    getMissions,
    saveMission,
    deleteMission,
    getTrainingExamples,
    createTrainingExample,
    deleteTrainingExample,
    // New Intelligence Functions
    getNegotiationModels,
    createNegotiationModel,
    updateNegotiationModel,
    deleteNegotiationModel,
    getObjections,
    saveObjections,
    getSmsTemplates,
    saveSmsTemplates,
    getCallReports,
    getCallReport,
    updateCallReport,
    analyzeCallReport,
    getGoldenScripts,
    createGoldenScript,
    updateGoldenScript,
    importGoldenScripts,
    getPlaybooks,
    createPlaybook,
    updatePlaybook,
    deletePlaybook,
    // New AI Suggestion Functions
    suggestObjection,
    refineNegotiationModel,
    analyzeGoldenScript,
    suggestGoldenScript,
    refineAgentConfiguration,
    suggestEmailSubject,
    generatePlaybookWorkflow,
    suggestSmsTemplate,
    suggestPlaybookImprovements,
    suggestCampaignStrategy,
    getComplianceData,
    saveJurisdictionRules,
    createBrandingProfile,
    updateBrandingProfile,
    deleteBrandingProfile,
    updatePhonePool,
    auditCall,
    verifyPhoneNumbers,
    assignToPool,
    createNumberPool,
    getSettings,
    updateSettings,
    updateApiKeys,
    getBillingData,
    testWebhookUrl,
    testConnector,
    getReportingData,
    getLiveUpdates,
    getNotifications,
    markNotificationRead,
    markNotificationUnread,
    deleteNotification,
    bulkUpdateNotifications,
    bulkDeleteNotifications,
    getExistingTwilioNumbers,
    assignExistingTwilioNumber,
    searchTwilioNumbers,
    purchaseTwilioNumber,
    makeTestCall,
    sendSms,
    sendTestSms,
    configureWebhook,
    createTwimlApp,
    assignTwimlAppToNumber,
    autoConfigurePhoneNumber,
    checkPhoneNumberReputation,
    mapCsvHeaders,
    suggestMission,
    researchComplianceUpdate,
    getChatbotResponse,
    suggestAgent,
    getIntelligenceData,
    getBrandingProfiles: () => apiFetch('/compliance/branding-profiles'),
    // ── Tenant Management ───────────────────────────────────────────────────────
    getTenantProfile,
    updateTenantBrand,
    updateTenantSettings,
    updateHipaaSettings,
    updateTwilioConfig,
    updateCrmWebhook,
    rotateInboundApiKey,
    getTenantMembers,
    inviteTenantMember,
    updateTenantMember,
    removeTenantMember,
    // Campaign Workflows
    get: (endpoint: string) => apiFetch(endpoint),
    post: (endpoint: string, data: any) => apiFetch(endpoint, { method: 'POST', body: JSON.stringify(data) }),
    patch: (endpoint: string, data: any) => apiFetch(endpoint, { method: 'PATCH', body: JSON.stringify(data) }),
    delete: (endpoint: string) => apiFetch(endpoint, { method: 'DELETE' }),
    // External API Import
    previewExternalData: async (apiUrl: string, onProgress: (data: any) => void) => {
        const token = localStorage.getItem('token');
        const response = await fetch(`${API_URL}/external-data/preview`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ apiUrl })
        });

        if (!response.ok) throw new Error('Preview failed');
        const reader = response.body?.getReader();
        const decoder = new TextDecoder();
        if (!reader) throw new Error('No response body');

        let previewData = null;
        let buffer = '';

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || ''; // keep incomplete line in buffer

            for (const line of lines) {
                if (!line.startsWith('data: ')) continue;
                const raw = line.slice(6).trim();
                if (!raw) continue;
                try {
                    const data = JSON.parse(raw);
                    onProgress(data);
                    if (data.type === 'complete') previewData = data.data;
                    if (data.type === 'error') throw new Error(data.message);
                } catch (e: any) {
                    if (e.message?.startsWith('Unterminated') || e.message?.startsWith('Unexpected')) continue;
                    throw e;
                }
            }
        }
        return previewData;
    },
    importFromExternalApi: async (apiUrl: string, portfolioName: string, autoStartCampaign: boolean, onProgress: (data: any) => void) => {
        const token = localStorage.getItem('token');
        const response = await fetch(`${API_URL}/external-data/import-from-api`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ apiUrl, portfolioName, autoStartCampaign })
        });

        if (!response.ok) throw new Error('Import failed');
        const reader = response.body?.getReader();
        const decoder = new TextDecoder();
        if (!reader) throw new Error('No response body');

        let buffer = '';

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
                if (!line.startsWith('data: ')) continue;
                const raw = line.slice(6).trim();
                if (!raw) continue;
                try {
                    const data = JSON.parse(raw);
                    onProgress(data);
                    if (data.type === 'error') throw new Error(data.message);
                } catch (e: any) {
                    if (e.message?.startsWith('Unterminated') || e.message?.startsWith('Unexpected')) continue;
                    throw e;
                }
            }
        }
    },
    // [Hydrogen 4] AI Voice Cost Stack, SaaS Plans & Separated SuperAdmin Portal APIs
    getTenantVoicePresets: () => apiFetch('/tenant/voice-presets'),
    updateTenantVoiceProfile: (payload: {
        voiceTier: string;
        llmProvider?: string;
        llmModel?: string;
        ttsProvider?: string;
        ttsVoiceId?: string;
    }) => apiFetch('/tenant/voice-profile', { method: 'PATCH', body: JSON.stringify(payload) }),

    // Public SaaS Checkout & Plans
    getPublicPlans: () => apiFetch('/saas-payments/plans'),
    createSaasCheckoutSession: (payload: {
        planTier: string;
        email?: string;
        name?: string;
        company?: string;
        voiceTier?: string;
    }) => apiFetch('/saas-payments/create-checkout-session', { method: 'POST', body: JSON.stringify(payload) }),
    verifySaasCheckoutSession: (sessionId: string) => apiFetch(`/saas-payments/verify-session/${encodeURIComponent(sessionId)}`),

    // Platform SuperAdmin Only (`/api/super-admin/*`)
    saGetMetrics: () => apiFetch('/super-admin/metrics'),
    saGetVoicePresets: () => apiFetch('/super-admin/voice-presets'),
    saListTenants: () => apiFetch('/super-admin/tenants'),
    saCreateTenant: (payload: any) => apiFetch('/super-admin/tenants', { method: 'POST', body: JSON.stringify(payload) }),
    saDeleteTenant: (id: string) => apiFetch(`/super-admin/tenants/${id}`, { method: 'DELETE' }),
    saToggleSuspend: (id: string, suspend: boolean) => apiFetch(`/super-admin/tenants/${id}/suspend`, { method: 'PATCH', body: JSON.stringify({ suspend }) }),
    saHoldService: (id: string, hold: boolean) => apiFetch(`/super-admin/tenants/${id}/hold`, { method: 'PATCH', body: JSON.stringify({ hold }) }),
    saResetPassword: (id: string, password?: string) => apiFetch(`/super-admin/tenants/${id}/reset-password`, { method: 'POST', body: JSON.stringify(password ? { password } : {}) }),
    saRotateApiKey: (id: string) => apiFetch(`/super-admin/tenants/${id}/api-key/rotate`, { method: 'POST' }),
    saUpdatePlan: (id: string, payload: any) => apiFetch(`/super-admin/tenants/${id}/plan`, { method: 'PATCH', body: JSON.stringify(payload) }),
    saUpdateVoiceProfile: (id: string, payload: any) => apiFetch(`/super-admin/tenants/${id}/voice-profile`, { method: 'PATCH', body: JSON.stringify(payload) }),
    saUpdateBilling: (id: string, payload: any) => apiFetch(`/super-admin/tenants/${id}/billing`, { method: 'PATCH', body: JSON.stringify(payload) }),
    saGetPayments: () => apiFetch('/super-admin/payments'),
    saGetPlans: () => apiFetch('/super-admin/plans'),
    saUpdatePlanConfig: (tier: string, payload: any) => apiFetch(`/super-admin/plans/${tier}`, { method: 'PUT', body: JSON.stringify(payload) }),
    saGetGateways: () => apiFetch('/super-admin/gateway'),
    saSaveGateway: (provider: string, payload: any) => apiFetch(`/super-admin/gateway/${provider}`, { method: 'PUT', body: JSON.stringify(payload) }),
    saTestGateway: (provider: string) => apiFetch(`/super-admin/gateway/${provider}/test`, { method: 'POST' }),
    saGetTransactions: (provider = 'stripe') => apiFetch(`/super-admin/gateway/${provider}/transactions`),

    // Appointments Tables & Per-Admin Google Sheets
    getAppointmentTables: () => apiFetch('/appointments/tables'),
    createAppointmentTable: (payload: any) => apiFetch('/appointments/tables', { method: 'POST', body: JSON.stringify(payload) }),
    updateAppointmentTable: (tableId: string, payload: any) => apiFetch(`/appointments/tables/${encodeURIComponent(tableId)}`, { method: 'PUT', body: JSON.stringify(payload) }),
    deleteAppointmentTable: (tableId: string) => apiFetch(`/appointments/tables/${encodeURIComponent(tableId)}`, { method: 'DELETE' }),
    getAppointments: (params?: { status?: string; search?: string; tableId?: string; page?: number }) => {
        const qs = new URLSearchParams();
        if (params?.status) qs.set('status', params.status);
        if (params?.search) qs.set('search', params.search);
        if (params?.tableId && params.tableId !== 'all') qs.set('tableId', params.tableId);
        if (params?.page) qs.set('page', String(params.page));
        const q = qs.toString();
        return apiFetch(q ? `/appointments?${q}` : '/appointments');
    },
    createAppointment: (payload: any) => apiFetch('/appointments', { method: 'POST', body: JSON.stringify(payload) }),
    updateAppointment: (id: string, payload: any) => apiFetch(`/appointments/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),
    deleteAppointment: (id: string) => apiFetch(`/appointments/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    syncAppointmentRow: (id: string) => apiFetch(`/appointments/${encodeURIComponent(id)}/sync-sheet`, { method: 'POST' }),
    getGoogleSheetsConfig: () => apiFetch('/appointments/google-sheets/config'),
    saveGoogleSheetsConfig: (payload: any) => apiFetch('/appointments/google-sheets/config', { method: 'PUT', body: JSON.stringify(payload) }),
    testGoogleSheetsConnection: () => apiFetch('/appointments/google-sheets/test', { method: 'POST' }),
    getGoogleSheetsRows: (tableId?: string) => apiFetch(tableId && tableId !== 'all' ? `/appointments/google-sheets/rows?tableId=${encodeURIComponent(tableId)}` : '/appointments/google-sheets/rows'),
    getGoogleOAuthUrl: () => apiFetch('/appointments/google-sheets/oauth-url'),
    auditPendingCalls: () => apiFetch('/compliance/audit-pending', { method: 'POST' }),
};
