const express = require('express');
const invoicesController = require('../controllers/invoices.controller');
const authenticate = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');

const router = express.Router();

router.use(authenticate);

// Role-specific convenience routes (must come before /:id)
router.get('/customer', authorizeRoles('customer'), invoicesController.getCustomerInvoices);
router.get('/landlord', authorizeRoles('landlord'), invoicesController.getLandlordInvoices);

// Role-aware list & create
router.get('/', invoicesController.listInvoices);
router.post(
  '/',
  authorizeRoles('customer', 'landlord', 'admin'),
  invoicesController.createInvoice
);

// Single invoice read & status update
router.get('/:id', invoicesController.getInvoiceById);
router.patch(
  '/:id',
  authorizeRoles('customer', 'landlord', 'admin'),
  invoicesController.updateInvoice
);

module.exports = router;
