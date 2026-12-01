// [Hydrogen 4] Platform SuperAdmin Routes (strictly guarded by `protect` + `superadmin`)
'use strict';

const express = require('express');
const router = express.Router();
const { protect, superadmin } = require('../middleware/authMiddleware');
const superAdminCtrl = require('../controllers/superAdminController');
const gatewayCtrl = require('../controllers/gatewayController');

router.use(protect, superadmin);

router.get('/voice-presets', superAdminCtrl.getVoicePresets);
router.get('/metrics',       superAdminCtrl.getMetrics);

// Client Admin & Workspace management
router.get('/tenants',                       superAdminCtrl.listTenants);
router.post('/tenants',                      superAdminCtrl.provisionTenant);
router.delete('/tenants/:id',                superAdminCtrl.deleteTenant);
router.patch('/tenants/:id/suspend',         superAdminCtrl.toggleSuspend);
router.patch('/tenants/:id/hold',            superAdminCtrl.holdService);
router.post('/tenants/:id/reset-password',   superAdminCtrl.resetTenantPassword);
router.post('/tenants/:id/api-key/rotate',   superAdminCtrl.rotateTenantApiKey);
router.patch('/tenants/:id/plan',            superAdminCtrl.updatePlan);
router.patch('/tenants/:id/voice-profile',   superAdminCtrl.updateVoiceProfile);
router.patch('/tenants/:id/billing',         superAdminCtrl.updateBilling);
router.get('/tenants/:id/billing',           gatewayCtrl.getTenantBilling);

// Payment dashboard & invoices
router.get('/payments', superAdminCtrl.getPayments);

// Plan config management
router.get('/plans',       superAdminCtrl.getPlans);
router.put('/plans/:tier', superAdminCtrl.updatePlanConfig);

// Gateway settings (Stripe & PayPal keys)
router.get('/gateway',                         gatewayCtrl.getGatewayConfigs);
router.put('/gateway/:provider',               gatewayCtrl.saveGatewayConfig);
router.post('/gateway/:provider/test',         gatewayCtrl.testGatewayConnection);
router.get('/gateway/:provider/transactions',  gatewayCtrl.getTransactions);

module.exports = router;
