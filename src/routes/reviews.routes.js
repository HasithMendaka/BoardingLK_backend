const express = require('express');
const reviewsController = require('../controllers/reviews.controller');
const authenticate = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');

const router = express.Router();

// Public / optionally authenticated review endpoints
router.get('/', reviewsController.getPublicReviews);
router.get('/boarding/:boardingId', authenticate.optional, reviewsController.getReviewsByBoarding);

// Authenticated customer / landlord review endpoints
router.get('/me', authenticate, authorizeRoles('customer'), reviewsController.getMyReviews);
router.post('/', authenticate, authorizeRoles('customer'), reviewsController.createReview);
router.patch(
  '/:id/status',
  authenticate,
  authorizeRoles('landlord'),
  reviewsController.moderateReview
);
router.patch('/:id', authenticate, authorizeRoles('customer'), reviewsController.updateReview);
router.delete(
  '/:id',
  authenticate,
  authorizeRoles('customer', 'admin'),
  reviewsController.deleteReview
);

module.exports = router;
