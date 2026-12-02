const webReviewsService = require('../services/webReviews.service');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { parsePositiveInt } = require('../utils/userValidation');

const MAX_REVIEW_TEXT_LENGTH = 2000;

const parseRating = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > 5) return null;
  return num;
};

const parsePagination = (query) => {
  const limitRaw = query.limit !== undefined ? Number(query.limit) : 20;
  const offsetRaw = query.offset !== undefined ? Number(query.offset) : 0;

  if (!Number.isInteger(limitRaw) || limitRaw < 1 || limitRaw > 100) {
    return { error: 'limit must be an integer between 1 and 100' };
  }
  if (!Number.isInteger(offsetRaw) || offsetRaw < 0) {
    return { error: 'offset must be a non-negative integer' };
  }

  return { limit: limitRaw, offset: offsetRaw };
};

const normalizeReviewTextInput = (body) => {
  const hasField = Object.prototype.hasOwnProperty.call(body, 'review_text')
    || Object.prototype.hasOwnProperty.call(body, 'text');
  if (!hasField) return { provided: false, value: undefined };

  const raw = body.review_text !== undefined ? body.review_text : body.text;
  if (raw === null) return { provided: true, value: null };
  if (typeof raw !== 'string') {
    return { error: 'review_text must be a string or null' };
  }

  const trimmed = raw.trim();
  if (trimmed.length > MAX_REVIEW_TEXT_LENGTH) {
    return { error: `review_text must not exceed ${MAX_REVIEW_TEXT_LENGTH} characters` };
  }

  return { provided: true, value: trimmed.length > 0 ? trimmed : null };
};

const handleServiceError = (res, err, next) => {
  if (err && err.statusCode) {
    return sendError(res, err.statusCode, err.message);
  }
  return next(err);
};

// GET /api/web-reviews (Public: guests see approved; admin can pass ?status=pending|approved|hidden|all)
const getPublicWebReviews = async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query);
    if (pagination.error) {
      return sendError(res, 400, pagination.error);
    }

    let minRating;
    if (req.query.min_rating !== undefined && req.query.min_rating !== '') {
      minRating = parseRating(req.query.min_rating);
      if (minRating === null) {
        return sendError(res, 400, 'min_rating must be an integer between 1 and 5');
      }
    }

    const requestedStatus = req.query.status ? String(req.query.status).trim().toLowerCase() : 'approved';
    if (requestedStatus !== 'all' && !webReviewsService.ALLOWED_WEB_REVIEW_STATUSES.includes(requestedStatus)) {
      return sendError(
        res,
        400,
        `status must be one of: ${webReviewsService.ALLOWED_WEB_REVIEW_STATUSES.join(', ')}, or all`
      );
    }

    const isAdmin = req.user?.role === 'admin';
    if (!isAdmin && requestedStatus !== 'approved') {
      return sendError(res, 403, 'Only admin can filter non-approved web reviews');
    }

    const statusFilter = requestedStatus === 'all' ? undefined : requestedStatus;
    const [result, summary] = await Promise.all([
      webReviewsService.queryWebReviews({
        status: statusFilter,
        minRating,
        limit: pagination.limit,
        offset: pagination.offset,
        includeEmail: isAdmin,
      }),
      webReviewsService.getPublicWebReviewSummary(),
    ]);

    return sendSuccess(
      res,
      200,
      {
        reviews: result.reviews,
        summary,
        pagination: result.pagination,
      },
      'Web reviews fetched successfully'
    );
  } catch (err) {
    return handleServiceError(res, err, next);
  }
};

// GET /api/web-reviews/:id (Public if approved; author/admin can see any status)
const getWebReviewById = async (req, res, next) => {
  try {
    const webReviewId = parsePositiveInt(req.params.id);
    if (!webReviewId) {
      return sendError(res, 400, 'Valid web review ID is required');
    }

    const existing = await webReviewsService.findWebReviewById(webReviewId, { includeEmail: false });
    if (!existing) {
      return sendError(res, 404, 'Web review not found');
    }

    const isAdmin = req.user?.role === 'admin';
    const isAuthor = req.user && Number(existing.user_id) === Number(req.user.user_id);

    if (existing.status !== 'approved' && !isAdmin && !isAuthor) {
      return sendError(res, 403, 'Only approved web reviews are publicly visible');
    }

    const review = (isAdmin || isAuthor)
      ? await webReviewsService.findWebReviewById(webReviewId, { includeEmail: true })
      : existing;

    return sendSuccess(res, 200, { review }, 'Web review fetched successfully');
  } catch (err) {
    return handleServiceError(res, err, next);
  }
};

// GET /api/web-reviews/me (Any authenticated user views their own website reviews)
const getMyWebReviews = async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query);
    if (pagination.error) {
      return sendError(res, 400, pagination.error);
    }

    let statusFilter;
    if (req.query.status !== undefined && req.query.status !== '') {
      const normalizedStatus = String(req.query.status).trim().toLowerCase();
      if (!webReviewsService.ALLOWED_WEB_REVIEW_STATUSES.includes(normalizedStatus)) {
        return sendError(
          res,
          400,
          `status must be one of: ${webReviewsService.ALLOWED_WEB_REVIEW_STATUSES.join(', ')}`
        );
      }
      statusFilter = normalizedStatus;
    }

    const result = await webReviewsService.queryWebReviews({
      status: statusFilter,
      userId: req.user.user_id,
      limit: pagination.limit,
      offset: pagination.offset,
      includeEmail: true,
    });

    return sendSuccess(res, 200, result, 'Your web reviews fetched successfully');
  } catch (err) {
    return handleServiceError(res, err, next);
  }
};

// POST /api/web-reviews (Any authenticated user: customer, landlord, or admin)
const createWebReview = async (req, res, next) => {
  try {
    const body = req.body || {};
    const rating = parseRating(body.rating);
    if (rating === null) {
      return sendError(res, 400, 'rating must be an integer between 1 and 5');
    }

    const parsedText = normalizeReviewTextInput(body);
    if (parsedText.error) {
      return sendError(res, 400, parsedText.error);
    }

    const review = await webReviewsService.createWebReview({
      userId: req.user.user_id,
      rating,
      reviewText: parsedText.provided ? parsedText.value : null,
    });

    return sendSuccess(
      res,
      201,
      { review },
      'Web review submitted successfully and is pending admin approval'
    );
  } catch (err) {
    return handleServiceError(res, err, next);
  }
};

// PATCH /api/web-reviews/:id (Author edits their own web review; resets status to pending)
const updateWebReview = async (req, res, next) => {
  try {
    const webReviewId = parsePositiveInt(req.params.id);
    if (!webReviewId) {
      return sendError(res, 400, 'Valid web review ID is required');
    }

    const existing = await webReviewsService.findWebReviewById(webReviewId);
    if (!existing) {
      return sendError(res, 404, 'Web review not found');
    }

    if (Number(existing.user_id) !== Number(req.user.user_id)) {
      return sendError(res, 403, 'You can only edit your own web review');
    }

    const body = req.body || {};
    const hasRating = Object.prototype.hasOwnProperty.call(body, 'rating');
    const parsedText = normalizeReviewTextInput(body);
    if (parsedText.error) {
      return sendError(res, 400, parsedText.error);
    }

    if (!hasRating && !parsedText.provided) {
      return sendError(res, 400, 'Provide at least rating or review_text to update');
    }

    let rating;
    if (hasRating) {
      rating = parseRating(body.rating);
      if (rating === null) {
        return sendError(res, 400, 'rating must be an integer between 1 and 5');
      }
    }

    const review = await webReviewsService.updateWebReviewContent(webReviewId, {
      rating,
      reviewText: parsedText.provided ? parsedText.value : undefined,
    });

    return sendSuccess(
      res,
      200,
      { review },
      'Web review updated and submitted for admin approval'
    );
  } catch (err) {
    return handleServiceError(res, err, next);
  }
};

// DELETE /api/web-reviews/:id (Author or Admin deletes a web review)
const deleteWebReview = async (req, res, next) => {
  try {
    const webReviewId = parsePositiveInt(req.params.id);
    if (!webReviewId) {
      return sendError(res, 400, 'Valid web review ID is required');
    }

    const existing = await webReviewsService.findWebReviewById(webReviewId);
    if (!existing) {
      return sendError(res, 404, 'Web review not found');
    }

    const isAdmin = req.user.role === 'admin';
    const isAuthor = Number(existing.user_id) === Number(req.user.user_id);
    if (!isAdmin && !isAuthor) {
      return sendError(res, 403, 'You do not have permission to delete this web review');
    }

    await webReviewsService.deleteWebReviewById(webReviewId);
    return sendSuccess(
      res,
      200,
      { web_review_id: webReviewId },
      'Web review deleted successfully'
    );
  } catch (err) {
    return handleServiceError(res, err, next);
  }
};

// GET /api/admin/web-reviews & GET /api/admin/web-reviews/pending (Admin lists/filters web reviews)
const getAdminWebReviews = async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query);
    if (pagination.error) {
      return sendError(res, 400, pagination.error);
    }

    let userId;
    if (req.query.user_id !== undefined && req.query.user_id !== '') {
      userId = parsePositiveInt(req.query.user_id);
      if (!userId) {
        return sendError(res, 400, 'user_id must be a positive integer');
      }
    }

    let minRating;
    if (req.query.min_rating !== undefined && req.query.min_rating !== '') {
      minRating = parseRating(req.query.min_rating);
      if (minRating === null) {
        return sendError(res, 400, 'min_rating must be an integer between 1 and 5');
      }
    }

    const defaultStatus = req.path.endsWith('/pending') ? 'pending' : 'all';
    const requestedStatus = req.query.status
      ? String(req.query.status).trim().toLowerCase()
      : defaultStatus;

    if (requestedStatus !== 'all' && !webReviewsService.ALLOWED_WEB_REVIEW_STATUSES.includes(requestedStatus)) {
      return sendError(
        res,
        400,
        `status must be one of: ${webReviewsService.ALLOWED_WEB_REVIEW_STATUSES.join(', ')}, or all`
      );
    }

    const statusFilter = requestedStatus === 'all' ? undefined : requestedStatus;
    const [result, summary] = await Promise.all([
      webReviewsService.queryWebReviews({
        status: statusFilter,
        userId,
        minRating,
        limit: pagination.limit,
        offset: pagination.offset,
        includeEmail: true,
      }),
      webReviewsService.getPublicWebReviewSummary(),
    ]);

    return sendSuccess(
      res,
      200,
      {
        reviews: result.reviews,
        summary,
        pagination: result.pagination,
      },
      'Web reviews fetched successfully'
    );
  } catch (err) {
    return handleServiceError(res, err, next);
  }
};

// PATCH /api/admin/web-reviews/:id/status & PATCH /api/web-reviews/:id/status (Admin moderation)
const moderateWebReview = async (req, res, next) => {
  try {
    const webReviewId = parsePositiveInt(req.params.id);
    if (!webReviewId) {
      return sendError(res, 400, 'Valid web review ID is required');
    }

    const nextStatus = req.body?.status ? String(req.body.status).trim().toLowerCase() : '';
    if (!webReviewsService.ALLOWED_WEB_REVIEW_STATUSES.includes(nextStatus)) {
      return sendError(
        res,
        400,
        `status must be one of: ${webReviewsService.ALLOWED_WEB_REVIEW_STATUSES.join(', ')}`
      );
    }

    const existing = await webReviewsService.findWebReviewById(webReviewId);
    if (!existing) {
      return sendError(res, 404, 'Web review not found');
    }

    const review = await webReviewsService.updateWebReviewStatus(webReviewId, nextStatus);
    return sendSuccess(res, 200, { review }, `Web review status updated to '${nextStatus}'`);
  } catch (err) {
    return handleServiceError(res, err, next);
  }
};

module.exports = {
  getPublicWebReviews,
  getWebReviewById,
  getMyWebReviews,
  createWebReview,
  updateWebReview,
  deleteWebReview,
  getAdminWebReviews,
  moderateWebReview,
};
