const express = require('express');
const { getAgents, createAgent, updateAgent, deleteAgent, getMissions, suggestMission, saveMission, deleteMission, suggestAgent, simulateAgentWorkday, getAgentPerformanceReport } = require('../controllers/agentController');
// [Hydrogen 4] Original: const { protect } = require('../middleware/authMiddleware');
const { protect, resolveTenant } = require('../middleware/authMiddleware');

const router = express.Router();

// [Hydrogen 4] Resolve tenant on agent CRUD routes so every admin/tenant has isolated AI agents
// router.route('/')
//     .get(protect, getAgents)
//     .post(protect, createAgent);
//
// router.route('/:id')
//     .put(protect, updateAgent)
//     .delete(protect, deleteAgent);
//
// router.route('/:id/simulate-workday')
//     .post(protect, simulateAgentWorkday);

router.route('/')
    .get(protect, resolveTenant, getAgents)
    .post(protect, resolveTenant, createAgent);

router.route('/:id')
    .put(protect, resolveTenant, updateAgent)
    .delete(protect, resolveTenant, deleteAgent);

router.route('/:id/performance-report')
    .get(protect, resolveTenant, getAgentPerformanceReport);

router.route('/:id/simulate-workday')
    .post(protect, resolveTenant, simulateAgentWorkday);

router.route('/missions')
    .get(protect, getMissions)
    .post(protect, saveMission);

router.route('/missions/:id')
    .put(protect, saveMission)
    .delete(protect, deleteMission);
    
router.route('/suggest-mission').post(protect, suggestMission);

router.route('/suggest-agent').post(protect, suggestAgent);


module.exports = router;