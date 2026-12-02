const express = require('express');
const plansController = require('../controllers/plans.controller');
const roomRentalPlansController = require('../controllers/roomRentalPlans.controller');
const authenticate = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');

const router = express.Router();

// Category CRUD (public read for active, admin full CRUD)
router.get('/categories', authenticate.optional, plansController.getCategories);
router.get('/categories/:id', authenticate.optional, plansController.getCategoryById);
router.post('/categories', authenticate, authorizeRoles('admin'), plansController.createCategory);
router.patch('/categories/:id', authenticate, authorizeRoles('admin'), plansController.updateCategory);
router.delete('/categories/:id', authenticate, authorizeRoles('admin'), plansController.deleteCategory);

// RentalPlan CRUD (public read for active, admin full CRUD)
router.get('/plans', authenticate.optional, plansController.getPlans);
router.get('/plans/category/:categoryId', authenticate.optional, plansController.getPlansByCategory);
router.get('/plans/:planId/rooms', authenticate.optional, roomRentalPlansController.listPlanRooms);
router.post(
  '/plans/:planId/rooms',
  authenticate,
  authorizeRoles('landlord', 'admin'),
  roomRentalPlansController.assignRoomsToPlan
);
router.get('/plans/:id', authenticate.optional, plansController.getPlanById);
router.post('/plans', authenticate, authorizeRoles('admin'), plansController.createPlan);
router.patch('/plans/:id', authenticate, authorizeRoles('admin'), plansController.updatePlan);
router.delete('/plans/:id', authenticate, authorizeRoles('admin'), plansController.deletePlan);

module.exports = router;
