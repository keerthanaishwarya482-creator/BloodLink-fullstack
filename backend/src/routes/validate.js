/**
 * Validation-only routes. These check payload shape and logic but create
 * NOTHING. A 200 means "this payload is valid", not "a user/request was
 * created". Registration itself is storage-dependent and stays 503 at
 * POST /auth/register.
 */
const express = require('express');
const router = express.Router();
const { validateBody } = require('../middleware/validate');
const {
  registrationSchema,
  loginSchema,
  donationRequestSchema,
  FORBIDDEN_ROLE_PATTERN,
} = require('../validation/schemas');
const { sendError } = require('../utils/http');

// Reject any attempt to claim an administrative role, and normalize the
// role value, before schema validation runs. Catches ADMIN, SUPER_ADMIN,
// SUPERADMIN, SUPER-ADMIN, "admin" (any case) - i.e., anything containing
// ADMIN - with a 403. Users can never self-assign administrative privileges.
router.post('/registration', (req, res, next) => {
  const body = req.body;
  if (body && typeof body === 'object' && !Array.isArray(body) && typeof body.role === 'string') {
    const normalized = body.role.trim().toUpperCase();
    if (FORBIDDEN_ROLE_PATTERN.test(normalized)) {
      return sendError(
        res,
        403,
        'FORBIDDEN_ROLE',
        'Administrative roles (Admin, Super Admin, and similar) cannot be self-assigned through registration.'
      );
    }
    body.role = normalized; // case-insensitive: 'donor' -> 'DONOR'
  }
  next();
}, validateBody(registrationSchema), (req, res) => {
  res.status(200).json({
    valid: true,
    role: req.body.role,
    message:
      'Payload is structurally valid. No account was created: user registration ' +
      'requires persistent storage and is not available in this backend.',
  });
});

router.post('/login', validateBody(loginSchema), (req, res) => {
  res.status(200).json({
    valid: true,
    message:
      'Payload is structurally valid. Actual authentication is deferred until an ' +
      'identity provider is selected; no credentials were checked.',
  });
});

router.post('/donation-request', validateBody(donationRequestSchema), (req, res) => {
  res.status(200).json({
    valid: true,
    message:
      'Request payload is valid. No donation request was created: storing requests ' +
      'requires persistent storage, which is not available in this backend.',
  });
});

module.exports = router;
