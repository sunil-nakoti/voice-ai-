const Playbook = require('../models/Playbook');

exports.getPlaybooksForUser = (userId) => {
    return Playbook.find({ user: userId }).sort({ name: 1 });
};

exports.createPlaybook = (playbookData, userId) => {
    const { name, nodes, edges, agentId, status } = playbookData;
    console.log(`[PlaybookService] Creating playbook: ${name}`);
    console.log(`[PlaybookService] Nodes count: ${nodes?.length}`);
    console.log(`[PlaybookService] Edges count: ${edges?.length}`);
    console.log(`[PlaybookService] Node types:`, nodes?.map(n => `${n.id}(${n.type})`));
    return Playbook.create({
        name,
        nodes,
        edges,
        agentId: agentId || null,
        status: status || 'draft',
        user: userId
    });
};

exports.updatePlaybook = async (playbookId, playbookData, userId) => {
    const { name, nodes, edges, agentId, status } = playbookData;
    console.log(`[PlaybookService] Updating playbook: ${playbookId}`);
    console.log(`[PlaybookService] Nodes count: ${nodes?.length}`);
    console.log(`[PlaybookService] Edges count: ${edges?.length}`);
    console.log(`[PlaybookService] Node types:`, nodes?.map(n => `${n.id}(${n.type})`));
    const updatedPlaybook = await Playbook.findOneAndUpdate(
        { _id: playbookId, user: userId },
        { name, nodes, edges, agentId: agentId || null, status },
        { new: true, runValidators: true }
    );
    if (!updatedPlaybook) {
        throw new Error('Playbook not found or user not authorized');
    }
    return updatedPlaybook;
};

exports.deletePlaybook = async (playbookId, userId) => {
    const playbook = await Playbook.findOneAndDelete({ _id: playbookId, user: userId });
    if (!playbook) {
        throw new Error('Playbook not found or user not authorized');
    }
};