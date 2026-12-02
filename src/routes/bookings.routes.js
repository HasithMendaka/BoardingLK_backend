const express = require('express');
const bookingsController = require('../controllers/bookings.controller');
const invoicesController = require('../controllers/invoices.controller');
const authenticate = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');

const router = express.Router();

router.use(authenticate);

router.post('/', authorizeRoles('customer'), bookingsController.createBooking);
router.get('/', authorizeRoles('customer'), bookingsController.getMyBookings);
router.get('/:id', bookingsController.getBookingById);
router.patch('/:id/cancel', authorizeRoles('customer'), bookingsController.cancelBooking);

// Booking-scoped invoice endpoints (uses :id as booking_id)
router.get('/:id/invoice', invoicesController.getInvoicesByBooking);
router.post(
  '/:id/invoice',
  authorizeRoles('customer', 'landlord', 'admin'),
  invoicesController.createInvoice
);

module.exports = router;
