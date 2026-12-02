const roomsService = require('../services/rooms.service');
const plansService = require('../services/plans.service');
const boardingHousesService = require('../services/boardingHouses.service');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { parsePositiveInt } = require('../utils/userValidation');

const VALID_STATUSES = new Set(['active', 'inactive']);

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

function parseRoomAssignmentsPayload(body = {}) {
  if (Array.isArray(body.rooms)) {
    if (body.rooms.length === 0) {
      return { error: 'rooms array must contain at least one item.' };
    }
    return { isBatch: true, items: body.rooms };
  }

  if (Array.isArray(body.room_ids)) {
    if (body.room_ids.length === 0) {
      return { error: 'room_ids array must contain at least one room ID.' };
    }
    return {
      isBatch: true,
      items: body.room_ids.map((roomId) => ({
        room_id: roomId,
        price: body.price,
        status: body.status,
      })),
    };
  }

  return {
    isBatch: false,
    items: [{ room_id: body.room_id, price: body.price, status: body.status }],
  };
}

async function resolveScopeForListing(req, res) {
  const requestedStatus = req.query.status
    ? String(req.query.status).trim().toLowerCase()
    : undefined;
  if (requestedStatus && requestedStatus !== 'all' && !VALID_STATUSES.has(requestedStatus)) {
    sendError(res, 400, "Invalid status filter. Use 'active', 'inactive', or 'all'.");
    return { invalid: true };
  }

  const mine = String(req.query.mine || '').toLowerCase() === 'true';

  if (req.user?.role === 'admin') {
    return {
      status: requestedStatus === 'all' ? undefined : requestedStatus,
      boardingStatus: undefined,
      ownerId: undefined,
    };
  }

  if (req.user?.role === 'landlord' && mine) {
    const ownerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
    if (!ownerId) {
      sendError(res, 404, 'Landlord profile not found.');
      return { invalid: true };
    }
    return {
      status: requestedStatus === 'all' ? undefined : requestedStatus,
      boardingStatus: undefined,
      ownerId,
    };
  }

  if (requestedStatus && requestedStatus !== 'active') {
    sendError(
      res,
      403,
      'Only admins or the owning landlord (?mine=true) can view inactive room plans.'
    );
    return { invalid: true };
  }

  return {
    status: 'active',
    boardingStatus: 'active',
    ownerId: undefined,
  };
}

/**
 * GET /api/plans/:planId/rooms
 * Lists rooms assigned to a specific rental plan.
 */
async function listPlanRooms(req, res, next) {
  const planId = parsePositiveInt(req.params.planId);
  if (!planId) {
    return sendError(res, 400, 'Invalid rental plan ID.');
  }

  let boardingId;
  if (req.query.boarding_id !== undefined) {
    boardingId = parsePositiveInt(req.query.boarding_id);
    if (!boardingId) {
      return sendError(res, 400, 'Invalid boarding_id query parameter.');
    }
  }

  try {
    const plan = await plansService.findPlanById(planId);
    if (
      !plan ||
      ((plan.status !== 'active' || plan.category_status !== 'active') &&
        req.user?.role !== 'admin')
    ) {
      return sendError(res, 404, 'Rental plan not found.');
    }

    const scope = await resolveScopeForListing(req, res);
    if (scope.invalid) {
      return undefined;
    }

    const result = await roomsService.queryRoomRentalPlans({
      planId,
      boardingId,
      ownerId: scope.ownerId,
      boardingStatus: scope.boardingStatus,
      status: scope.status,
      page: req.query.page,
      limit: req.query.limit,
    });

    return sendSuccess(
      res,
      200,
      { plan, ...result },
      'Rooms assigned to rental plan retrieved successfully'
    );
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/plans/:planId/rooms  AND  POST /api/room-rental-plans
 * Assigns one or multiple rooms with prices to a rental plan.
 * Supports:
 * - { room_id, price, status? }
 * - { room_ids: [1, 2], price, status? }
 * - { rooms: [{ room_id, price, status? }] }
 */
async function assignRoomsToPlan(req, res, next) {
  const planId = parsePositiveInt(req.params.planId || req.body?.plan_id);
  if (!planId) {
    return sendError(res, 400, 'A valid plan_id is required.');
  }

  const parsed = parseRoomAssignmentsPayload(req.body);
  if (parsed.error) {
    return sendError(res, 400, parsed.error);
  }

  const normalized = [];
  const seenRoomIds = new Set();

  for (const item of parsed.items) {
    const roomId = parsePositiveInt(item?.room_id);
    const price = parsePositivePrice(item?.price);
    const status =
      item?.status !== undefined ? String(item.status).trim().toLowerCase() : 'active';

    if (!roomId) {
      return sendError(res, 400, 'Each assignment requires a valid positive integer room_id.');
    }
    if (!price) {
      return sendError(res, 400, 'Each assignment requires a positive numeric price.');
    }
    if (!VALID_STATUSES.has(status)) {
      return sendError(res, 400, "Status must be 'active' or 'inactive'.");
    }
    if (seenRoomIds.has(roomId)) {
      return sendError(res, 400, `Duplicate room_id ${roomId} in request.`);
    }

    seenRoomIds.add(roomId);
    normalized.push({ roomId, planId, price, status });
  }

  try {
    const [plan] = await roomsService.findRentalPlansWithCategoriesByIds([planId]);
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

    const roomIds = [...seenRoomIds];
    const foundRooms = await roomsService.findRoomsWithOwnersByIds(roomIds);
    const roomMap = new Map(foundRooms.map((r) => [r.room_id, r]));

    for (const roomId of roomIds) {
      if (!roomMap.has(roomId)) {
        return sendError(res, 404, `Room ${roomId} not found.`);
      }
    }

    if (req.user.role !== 'admin') {
      const ownerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
      if (!ownerId) {
        return sendError(res, 404, 'Landlord profile not found.');
      }
      const unownedRoom = foundRooms.find((r) => r.owner_id !== ownerId);
      if (unownedRoom) {
        return sendError(
          res,
          403,
          `Forbidden: you do not own room ${unownedRoom.room_id}.`
        );
      }
    }

    const created = await roomsService.createRoomRentalPlanAssignments(normalized);
    const data = parsed.isBatch
      ? { room_rental_plans: created }
      : { room_rental_plan: created[0] };

    return sendSuccess(res, 201, data, 'Room(s) assigned to rental plan successfully');
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return sendError(res, 409, 'One or more rooms are already assigned to this rental plan.');
    }
    return next(err);
  }
}

/**
 * GET /api/room-rental-plans
 */
async function listRoomRentalPlans(req, res, next) {
  const filters = {};
  for (const [param, key] of [
    ['room_id', 'roomId'],
    ['plan_id', 'planId'],
    ['boarding_id', 'boardingId'],
  ]) {
    if (req.query[param] !== undefined) {
      const val = parsePositiveInt(req.query[param]);
      if (!val) {
        return sendError(res, 400, `Invalid ${param} query parameter.`);
      }
      filters[key] = val;
    }
  }

  try {
    const scope = await resolveScopeForListing(req, res);
    if (scope.invalid) {
      return undefined;
    }

    const result = await roomsService.queryRoomRentalPlans({
      ...filters,
      ownerId: scope.ownerId,
      boardingStatus: scope.boardingStatus,
      status: scope.status,
      page: req.query.page,
      limit: req.query.limit,
    });

    return sendSuccess(res, 200, result, 'Room rental plans retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/room-rental-plans/:id
 */
async function getRoomRentalPlanById(req, res, next) {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return sendError(res, 400, 'Invalid room_rental_plan_id.');
  }

  try {
    const item = await roomsService.findRoomRentalPlanById(id);
    if (!item) {
      return sendError(res, 404, 'Room rental plan assignment not found.');
    }

    if (item.boarding_status !== 'active' || item.status !== 'active') {
      if (!req.user) {
        return sendError(res, 404, 'Room rental plan assignment not found.');
      }
      if (req.user.role === 'landlord') {
        const ownerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
        if (item.owner_id !== ownerId) {
          return sendError(res, 404, 'Room rental plan assignment not found.');
        }
      } else if (req.user.role !== 'admin') {
        return sendError(res, 404, 'Room rental plan assignment not found.');
      }
    }

    return sendSuccess(
      res,
      200,
      { room_rental_plan: item },
      'Room rental plan retrieved successfully'
    );
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH / PUT /api/room-rental-plans/:id
 */
async function updateRoomRentalPlanById(req, res, next) {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return sendError(res, 400, 'Invalid room_rental_plan_id.');
  }

  const body = req.body || {};
  const updates = {};

  if (body.room_id !== undefined) {
    const roomId = parsePositiveInt(body.room_id);
    if (!roomId) {
      return sendError(res, 400, 'Invalid room_id.');
    }
    updates.room_id = roomId;
  }

  if (body.plan_id !== undefined) {
    const planId = parsePositiveInt(body.plan_id);
    if (!planId) {
      return sendError(res, 400, 'Invalid plan_id.');
    }
    updates.plan_id = planId;
  }

  if (body.price !== undefined) {
    const price = parsePositivePrice(body.price);
    if (!price) {
      return sendError(res, 400, 'price must be a positive number.');
    }
    updates.price = price;
  }

  if (body.status !== undefined) {
    const status = typeof body.status === 'string' ? body.status.trim().toLowerCase() : '';
    if (!VALID_STATUSES.has(status)) {
      return sendError(res, 400, "Status must be 'active' or 'inactive'.");
    }
    updates.status = status;
  }

  if (Object.keys(updates).length === 0) {
    return sendError(res, 400, 'Provide room_id, plan_id, price, or status to update.');
  }

  try {
    const existing = await roomsService.findRoomRentalPlanById(id);
    if (!existing) {
      return sendError(res, 404, 'Room rental plan assignment not found.');
    }

    let ownerId = null;
    if (req.user.role !== 'admin') {
      ownerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
      if (!ownerId || existing.owner_id !== ownerId) {
        return sendError(res, 403, 'Forbidden: you do not own this room rental plan.');
      }
    }

    if (updates.room_id) {
      const [newRoom] = await roomsService.findRoomsWithOwnersByIds([updates.room_id]);
      if (!newRoom) {
        return sendError(res, 404, `Room ${updates.room_id} not found.`);
      }
      if (req.user.role !== 'admin' && newRoom.owner_id !== ownerId) {
        return sendError(res, 403, `Forbidden: you do not own room ${updates.room_id}.`);
      }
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

    const updated = await roomsService.updateRoomRentalPlan(id, updates);
    return sendSuccess(
      res,
      200,
      { room_rental_plan: updated },
      'Room rental plan updated successfully'
    );
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return sendError(res, 409, 'This room is already assigned to the specified rental plan.');
    }
    return next(err);
  }
}

/**
 * DELETE /api/room-rental-plans/:id
 */
async function deleteRoomRentalPlanById(req, res, next) {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return sendError(res, 400, 'Invalid room_rental_plan_id.');
  }

  const soft = String(req.query.soft || '').toLowerCase() === 'true';

  try {
    const existing = await roomsService.findRoomRentalPlanById(id);
    if (!existing) {
      return sendError(res, 404, 'Room rental plan assignment not found.');
    }

    if (req.user.role !== 'admin') {
      const ownerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
      if (!ownerId || existing.owner_id !== ownerId) {
        return sendError(res, 403, 'Forbidden: you do not own this room rental plan.');
      }
    }

    await roomsService.deleteRoomRentalPlanById(id, { soft });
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

module.exports = {
  listPlanRooms,
  assignRoomsToPlan,
  listRoomRentalPlans,
  getRoomRentalPlanById,
  updateRoomRentalPlanById,
  deleteRoomRentalPlanById,
};
