
/**
 * Future API module contracts.
 *
 * Implemented authentication, user-profile, donor-profile, blood-request,
 * certificate, admin, and community routes are mounted before this router.
 * Only genuinely unfinished modules are listed here.
 */
const express = require('express');
const router = express.Router();
const { send503 } = require('../utils/http');

const STORAGE = 'persistent data storage for this feature';
const EMAIL = 'an email delivery provider';
const ADMIN_CAPABILITY = 'admin-management routes and secure administrator provisioning';

// Human-readable catalog, served by GET /docs.
const CONTRACTS = {
  passwordReset: {
    required: EMAIL,
    endpoints: [
      'POST /auth/password-reset - initiate password recovery',
    ],
  },
  donorProfileDetails: {
    required: STORAGE,
    endpoints: ['GET /donors/:id - retrieve a donor profile by ID'],
  },
  communities: {
    required: STORAGE,
    endpoints: [
      'POST /communities',
      'GET /communities',
      'POST /communities/:id/join',
      'POST /communities/:id/leave',
      'GET /communities/:id/members',
    ],
  },
  certificates: {
    required: 'verified donation records and certificate issuance by an authorized blood bank',
    endpoints: [
      'GET /certificates - list verified certificates for the authenticated donor',
    ],
  },
  adminManagement: {
    required: ADMIN_CAPABILITY,
    endpoints: [
      'GET /admin/users - list accounts',
      'PATCH /admin/users/:id - verify / suspend / assign roles',
      'GET /admin/requests - all requests',
      'PATCH /admin/requests/:id - moderate',
    ],
    requiresAuthentication: true,
    requiresRole: 'ADMIN',
    note: 'Public registration cannot assign ADMIN. The first administrator must be provisioned once through the local CLI; admin APIs remain unavailable until implemented.',
  },
  analytics: {
    required: STORAGE,
    endpoints: [
      'GET /admin/analytics/summary',
      'GET /admin/analytics/requests-over-time',
    ],
  },
};

/** Register a 503 stub for an unimplemented method and path. */
function stub(path, capability) {
  router.all(path, (req, res) => send503(res, capability));
}

// Only storage-dependent resources that are still unimplemented.
const storageStubs = [
  ['/donors/:id', CONTRACTS.donorProfileDetails],
];

for (const [path, contract] of storageStubs) {
  stub(path, contract.required);
}

// Password reset is implemented as an explicit 503 response in auth.js
// because account recovery requires email delivery.
//
// Admin analytics and account status management are implemented in
// routes/admin.js. Keep the future router from shadowing those endpoints.

module.exports = { router, CONTRACTS };
