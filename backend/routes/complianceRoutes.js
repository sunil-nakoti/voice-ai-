const express = require('express');
const { 
    getComplianceData, 
    getBrandingProfiles, 
    checkReputation, 
    researchUpdates, 
    auditCall,
    auditPendingCalls,
    verifyPhoneNumbers,
    assignPhoneNumbersToPool,
    createNumberPool,
    saveJurisdictionRules,
    createBrandingProfile,
    updateBrandingProfile,
    deleteBrandingProfile,
    getStateCounts,
    toggleStateStatus
} = require('../controllers/complianceController');
const { protect, resolveTenant } = require('../middleware/authMiddleware');

const router = express.Router();

router.route('/').get(protect, resolveTenant, getComplianceData);

// Branding Profiles
router.route('/branding-profiles')
    .get(protect, getBrandingProfiles)
    .post(protect, createBrandingProfile);

router.route('/branding-profiles/:id')
    .put(protect, updateBrandingProfile)
    .delete(protect, deleteBrandingProfile);

router.route('/check-reputation').post(protect, checkReputation);
router.route('/research-updates').post(protect, researchUpdates);
router.route('/audit-call').post(protect, resolveTenant, auditCall);
router.route('/audit-pending').post(protect, resolveTenant, auditPendingCalls);
router.route('/jurisdiction-rules').put(protect, saveJurisdictionRules);


// New routes for phone pool management
router.route('/phone-pool/verify').post(protect, verifyPhoneNumbers);
router.route('/phone-pool/assign').post(protect, assignPhoneNumbersToPool);
router.route('/number-pools').post(protect, createNumberPool);
router.route('/state-counts').get(protect, resolveTenant, getStateCounts);
router.route('/state-toggle').post(protect, resolveTenant, toggleStateStatus);

module.exports = router;