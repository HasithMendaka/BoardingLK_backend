const reviewsService = require('../services/reviews.service');
const boardingHousesService = require('../services/boardingHouses.service');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { parsePositiveInt } = require('../utils/userValidation');

const REVIEWABLE_BOOKING_STATUSES = new Set(['confirmed', 'completed']);
const VALID_REVIEW_STATUSES = new Set(['approved', 'pending', 'hidden']);

function parseRating(value) {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > 5) {
    return null;
  }
  return num;
}

/**
 * GET /api/reviews
 * Publicly lists approved reviews across active boarding houses.
 */
async function getPublicReviews(req, res, next) {
  const boardingId = req.query.boarding_id ? parsePositiveInt(req.query.boarding_id) : undefined;
  if (req.query.boarding_id !== undefined && !boardingId) {
    return sendError(res, 400, 'Invalid boarding_id query parameter.');
  }

  const minRating = req.query.min_rating ? parseRating(req.query.min_rating) : undefined;
  if (req.query.min_rating !== undefined && !minRating) {
    return sendError(res, 400, 'min_rating must be an integer between 1 and 5.');
  }

  try {
    const result = await reviewsService.listPublicReviews({
      boardingId,
      minRating,
      page: req.query.page,
      limit: req.query.limit,
    });
    return sendSuccess(res, 200, result, 'Public reviews retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/reviews/boarding/:boardingId  AND  GET /api/boarding-houses/:boardingId/reviews
 * Public callers see approved reviews + rating summary.
 * The owning landlord can view all statuses (pending/approved/hidden) for their dashboard.
 */
async function getReviewsByBoarding(req, res, next) {
  const boardingId = parsePositiveInt(req.params.boardingId);
  if (!boardingId) {
    return sendError(res, 400, 'Invalid boarding house ID.');
  }

  const requestedStatus = req.query.status
    ? String(req.query.status).trim().toLowerCase()
    : undefined;
  if (
    requestedStatus &&
    requestedStatus !== 'all' &&
    !VALID_REVIEW_STATUSES.has(requestedStatus)
  ) {
    return sendError(
      res,
      400,
      "Invalid status filter. Use 'approved', 'pending', 'hidden', or 'all'."
    );
  }

  try {
    const boarding = await reviewsService.findBoardingHouseBasic(boardingId);
    if (!boarding) {
      return sendError(res, 404, 'Boarding house not found.');
    }

    let isOwningLandlord = false;
    if (req.user?.role === 'landlord') {
      const ownerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
      isOwningLandlord = Boolean(ownerId && boarding.owner_id === ownerId);
    }

    if (boarding.status !== 'active' && !isOwningLandlord && req.user?.role !== 'admin') {
      return sendError(res, 404, 'Boarding house not found.');
    }

    let effectiveStatus = 'approved';
    if (isOwningLandlord) {
      if (requestedStatus) {
        effectiveStatus = requestedStatus === 'all' ? undefined : requestedStatus;
      } else if (req.baseUrl === '/api/boarding-houses') {
        effectiveStatus = undefined; // Boarding house dashboard defaults to all statuses
      }
    } else if (requestedStatus && requestedStatus !== 'approved') {
      return sendError(
        res,
        403,
        'Only the boarding house owner can view non-approved reviews.'
      );
    }

    const result = await reviewsService.getBoardingReviewsWithSummary(boardingId, {
      status: effectiveStatus,
      page: req.query.page,
      limit: req.query.limit,
    });

    if (!isOwningLandlord) {
      delete result.summary.status_counts;
    }

    return sendSuccess(
      res,
      200,
      { boarding, ...result },
      'Boarding house reviews retrieved successfully'
    );
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/reviews/me
 * Lists reviews submitted by the logged-in customer (including pending/hidden).
 */
async function getMyReviews(req, res, next) {
  try {
    const customerId = await reviewsService.getCustomerIdByUserId(req.user.user_id);
    if (!customerId) {
      return sendError(res, 404, 'Customer profile not found.');
    }

    const result = await reviewsService.listReviewsByCustomer(customerId, {
      page: req.query.page,
      limit: req.query.limit,
    });

    return sendSuccess(res, 200, result, 'Your reviews retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/reviews
 * Logged-in customer places a review for one of their confirmed/completed bookings.
 */
async function createReview(req, res, next) {
  const bookingId = parsePositiveInt(req.body?.booking_id);
  const rating = parseRating(req.body?.rating);
  const reviewText =
    typeof req.body?.review_text === 'string' ? req.body.review_text.trim() : null;

  if (!bookingId) {
    return sendError(res, 400, 'A valid booking_id is required.');
  }
  if (!rating) {
    return sendError(res, 400, 'Rating must be an integer between 1 and 5.');
  }
  if (reviewText && reviewText.length > 2000) {
    return sendError(res, 400, 'Review text cannot exceed 2000 characters.');
  }

  let requestedBoardingId;
  if (req.body?.boarding_id !== undefined) {
    requestedBoardingId = parsePositiveInt(req.body.boarding_id);
    if (!requestedBoardingId) {
      return sendError(res, 400, 'Invalid boarding_id.');
    }
  }

  try {
    const customerId = await reviewsService.getCustomerIdByUserId(req.user.user_id);
    if (!customerId) {
      return sendError(res, 404, 'Customer profile not found.');
    }

    const booking = await reviewsService.findBookingWithBoarding(bookingId);
    if (!booking) {
      return sendError(res, 404, 'Booking not found.');
    }
    if (booking.customer_id !== customerId) {
      return sendError(res, 403, 'You can only review your own bookings.');
    }
    if (!REVIEWABLE_BOOKING_STATUSES.has(booking.status)) {
      return sendError(
        res,
        400,
        `Only confirmed or completed bookings can be reviewed (current status: ${booking.status}).`
      );
    }
    if (requestedBoardingId && requestedBoardingId !== booking.boarding_id) {
      return sendError(res, 400, 'boarding_id does not match the specified booking.');
    }

    const review = await reviewsService.createReview({
      customerId,
      boardingId: booking.boarding_id,
      bookingId,
      rating,
      reviewText,
    });

    return sendSuccess(
      res,
      201,
      { review },
      'Review submitted successfully and is pending landlord approval'
    );
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return sendError(res, 409, 'You have already submitted a review for this booking.');
    }
    return next(err);
  }
}

/**
 * PATCH /api/reviews/:id
 * Logged-in customer updates their own review (resets status to pending for landlord approval).
 */
async function updateReview(req, res, next) {
  const reviewId = parsePositiveInt(req.params.id);
  if (!reviewId) {
    return sendError(res, 400, 'Invalid review ID.');
  }

  const hasRating = req.body?.rating !== undefined;
  const hasText = req.body?.review_text !== undefined;
  if (!hasRating && !hasText) {
    return sendError(res, 400, 'Provide rating or review_text to update.');
  }

  let rating;
  if (hasRating) {
    rating = parseRating(req.body.rating);
    if (!rating) {
      return sendError(res, 400, 'Rating must be an integer between 1 and 5.');
    }
  }

  let reviewText;
  if (hasText) {
    reviewText =
      typeof req.body.review_text === 'string' && req.body.review_text.trim()
        ? req.body.review_text.trim()
        : null;
    if (reviewText && reviewText.length > 2000) {
      return sendError(res, 400, 'Review text cannot exceed 2000 characters.');
    }
  }

  try {
    const customerId = await reviewsService.getCustomerIdByUserId(req.user.user_id);
    if (!customerId) {
      return sendError(res, 404, 'Customer profile not found.');
    }

    const existing = await reviewsService.findReviewById(reviewId);
    if (!existing) {
      return sendError(res, 404, 'Review not found.');
    }
    if (existing.customer_id !== customerId) {
      return sendError(res, 403, 'You can only update your own reviews.');
    }

    const review = await reviewsService.updateReviewContent(reviewId, {
      rating,
      reviewText,
    });

    return sendSuccess(
      res,
      200,
      { review },
      'Review updated successfully and queued for landlord approval'
    );
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/reviews/:id
 * Customer deletes their own review, or Admin deletes any review.
 */
async function deleteReview(req, res, next) {
  const reviewId = parsePositiveInt(req.params.id);
  if (!reviewId) {
    return sendError(res, 400, 'Invalid review ID.');
  }

  try {
    const existing = await reviewsService.findReviewById(reviewId);
    if (!existing) {
      return sendError(res, 404, 'Review not found.');
    }

    if (req.user.role === 'customer') {
      const customerId = await reviewsService.getCustomerIdByUserId(req.user.user_id);
      if (!customerId || existing.customer_id !== customerId) {
        return sendError(res, 403, 'You can only delete your own reviews.');
      }
    }

    await reviewsService.deleteReviewById(reviewId);
    return sendSuccess(res, 200, null, 'Review deleted successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/landlord/reviews (Landlord)
 * Lists all reviews across boarding houses owned by the logged-in landlord.
 */
async function getLandlordReviews(req, res, next) {
  const status = req.query.status ? String(req.query.status).trim().toLowerCase() : 'all';
  if (status !== 'all' && !VALID_REVIEW_STATUSES.has(status)) {
    return sendError(
      res,
      400,
      "Invalid status filter. Use 'pending', 'approved', 'hidden', or 'all'."
    );
  }

  let boardingId;
  if (req.query.boarding_id !== undefined) {
    boardingId = parsePositiveInt(req.query.boarding_id);
    if (!boardingId) {
      return sendError(res, 400, 'Invalid boarding_id query parameter.');
    }
  }

  try {
    const ownerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
    if (!ownerId) {
      return sendError(res, 404, 'Landlord profile not found.');
    }

    const result = await reviewsService.listReviewsForModeration({
      ownerId,
      boardingId,
      status: status === 'all' ? undefined : status,
      page: req.query.page,
      limit: req.query.limit,
    });
    return sendSuccess(res, 200, result, 'Boarding house reviews retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/reviews/:id/status, PATCH /api/landlord/reviews/:id/status,
 * and PATCH /api/boarding-houses/:boardingId/reviews/:id/status (Landlord only)
 * Owning landlord approves (publishes to web), hides, or sets a review pending.
 */
async function moderateReview(req, res, next) {
  const reviewId = parsePositiveInt(req.params.id);
  if (!reviewId) {
    return sendError(res, 400, 'Invalid review ID.');
  }

  let boardingIdParam;
  if (req.params.boardingId !== undefined) {
    boardingIdParam = parsePositiveInt(req.params.boardingId);
    if (!boardingIdParam) {
      return sendError(res, 400, 'Invalid boarding house ID.');
    }
  }

  const status = typeof req.body?.status === 'string' ? req.body.status.trim().toLowerCase() : '';
  if (!VALID_REVIEW_STATUSES.has(status)) {
    return sendError(res, 400, "Status must be 'approved', 'pending', or 'hidden'.");
  }

  try {
    const ownerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
    if (!ownerId) {
      return sendError(res, 404, 'Landlord profile not found.');
    }

    const existing = await reviewsService.findReviewById(reviewId);
    if (!existing || (boardingIdParam && existing.boarding_id !== boardingIdParam)) {
      return sendError(res, 404, 'Review not found.');
    }

    if (existing.owner_id !== ownerId) {
      return sendError(
        res,
        403,
        'Forbidden: only the owner of this boarding house can approve or moderate its reviews.'
      );
    }

    const review = await reviewsService.updateReviewStatus(reviewId, status);
    const message =
      status === 'approved'
        ? 'Review approved and published publicly'
        : `Review status updated to ${status}`;
    return sendSuccess(res, 200, { review }, message);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getPublicReviews,
  getReviewsByBoarding,
  getMyReviews,
  createReview,
  updateReview,
  deleteReview,
  getLandlordReviews,
  moderateReview,
};
