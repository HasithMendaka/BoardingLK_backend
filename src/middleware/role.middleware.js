const { sendError } = require('../utils/apiResponse');

/**
 * Restricts route access to users whose req.user.role matches one of the allowed roles.
 * @param {...('customer'|'landlord'|'admin')} allowedRoles
 */
function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, 401, 'Authentication required.');
    }

    if (!allowedRoles.includes(req.user.role)) {
      return sendError(res, 403, 'Forbidden: insufficient permissions.');
    }

    return next();
  };
}

module.exports = authorizeRoles;
