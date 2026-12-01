
const Portfolio = require('../models/Portfolio');
const Debtor = require('../models/Debtor');
const Playbook = require('../models/Playbook');
const AIAgent = require('../models/AIAgent');
const BrandingProfile = require('../models/BrandingProfile');
const PhoneNumber = require('../models/PhoneNumber');
const NegotiationModel = require('../models/NegotiationModel');
const JurisdictionRule = require('../models/JurisdictionRule');
const Objection = require('../models/Objection');
const TrainingExample = require('../models/TrainingExample');
const SmsTemplate = require('../models/SmsTemplate');
const { executeNode } = require('./playbookExecutor');

// Configuration for the runner
const BATCH_SIZE = 10; // Process 10 debtors at a time per tick
const POLL_INTERVAL_MS = 5000; // Check every 5 seconds

/**
 * Initializes a campaign for a portfolio.
 * Sets all eligible debtors to 'Active' status and assigns the start node.
 * This is persistent: changes are saved to DB immediately.
 */
const startCampaign = async (portfolioId) => {
    console.log(`[Campaign Runner] Initializing campaign for portfolio: ${portfolioId}`);

    try {
        const portfolio = await Portfolio.findById(portfolioId);
        if (!portfolio || portfolio.status !== 'Active') {
            console.error(`[Campaign Runner] Cannot start. Portfolio not found or not Active.`);
            return;
        }

        const playbook = await Playbook.findById(portfolio.activePlaybookId);
        if (!playbook) {
            console.error(`[Campaign Runner] Playbook not found.`);
            return;
        }

        // Find the start node - check both node.type and node.data.type
        const START_TYPES = ['start-call', 'start-text', 'missed-payment', 'start'];
        const startNode = playbook.nodes.find(n =>
            START_TYPES.includes(n.type) || START_TYPES.includes(n.data?.type)
        ) || playbook.nodes[0]; // fallback: use first node

        if (!startNode) {
            console.error(`[Campaign Runner] Playbook has no nodes.`);
            return;
        }
        console.log(`[Campaign Runner] Start node found: ${startNode.id} (type: ${startNode.type})`);

        // Initialize all debtors in this portfolio that are "Ready" (Verified or Not Verified, depending on logic)
        // Resets their workflow state to the beginning.
        // We filter out terminal states so we don't harass people who already paid or C&D'd.
        const updateResult = await Debtor.updateMany(
            { 
                portfolio: portfolio._id,
                status: { $nin: ['Cease and Desist', 'Paid', 'Bankruptcy'] },
            },
            {
                $set: {
                    'workflowState.currentNodeId': startNode.id,
                    'workflowState.status': 'In Progress',
                    'workflowState.variables': {},
                    'workflowState.error': null,
                    'workflowState.completedSequenceIds': [],
                    'nextExecutionTime': new Date()
                }
            }
        );

        console.log(`[Campaign Runner] Campaign initialized. ${updateResult.modifiedCount} debtors queued for processing.`);

    } catch (err) {
        console.error(`[Campaign Runner] Critical error starting campaign ${portfolioId}: ${err.message}`);
    }
};

/**
 * The main loop that processes the queue.
 * Finds debtors who are 'In Progress' and whose nextExecutionTime is <= Now.
 * Because state is stored in DB, this is fully resumable after server restart.
 */
const processCampaignQueue = async () => {
    try {
        const now = new Date();

        // 1. Find eligible debtors
        const debtors = await Debtor.find({
            'workflowState.status': { $in: ['In Progress', 'Waiting'] }, // Include both statuses
            nextExecutionTime: { $lte: now }
        })
        .limit(BATCH_SIZE)
        .populate('portfolio');

        if (debtors.length === 0) {
            return; // Nothing to do
        }

        console.log(`[Campaign Runner] Processing ${debtors.length} active workflows...`);
        console.log(`[Campaign Runner] === WORKFLOW EXECUTION DEBUG ===`);
        
        debtors.forEach(debtor => {
            console.log(`[Campaign Runner] Debtor: ${debtor.fullname}`);
            console.log(`[Campaign Runner] - Current Node: ${debtor.workflowState.currentNodeId}`);
            console.log(`[Campaign Runner] - Status: ${debtor.workflowState.status}`);
            console.log(`[Campaign Runner] - Next Execution: ${debtor.nextExecutionTime}`);
        });

        // 2. Load Global Context Data (Optimization: In a massive system, implement caching here)
        // We load these once per batch to avoid hammering the DB inside the loop
        const [allRules, allObjections, allNegotiationModels, goodTrainingExamples, allSmsTemplates] = await Promise.all([
            JurisdictionRule.find({ isActive: true }).lean(),
            Objection.find({}).lean(),
            NegotiationModel.find({}).lean(),
            TrainingExample.find({ type: 'good' }).lean(),
            SmsTemplate.find({}).lean()
        ]);

        // 3. Process each debtor
        const processingPromises = debtors.map(async (debtor) => {
            // Lock the debtor to prevent double processing
            debtor.nextExecutionTime = new Date(now.getTime() + 300000); // 5 min lock
            await debtor.save();

            try {
                const portfolio = debtor.portfolio;
                if (!portfolio || portfolio.status !== 'Active') {
                    debtor.nextExecutionTime = null; // Pause debtor if campaign is not active
                    await debtor.save();
                    return; 
                }

                // Fetch specific dependencies for this debtor's campaign
                const [playbook, agent, brand, phoneNumbers] = await Promise.all([
                    Playbook.findById(portfolio.activePlaybookId),
                    AIAgent.findById(portfolio.activeAgentId),
                    BrandingProfile.findById(portfolio.brandingProfileId),
                    PhoneNumber.find({ _id: { $in: portfolio.activePhoneNumberIds } })
                ]);

                console.log(`[Campaign Runner] Portfolio: ${portfolio.name}`);
                console.log(`[Campaign Runner] activePlaybookId: ${portfolio.activePlaybookId}`);
                console.log(`[Campaign Runner] Playbook found: ${!!playbook} - ${playbook?.name}`);
                console.log(`[Campaign Runner] Playbook nodes count: ${playbook?.nodes?.length}`);
                console.log(`[Campaign Runner] Playbook edges:`, playbook?.edges?.map(e => `${e.source}→${e.target}`));

                if (!playbook || !agent || !brand || !phoneNumbers.length) {
                    const err = `Missing config: Playbook ${!!playbook}, Agent ${!!agent}, Brand ${!!brand}, Numbers ${phoneNumbers.length}`;
                    console.error(`[Campaign Runner] ${err}`);
                    debtor.workflowState.status = 'Error';
                    debtor.workflowState.error = err;
                    await debtor.save();
                    return;
                }

                // Fetch Negotiation Model if Agent has one
                let negotiationModel = null;
                if (agent.configuration && agent.configuration.negotiationModelId) {
                    negotiationModel = await NegotiationModel.findById(agent.configuration.negotiationModelId).lean();
                }

                if (!debtor.workflowState) debtor.workflowState = {};
                if (!debtor.workflowState.completedSequenceIds) debtor.workflowState.completedSequenceIds = [];

                let currentNode;
                let isLegacy = false;

                if (debtor.dcStrategy && debtor.dcStrategy.next7Days) {
                    // DC Strategy takes precedence
                    const completedIds = debtor.workflowState.completedSequenceIds;
                    const nextStep = debtor.dcStrategy.next7Days.find(s => !completedIds.includes(s.sequenceId));
                    if (!nextStep) {
                        currentNode = { type: 'wait', label: 'Wait for DC Update' };
                        console.log(`[Campaign Runner] All DC steps completed for ${debtor.fullname}`);
                    } else {
                        if (nextStep.timing && nextStep.timing.earliestUtc) {
                            const earliestTime = new Date(nextStep.timing.earliestUtc);
                            if (earliestTime > new Date()) {
                                console.log(`[Campaign Runner] Step for ${debtor.fullname} scheduled for ${earliestTime}, waiting.`);
                                debtor.nextExecutionTime = earliestTime;
                                debtor.workflowState.status = 'Waiting';
                                await debtor.save();
                                return;
                            }
                        }
                        currentNode = {
                            id: nextStep.sequenceId,
                            type: nextStep.channel,
                            action: nextStep.action,
                            contentTemplate: nextStep.contentTemplate,
                            timing: nextStep.timing,
                            settings: {
                                label: nextStep.action,
                                message: nextStep.contentTemplate
                            }
                        };
                    }
                } else {
                    isLegacy = true;
                    // Get current node definition
                    const currentNodeId = debtor.workflowState.currentNodeId;
                    currentNode = playbook.nodes.find(n => n.id === currentNodeId);
                }

                if (!currentNode || currentNode.type === 'end') {
                    console.log(`[Campaign Runner] Workflow completed for ${debtor.fullname}`);
                    debtor.workflowState.status = 'Completed';
                    debtor.workflowState.currentNodeId = null;
                    debtor.nextExecutionTime = null;
                    await debtor.save();
                    return;
                }

                // Build rich execution context
                const context = { 
                    playbook, 
                    agent, 
                    brand, 
                    fromNumbers: phoneNumbers,
                    variables: debtor.workflowState.variables || {},
                    // Intelligence & Compliance Data
                    rules: allRules,
                    negotiationModel,
                    allNegotiationModels,
                    objections: allObjections,
                    trainingExamples: goodTrainingExamples,
                    smsTemplates: allSmsTemplates
                };

                // EXECUTE: Call the executor service
                console.log(`[Campaign Runner] Executing node ${currentNode.type} (${currentNode.id}) for ${debtor.fullname}`);
                const { executeNode } = require('./playbookExecutor');
                const executionResult = await executeNode(currentNode, debtor, context);
                console.log(`[Campaign Runner] Execution result:`, executionResult);
                
                // --- CRM BRIDGE: Post step completion to tenant's CRM/Dialer ---
                try {
                    const { postOutcomeTocrm, Outcomes } = require('./crmBridgeService');
                    if (debtor?.tenant) {
                        const TenantModel = require('../models/Tenant');
                        const tenantDoc = await TenantModel.findById(debtor.tenant).lean();
                        if (tenantDoc) {
                            await postOutcomeTocrm(tenantDoc, Outcomes.contactStatusChanged({
                                contactId: debtor._id?.toString(),
                                externalId: debtor.accountnumber,
                                oldStatus: debtor.status,
                                newStatus: executionResult.newStatus || debtor.status,
                                reason: `Campaign step completed: ${currentNode.type}`
                            }));
                        }
                    }
                } catch(e) {
                     console.warn('[CRM Bridge] Step completion report failed:', e.message);
                }

                if (!isLegacy) {
                    if (currentNode.id) debtor.workflowState.completedSequenceIds.push(currentNode.id);
                    debtor.workflowState.lastExecutionTime = new Date();
                    
                    if (executionResult.delayMs && executionResult.delayMs > 0) {
                        debtor.nextExecutionTime = new Date(Date.now() + executionResult.delayMs);
                        debtor.workflowState.status = 'Waiting';
                    } else {
                        debtor.nextExecutionTime = new Date(Date.now() + 1000); 
                        debtor.workflowState.status = 'In Progress';
                    }
                } else {
                    // Legacy Update Debtor State based on result
                    if (executionResult.nextNodeId) {
                        debtor.workflowState.currentNodeId = executionResult.nextNodeId;
                        debtor.workflowState.lastExecutionTime = new Date();
                        
                        // Handle delays (e.g. "Wait 2 Days" or Compliance Cooldown)
                        if (executionResult.delayMs && executionResult.delayMs > 0) {
                            debtor.nextExecutionTime = new Date(Date.now() + executionResult.delayMs);
                            debtor.workflowState.status = 'Waiting';
                            console.log(`[Campaign Runner] Scheduled next step for ${debtor.fullname} in ${(executionResult.delayMs/1000/60).toFixed(1)} minutes`);
                        } else {
                            // No delay, run "immediately" (next poll cycle)
                            debtor.nextExecutionTime = new Date(Date.now() + 1000); 
                            debtor.workflowState.status = 'In Progress';
                        }
                    } else {
                        // No next node found -> Completed
                        debtor.workflowState.status = 'Completed';
                        debtor.nextExecutionTime = null;
                    }
                }

                await debtor.save();

            } catch (err) {
                console.error(`[Campaign Runner] Error processing debtor ${debtor._id}:`, err);
                debtor.workflowState.status = 'Error';
                debtor.workflowState.error = err.message;
                debtor.nextExecutionTime = null; 
                await debtor.save();
            }
        });

        await Promise.all(processingPromises);

    } catch (err) {
        console.error('[Campaign Runner] Global Queue Error:', err);
    }
};

// Start the polling loop
const init = () => {
    console.log('[Campaign Runner] Background campaign service started.');
    setInterval(processCampaignQueue, POLL_INTERVAL_MS);
};

module.exports = { startCampaign, init, processCampaignQueue };
