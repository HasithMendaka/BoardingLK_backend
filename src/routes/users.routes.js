const express = require('express');
const usersController = require('../controllers/users.controller');
const authenticate = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');

const router = express.Router();

// Public landlord profile card
router.get('/landlords/:ownerId', usersController.getPublicLandlordProfile);

router.use(authenticate);

// Self-service user profile & account lifecycle routes (must come before /:id)
router.get('/me', usersController.getMyProfile);
router.put('/me', usersController.updateMyProfile);
router.patch('/me', usersController.updateMyProfile);
router.put('/me/password', usersController.changeMyPassword);
router.patch('/me/password', usersController.changeMyPassword);
router.delete('/me', usersController.deactivateMyAccount);

// Admin role-filtered convenience routes (must come before /:id)
router.get('/customers', authorizeRoles('admin'), usersController.listCustomers);
router.get('/landlords', authorizeRoles('admin'), usersController.listLandlords);

// Admin CRUD routes
router.get('/', authorizeRoles('admin'), usersController.listUsers);
router.post('/', authorizeRoles('admin'), usersController.createUser);
router.get('/:id', authorizeRoles('admin'), usersController.getUserById);
router.put('/:id', authorizeRoles('admin'), usersController.updateUser);
router.patch('/:id', authorizeRoles('admin'), usersController.updateUser);
router.put('/:id/status', authorizeRoles('admin'), usersController.updateUserStatus);
router.patch('/:id/status', authorizeRoles('admin'), usersController.updateUserStatus);
router.patch('/:id/password', authorizeRoles('admin'), usersController.resetUserPassword);
router.delete('/:id', authorizeRoles('admin'), usersController.deleteUser);

module.exports = router;
