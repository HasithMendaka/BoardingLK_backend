const express = require('express');
const landlordController = require('../controllers/landlord.controller');
const invoicesController = require('../controllers/invoices.controller');
const reviewsController = require('../controllers/reviews.controller');
const faqsController = require('../controllers/faqs.controller');
const authenticate = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');

const router = express.Router();

router.use(authenticate, authorizeRoles('landlord'));

router.get('/boarding-houses', landlordController.getMyBoardingHouses);
router.post('/boarding-houses', landlordController.createBoardingHouse);
router.patch('/boarding-houses/:id', landlordController.updateBoardingHouse);
router.post('/boarding-houses/:boardingId/rooms', landlordController.createRoom);
router.patch('/rooms/:roomId', landlordController.updateRoom);
router.post('/rooms/:roomId/plans', landlordController.assignRoomPlan);
router.get('/bookings', landlordController.getLandlordBookings);
router.patch('/bookings/:bookingId', landlordController.updateBookingStatus);
router.get('/invoices', invoicesController.getLandlordInvoices);
router.get('/reviews', reviewsController.getLandlordReviews);
router.patch('/reviews/:id/status', reviewsController.moderateReview);
router.get('/faqs', faqsController.getLandlordFaqs);
router.patch('/faqs/:id/reply', faqsController.replyToFaqByEmail);

module.exports = router;
