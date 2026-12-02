const express = require('express');
const faqsController = require('../controllers/faqs.controller');
const authenticate = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');

const router = express.Router();

// Public FAQ endpoints (no login required)
router.get('/', authenticate.optional, faqsController.getFaqs);
router.post('/ask', authenticate.optional, faqsController.askFaqQuestion);
router.get('/:id', authenticate.optional, faqsController.getFaqById);

// Landlord/Admin reply via email
router.patch(
  '/:id/reply',
  authenticate,
  authorizeRoles('landlord', 'admin'),
  faqsController.replyToFaqByEmail
);

// Admin-only FAQ management endpoints
router.post('/', authenticate, authorizeRoles('admin'), faqsController.createFaq);
router.patch('/:id', authenticate, authorizeRoles('admin'), faqsController.updateFaq);
router.delete('/:id', authenticate, authorizeRoles('admin'), faqsController.deleteFaq);

module.exports = router;
