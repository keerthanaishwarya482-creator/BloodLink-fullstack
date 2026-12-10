const {
  verifyAccessToken,
} = require('../utils/tokens');
const User = require('../models/User');
const { sendError } = require('../utils/http');
const { isAdminOwner } = require('../config/adminOwner');

async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization;

    if (!header || !header.startsWith('Bearer ')) {
      return sendError(res, 401, 'UNAUTHORIZED', 'Authentication is required.');
    }

    const token = header.slice(7).trim();

    if (!token) {
      return sendError(res, 401, 'UNAUTHORIZED', 'Access token is missing.');
    }

    const payload = verifyAccessToken(token);
    const user = await User.findById(payload.sub);

    if (!user || user.status !== 'ACTIVE') {
      return sendError(res, 401, 'UNAUTHORIZED', 'Your account is unavailable.');
    }

    // Reject non-owner ADMIN identities globally, including endpoints whose
    // business logic checks req.user.role directly instead of using requireRole.
    if (user.role === 'ADMIN' && !isAdminOwner(user)) {
      return sendError(res, 403, 'ADMIN_OWNER_ONLY', 'Administrator access is restricted to the designated BloodLink owner account.');
    }

    req.user = user;
    return next();
  } catch (error) {
    if (
      error.name === 'TokenExpiredError' ||
      error.name === 'JsonWebTokenError' ||
      error.name === 'NotBeforeError'
    ) {
      return sendError(res, 401, 'INVALID_TOKEN', 'Your access token is invalid or expired.');
    }

    return next(error);
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, 401, 'UNAUTHORIZED', 'Authentication is required.');
    }

    if (!allowedRoles.includes(req.user.role)) {
      return sendError(res, 403, 'FORBIDDEN', 'You do not have permission to perform this action.');
    }

    // Any route granting ADMIN capability must also verify the one approved owner identity.
    if (req.user.role === 'ADMIN' && allowedRoles.includes('ADMIN') && !isAdminOwner(req.user)) {
      return sendError(res, 403, 'ADMIN_OWNER_ONLY', 'Administrator access is restricted to the designated BloodLink owner account.');
    }

    return next();
  };
}

module.exports = { requireAuth, requireRole };
