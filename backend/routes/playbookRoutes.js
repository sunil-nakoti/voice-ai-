const express = require('express');
const { getPlaybooks, createPlaybook, updatePlaybook, deletePlaybook } = require('../controllers/playbookController');
const { protect } = require('../middleware/authMiddleware');
const { logAudit } = require('../middleware/auditMiddleware');

const router = express.Router();

router.route('/')
    .get(protect, getPlaybooks)
    .post(protect, logAudit('Playbook', 'playbook.create'), createPlaybook);

router.route('/:id')
    .put(protect, logAudit('Playbook', 'playbook.update'), updatePlaybook)
    .delete(protect, logAudit('Playbook', 'playbook.delete'), deletePlaybook);

module.exports = router;