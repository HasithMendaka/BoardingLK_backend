const express = require('express');
const roomsController = require('../controllers/rooms.controller');
const authenticate = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');

const router = express.Router();

// Public / optionally authenticated read endpoints
router.get('/', authenticate.optional, roomsController.listRooms);
router.get('/:id', authenticate.optional, roomsController.getRoomById);

// Write endpoints (owning Landlord or Admin)
router.post(
  '/',
  authenticate,
  authorizeRoles('landlord', 'admin'),
  roomsController.createRoom
);
router.patch(
  '/:id',
  authenticate,
  authorizeRoles('landlord', 'admin'),
  roomsController.updateRoom
);
router.delete(
  '/:id',
  authenticate,
  authorizeRoles('landlord', 'admin'),
  roomsController.deleteRoom
);

// Room Rental Plans (assign rental plans with prices to a room)
router.get('/:roomId/plans', authenticate.optional, roomsController.listRoomPlans);
router.post(
  '/:roomId/plans',
  authenticate,
  authorizeRoles('landlord', 'admin'),
  roomsController.assignRoomPlans
);
router.patch(
  '/:roomId/plans/:roomRentalPlanId',
  authenticate,
  authorizeRoles('landlord', 'admin'),
  roomsController.updateRoomPlan
);
router.delete(
  '/:roomId/plans/:roomRentalPlanId',
  authenticate,
  authorizeRoles('landlord', 'admin'),
  roomsController.deleteRoomPlan
);

// Room Images removal
router.delete(
  '/:roomId/images/:imageId',
  authenticate,
  authorizeRoles('landlord', 'admin'),
  roomsController.deleteRoomImage
);

module.exports = router;
