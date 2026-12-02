const roomsService = require('../services/rooms.service');
const boardingHousesService = require('../services/boardingHouses.service');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { parsePositiveInt } = require('../utils/userValidation');

const VALID_ROOM_STATUSES = new Set(['available', 'occupied', 'maintenance']);
const VALID_ROOM_PLAN_STATUSES = new Set(['active', 'inactive']);

function parsePositivePrice(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return null;
  }
  return Math.round(num * 100) / 100;
}

function parseImageIds(body = {}) {
  const raw = body.image_ids !== undefined ? body.image_ids : body.images;
  if (raw === undefined) {
    return { provided: false, imageIds: [] };
  }
  if (!Array.isArray(raw)) {
    return { error: 'image_ids must be an array of positive integer image IDs.' };
  }

  const parsed = [];
  for (const item of raw) {
    const id = parsePositiveInt(item);
    if (!id) {
      return { error: 'Each item in image_ids must be a positive integer.' };
    }
    parsed.push(id);
  }

  return { provided: true, imageIds: [...new Set(parsed)] };
}

/**
 * Checks whether the authenticated user (landlord owner or admin) can manage
 * the target boarding house.
 */
async function authorizeBoardingManagement(req, res, boardingHouse) {
  if (req.user.role === 'admin') {
    return true;
  }

  const ownerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
  if (!ownerId || boardingHouse.owner_id !== ownerId) {
    sendError(
      res,
      403,
      'Forbidden: only the boarding house owner or an admin can manage its rooms.'
    );
    return false;
  }

  return true;
}

/**
 * Resolves room visibility for public vs authenticated landlord/admin readers.
 */
async function canViewNonActiveBoarding(user, ownerId) {
  if (!user) {
    return false;
  }
  if (user.role === 'admin') {
    return true;
  }
  if (user.role === 'landlord') {
    const myOwnerId = await boardingHousesService.getOwnerIdByUserId(user.user_id);
    return myOwnerId === ownerId;
  }
  return false;
}

/**
 * GET /api/rooms
 * Publicly lists rooms in active boarding houses, with filters.
 */
async function listRooms(req, res, next) {
  let boardingId;
  if (req.query.boarding_id !== undefined) {
    boardingId = parsePositiveInt(req.query.boarding_id);
    if (!boardingId) {
      return sendError(res, 400, 'Invalid boarding_id query parameter.');
    }
  }

  const status = req.query.status ? String(req.query.status).trim().toLowerCase() : undefined;
  if (status && !VALID_ROOM_STATUSES.has(status)) {
    return sendError(
      res,
      400,
      "Invalid status filter. Use 'available', 'occupied', or 'maintenance'."
    );
  }

  let minCapacity;
  if (req.query.min_capacity !== undefined) {
    minCapacity = parsePositiveInt(req.query.min_capacity);
    if (!minCapacity) {
      return sendError(res, 400, 'min_capacity must be a positive integer.');
    }
  }

  const roomType = req.query.room_type ? String(req.query.room_type).trim() : undefined;
  const city = req.query.city ? String(req.query.city).trim() : undefined;
  const search = req.query.search ? String(req.query.search).trim() : undefined;
  const mine = String(req.query.mine || '').toLowerCase() === 'true';

  try {
    let boardingStatus = 'active';
    let ownerId;

    if (req.user?.role === 'admin') {
      boardingStatus = undefined;
    } else if (req.user?.role === 'landlord' && mine) {
      ownerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
      if (!ownerId) {
        return sendError(res, 404, 'Landlord profile not found.');
      }
      boardingStatus = undefined;
    }

    const result = await roomsService.queryRooms({
      boardingId,
      boardingStatus,
      ownerId,
      status,
      roomType,
      minCapacity,
      city,
      search,
      page: req.query.page,
      limit: req.query.limit,
    });

    return sendSuccess(res, 200, result, 'Rooms retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/boarding-houses/:boardingId/rooms
 * Lists all rooms under a specific boarding house.
 */
async function listRoomsByBoardingHouse(req, res, next) {
  const boardingId = parsePositiveInt(req.params.boardingId);
  if (!boardingId) {
    return sendError(res, 400, 'Invalid boarding house ID.');
  }

  const status = req.query.status ? String(req.query.status).trim().toLowerCase() : undefined;
  if (status && !VALID_ROOM_STATUSES.has(status)) {
    return sendError(
      res,
      400,
      "Invalid status filter. Use 'available', 'occupied', or 'maintenance'."
    );
  }

  let minCapacity;
  if (req.query.min_capacity !== undefined) {
    minCapacity = parsePositiveInt(req.query.min_capacity);
    if (!minCapacity) {
      return sendError(res, 400, 'min_capacity must be a positive integer.');
    }
  }

  const roomType = req.query.room_type ? String(req.query.room_type).trim() : undefined;

  try {
    const boardingHouse = await boardingHousesService.findBoardingHouseById(boardingId);
    if (!boardingHouse) {
      return sendError(res, 404, 'Boarding house not found.');
    }

    if (
      boardingHouse.status !== 'active' &&
      !(await canViewNonActiveBoarding(req.user, boardingHouse.owner_id))
    ) {
      return sendError(res, 404, 'Boarding house not found.');
    }

    const result = await roomsService.queryRooms({
      boardingId,
      status,
      roomType,
      minCapacity,
      page: req.query.page,
      limit: req.query.limit,
    });

    return sendSuccess(
      res,
      200,
      {
        boarding_house: {
          boarding_id: boardingHouse.boarding_id,
          name: boardingHouse.name,
          city: boardingHouse.city,
          status: boardingHouse.status,
        },
        ...result,
      },
      'Boarding house rooms retrieved successfully'
    );
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/rooms/:id
 * Retrieves a single room with its images and rental plans.
 */
async function getRoomById(req, res, next) {
  const roomId = parsePositiveInt(req.params.id);
  if (!roomId) {
    return sendError(res, 400, 'Invalid room ID.');
  }

  try {
    const room = await roomsService.findRoomById(roomId);
    if (!room) {
      return sendError(res, 404, 'Room not found.');
    }

    if (
      room.boarding_status !== 'active' &&
      !(await canViewNonActiveBoarding(req.user, room.owner_id))
    ) {
      return sendError(res, 404, 'Room not found.');
    }

    return sendSuccess(res, 200, { room }, 'Room retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/boarding-houses/:boardingId/rooms (and POST /api/rooms)
 * Boarding house owner (landlord) or admin creates a room under a boarding house.
 */
async function createRoom(req, res, next) {
  const boardingId = parsePositiveInt(req.params.boardingId || req.body?.boarding_id);
  if (!boardingId) {
    return sendError(res, 400, 'A valid boarding_id is required.');
  }

  const body = req.body || {};
  const roomNumber = typeof body.room_number === 'string' ? body.room_number.trim() : '';
  const roomType = typeof body.room_type === 'string' ? body.room_type.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : null;
  const capacity = body.capacity !== undefined ? parsePositiveInt(body.capacity) : 1;
  const status =
    body.status !== undefined ? String(body.status).trim().toLowerCase() : 'available';

  if (!roomNumber) {
    return sendError(res, 400, 'room_number is required.');
  }
  if (roomNumber.length > 50) {
    return sendError(res, 400, 'room_number cannot exceed 50 characters.');
  }
  if (!roomType) {
    return sendError(res, 400, 'room_type is required.');
  }
  if (roomType.length > 100) {
    return sendError(res, 400, 'room_type cannot exceed 100 characters.');
  }
  if (!capacity) {
    return sendError(res, 400, 'capacity must be a positive integer.');
  }
  if (!VALID_ROOM_STATUSES.has(status)) {
    return sendError(res, 400, "Status must be 'available', 'occupied', or 'maintenance'.");
  }

  const parsedImages = parseImageIds(body);
  if (parsedImages.error) {
    return sendError(res, 400, parsedImages.error);
  }

  try {
    const boardingHouse = await boardingHousesService.findBoardingHouseById(boardingId);
    if (!boardingHouse) {
      return sendError(res, 404, 'Boarding house not found.');
    }

    const allowed = await authorizeBoardingManagement(req, res, boardingHouse);
    if (!allowed) {
      return undefined;
    }

    const room = await roomsService.createRoom({
      boardingId,
      roomNumber,
      roomType,
      capacity,
      description: description || null,
      status,
      imageIds: parsedImages.imageIds,
    });

    return sendSuccess(res, 201, { room }, 'Room created successfully');
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return sendError(res, 409, 'A room with this room_number already exists in this boarding house.');
    }
    if (err.statusCode) {
      return sendError(res, err.statusCode, err.message);
    }
    return next(err);
  }
}

/**
 * PATCH /api/rooms/:id
 * Owning landlord or admin updates a room.
 */
async function updateRoom(req, res, next) {
  const roomId = parsePositiveInt(req.params.id);
  if (!roomId) {
    return sendError(res, 400, 'Invalid room ID.');
  }

  const body = req.body || {};
  const updates = {};

  if (body.room_number !== undefined) {
    const roomNumber = typeof body.room_number === 'string' ? body.room_number.trim() : '';
    if (!roomNumber || roomNumber.length > 50) {
      return sendError(res, 400, 'room_number must be between 1 and 50 characters.');
    }
    updates.room_number = roomNumber;
  }

  if (body.room_type !== undefined) {
    const roomType = typeof body.room_type === 'string' ? body.room_type.trim() : '';
    if (!roomType || roomType.length > 100) {
      return sendError(res, 400, 'room_type must be between 1 and 100 characters.');
    }
    updates.room_type = roomType;
  }

  if (body.capacity !== undefined) {
    const capacity = parsePositiveInt(body.capacity);
    if (!capacity) {
      return sendError(res, 400, 'capacity must be a positive integer.');
    }
    updates.capacity = capacity;
  }

  if (body.description !== undefined) {
    updates.description =
      typeof body.description === 'string' && body.description.trim()
        ? body.description.trim()
        : null;
  }

  if (body.status !== undefined) {
    const status = typeof body.status === 'string' ? body.status.trim().toLowerCase() : '';
    if (!VALID_ROOM_STATUSES.has(status)) {
      return sendError(res, 400, "Status must be 'available', 'occupied', or 'maintenance'.");
    }
    updates.status = status;
  }

  const parsedImages = parseImageIds(body);
  if (parsedImages.error) {
    return sendError(res, 400, parsedImages.error);
  }

  if (Object.keys(updates).length === 0 && !parsedImages.provided) {
    return sendError(res, 400, 'Provide at least one valid field or image_ids to update.');
  }

  try {
    const existing = await roomsService.findRoomById(roomId);
    if (!existing) {
      return sendError(res, 404, 'Room not found.');
    }

    const allowed = await authorizeBoardingManagement(req, res, existing);
    if (!allowed) {
      return undefined;
    }

    const room = await roomsService.updateRoom(
      roomId,
      updates,
      parsedImages.provided ? parsedImages.imageIds : undefined
    );
    return sendSuccess(res, 200, { room }, 'Room updated successfully');
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return sendError(res, 409, 'A room with this room_number already exists in this boarding house.');
    }
    if (err.statusCode) {
      return sendError(res, err.statusCode, err.message);
    }
    return next(err);
  }
}

/**
 * DELETE /api/rooms/:id
 * Owning landlord or admin deletes a room.
 */
async function deleteRoom(req, res, next) {
  const roomId = parsePositiveInt(req.params.id);
  if (!roomId) {
    return sendError(res, 400, 'Invalid room ID.');
  }

  try {
    const existing = await roomsService.findRoomById(roomId);
    if (!existing) {
      return sendError(res, 404, 'Room not found.');
    }

    const allowed = await authorizeBoardingManagement(req, res, existing);
    if (!allowed) {
      return undefined;
    }

    await roomsService.deleteRoomById(roomId);
    return sendSuccess(res, 200, null, 'Room deleted successfully');
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2' || err.code === 'ER_ROW_IS_REFERENCED') {
      return sendError(
        res,
        409,
        'Room has existing bookings and cannot be deleted. Set status to maintenance or occupied instead.'
      );
    }
    return next(err);
  }
}

// ============================================================================
// Room Rental Plans (RoomRentalPlan)
// ============================================================================

/**
 * GET /api/rooms/:roomId/plans
 * Lists rental plans assigned to a room (public sees active plans in active houses).
 */
async function listRoomPlans(req, res, next) {
  const roomId = parsePositiveInt(req.params.roomId);
  if (!roomId) {
    return sendError(res, 400, 'Invalid room ID.');
  }

  const requestedStatus = req.query.status
    ? String(req.query.status).trim().toLowerCase()
    : undefined;
  if (
    requestedStatus &&
    requestedStatus !== 'all' &&
    !VALID_ROOM_PLAN_STATUSES.has(requestedStatus)
  ) {
    return sendError(res, 400, "Invalid status filter. Use 'active', 'inactive', or 'all'.");
  }

  try {
    const room = await roomsService.findRoomById(roomId);
    if (!room) {
      return sendError(res, 404, 'Room not found.');
    }

    const isPrivileged = await canViewNonActiveBoarding(req.user, room.owner_id);
    if (room.boarding_status !== 'active' && !isPrivileged) {
      return sendError(res, 404, 'Room not found.');
    }

    let effectiveStatus = 'active';
    if (isPrivileged) {
      effectiveStatus = requestedStatus === 'all' ? undefined : requestedStatus;
    } else if (requestedStatus && requestedStatus !== 'active') {
      return sendError(res, 403, 'Only the boarding owner or admin can view inactive room plans.');
    }

    const rentalPlans = await roomsService.listRoomRentalPlans(roomId, {
      status: effectiveStatus,
    });

    return sendSuccess(
      res,
      200,
      {
        room_id: room.room_id,
        room_number: room.room_number,
        boarding_id: room.boarding_id,
        rental_plans: rentalPlans,
      },
      'Room rental plans retrieved successfully'
    );
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/rooms/:roomId/plans
 * Owning landlord or admin assigns one or more rental plans with prices to a room.
 * Accepts { plan_id, price, status? } or { plans: [{ plan_id, price, status? }] }.
 */
async function assignRoomPlans(req, res, next) {
  const roomId = parsePositiveInt(req.params.roomId);
  if (!roomId) {
    return sendError(res, 400, 'Invalid room ID.');
  }

  const body = req.body || {};
  const isBatch = Array.isArray(body.plans);
  const rawItems = isBatch ? body.plans : [body];

  if (rawItems.length === 0) {
    return sendError(res, 400, 'Provide at least one rental plan assignment.');
  }

  const normalizedItems = [];
  const seenPlanIds = new Set();

  for (const item of rawItems) {
    const planId = parsePositiveInt(item?.plan_id);
    const price = parsePositivePrice(item?.price);
    const status =
      item?.status !== undefined ? String(item.status).trim().toLowerCase() : 'active';

    if (!planId) {
      return sendError(res, 400, 'Each assignment requires a valid positive integer plan_id.');
    }
    if (!price) {
      return sendError(res, 400, 'Each assignment requires a positive numeric price.');
    }
    if (!VALID_ROOM_PLAN_STATUSES.has(status)) {
      return sendError(res, 400, "Status must be 'active' or 'inactive'.");
    }
    if (seenPlanIds.has(planId)) {
      return sendError(res, 400, `Duplicate plan_id ${planId} in request.`);
    }

    seenPlanIds.add(planId);
    normalizedItems.push({ planId, price, status });
  }

  try {
    const room = await roomsService.findRoomById(roomId);
    if (!room) {
      return sendError(res, 404, 'Room not found.');
    }

    const allowed = await authorizeBoardingManagement(req, res, room);
    if (!allowed) {
      return undefined;
    }

    const planIds = [...seenPlanIds];
    const foundPlans = await roomsService.findRentalPlansWithCategoriesByIds(planIds);
    const planMap = new Map(foundPlans.map((p) => [p.plan_id, p]));

    for (const planId of planIds) {
      const plan = planMap.get(planId);
      if (!plan) {
        return sendError(res, 404, `Rental plan ${planId} not found.`);
      }
      if (plan.plan_status !== 'active' || plan.category_status !== 'active') {
        return sendError(
          res,
          400,
          `Rental plan ${planId} or its category is inactive and cannot be assigned.`
        );
      }
    }

    const created = await roomsService.assignRoomRentalPlans(roomId, normalizedItems);
    const data = isBatch
      ? { room_rental_plans: created }
      : { room_rental_plan: created[0] };

    return sendSuccess(res, 201, data, 'Rental plan(s) assigned to room successfully');
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return sendError(res, 409, 'One or more rental plans are already assigned to this room.');
    }
    return next(err);
  }
}

/**
 * PATCH /api/rooms/:roomId/plans/:roomRentalPlanId
 * Owning landlord or admin updates price, status, or plan_id of a room's rental plan.
 */
async function updateRoomPlan(req, res, next) {
  const roomId = parsePositiveInt(req.params.roomId);
  const roomRentalPlanId = parsePositiveInt(req.params.roomRentalPlanId);
  if (!roomId || !roomRentalPlanId) {
    return sendError(res, 400, 'Invalid room ID or room_rental_plan_id.');
  }

  const body = req.body || {};
  const updates = {};

  if (body.price !== undefined) {
    const price = parsePositivePrice(body.price);
    if (!price) {
      return sendError(res, 400, 'price must be a positive number.');
    }
    updates.price = price;
  }

  if (body.status !== undefined) {
    const status = typeof body.status === 'string' ? body.status.trim().toLowerCase() : '';
    if (!VALID_ROOM_PLAN_STATUSES.has(status)) {
      return sendError(res, 400, "Status must be 'active' or 'inactive'.");
    }
    updates.status = status;
  }

  if (body.plan_id !== undefined) {
    const planId = parsePositiveInt(body.plan_id);
    if (!planId) {
      return sendError(res, 400, 'Invalid plan_id.');
    }
    updates.plan_id = planId;
  }

  if (Object.keys(updates).length === 0) {
    return sendError(res, 400, 'Provide price, status, or plan_id to update.');
  }

  try {
    const room = await roomsService.findRoomById(roomId);
    if (!room) {
      return sendError(res, 404, 'Room not found.');
    }

    const allowed = await authorizeBoardingManagement(req, res, room);
    if (!allowed) {
      return undefined;
    }

    const existing = await roomsService.findRoomRentalPlanById(roomRentalPlanId);
    if (!existing || existing.room_id !== roomId) {
      return sendError(res, 404, 'Room rental plan assignment not found for this room.');
    }

    if (updates.plan_id) {
      const [plan] = await roomsService.findRentalPlansWithCategoriesByIds([updates.plan_id]);
      if (!plan) {
        return sendError(res, 404, `Rental plan ${updates.plan_id} not found.`);
      }
      if (plan.plan_status !== 'active' || plan.category_status !== 'active') {
        return sendError(res, 400, 'Specified rental plan or its category is inactive.');
      }
    }

    const updated = await roomsService.updateRoomRentalPlan(roomRentalPlanId, updates);
    return sendSuccess(
      res,
      200,
      { room_rental_plan: updated },
      'Room rental plan updated successfully'
    );
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return sendError(res, 409, 'This rental plan is already assigned to this room.');
    }
    return next(err);
  }
}

/**
 * DELETE /api/rooms/:roomId/plans/:roomRentalPlanId
 * Owning landlord or admin removes (or ?soft=true deactivates) a rental plan from a room.
 */
async function deleteRoomPlan(req, res, next) {
  const roomId = parsePositiveInt(req.params.roomId);
  const roomRentalPlanId = parsePositiveInt(req.params.roomRentalPlanId);
  if (!roomId || !roomRentalPlanId) {
    return sendError(res, 400, 'Invalid room ID or room_rental_plan_id.');
  }

  const soft = String(req.query.soft || '').toLowerCase() === 'true';

  try {
    const room = await roomsService.findRoomById(roomId);
    if (!room) {
      return sendError(res, 404, 'Room not found.');
    }

    const allowed = await authorizeBoardingManagement(req, res, room);
    if (!allowed) {
      return undefined;
    }

    const existing = await roomsService.findRoomRentalPlanById(roomRentalPlanId);
    if (!existing || existing.room_id !== roomId) {
      return sendError(res, 404, 'Room rental plan assignment not found for this room.');
    }

    await roomsService.deleteRoomRentalPlanById(roomRentalPlanId, { soft });
    const message = soft
      ? 'Room rental plan deactivated successfully'
      : 'Room rental plan removed successfully';

    return sendSuccess(res, 200, null, message);
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2' || err.code === 'ER_ROW_IS_REFERENCED') {
      return sendError(
        res,
        409,
        'This room rental plan has existing bookings and cannot be deleted. Use ?soft=true or set status to inactive.'
      );
    }
    return next(err);
  }
}

/**
 * DELETE /api/rooms/:roomId/images/:imageId
 * Removes an image from a room and deletes its local file.
 */
async function deleteRoomImage(req, res, next) {
  const roomId = parsePositiveInt(req.params.roomId);
  const imageId = parsePositiveInt(req.params.imageId);
  if (!roomId || !imageId) {
    return sendError(res, 400, 'Invalid room ID or image ID.');
  }

  try {
    const room = await roomsService.findRoomById(roomId);
    if (!room) {
      return sendError(res, 404, 'Room not found.');
    }

    const allowed = await authorizeBoardingManagement(req, res, room);
    if (!allowed) {
      return undefined;
    }

    const image = await roomsService.findRoomImageById(imageId);
    if (!image || image.room_id !== roomId) {
      return sendError(res, 404, 'Image not found for this room.');
    }

    await roomsService.deleteRoomImageById(imageId);
    return sendSuccess(res, 200, null, 'Room image deleted successfully');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listRooms,
  listRoomsByBoardingHouse,
  getRoomById,
  createRoom,
  updateRoom,
  deleteRoom,
  deleteRoomImage,
  listRoomPlans,
  assignRoomPlans,
  updateRoomPlan,
  deleteRoomPlan,
};
