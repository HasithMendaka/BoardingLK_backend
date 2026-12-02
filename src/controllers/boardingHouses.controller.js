const boardingHousesService = require('../services/boardingHouses.service');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { parsePositiveInt } = require('../utils/userValidation');

const VALID_BOARDING_STATUSES = new Set(['active', 'inactive', 'pending']);

/**
 * Verifies that an authenticated landlord owns the target boarding house,
 * or allows admin access unconditionally.
 */
async function authorizeBoardingAccess(req, res, boardingHouse) {
  if (req.user.role === 'admin') {
    return true;
  }

  const ownerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
  if (!ownerId || boardingHouse.owner_id !== ownerId) {
    sendError(res, 403, 'Forbidden: you do not have permission to manage this boarding house.');
    return false;
  }

  return true;
}

/**
 * GET /api/boarding-houses
 * Publicly lists active boarding houses; authenticated admins/landlords with ?mine=true
 * can view pending/inactive houses within their scope.
 */
async function listBoardingHouses(req, res, next) {
  const city = req.query.city ? String(req.query.city).trim() : undefined;
  const search = req.query.search ? String(req.query.search).trim() : undefined;
  const mine = String(req.query.mine || '').toLowerCase() === 'true';

  let ownerId;
  if (req.query.owner_id !== undefined) {
    ownerId = parsePositiveInt(req.query.owner_id);
    if (!ownerId) {
      return sendError(res, 400, 'Invalid owner_id query parameter.');
    }
  }

  let requestedStatus = req.query.status
    ? String(req.query.status).trim().toLowerCase()
    : undefined;
  if (
    requestedStatus &&
    requestedStatus !== 'all' &&
    !VALID_BOARDING_STATUSES.has(requestedStatus)
  ) {
    return sendError(
      res,
      400,
      "Invalid status filter. Use 'active', 'inactive', 'pending', or 'all'."
    );
  }

  try {
    let effectiveStatus = 'active';

    if (req.user?.role === 'admin') {
      effectiveStatus = requestedStatus === 'all' ? undefined : requestedStatus;
    } else if (req.user?.role === 'landlord' && mine) {
      const myOwnerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
      if (!myOwnerId) {
        return sendError(res, 404, 'Landlord profile not found.');
      }
      ownerId = myOwnerId;
      effectiveStatus = requestedStatus === 'all' ? undefined : requestedStatus;
    } else if (requestedStatus && requestedStatus !== 'active') {
      return sendError(res, 403, 'Only admins or the owning landlord (?mine=true) can filter non-active boarding houses.');
    }

    const result = await boardingHousesService.queryBoardingHouses({
      ownerId,
      status: effectiveStatus,
      city,
      search,
      page: req.query.page,
      limit: req.query.limit,
    });

    return sendSuccess(res, 200, result, 'Boarding houses retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/boarding-houses/:id
 * Publicly retrieves an active boarding house; owning landlord or admin can view any status.
 */
async function getBoardingHouseById(req, res, next) {
  const boardingId = parsePositiveInt(req.params.id);
  if (!boardingId) {
    return sendError(res, 400, 'Invalid boarding house ID.');
  }

  try {
    const boardingHouse = await boardingHousesService.findBoardingHouseById(boardingId);
    if (!boardingHouse) {
      return sendError(res, 404, 'Boarding house not found.');
    }

    if (boardingHouse.status !== 'active') {
      if (!req.user) {
        return sendError(res, 404, 'Boarding house not found.');
      }

      if (req.user.role === 'landlord') {
        const myOwnerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
        if (boardingHouse.owner_id !== myOwnerId) {
          return sendError(res, 404, 'Boarding house not found.');
        }
      } else if (req.user.role !== 'admin') {
        return sendError(res, 404, 'Boarding house not found.');
      }
    }

    return sendSuccess(
      res,
      200,
      { boarding_house: boardingHouse },
      'Boarding house retrieved successfully'
    );
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/boarding-houses
 * Creates a boarding house (landlord creates own as 'pending'; admin specifies owner_id).
 */
async function createBoardingHouse(req, res, next) {
  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const address = typeof body.address === 'string' ? body.address.trim() : '';
  const city = typeof body.city === 'string' ? body.city.trim() : '';
  const contactNo = typeof body.contact_no === 'string' ? body.contact_no.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : null;

  if (!name) {
    return sendError(res, 400, 'Boarding house name is required.');
  }
  if (name.length > 150) {
    return sendError(res, 400, 'Boarding house name cannot exceed 150 characters.');
  }
  if (!address) {
    return sendError(res, 400, 'Address is required.');
  }
  if (!city) {
    return sendError(res, 400, 'City is required.');
  }
  if (!contactNo) {
    return sendError(res, 400, 'Contact number (contact_no) is required.');
  }

  try {
    let ownerId;
    let initialStatus = 'pending';

    if (req.user.role === 'admin') {
      ownerId = parsePositiveInt(body.owner_id);
      if (!ownerId) {
        return sendError(res, 400, 'A valid owner_id (Landlord ID) is required.');
      }
      const exists = await boardingHousesService.landlordExists(ownerId);
      if (!exists) {
        return sendError(res, 404, 'Specified landlord (owner_id) not found.');
      }
      if (body.status !== undefined) {
        const status = String(body.status).trim().toLowerCase();
        if (!VALID_BOARDING_STATUSES.has(status)) {
          return sendError(res, 400, "Status must be 'active', 'inactive', or 'pending'.");
        }
        initialStatus = status;
      } else {
        initialStatus = 'active';
      }
    } else {
      ownerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
      if (!ownerId) {
        return sendError(res, 404, 'Landlord profile not found.');
      }
    }

    const boardingHouse = await boardingHousesService.createBoardingHouse({
      ownerId,
      name,
      description: description || null,
      address,
      city,
      contactNo,
      status: initialStatus,
    });

    const message =
      initialStatus === 'pending'
        ? 'Boarding house created successfully and is pending admin approval'
        : 'Boarding house created successfully';

    return sendSuccess(res, 201, { boarding_house: boardingHouse }, message);
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/boarding-houses/:id
 * Updates a boarding house (owning landlord or admin).
 */
async function updateBoardingHouse(req, res, next) {
  const boardingId = parsePositiveInt(req.params.id);
  if (!boardingId) {
    return sendError(res, 400, 'Invalid boarding house ID.');
  }

  const body = req.body || {};
  const updates = {};

  for (const field of ['name', 'address', 'city', 'contact_no']) {
    if (body[field] !== undefined) {
      const value = typeof body[field] === 'string' ? body[field].trim() : '';
      if (!value) {
        return sendError(res, 400, `${field} cannot be empty.`);
      }
      updates[field] = value;
    }
  }

  if (updates.name && updates.name.length > 150) {
    return sendError(res, 400, 'Boarding house name cannot exceed 150 characters.');
  }

  if (body.description !== undefined) {
    updates.description =
      typeof body.description === 'string' && body.description.trim()
        ? body.description.trim()
        : null;
  }

  if (body.status !== undefined) {
    const nextStatus = typeof body.status === 'string' ? body.status.trim().toLowerCase() : '';
    if (!VALID_BOARDING_STATUSES.has(nextStatus)) {
      return sendError(res, 400, "Status must be 'active', 'inactive', or 'pending'.");
    }
    updates.status = nextStatus;
  }

  if (body.owner_id !== undefined) {
    if (req.user.role !== 'admin') {
      return sendError(res, 403, 'Only admins can reassign boarding house ownership.');
    }
    const newOwnerId = parsePositiveInt(body.owner_id);
    if (!newOwnerId) {
      return sendError(res, 400, 'Invalid owner_id.');
    }
    updates.owner_id = newOwnerId;
  }

  if (Object.keys(updates).length === 0) {
    return sendError(res, 400, 'Provide at least one valid field to update.');
  }

  try {
    const existing = await boardingHousesService.findBoardingHouseById(boardingId);
    if (!existing) {
      return sendError(res, 404, 'Boarding house not found.');
    }

    const allowed = await authorizeBoardingAccess(req, res, existing);
    if (!allowed) {
      return undefined;
    }

    if (updates.owner_id) {
      const ownerExists = await boardingHousesService.landlordExists(updates.owner_id);
      if (!ownerExists) {
        return sendError(res, 404, 'Specified landlord (owner_id) not found.');
      }
    }

    if (
      req.user.role === 'landlord' &&
      updates.status === 'active' &&
      existing.status === 'pending'
    ) {
      return sendError(
        res,
        403,
        'Pending boarding houses require admin approval before becoming active.'
      );
    }

    const boardingHouse = await boardingHousesService.updateBoardingHouse(boardingId, updates);
    return sendSuccess(
      res,
      200,
      { boarding_house: boardingHouse },
      'Boarding house updated successfully'
    );
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/boarding-houses/:id
 * Deletes (or soft-deactivates with ?soft=true) a boarding house (owning landlord or admin).
 */
async function deleteBoardingHouse(req, res, next) {
  const boardingId = parsePositiveInt(req.params.id);
  if (!boardingId) {
    return sendError(res, 400, 'Invalid boarding house ID.');
  }

  const soft = String(req.query.soft || '').toLowerCase() === 'true';

  try {
    const existing = await boardingHousesService.findBoardingHouseById(boardingId);
    if (!existing) {
      return sendError(res, 404, 'Boarding house not found.');
    }

    const allowed = await authorizeBoardingAccess(req, res, existing);
    if (!allowed) {
      return undefined;
    }

    await boardingHousesService.deleteBoardingHouseById(boardingId, { soft });
    const message = soft
      ? 'Boarding house deactivated successfully'
      : 'Boarding house deleted successfully';

    return sendSuccess(res, 200, null, message);
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2' || err.code === 'ER_ROW_IS_REFERENCED') {
      return sendError(
        res,
        409,
        'Boarding house has rooms with existing bookings and cannot be permanently deleted. Use ?soft=true or set status to inactive.'
      );
    }
    return next(err);
  }
}

/**
 * GET /api/admin/boarding-houses/pending (Admin)
 */
async function getPendingBoardingHouses(req, res, next) {
  const status = req.query.status ? String(req.query.status).trim().toLowerCase() : 'pending';
  if (status !== 'all' && !VALID_BOARDING_STATUSES.has(status)) {
    return sendError(
      res,
      400,
      "Invalid status filter. Use 'pending', 'active', 'inactive', or 'all'."
    );
  }

  const city = req.query.city ? String(req.query.city).trim() : undefined;
  const search = req.query.search ? String(req.query.search).trim() : undefined;

  try {
    const result = await boardingHousesService.queryBoardingHouses({
      status: status === 'all' ? undefined : status,
      city,
      search,
      page: req.query.page,
      limit: req.query.limit,
    });
    return sendSuccess(res, 200, result, 'Boarding houses retrieved for moderation');
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/admin/boarding-houses/:id/status (Admin)
 */
async function updateBoardingHouseStatus(req, res, next) {
  const boardingId = parsePositiveInt(req.params.id);
  if (!boardingId) {
    return sendError(res, 400, 'Invalid boarding house ID.');
  }

  const status = typeof req.body?.status === 'string' ? req.body.status.trim().toLowerCase() : '';
  if (!VALID_BOARDING_STATUSES.has(status)) {
    return sendError(res, 400, "Status must be 'active', 'inactive', or 'pending'.");
  }

  try {
    const boardingHouse = await boardingHousesService.updateBoardingHouseStatus(boardingId, status);
    if (!boardingHouse) {
      return sendError(res, 404, 'Boarding house not found.');
    }

    const message =
      status === 'active'
        ? 'Boarding house approved and activated'
        : `Boarding house status updated to ${status}`;
    return sendSuccess(res, 200, { boarding_house: boardingHouse }, message);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listBoardingHouses,
  getBoardingHouseById,
  createBoardingHouse,
  updateBoardingHouse,
  deleteBoardingHouse,
  getPendingBoardingHouses,
  updateBoardingHouseStatus,
};
