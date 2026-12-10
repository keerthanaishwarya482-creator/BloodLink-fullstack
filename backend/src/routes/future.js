/**
 * Future API module contracts.
 *
 * Implemented authentication, user-profile, donor-profile, and blood-request routes are
 * mounted before this router. Only genuinely unfinished modules are listed
 * here. These stubs return 503 rather than simulating successful operations.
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
    endpoints: ['POST /communities', 'GET /communities', 'POST /communities/:id/join', 'GET /communities/:id/members'],
  },
  certificates: {
    required: 'verified donation records and certificate issuance by an authorized blood bank',
    endpoints: ['GET /certificates - list verified certificates for the authenticated donor'],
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
    endpoints: ['GET /admin/analytics/summary', 'GET /admin/analytics/requests-over-time'],
  },
};

/** Register a 503 stub for an unimplemented method+path. */
function stub(path, capability) {
  router.all(path, (req, res) => send503(res, capability));
}

// ---- Storage-dependent resources not yet implemented ----
const storageStubs = [
  ['/donors/:id', CONTRACTS.donorProfileDetails],
  ['/communities', CONTRACTS.communities],
  ['/communities/:id', CONTRACTS.communities],
  ['/communities/:id/members', CONTRACTS.communities],
  ['/communities/:id/join', CONTRACTS.communities],
  // Certificates are implemented in routes/certificates.js.
];
for (const [path, contract] of storageStubs) stub(path, contract.required);

// Password reset is implemented as an explicit 503 response in auth.js because
// account recovery requires email delivery. Every admin path is protected even
// while its business endpoints are still unavailable.
// Admin analytics and account status management are implemented in routes/admin.js.
// Keep the future router from shadowing those concrete endpoints.

module.exports = { router, CONTRACTS };
