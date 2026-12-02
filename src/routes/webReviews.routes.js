const express = require('express');
const webReviewsController = require('../controllers/webReviews.controller');
const authenticate = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');

const router = express.Router();

// Any logged-in user (customer, landlord, admin) views their own web reviews
// Note: must be registered before /:id so 'me' is not treated as a review ID
router.get('/me', authenticate, webReviewsController.getMyWebReviews);

// Public endpoints (no login required; guests see approved reviews)
router.get('/', authenticate.optional, webReviewsController.getPublicWebReviews);
router.get('/:id', authenticate.optional, webReviewsController.getWebReviewById);

// Authenticated users (customer, landlord, admin) can submit/edit/delete web reviews
router.post('/', authenticate, webReviewsController.createWebReview);
router.patch('/:id', authenticate, webReviewsController.updateWebReview);
router.delete('/:id', authenticate, webReviewsController.deleteWebReview);

// Admin moderation alias (primary moderation endpoints also mounted under /api/admin/web-reviews)
router.patch('/:id/status', authenticate, authorizeRoles('admin'), webReviewsController.moderateWebReview);

module.exports = router;
