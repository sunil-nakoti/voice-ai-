
import { CsvHeaderMapping, ReputationCheckResult, AIAgentProfile, Mission, JurisdictionRule, ProposedRuleUpdate, Playbook, CanvasNodeData, Edge, NodeData, NodeType } from '../types.ts';
import { apiService } from './apiService.ts';


export const checkPhoneNumberReputation = (phoneNumber: string): Promise<ReputationCheckResult> => {
    return apiService.checkPhoneNumberReputation(phoneNumber);
};


export const mapCsvHeaders = (headers: string[], requiredFields: string[]): Promise<CsvHeaderMapping> => {
    return apiService.mapCsvHeaders(headers, requiredFields);
};

export const suggestMission = (agents: AIAgentProfile[], missions: Mission[]): Promise<Partial<Mission>> => {
    return apiService.suggestMission(agents, missions);
};

export const suggestAgent = (agents: AIAgentProfile[]): Promise<{ name: string; basePersona: 'empathetic' | 'direct' | 'professional'; systemPrompt: string; }> => {
    return apiService.suggestAgent(agents);
};

export const researchComplianceUpdates = (jurisdiction: JurisdictionRule): Promise<ProposedRuleUpdate | null> => {
    return apiService.researchComplianceUpdate(jurisdiction);
};

export interface PlaybookSuggestion {
    reasoning: string;
    // FIX: Changed from Partial<> to full types as the backend and AI suggestions provide complete objects.
    newNodes: CanvasNodeData[];
    newEdges: Edge[];
}

export const suggestPlaybook = (playbook: Playbook, nodeSources: NodeData[]): Promise<PlaybookSuggestion> => {
    console.log("Simulating Gemini call to suggest playbook improvements for:", playbook);
    console.log("Using available nodes:", nodeSources.map(n => n.type));

    // This simulates a call to the Gemini API with a complex prompt.
    // The prompt would include the current playbook structure, available nodes, and ask for a strategic sequence.
    return new Promise(resolve => {
        setTimeout(() => {
            // Find a node that is a target but not a source (a leaf node) that is not an 'end' node.
            const leafNode = playbook.nodes.find(n =>
                (playbook.edges.some(e => e.target === n.id) || playbook.nodes.length === 1) && // It's been connected to, or it's the only node
                !playbook.edges.some(e => e.source === n.id) && // It doesn't connect to anything else
                n.type !== 'end'
            ) || playbook.nodes[playbook.nodes.length - 1]; // fallback to last node
            
            const leafX = leafNode?.position.x ?? 0;
            const leafY = leafNode?.position.y ?? 0;

            const smsNodeSource = nodeSources.find(n => n.type === 'follow-up-sms');
            const decisionNodeSource = nodeSources.find(n => n.type === 'decision');
            // 'tag-crm' and 'wait' removed from allowed list, using 'delay' and skipping CRM tag in mock
            const delayNodeSource = nodeSources.find(n => n.type === 'delay');

            const suggestion: PlaybookSuggestion = {
                reasoning: "To improve engagement, I've added a strategic follow-up sequence. After sending an SMS, we automatically check for a reply. If they reply, we assume engagement. If they don't reply, we delay before the next step.",
                newNodes: [
                    {
                        id: 'temp_sms_1',
                        type: 'follow-up-sms',
                        position: { x: leafX + 250, y: leafY },
                        data: {
                            type: 'follow-up-sms',
                            label: 'Send SMS Follow-up',
                            icon: smsNodeSource?.icon || 'sms',
                            settings: { ...(smsNodeSource?.settings || {}), message: 'Hi {debtor.fullname}, checking in on your account. Reply options available.' }
                        }
                    },
                    {
                        id: 'temp_decision_1',
                        type: 'decision',
                        position: { x: leafX + 500, y: leafY },
                        data: {
                            type: 'decision',
                            label: 'Reply Received?',
                            icon: decisionNodeSource?.icon || 'git-branch',
                            settings: { ...(decisionNodeSource?.settings || {}), condition: 'sms_reply == true' }
                        }
                    },
                    {
                        id: 'temp_delay_1',
                        type: 'delay',
                        position: { x: leafX + 750, y: leafY + 100 }, // Lower branch (No)
                        data: {
                            type: 'delay',
                            label: 'Delay 2 Days',
                            icon: delayNodeSource?.icon || 'wait',
                            settings: { ...(delayNodeSource?.settings || {}), duration: 2, unit: 'days' }
                        }
                    }
                ],
                newEdges: leafNode ? [
                    { id: `e-${leafNode.id}-temp_sms_1`, source: leafNode.id, target: 'temp_sms_1' },
                    { id: 'e-temp_sms_1-temp_decision_1', source: 'temp_sms_1', target: 'temp_decision_1' },
                    // Removed tag-crm branch from mock as requested
                    { id: 'e-temp_decision_1-temp_delay_1', source: 'temp_decision_1', target: 'temp_delay_1', sourceHandle: 'no', label: 'No' },
                ] : []
            };
            resolve(suggestion);
        }, 1500);
    });
};
