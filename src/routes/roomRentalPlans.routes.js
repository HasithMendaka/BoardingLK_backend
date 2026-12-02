const express = require('express');
const roomRentalPlansController = require('../controllers/roomRentalPlans.controller');
const authenticate = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');

const router = express.Router();

// Public / optionally authenticated read endpoints
router.get('/', authenticate.optional, roomRentalPlansController.listRoomRentalPlans);
router.get('/:id', authenticate.optional, roomRentalPlansController.getRoomRentalPlanById);

// Write endpoints (owning Landlord or Admin)
router.post(
  '/',
  authenticate,
  authorizeRoles('landlord', 'admin'),
  roomRentalPlansController.assignRoomsToPlan
);
router.put(
  '/:id',
  authenticate,
  authorizeRoles('landlord', 'admin'),
  roomRentalPlansController.updateRoomRentalPlanById
);
router.patch(
  '/:id',
  authenticate,
  authorizeRoles('landlord', 'admin'),
  roomRentalPlansController.updateRoomRentalPlanById
);
router.delete(
  '/:id',
  authenticate,
  authorizeRoles('landlord', 'admin'),
  roomRentalPlansController.deleteRoomRentalPlanById
);

module.exports = router;
