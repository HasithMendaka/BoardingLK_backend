const faqsService = require('../services/faqs.service');
const mailer = require('../utils/mailer');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { EMAIL_REGEX, parsePositiveInt } = require('../utils/userValidation');

const MAX_TOPIC_LENGTH = 255;
const MAX_ANSWER_LENGTH = 5000;

const parsePagination = (query) => {
  const limitRaw = query.limit !== undefined ? Number(query.limit) : 50;
  const offsetRaw = query.offset !== undefined ? Number(query.offset) : 0;

  if (!Number.isInteger(limitRaw) || limitRaw < 1 || limitRaw > 100) {
    return { error: 'limit must be an integer between 1 and 100' };
  }
  if (!Number.isInteger(offsetRaw) || offsetRaw < 0) {
    return { error: 'offset must be a non-negative integer' };
  }

  return { limit: limitRaw, offset: offsetRaw };
};

const extractField = (body = {}, keys = []) => {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      return { provided: true, raw: body[key] };
    }
  }
  return { provided: false, raw: undefined };
};

const parseRequiredText = (raw, fieldName, maxLength) => {
  if (typeof raw !== 'string') {
    return { error: `${fieldName} must be a non-empty string` };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { error: `${fieldName} is required` };
  }
  if (trimmed.length > maxLength) {
    return { error: `${fieldName} must not exceed ${maxLength} characters` };
  }
  return { value: trimmed };
};

const parseStatus = (raw) => {
  const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (!faqsService.ALLOWED_FAQ_STATUSES.includes(normalized)) {
    return { error: `status must be one of: ${faqsService.ALLOWED_FAQ_STATUSES.join(', ')}` };
  }
  return { value: normalized };
};

const parseDisplayOrder = (raw) => {
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 0) {
    return { error: 'display_order must be a non-negative integer' };
  }
  return { value: num };
};

// GET /api/faqs (Public: guests see active/answered FAQs; admin may pass ?status=pending|answered|active|inactive|all)
const getFaqs = async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query);
    if (pagination.error) {
      return sendError(res, 400, pagination.error);
    }

    let boardingId;
    if (req.query.boarding_id !== undefined && req.query.boarding_id !== '') {
      boardingId = parsePositiveInt(req.query.boarding_id);
      if (!boardingId) {
        return sendError(res, 400, 'boarding_id must be a positive integer');
      }
    }

    const isAdmin = req.user?.role === 'admin';
    const rawStatus = req.query.status ? String(req.query.status).trim().toLowerCase() : null;

    if (rawStatus) {
      if (rawStatus !== 'all' && !faqsService.ALLOWED_FAQ_STATUSES.includes(rawStatus)) {
        return sendError(
          res,
          400,
          `status must be one of: ${faqsService.ALLOWED_FAQ_STATUSES.join(', ')}, or all`
        );
      }
      if (!isAdmin && !faqsService.PUBLIC_FAQ_STATUSES.includes(rawStatus)) {
        return sendError(res, 403, 'Only admin can filter non-public FAQs');
      }
    }

    const search = req.query.search ? String(req.query.search).trim() : undefined;

    const queryOpts = {
      boardingId,
      search,
      limit: pagination.limit,
      offset: pagination.offset,
      includeEmail: isAdmin,
    };

    if (!rawStatus) {
      queryOpts.statuses = faqsService.PUBLIC_FAQ_STATUSES;
      queryOpts.requireAnswered = true;
    } else if (rawStatus !== 'all') {
      queryOpts.status = rawStatus;
    }

    const result = await faqsService.queryFaqs(queryOpts);
    return sendSuccess(res, 200, result, 'FAQs fetched successfully');
  } catch (err) {
    return next(err);
  }
};

// GET /api/admin/faqs (Admin lists all FAQs, optional ?status=pending|answered|active|inactive|all)
const getAdminFaqs = async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query);
    if (pagination.error) {
      return sendError(res, 400, pagination.error);
    }

    let boardingId;
    if (req.query.boarding_id !== undefined && req.query.boarding_id !== '') {
      boardingId = parsePositiveInt(req.query.boarding_id);
      if (!boardingId) {
        return sendError(res, 400, 'boarding_id must be a positive integer');
      }
    }

    const requestedStatus = req.query.status
      ? String(req.query.status).trim().toLowerCase()
      : 'all';

    if (
      requestedStatus !== 'all'
      && !faqsService.ALLOWED_FAQ_STATUSES.includes(requestedStatus)
    ) {
      return sendError(
        res,
        400,
        `status must be one of: ${faqsService.ALLOWED_FAQ_STATUSES.join(', ')}, or all`
      );
    }

    const search = req.query.search ? String(req.query.search).trim() : undefined;
    const result = await faqsService.queryFaqs({
      status: requestedStatus === 'all' ? undefined : requestedStatus,
      boardingId,
      search,
      limit: pagination.limit,
      offset: pagination.offset,
      includeEmail: true,
    });

    return sendSuccess(res, 200, result, 'FAQs fetched successfully');
  } catch (err) {
    return next(err);
  }
};

// GET /api/landlord/faqs (Landlord views pending/answered FAQ questions for their boarding houses + general questions)
const getLandlordFaqs = async (req, res, next) => {
  try {
    const owner = await faqsService.findOwnerByUserId(req.user.user_id);
    if (!owner) {
      return sendError(res, 404, 'Landlord profile not found');
    }

    const pagination = parsePagination(req.query);
    if (pagination.error) {
      return sendError(res, 400, pagination.error);
    }

    let boardingId;
    if (req.query.boarding_id !== undefined && req.query.boarding_id !== '') {
      boardingId = parsePositiveInt(req.query.boarding_id);
      if (!boardingId) {
        return sendError(res, 400, 'boarding_id must be a positive integer');
      }
    }

    const requestedStatus = req.query.status
      ? String(req.query.status).trim().toLowerCase()
      : 'all';

    if (
      requestedStatus !== 'all'
      && !faqsService.ALLOWED_FAQ_STATUSES.includes(requestedStatus)
    ) {
      return sendError(
        res,
        400,
        `status must be one of: ${faqsService.ALLOWED_FAQ_STATUSES.join(', ')}, or all`
      );
    }

    const scope = req.query.scope ? String(req.query.scope).trim().toLowerCase() : 'all';
    if (scope !== 'all' && scope !== 'property_only') {
      return sendError(res, 400, "scope must be 'all' or 'property_only'");
    }

    const search = req.query.search ? String(req.query.search).trim() : undefined;
    const result = await faqsService.queryFaqs({
      status: requestedStatus === 'all' ? undefined : requestedStatus,
      boardingId,
      landlordOwnerId: owner.owner_id,
      includeGeneralForLandlord: scope !== 'property_only',
      search,
      limit: pagination.limit,
      offset: pagination.offset,
      includeEmail: true,
    });

    return sendSuccess(res, 200, result, 'Landlord FAQs fetched successfully');
  } catch (err) {
    return next(err);
  }
};

// GET /api/faqs/:id (Public if active/answered; author, property landlord, or admin can view pending/inactive)
const getFaqById = async (req, res, next) => {
  try {
    const faqId = parsePositiveInt(req.params.id);
    if (!faqId) {
      return sendError(res, 400, 'Valid FAQ ID is required');
    }

    const record = await faqsService.findFaqById(faqId, { includeEmail: true });
    if (!record) {
      return sendError(res, 404, 'FAQ not found');
    }

    const { faq, rawOwnerId } = record;
    const isAdmin = req.user?.role === 'admin';
    const isAuthor = req.user && faq.user_id && Number(req.user.user_id) === Number(faq.user_id);

    let isOwnerLandlord = false;
    if (req.user?.role === 'landlord') {
      const owner = await faqsService.findOwnerByUserId(req.user.user_id);
      if (owner && (!rawOwnerId || Number(owner.owner_id) === Number(rawOwnerId))) {
        isOwnerLandlord = true;
      }
    }

    const isPubliclyVisible =
      faqsService.PUBLIC_FAQ_STATUSES.includes(faq.status) && faq.reply_answer !== null;

    if (!isPubliclyVisible && !isAdmin && !isAuthor && !isOwnerLandlord) {
      return sendError(res, 403, 'Only answered/active FAQs are publicly visible');
    }

    if (!isAdmin && !isAuthor && !isOwnerLandlord) {
      const { user_email: _omit, ...publicFaq } = faq;
      return sendSuccess(res, 200, { faq: publicFaq }, 'FAQ fetched successfully');
    }

    return sendSuccess(res, 200, { faq }, 'FAQ fetched successfully');
  } catch (err) {
    return next(err);
  }
};

// POST /api/faqs/ask (Public or logged-in user places an FAQ question with email)
const askFaqQuestion = async (req, res, next) => {
  try {
    const body = req.body || {};

    const topicInput = extractField(body, ['topic', 'question']);
    const topicRes = parseRequiredText(
      topicInput.provided ? topicInput.raw : undefined,
      'topic',
      MAX_TOPIC_LENGTH
    );
    if (topicRes.error) {
      return sendError(res, 400, topicRes.error);
    }

    const emailInput = extractField(body, ['user_email', 'email']);
    const rawEmail = emailInput.provided ? emailInput.raw : req.user?.email;
    const userEmail = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
    if (!userEmail || !EMAIL_REGEX.test(userEmail)) {
      return sendError(res, 400, 'A valid user_email is required to submit a question');
    }

    let boardingId = null;
    let boardingInfo = null;
    if (body.boarding_id !== undefined && body.boarding_id !== null && body.boarding_id !== '') {
      boardingId = parsePositiveInt(body.boarding_id);
      if (!boardingId) {
        return sendError(res, 400, 'boarding_id must be a positive integer');
      }
      boardingInfo = await faqsService.findBoardingHouseForFaq(boardingId);
      if (!boardingInfo) {
        return sendError(res, 404, 'Boarding house not found');
      }
    }

    const faq = await faqsService.createFaq({
      userId: req.user?.user_id || null,
      userEmail,
      boardingId,
      topic: topicRes.value,
      replyAnswer: null,
      status: 'pending',
      displayOrder: 0,
    });

    const landlordNotification = boardingInfo?.landlord_email
      ? await mailer.sendFaqQuestionNotificationEmail({
          toLandlordEmail: boardingInfo.landlord_email,
          askerEmail: userEmail,
          topic: topicRes.value,
          boardingName: boardingInfo.boarding_name,
        })
      : { sent: false, skipped: true, reason: 'No boarding_id specified for landlord alert' };

    return sendSuccess(
      res,
      201,
      {
        faq,
        landlord_notification: landlordNotification,
      },
      'FAQ question submitted successfully. You will receive the reply by email.'
    );
  } catch (err) {
    return next(err);
  }
};

// PATCH /api/landlord/faqs/:id/reply & PATCH /api/faqs/:id/reply (Landlord/Admin replies & emails user)
const replyToFaqByEmail = async (req, res, next) => {
  try {
    const faqId = parsePositiveInt(req.params.id);
    if (!faqId) {
      return sendError(res, 400, 'Valid FAQ ID is required');
    }

    const record = await faqsService.findFaqById(faqId, { includeEmail: true });
    if (!record) {
      return sendError(res, 404, 'FAQ not found');
    }

    const { faq: existing, rawOwnerId } = record;
    const isAdmin = req.user.role === 'admin';

    let owner = null;
    if (req.user.role === 'landlord') {
      owner = await faqsService.findOwnerByUserId(req.user.user_id);
      if (!owner) {
        return sendError(res, 404, 'Landlord profile not found');
      }
      if (rawOwnerId && Number(owner.owner_id) !== Number(rawOwnerId)) {
        return sendError(res, 403, 'You can only reply to FAQ questions for your own boarding houses');
      }
    } else if (!isAdmin) {
      return sendError(res, 403, 'Only landlord or admin can reply to FAQ questions');
    }

    const body = req.body || {};
    const answerInput = extractField(body, ['reply_answer', 'answer', 'reply']);
    const answerRes = parseRequiredText(
      answerInput.provided ? answerInput.raw : undefined,
      'reply_answer',
      MAX_ANSWER_LENGTH
    );
    if (answerRes.error) {
      return sendError(res, 400, answerRes.error);
    }

    const publish = body.publish !== false;
    const nextStatus = publish ? 'answered' : 'inactive';

    let faq = await faqsService.recordLandlordFaqReply(faqId, {
      replyAnswer: answerRes.value,
      ownerId: owner?.owner_id || null,
      nextStatus,
      emailSent: false,
    });

    const emailDelivery = await mailer.sendFaqReplyEmail({
      toEmail: existing.user_email,
      topic: existing.topic,
      replyAnswer: answerRes.value,
      boardingName: existing.boarding_name,
      landlordName: owner?.full_name || 'BoardingLK Team',
      landlordEmail: owner?.email || req.user.email,
    });

    if (emailDelivery.sent) {
      await faqsService.markFaqEmailSent(faqId, true);
      const refreshed = await faqsService.findFaqById(faqId, { includeEmail: true });
      if (refreshed) faq = refreshed.faq;
    }

    const message = emailDelivery.sent
      ? `Reply saved and emailed to ${existing.user_email}`
      : 'Reply saved (SMTP email not sent automatically — see email_delivery details)';

    return sendSuccess(
      res,
      200,
      {
        faq,
        email_delivery: emailDelivery,
      },
      message
    );
  } catch (err) {
    return next(err);
  }
};

// POST /api/faqs & POST /api/admin/faqs (Admin only - create static/pre-answered FAQ)
const createFaq = async (req, res, next) => {
  try {
    const body = req.body || {};

    const topicInput = extractField(body, ['topic', 'question']);
    const topicRes = parseRequiredText(
      topicInput.provided ? topicInput.raw : undefined,
      'topic',
      MAX_TOPIC_LENGTH
    );
    if (topicRes.error) {
      return sendError(res, 400, topicRes.error);
    }

    const answerInput = extractField(body, ['reply_answer', 'answer', 'reply']);
    const answerRes = parseRequiredText(
      answerInput.provided ? answerInput.raw : undefined,
      'reply_answer',
      MAX_ANSWER_LENGTH
    );
    if (answerRes.error) {
      return sendError(res, 400, answerRes.error);
    }

    let status = 'active';
    if (body.status !== undefined) {
      const statusRes = parseStatus(body.status);
      if (statusRes.error) {
        return sendError(res, 400, statusRes.error);
      }
      status = statusRes.value;
    }

    let displayOrder = 0;
    if (body.display_order !== undefined) {
      const orderRes = parseDisplayOrder(body.display_order);
      if (orderRes.error) {
        return sendError(res, 400, orderRes.error);
      }
      displayOrder = orderRes.value;
    }

    let boardingId = null;
    if (body.boarding_id !== undefined && body.boarding_id !== null && body.boarding_id !== '') {
      boardingId = parsePositiveInt(body.boarding_id);
      if (!boardingId) {
        return sendError(res, 400, 'boarding_id must be a positive integer');
      }
      const boardingInfo = await faqsService.findBoardingHouseForFaq(boardingId);
      if (!boardingInfo) {
        return sendError(res, 404, 'Boarding house not found');
      }
    }

    const faq = await faqsService.createFaq({
      userId: req.user?.user_id || null,
      boardingId,
      topic: topicRes.value,
      replyAnswer: answerRes.value,
      status,
      displayOrder,
    });

    return sendSuccess(res, 201, { faq }, 'FAQ created successfully');
  } catch (err) {
    return next(err);
  }
};

// PATCH /api/faqs/:id & PATCH /api/admin/faqs/:id (Admin only)
const updateFaq = async (req, res, next) => {
  try {
    const faqId = parsePositiveInt(req.params.id);
    if (!faqId) {
      return sendError(res, 400, 'Valid FAQ ID is required');
    }

    const record = await faqsService.findFaqById(faqId, { includeEmail: true });
    if (!record) {
      return sendError(res, 404, 'FAQ not found');
    }

    const body = req.body || {};
    const topicInput = extractField(body, ['topic', 'question']);
    const answerInput = extractField(body, ['reply_answer', 'answer', 'reply']);
    const hasStatus = Object.prototype.hasOwnProperty.call(body, 'status');
    const hasOrder = Object.prototype.hasOwnProperty.call(body, 'display_order');

    if (!topicInput.provided && !answerInput.provided && !hasStatus && !hasOrder) {
      return sendError(
        res,
        400,
        'Provide at least one of topic, reply_answer, status, or display_order to update'
      );
    }

    let topic;
    if (topicInput.provided) {
      const topicRes = parseRequiredText(topicInput.raw, 'topic', MAX_TOPIC_LENGTH);
      if (topicRes.error) {
        return sendError(res, 400, topicRes.error);
      }
      topic = topicRes.value;
    }

    let replyAnswer;
    if (answerInput.provided) {
      const answerRes = parseRequiredText(answerInput.raw, 'reply_answer', MAX_ANSWER_LENGTH);
      if (answerRes.error) {
        return sendError(res, 400, answerRes.error);
      }
      replyAnswer = answerRes.value;
    }

    let status;
    if (hasStatus) {
      const statusRes = parseStatus(body.status);
      if (statusRes.error) {
        return sendError(res, 400, statusRes.error);
      }
      status = statusRes.value;
    }

    let displayOrder;
    if (hasOrder) {
      const orderRes = parseDisplayOrder(body.display_order);
      if (orderRes.error) {
        return sendError(res, 400, orderRes.error);
      }
      displayOrder = orderRes.value;
    }

    const faq = await faqsService.updateFaqById(faqId, {
      topic,
      replyAnswer,
      status,
      displayOrder,
    });

    return sendSuccess(res, 200, { faq }, 'FAQ updated successfully');
  } catch (err) {
    return next(err);
  }
};

// DELETE /api/faqs/:id & DELETE /api/admin/faqs/:id (Admin only)
const deleteFaq = async (req, res, next) => {
  try {
    const faqId = parsePositiveInt(req.params.id);
    if (!faqId) {
      return sendError(res, 400, 'Valid FAQ ID is required');
    }

    const record = await faqsService.findFaqById(faqId);
    if (!record) {
      return sendError(res, 404, 'FAQ not found');
    }

    await faqsService.deleteFaqById(faqId);
    return sendSuccess(res, 200, { faq_id: faqId }, 'FAQ deleted successfully');
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  getFaqs,
  getAdminFaqs,
  getLandlordFaqs,
  getFaqById,
  askFaqQuestion,
  replyToFaqByEmail,
  createFaq,
  updateFaq,
  deleteFaq,
};
