const express = require('express');
const { 
    getComplianceData, 
    getBrandingProfiles, 
    checkReputation, 
    researchUpdates, 
    auditCall,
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
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.route('/').get(protect, getComplianceData);

// Branding Profiles
router.route('/branding-profiles')
    .get(protect, getBrandingProfiles)
    .post(protect, createBrandingProfile);

router.route('/branding-profiles/:id')
    .put(protect, updateBrandingProfile)
    .delete(protect, deleteBrandingProfile);

router.route('/check-reputation').post(protect, checkReputation);
router.route('/research-updates').post(protect, researchUpdates);
router.route('/audit-call').post(protect, auditCall);
router.route('/jurisdiction-rules').put(protect, saveJurisdictionRules);


// New routes for phone pool management
router.route('/phone-pool/verify').post(protect, verifyPhoneNumbers);
router.route('/phone-pool/assign').post(protect, assignPhoneNumbersToPool);
router.route('/number-pools').post(protect, createNumberPool);
router.route('/state-counts').get(protect, getStateCounts);
router.route('/state-toggle').post(protect, toggleStateStatus);

module.exports = router;