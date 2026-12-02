const express = require('express');
const uploadController = require('../controllers/upload.controller');
const authenticate = require('../middleware/auth.middleware');
const authorizeRoles = require('../middleware/role.middleware');
const { uploadRoomImages } = require('../middleware/upload.middleware');

const router = express.Router();

router.post(
  '/rooms',
  authenticate,
  authorizeRoles('landlord', 'admin'),
  uploadRoomImages.array('images', 10),
  uploadController.uploadRoomImages
);

router.delete(
  '/rooms/:imageId',
  authenticate,
  authorizeRoles('landlord', 'admin'),
  uploadController.deleteUploadedImage
);

module.exports = router;
