const listingsService = require('../services/listings.service');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { DATE_REGEX, parsePositiveInt } = require('../utils/userValidation');

const VALID_DURATION_TYPES = new Set(['daily', 'weekly', 'monthly']);
const VALID_SORTS = new Set(['price_asc', 'price_desc', 'rating_desc', 'newest']);
const VALID_FILTER_GENDERS = new Set(['male', 'female']);

function parseGenderFilter(rawGender) {
  if (rawGender === undefined || rawGender === '') {
    return { gender: undefined };
  }
  const normalized = String(rawGender).trim().toLowerCase();
  if (!VALID_FILTER_GENDERS.has(normalized)) {
    return { error: "gender filter must be either 'male' or 'female'." };
  }
  return { gender: normalized };
}

function isValidCalendarDate(dateStr) {
  if (!DATE_REGEX.test(dateStr)) {
    return false;
  }
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === dateStr;
}

function parseDateRangeQuery(query = {}, { required = false } = {}) {
  const rawCheckIn = query.check_in ?? query.check_in_date;
  const rawCheckOut = query.check_out ?? query.check_out_date;

  if (!rawCheckIn && !rawCheckOut) {
    if (required) {
      return { error: 'check_in and check_out dates (YYYY-MM-DD) are required.' };
    }
    return { checkIn: undefined, checkOut: undefined };
  }

  if (!rawCheckIn || !rawCheckOut) {
    return { error: 'Provide both check_in and check_out dates together.' };
  }

  const checkIn = String(rawCheckIn).trim();
  const checkOut = String(rawCheckOut).trim();

  if (!isValidCalendarDate(checkIn) || !isValidCalendarDate(checkOut)) {
    return { error: 'Dates must be valid calendar dates in YYYY-MM-DD format.' };
  }
  if (checkOut <= checkIn) {
    return { error: 'check_out date must be after check_in date.' };
  }

  return { checkIn, checkOut };
}

function parseCategoryIds(query = {}) {
  const ids = [];
  if (query.category_id !== undefined && query.category_id !== '') {
    const id = parsePositiveInt(query.category_id);
    if (!id) {
      return { error: 'Invalid category_id query parameter.' };
    }
    ids.push(id);
  }
  if (query.category_ids !== undefined && query.category_ids !== '') {
    const parts = String(query.category_ids)
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    for (const part of parts) {
      const id = parsePositiveInt(part);
      if (!id) {
        return { error: 'category_ids must be a comma-separated list of positive integers.' };
      }
      ids.push(id);
    }
  }
  return { categoryIds: ids.length > 0 ? [...new Set(ids)] : undefined };
}

function parseNonNegativeNumber(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) {
    return null;
  }
  return num;
}

/**
 * GET /api/listings
 * Public search & filtering by dates, category, rental plan, price, city, capacity, rating.
 */
async function getListings(req, res, next) {
  const dates = parseDateRangeQuery(req.query);
  if (dates.error) {
    return sendError(res, 400, dates.error);
  }

  const categories = parseCategoryIds(req.query);
  if (categories.error) {
    return sendError(res, 400, categories.error);
  }

  let planId;
  if (req.query.plan_id !== undefined && req.query.plan_id !== '') {
    planId = parsePositiveInt(req.query.plan_id);
    if (!planId) {
      return sendError(res, 400, 'Invalid plan_id query parameter.');
    }
  }

  const durationType = req.query.duration_type
    ? String(req.query.duration_type).trim().toLowerCase()
    : undefined;
  if (durationType && !VALID_DURATION_TYPES.has(durationType)) {
    return sendError(res, 400, "Invalid duration_type. Use 'daily', 'weekly', or 'monthly'.");
  }

  let boardingId;
  if (req.query.boarding_id !== undefined && req.query.boarding_id !== '') {
    boardingId = parsePositiveInt(req.query.boarding_id);
    if (!boardingId) {
      return sendError(res, 400, 'Invalid boarding_id query parameter.');
    }
  }

  let minPrice;
  if (req.query.min_price !== undefined && req.query.min_price !== '') {
    minPrice = parseNonNegativeNumber(req.query.min_price);
    if (minPrice === null) {
      return sendError(res, 400, 'min_price must be a non-negative number.');
    }
  }

  let maxPrice;
  if (req.query.max_price !== undefined && req.query.max_price !== '') {
    maxPrice = parseNonNegativeNumber(req.query.max_price);
    if (maxPrice === null) {
      return sendError(res, 400, 'max_price must be a non-negative number.');
    }
  }

  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    return sendError(res, 400, 'min_price cannot be greater than max_price.');
  }

  let minCapacity;
  if (req.query.min_capacity !== undefined && req.query.min_capacity !== '') {
    minCapacity = parsePositiveInt(req.query.min_capacity);
    if (!minCapacity) {
      return sendError(res, 400, 'min_capacity must be a positive integer.');
    }
  }

  let minRating;
  if (req.query.min_rating !== undefined && req.query.min_rating !== '') {
    const r = Number(req.query.min_rating);
    if (!Number.isFinite(r) || r < 1 || r > 5) {
      return sendError(res, 400, 'min_rating must be between 1 and 5.');
    }
    minRating = r;
  }

  const sort = req.query.sort ? String(req.query.sort).trim().toLowerCase() : 'newest';
  if (!VALID_SORTS.has(sort)) {
    return sendError(
      res,
      400,
      "Invalid sort option. Use 'price_asc', 'price_desc', 'rating_desc', or 'newest'."
    );
  }

  const city = req.query.city ? String(req.query.city).trim() : undefined;
  const roomType = req.query.room_type ? String(req.query.room_type).trim() : undefined;
  const search = req.query.search ? String(req.query.search).trim() : undefined;
  const genderFilter = parseGenderFilter(req.query.gender);
  if (genderFilter.error) {
    return sendError(res, 400, genderFilter.error);
  }

  try {
    const result = await listingsService.searchAvailableListings({
      checkIn: dates.checkIn,
      checkOut: dates.checkOut,
      categoryIds: categories.categoryIds,
      planId,
      durationType,
      city,
      boardingId,
      minPrice,
      maxPrice,
      minCapacity,
      roomType,
      gender: genderFilter.gender,
      minRating,
      search,
      sort,
      page: req.query.page,
      limit: req.query.limit,
    });

    return sendSuccess(res, 200, result, 'Listings retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/listings/:id
 * Public boarding house detail with room availability for optional date/category/plan filters.
 */
async function getListingById(req, res, next) {
  const boardingId = parsePositiveInt(req.params.id);
  if (!boardingId) {
    return sendError(res, 400, 'Invalid boarding house ID.');
  }

  const dates = parseDateRangeQuery(req.query);
  if (dates.error) {
    return sendError(res, 400, dates.error);
  }

  const categories = parseCategoryIds(req.query);
  if (categories.error) {
    return sendError(res, 400, categories.error);
  }

  let planId;
  if (req.query.plan_id !== undefined && req.query.plan_id !== '') {
    planId = parsePositiveInt(req.query.plan_id);
    if (!planId) {
      return sendError(res, 400, 'Invalid plan_id query parameter.');
    }
  }

  const durationType = req.query.duration_type
    ? String(req.query.duration_type).trim().toLowerCase()
    : undefined;
  if (durationType && !VALID_DURATION_TYPES.has(durationType)) {
    return sendError(res, 400, "Invalid duration_type. Use 'daily', 'weekly', or 'monthly'.");
  }

  const genderFilter = parseGenderFilter(req.query.gender);
  if (genderFilter.error) {
    return sendError(res, 400, genderFilter.error);
  }

  try {
    const data = await listingsService.getBoardingHouseListingById(boardingId, {
      checkIn: dates.checkIn,
      checkOut: dates.checkOut,
      categoryIds: categories.categoryIds,
      planId,
      durationType,
      gender: genderFilter.gender,
    });

    if (!data) {
      return sendError(res, 404, 'Boarding house not found.');
    }

    return sendSuccess(res, 200, data, 'Listing details retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/listings/rooms/:roomId/availability
 * Checks whether a specific room is available for a given check_in & check_out range.
 */
async function checkRoomAvailability(req, res, next) {
  const roomId = parsePositiveInt(req.params.roomId);
  if (!roomId) {
    return sendError(res, 400, 'Invalid room ID.');
  }

  const dates = parseDateRangeQuery(req.query, { required: true });
  if (dates.error) {
    return sendError(res, 400, dates.error);
  }

  const genderFilter = parseGenderFilter(req.query.gender);
  if (genderFilter.error) {
    return sendError(res, 400, genderFilter.error);
  }

  try {
    const availability = await listingsService.checkRoomAvailability(
      roomId,
      dates.checkIn,
      dates.checkOut,
      { gender: genderFilter.gender }
    );
    if (!availability) {
      return sendError(res, 404, 'Room not found.');
    }

    return sendSuccess(res, 200, availability, 'Room availability checked successfully');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getListings,
  getListingById,
  checkRoomAvailability,
};
