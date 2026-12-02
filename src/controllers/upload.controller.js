const roomsService = require('../services/rooms.service');
const boardingHousesService = require('../services/boardingHouses.service');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { parsePositiveInt } = require('../utils/userValidation');
const { isCloudinaryConfigured, uploadRoomImageBuffer } = require('../utils/cloudinary');

function cleanupReqFiles(files = [], uploadedUrls = []) {
  const localUrls = files
    .filter((f) => f && f.filename)
    .map((f) => `/uploads/rooms/${f.filename}`);
  roomsService.removeUploadedFiles([...localUrls, ...uploadedUrls]);
}

function parseCaptions(body = {}, count = 0) {
  let captions = [];

  if (Array.isArray(body.captions)) {
    captions = body.captions;
  } else if (typeof body.captions === 'string') {
    const trimmed = body.captions.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          captions = parsed;
        }
      } catch (_err) {
        captions = [trimmed];
      }
    } else if (trimmed) {
      captions = [trimmed];
    }
  } else if (typeof body.caption === 'string' && body.caption.trim()) {
    captions = Array(count).fill(body.caption.trim());
  }

  return Array.from({ length: count }, (_, idx) => {
    const val = captions[idx];
    return typeof val === 'string' && val.trim() ? val.trim().slice(0, 255) : null;
  });
}

/**
 * POST /api/upload/rooms
 * Uploads 1–10 room images to uploads/rooms/, creates RoomImage rows,
 * and returns image_ids + images (ready to attach during room creation/update).
 */
async function uploadRoomImages(req, res, next) {
  const files = req.files || [];
  if (files.length === 0) {
    return sendError(res, 400, "Please upload at least one image file under the 'images' field.");
  }

  const rawRoomId = req.body?.room_id ?? req.query?.room_id;
  let roomId = null;

  if (rawRoomId !== undefined && rawRoomId !== '') {
    roomId = parsePositiveInt(rawRoomId);
    if (!roomId) {
      cleanupReqFiles(files);
      return sendError(res, 400, 'Invalid room_id.');
    }
  }

  const uploadedUrls = [];

  try {
    if (roomId) {
      const room = await roomsService.findRoomById(roomId);
      if (!room) {
        cleanupReqFiles(files);
        return sendError(res, 404, 'Room not found.');
      }

      if (req.user.role !== 'admin') {
        const ownerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
        if (!ownerId || room.owner_id !== ownerId) {
          cleanupReqFiles(files);
          return sendError(
            res,
            403,
            'Forbidden: only the boarding house owner or admin can upload images for this room.'
          );
        }
      }
    }

    let imageUrls = null;
    if (isCloudinaryConfigured()) {
      imageUrls = await Promise.all(
        files.map(async (file) => {
          const url = await uploadRoomImageBuffer(file);
          uploadedUrls.push(url);
          return url;
        })
      );
    }

    const captions = parseCaptions(req.body, files.length);
    const data = await roomsService.createUploadedRoomImages({
      roomId,
      files,
      imageUrls,
      captions,
    });

    return sendSuccess(res, 201, data, 'Room images uploaded successfully');
  } catch (err) {
    cleanupReqFiles(files, uploadedUrls);
    return next(err);
  }
}

/**
 * DELETE /api/upload/rooms/:imageId
 * Deletes an uploaded RoomImage (unattached or owned by the caller/admin).
 */
async function deleteUploadedImage(req, res, next) {
  const imageId = parsePositiveInt(req.params.imageId);
  if (!imageId) {
    return sendError(res, 400, 'Invalid image ID.');
  }

  try {
    const image = await roomsService.findRoomImageById(imageId);
    if (!image) {
      return sendError(res, 404, 'Image not found.');
    }

    if (image.room_id !== null && req.user.role !== 'admin') {
      const ownerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
      if (!ownerId || image.owner_id !== ownerId) {
        return sendError(res, 403, 'Forbidden: you do not own this room image.');
      }
    }

    await roomsService.deleteRoomImageById(imageId);
    return sendSuccess(res, 200, null, 'Room image deleted successfully');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  uploadRoomImages,
  deleteUploadedImage,
};
