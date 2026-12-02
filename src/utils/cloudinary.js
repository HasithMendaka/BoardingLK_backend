const { v2: cloudinary } = require('cloudinary');
const env = require('../config/env');

const ROOMS_FOLDER = 'boardinglk/rooms';

function parseCloudinaryUrl(url) {
  if (!url) return null;
  const match = String(url).trim().match(/^cloudinary:\/\/([^:]+):([^@]+)@([^/?#]+)/i);
  if (!match) return null;
  return {
    api_key: decodeURIComponent(match[1]),
    api_secret: decodeURIComponent(match[2]),
    cloud_name: decodeURIComponent(match[3]),
  };
}

function getCloudinaryCredentials() {
  if (env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET) {
    return {
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
    };
  }
  return parseCloudinaryUrl(env.CLOUDINARY_URL);
}

/**
 * Returns true when Cloudinary credentials are configured in environment variables.
 * @returns {boolean}
 */
function isCloudinaryConfigured() {
  return Boolean(getCloudinaryCredentials());
}

let configured = false;
function ensureConfigured() {
  const creds = getCloudinaryCredentials();
  if (!creds) {
    throw new Error('Cloudinary is not configured.');
  }
  if (!configured) {
    cloudinary.config({
      ...creds,
      secure: true,
    });
    configured = true;
  }
}

/**
 * Uploads an image buffer from multer memoryStorage to Cloudinary.
 * @param {Express.Multer.File} file
 * @returns {Promise<string>} Secure HTTPS Cloudinary URL
 */
function uploadRoomImageBuffer(file) {
  ensureConfigured();
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: ROOMS_FOLDER,
        resource_type: 'image',
      },
      (err, result) => {
        if (err) return reject(err);
        if (!result?.secure_url) {
          return reject(new Error('Cloudinary upload did not return a secure_url.'));
        }
        return resolve(result.secure_url);
      }
    );
    stream.end(file.buffer);
  });
}

/**
 * Extracts the Cloudinary public_id from a res.cloudinary.com image URL.
 * @param {string} imageUrl
 * @returns {string|null}
 */
function extractPublicIdFromUrl(imageUrl) {
  if (!imageUrl || typeof imageUrl !== 'string') return null;
  const match = imageUrl.match(/res\.cloudinary\.com\/[^/]+\/image\/upload\/(?:v\d+\/)?(.+)\.[a-zA-Z0-9]+(?:\?.*)?$/i);
  return match ? match[1] : null;
}

/**
 * Deletes a room image from Cloudinary by its URL (best-effort).
 * @param {string} imageUrl
 * @returns {Promise<void>}
 */
async function deleteCloudinaryImageByUrl(imageUrl) {
  if (!isCloudinaryConfigured()) return;
  const publicId = extractPublicIdFromUrl(imageUrl);
  if (!publicId) return;
  try {
    ensureConfigured();
    await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
  } catch (_err) {
    // Ignore cleanup errors for external assets
  }
}

module.exports = {
  isCloudinaryConfigured,
  uploadRoomImageBuffer,
  extractPublicIdFromUrl,
  deleteCloudinaryImageByUrl,
};
