const express = require('express');
const adminController = require('../controllers/admin.controller');
const authenticate = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');

const router = express.Router();

router.use(authenticate, authorizeRoles('admin'));

router.get('/stats', adminController.getDashboardStats);
router.get('/users', adminController.getUsers);
router.patch('/users/:id/status', adminController.updateUserStatus);
router.get('/boarding-houses/pending', adminController.getPendingBoardingHouses);
router.patch('/boarding-houses/:id/status', adminController.updateBoardingHouseStatus);
router.get('/web-reviews', adminController.getWebReviews);
router.get('/web-reviews/pending', adminController.getPendingWebReviews);
router.patch('/web-reviews/:id/status', adminController.updateWebReviewStatus);
router.get('/faqs', adminController.getFaqs);
router.post('/faqs', adminController.createFaq);
router.patch('/faqs/:id', adminController.updateFaq);
router.delete('/faqs/:id', adminController.deleteFaq);

module.exports = router;
