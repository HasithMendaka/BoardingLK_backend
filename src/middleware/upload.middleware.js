const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { isCloudinaryConfigured } = require('../utils/cloudinary');

const ROOMS_UPLOAD_DIR = path.resolve(__dirname, '../../uploads/rooms');

const diskStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    if (!fs.existsSync(ROOMS_UPLOAD_DIR)) {
      fs.mkdirSync(ROOMS_UPLOAD_DIR, { recursive: true });
    }
    cb(null, ROOMS_UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeBase = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40);
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${safeBase || 'room'}-${uniqueSuffix}${ext}`);
  },
});

const storage = isCloudinaryConfigured() ? multer.memoryStorage() : diskStorage;

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

function imageFileFilter(_req, file, cb) {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    const error = new Error('Only JPEG, PNG, WEBP, and GIF image files are allowed.');
    error.statusCode = 400;
    return cb(error, false);
  }
  return cb(null, true);
}

const uploadRoomImages = multer({
  storage,
  fileFilter: imageFileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB per image
  },
});

module.exports = {
  uploadRoomImages,
  ROOMS_UPLOAD_DIR,
};
