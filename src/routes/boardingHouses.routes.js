const express = require('express');
const boardingHousesController = require('../controllers/boardingHouses.controller');
const roomsController = require('../controllers/rooms.controller');
const reviewsController = require('../controllers/reviews.controller');
const authenticate = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');

const router = express.Router();

// Public / optionally authenticated read endpoints
router.get('/', authenticate.optional, boardingHousesController.listBoardingHouses);
router.get('/:id', authenticate.optional, boardingHousesController.getBoardingHouseById);

// BoardingHouse write endpoints (Landlord for own properties, Admin for any)
router.post(
  '/',
  authenticate,
  authorizeRoles('landlord', 'admin'),
  boardingHousesController.createBoardingHouse
);
router.patch(
  '/:id',
  authenticate,
  authorizeRoles('landlord', 'admin'),
  boardingHousesController.updateBoardingHouse
);
router.delete(
  '/:id',
  authenticate,
  authorizeRoles('landlord', 'admin'),
  boardingHousesController.deleteBoardingHouse
);

// Nested Room endpoints under a BoardingHouse
router.get('/:boardingId/rooms', authenticate.optional, roomsController.listRoomsByBoardingHouse);
router.post(
  '/:boardingId/rooms',
  authenticate,
  authorizeRoles('landlord', 'admin'),
  roomsController.createRoom
);

// Nested Review endpoints under a BoardingHouse (for dashboard & public)
router.get(
  '/:boardingId/reviews',
  authenticate.optional,
  reviewsController.getReviewsByBoarding
);
router.patch(
  '/:boardingId/reviews/:id/status',
  authenticate,
  authorizeRoles('landlord'),
  reviewsController.moderateReview
);

module.exports = router;
