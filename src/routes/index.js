const express = require('express');
const { testConnection } = require('../config/db');

const authRoutes = require('./auth.routes');
const usersRoutes = require('./users.routes');
const boardingHousesRoutes = require('./boardingHouses.routes');
const roomsRoutes = require('./rooms.routes');
const roomRentalPlansRoutes = require('./roomRentalPlans.routes');
const listingsRoutes = require('./listings.routes');
const bookingsRoutes = require('./bookings.routes');
const invoicesRoutes = require('./invoices.routes');
const reviewsRoutes = require('./reviews.routes');
const webReviewsRoutes = require('./webReviews.routes');
const faqsRoutes = require('./faqs.routes');
const landlordRoutes = require('./landlord.routes');
const alertsRoutes = require('./alerts.routes');
const plansRoutes = require('./plans.routes');
const adminRoutes = require('./admin.routes');
const uploadRoutes = require('./upload.routes');

const router = express.Router();

router.get('/health', async (_req, res) => {
  try {
    await testConnection();
    return res.status(200).json({
      success: true,
      database: 'connected',
    });
  } catch (err) {
    return res.status(503).json({
      success: false,
      database: 'disconnected',
      error: err.message,
    });
  }
});

router.use('/auth', authRoutes);
router.use('/users', usersRoutes);
router.use('/boarding-houses', boardingHousesRoutes);
router.use('/rooms', roomsRoutes);
router.use('/room-rental-plans', roomRentalPlansRoutes);
router.use('/listings', listingsRoutes);
router.use('/bookings', bookingsRoutes);
router.use('/invoices', invoicesRoutes);
router.use('/reviews', reviewsRoutes);
router.use('/web-reviews', webReviewsRoutes);
router.use('/faqs', faqsRoutes);
router.use('/landlord', landlordRoutes);
router.use('/alerts', alertsRoutes);
router.use('/', plansRoutes);
router.use('/admin', adminRoutes);
router.use('/upload', uploadRoutes);

module.exports = router;
