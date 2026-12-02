const plansService = require('../services/plans.service');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { parsePositiveInt } = require('../utils/userValidation');

const VALID_ITEM_STATUSES = new Set(['active', 'inactive']);
const VALID_DURATION_TYPES = new Set(['daily', 'weekly', 'monthly']);

/**
 * Resolves effective status filter: public callers only see 'active';
 * admins can filter by 'active', 'inactive', or 'all' (defaults to 'all').
 */
function resolveStatusFilter(req, res) {
  const requested = req.query.status ? String(req.query.status).trim().toLowerCase() : undefined;

  if (requested && requested !== 'all' && !VALID_ITEM_STATUSES.has(requested)) {
    sendError(res, 400, "Invalid status filter. Use 'active', 'inactive', or 'all'.");
    return { invalid: true };
  }

  if (req.user?.role === 'admin') {
    return { status: requested === 'all' ? undefined : requested };
  }

  if (requested && requested !== 'active') {
    sendError(res, 403, 'Only admins can view inactive categories or rental plans.');
    return { invalid: true };
  }

  return { status: 'active', isPublic: true };
}

// ============================================================================
// Category Controllers
// ============================================================================

/**
 * GET /api/categories
 */
async function getCategories(req, res, next) {
  const filter = resolveStatusFilter(req, res);
  if (filter.invalid) {
    return undefined;
  }

  const search = req.query.search ? String(req.query.search).trim() : undefined;

  try {
    const result = await plansService.listCategories({
      status: filter.status,
      search,
      page: req.query.page,
      limit: req.query.limit,
    });
    return sendSuccess(res, 200, result, 'Categories retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/categories/:id
 */
async function getCategoryById(req, res, next) {
  const categoryId = parsePositiveInt(req.params.id);
  if (!categoryId) {
    return sendError(res, 400, 'Invalid category ID.');
  }

  try {
    const category = await plansService.findCategoryById(categoryId);
    if (!category || (category.status !== 'active' && req.user?.role !== 'admin')) {
      return sendError(res, 404, 'Category not found.');
    }

    const plansResult = await plansService.listPlans({
      categoryId,
      status: req.user?.role === 'admin' ? undefined : 'active',
      limit: 100,
    });

    return sendSuccess(
      res,
      200,
      { category: { ...category, plans: plansResult.plans } },
      'Category retrieved successfully'
    );
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/categories (Admin)
 */
async function createCategory(req, res, next) {
  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : null;
  const status =
    body.status !== undefined ? String(body.status).trim().toLowerCase() : 'active';

  if (!name) {
    return sendError(res, 400, 'Category name is required.');
  }
  if (name.length > 100) {
    return sendError(res, 400, 'Category name cannot exceed 100 characters.');
  }
  if (!VALID_ITEM_STATUSES.has(status)) {
    return sendError(res, 400, "Status must be 'active' or 'inactive'.");
  }

  try {
    const category = await plansService.createCategory({
      name,
      description: description || null,
      status,
    });
    return sendSuccess(res, 201, { category }, 'Category created successfully');
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return sendError(res, 409, 'A category with this name already exists.');
    }
    return next(err);
  }
}

/**
 * PATCH /api/categories/:id (Admin)
 */
async function updateCategory(req, res, next) {
  const categoryId = parsePositiveInt(req.params.id);
  if (!categoryId) {
    return sendError(res, 400, 'Invalid category ID.');
  }

  const body = req.body || {};
  const updates = {};

  if (body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 100) {
      return sendError(res, 400, 'Category name must be between 1 and 100 characters.');
    }
    updates.name = name;
  }

  if (body.description !== undefined) {
    updates.description =
      typeof body.description === 'string' && body.description.trim()
        ? body.description.trim()
        : null;
  }

  if (body.status !== undefined) {
    const status = typeof body.status === 'string' ? body.status.trim().toLowerCase() : '';
    if (!VALID_ITEM_STATUSES.has(status)) {
      return sendError(res, 400, "Status must be 'active' or 'inactive'.");
    }
    updates.status = status;
  }

  if (Object.keys(updates).length === 0) {
    return sendError(res, 400, 'Provide at least one valid field to update.');
  }

  try {
    const existing = await plansService.findCategoryById(categoryId);
    if (!existing) {
      return sendError(res, 404, 'Category not found.');
    }

    const category = await plansService.updateCategory(categoryId, updates);
    return sendSuccess(res, 200, { category }, 'Category updated successfully');
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return sendError(res, 409, 'A category with this name already exists.');
    }
    return next(err);
  }
}

/**
 * DELETE /api/categories/:id (Admin)
 */
async function deleteCategory(req, res, next) {
  const categoryId = parsePositiveInt(req.params.id);
  if (!categoryId) {
    return sendError(res, 400, 'Invalid category ID.');
  }

  const soft = String(req.query.soft || '').toLowerCase() === 'true';

  try {
    const deleted = await plansService.deleteCategoryById(categoryId, { soft });
    if (!deleted) {
      return sendError(res, 404, 'Category not found.');
    }

    const message = soft ? 'Category deactivated successfully' : 'Category deleted successfully';
    return sendSuccess(res, 200, null, message);
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2' || err.code === 'ER_ROW_IS_REFERENCED') {
      return sendError(
        res,
        409,
        'Category has linked rental plans and cannot be permanently deleted. Use ?soft=true or set status to inactive.'
      );
    }
    return next(err);
  }
}

// ============================================================================
// Rental Plan Controllers
// ============================================================================

/**
 * GET /api/plans
 */
async function getPlans(req, res, next) {
  const filter = resolveStatusFilter(req, res);
  if (filter.invalid) {
    return undefined;
  }

  let categoryId;
  if (req.query.category_id !== undefined) {
    categoryId = parsePositiveInt(req.query.category_id);
    if (!categoryId) {
      return sendError(res, 400, 'Invalid category_id query parameter.');
    }
  }

  const durationType = req.query.duration_type
    ? String(req.query.duration_type).trim().toLowerCase()
    : undefined;
  if (durationType && !VALID_DURATION_TYPES.has(durationType)) {
    return sendError(res, 400, "Invalid duration_type. Use 'daily', 'weekly', or 'monthly'.");
  }

  const search = req.query.search ? String(req.query.search).trim() : undefined;

  try {
    const result = await plansService.listPlans({
      categoryId,
      durationType,
      status: filter.status,
      categoryStatus: filter.isPublic ? 'active' : undefined,
      search,
      page: req.query.page,
      limit: req.query.limit,
    });
    return sendSuccess(res, 200, result, 'Rental plans retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/plans/category/:categoryId
 */
async function getPlansByCategory(req, res, next) {
  const categoryId = parsePositiveInt(req.params.categoryId);
  if (!categoryId) {
    return sendError(res, 400, 'Invalid category ID.');
  }

  const filter = resolveStatusFilter(req, res);
  if (filter.invalid) {
    return undefined;
  }

  try {
    const category = await plansService.findCategoryById(categoryId);
    if (!category || (category.status !== 'active' && req.user?.role !== 'admin')) {
      return sendError(res, 404, 'Category not found.');
    }

    const result = await plansService.listPlans({
      categoryId,
      status: filter.status,
      page: req.query.page,
      limit: req.query.limit,
    });

    return sendSuccess(
      res,
      200,
      { category, ...result },
      'Category rental plans retrieved successfully'
    );
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/plans/:id
 */
async function getPlanById(req, res, next) {
  const planId = parsePositiveInt(req.params.id);
  if (!planId) {
    return sendError(res, 400, 'Invalid rental plan ID.');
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

    return sendSuccess(res, 200, { plan }, 'Rental plan retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/plans (Admin)
 */
async function createPlan(req, res, next) {
  const body = req.body || {};
  const categoryId = parsePositiveInt(body.category_id);
  const planName = typeof body.plan_name === 'string' ? body.plan_name.trim() : '';
  const durationType =
    typeof body.duration_type === 'string' ? body.duration_type.trim().toLowerCase() : '';
  const durationValue =
    body.duration_value !== undefined ? parsePositiveInt(body.duration_value) : 1;
  const description = typeof body.description === 'string' ? body.description.trim() : null;
  const status =
    body.status !== undefined ? String(body.status).trim().toLowerCase() : 'active';

  if (!categoryId) {
    return sendError(res, 400, 'A valid category_id is required.');
  }
  if (!planName || planName.length > 120) {
    return sendError(res, 400, 'plan_name is required and cannot exceed 120 characters.');
  }
  if (!VALID_DURATION_TYPES.has(durationType)) {
    return sendError(res, 400, "duration_type must be 'daily', 'weekly', or 'monthly'.");
  }
  if (!durationValue) {
    return sendError(res, 400, 'duration_value must be a positive integer.');
  }
  if (!VALID_ITEM_STATUSES.has(status)) {
    return sendError(res, 400, "Status must be 'active' or 'inactive'.");
  }

  try {
    const category = await plansService.findCategoryById(categoryId);
    if (!category) {
      return sendError(res, 404, 'Specified category_id not found.');
    }

    const plan = await plansService.createPlan({
      categoryId,
      planName,
      durationType,
      durationValue,
      description: description || null,
      status,
    });

    return sendSuccess(res, 201, { plan }, 'Rental plan created successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/plans/:id (Admin)
 */
async function updatePlan(req, res, next) {
  const planId = parsePositiveInt(req.params.id);
  if (!planId) {
    return sendError(res, 400, 'Invalid rental plan ID.');
  }

  const body = req.body || {};
  const updates = {};

  if (body.category_id !== undefined) {
    const categoryId = parsePositiveInt(body.category_id);
    if (!categoryId) {
      return sendError(res, 400, 'Invalid category_id.');
    }
    updates.category_id = categoryId;
  }

  if (body.plan_name !== undefined) {
    const planName = typeof body.plan_name === 'string' ? body.plan_name.trim() : '';
    if (!planName || planName.length > 120) {
      return sendError(res, 400, 'plan_name must be between 1 and 120 characters.');
    }
    updates.plan_name = planName;
  }

  if (body.duration_type !== undefined) {
    const durationType =
      typeof body.duration_type === 'string' ? body.duration_type.trim().toLowerCase() : '';
    if (!VALID_DURATION_TYPES.has(durationType)) {
      return sendError(res, 400, "duration_type must be 'daily', 'weekly', or 'monthly'.");
    }
    updates.duration_type = durationType;
  }

  if (body.duration_value !== undefined) {
    const durationValue = parsePositiveInt(body.duration_value);
    if (!durationValue) {
      return sendError(res, 400, 'duration_value must be a positive integer.');
    }
    updates.duration_value = durationValue;
  }

  if (body.description !== undefined) {
    updates.description =
      typeof body.description === 'string' && body.description.trim()
        ? body.description.trim()
        : null;
  }

  if (body.status !== undefined) {
    const status = typeof body.status === 'string' ? body.status.trim().toLowerCase() : '';
    if (!VALID_ITEM_STATUSES.has(status)) {
      return sendError(res, 400, "Status must be 'active' or 'inactive'.");
    }
    updates.status = status;
  }

  if (Object.keys(updates).length === 0) {
    return sendError(res, 400, 'Provide at least one valid field to update.');
  }

  try {
    const existing = await plansService.findPlanById(planId);
    if (!existing) {
      return sendError(res, 404, 'Rental plan not found.');
    }

    if (updates.category_id) {
      const category = await plansService.findCategoryById(updates.category_id);
      if (!category) {
        return sendError(res, 404, 'Specified category_id not found.');
      }
    }

    const plan = await plansService.updatePlan(planId, updates);
    return sendSuccess(res, 200, { plan }, 'Rental plan updated successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/plans/:id (Admin)
 */
async function deletePlan(req, res, next) {
  const planId = parsePositiveInt(req.params.id);
  if (!planId) {
    return sendError(res, 400, 'Invalid rental plan ID.');
  }

  const soft = String(req.query.soft || '').toLowerCase() === 'true';

  try {
    const deleted = await plansService.deletePlanById(planId, { soft });
    if (!deleted) {
      return sendError(res, 404, 'Rental plan not found.');
    }

    const message = soft
      ? 'Rental plan deactivated successfully'
      : 'Rental plan deleted successfully';
    return sendSuccess(res, 200, null, message);
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2' || err.code === 'ER_ROW_IS_REFERENCED') {
      return sendError(
        res,
        409,
        'Rental plan is assigned to existing rooms and cannot be permanently deleted. Use ?soft=true or set status to inactive.'
      );
    }
    return next(err);
  }
}

module.exports = {
  getCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
  getPlans,
  getPlansByCategory,
  getPlanById,
  createPlan,
  updatePlan,
  deletePlan,
};
