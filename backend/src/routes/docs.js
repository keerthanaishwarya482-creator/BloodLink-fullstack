/**
 * API documentation endpoint. Describes implemented routes and genuinely
 * unfinished modules. All paths are versioned under /api/v1.
 */
const express = require('express');
const router = express.Router();
const { CONTRACTS } = require('./future');
const { BLOOD_GROUPS } = require('../utils/blood');

const api = (path) => `/api/v1${path}`;

router.get('/', (req, res) => {
  return res.status(200).json({
    service: 'bloodlink-backend',
    apiBase: '/api/v1',
    storage: 'MongoDB (Mongoose)',
    authentication: 'JWT access tokens with refresh-token sessions stored as token hashes in MongoDB',
    clientNotice: 'All endpoints are served under /api/v1. Unversioned /api paths are not available.',
    wrongMethodNotice:
      'Unsupported methods on implemented routes return 404. Some explicitly declared future routes return 503.',
    cacheControl:
      'Every response is sent with Cache-Control: no-store. Clients and intermediaries must not cache API responses.',
    validationRules: {
      registrationRoles: 'The frontend offers DONOR account creation only. Existing PATIENT and ORGANIZER API roles remain for legacy workflows; public registration cannot create ADMIN accounts.',
      password: '8-128 characters, at least one letter and at least one number. Passwords are never logged or echoed.',
      names: '2-100 characters after trimming, must contain at least one letter. Spaces, hyphens, and apostrophes are allowed.',
      donationRequest: 'Emergency requests can be created by patients or family members without an account using the guest request endpoint; units 1-10; urgency NORMAL/URGENT/CRITICAL; neededBy must be a real date today or later.',
      appointment: 'Appointment requests require an owned MATCHED blood request and a future ISO date-time with a timezone.',
      validationErrors: 'Invalid payloads return 400; details.issues lists at most 10 issues where the route uses the shared capped validator.',
    },
    liveEndpoints: [
      { method: 'GET', path: api('/health'), purpose: 'Liveness and capability summary' },
      { method: 'GET', path: api('/health/ready'), purpose: 'Database readiness check' },
      { method: 'GET', path: api('/docs'), purpose: 'This documentation' },
      { method: 'GET', path: api('/blood/groups'), purpose: 'List the 8 canonical blood groups' },
      {
        method: 'GET', path: api('/blood/compatibility/:group'),
        purpose: `Donor groups compatible with a recipient group (one of ${BLOOD_GROUPS.join(', ')})`,
        example: { request: 'GET /api/v1/blood/compatibility/A%2B', response: { recipientGroup: 'A+', exactMatchDonorGroups: ['A+'], compatibleDonorGroups: ['A+', 'A-', 'O+', 'O-'] } },
      },
      {
        method: 'GET', path: api('/blood/donation-options/:group'),
        purpose: 'Recipient groups a donor group can donate red cells to',
        example: { request: 'GET /api/v1/blood/donation-options/O-', response: { donorGroup: 'O-', recipientGroups: ['O-', 'O+', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'] } },
      },
      {
        method: 'GET', path: api('/blood/pair?donorGroup=&recipient='),
        purpose: 'Check one donor/recipient pair',
        example: { request: 'GET /api/v1/blood/pair?donorGroup=O-&recipient=A%2B', response: { donorGroup: 'O-', recipientGroup: 'A+', compatible: true } },
      },
      {
        method: 'POST', path: api('/blood/eligibility'),
        purpose: 'Calculate donor eligibility from lastDonationDate and optional intervalDays',
      },
      { method: 'POST', path: api('/validate/registration'), purpose: 'Validate a registration payload without creating an account' },
      { method: 'POST', path: api('/validate/login'), purpose: 'Validate login payload shape without checking credentials' },
      { method: 'POST', path: api('/validate/donation-request'), purpose: 'Validate a donation-request payload without creating a request' },
      { method: 'POST', path: api('/auth/register'), purpose: 'Create a PATIENT, DONOR, or ORGANIZER account and start a session' },
      { method: 'POST', path: api('/auth/login'), purpose: 'Verify credentials and start a session' },
      { method: 'POST', path: api('/auth/refresh'), purpose: 'Rotate refresh token and issue a new access token' },
      { method: 'POST', path: api('/auth/logout'), purpose: 'Revoke the current refresh-token session' },
      { method: 'GET', path: api('/users/me'), purpose: 'Get authenticated user profile', requiresAuthentication: true },
      { method: 'PATCH', path: api('/users/me'), purpose: 'Update authenticated user profile', requiresAuthentication: true },
      { method: 'GET', path: api('/users/:id'), purpose: 'Get safe public profile for an active user', requiresId: true },
      { method: 'POST', path: api('/donors'), purpose: 'Create authenticated DONOR profile', requiresAuthentication: true, requiresRole: 'DONOR' },
      { method: 'GET', path: api('/donors/me'), purpose: 'Get own donor profile', requiresAuthentication: true, requiresRole: 'DONOR' },
      { method: 'PATCH', path: api('/donors/me'), purpose: 'Update donor availability and self-reported donation date', requiresAuthentication: true, requiresRole: 'DONOR' },
      { method: 'GET', path: api('/donors/me/availability'), purpose: 'Get own donor availability', requiresAuthentication: true, requiresRole: 'DONOR' },
      { method: 'GET', path: api('/donors'), purpose: 'Search compatible donors with filters and pagination', requiresAuthentication: true },
      { method: 'POST', path: api('/requests/guest'), purpose: 'Create an emergency blood request without a patient account; returns a one-time request access token' },
      { method: 'GET', path: api('/requests/guest/:id'), purpose: 'View a guest request using its X-Request-Access-Token header', requiresId: true },
      { method: 'GET', path: api('/requests/guest/:id/matches'), purpose: 'Find eligible donor candidates for a guest request using its X-Request-Access-Token header', requiresId: true },
      { method: 'PATCH', path: api('/requests/guest/:id/cancel'), purpose: 'Cancel an owned pending guest request using its X-Request-Access-Token header', requiresId: true },
      { method: 'POST', path: api('/requests'), purpose: 'Legacy authenticated PATIENT request endpoint; new emergency requests should use /requests/guest', requiresAuthentication: true, requiresRole: 'PATIENT' },
      { method: 'GET', path: api('/requests'), purpose: 'List own requests (administrators can list all)', requiresAuthentication: true },
      { method: 'GET', path: api('/requests/:id'), purpose: 'Get an owned request or any request as an administrator', requiresAuthentication: true, requiresId: true },
      { method: 'PATCH', path: api('/requests/:id/status'), purpose: 'Cancel own pending request or administer a validated status transition', requiresAuthentication: true },
      { method: 'GET', path: api('/requests/matches?requestId='), purpose: 'Find active, available, date-eligible donors compatible with a pending request', requiresAuthentication: true, requiresRole: 'PATIENT or ADMIN' },
      { method: 'POST', path: api('/appointments'), purpose: 'Request an appointment for a matched blood request', requiresAuthentication: true, requiresRole: 'PATIENT' },
      { method: 'GET', path: api('/appointments'), purpose: 'List appointments for the authenticated patient or donor; administrators can list all', requiresAuthentication: true },
      { method: 'GET', path: api('/appointments/:id'), purpose: 'Get an appointment as a participant or administrator', requiresAuthentication: true },
      { method: 'PATCH', path: api('/appointments/:id/status'), purpose: 'Donors confirm or decline; patients cancel; administrators may moderate. Request completion/cancellation closes the active appointment automatically.', requiresAuthentication: true },
      { method: 'GET', path: api('/notifications'), purpose: 'List the authenticated user’s in-app notifications', requiresAuthentication: true },
      { method: 'PATCH', path: api('/notifications/:id/read'), purpose: 'Mark one of the authenticated user’s notifications as read', requiresAuthentication: true },
      { method: 'PATCH', path: api('/notifications/read-all'), purpose: 'Mark all of the authenticated user’s notifications as read', requiresAuthentication: true },
    ],
    adminAccessPolicy: {
      authenticationRequired: true,
      requiredRole: 'ADMIN',
      provisioning: 'The first administrator is created only by the local one-time npm run admin:create command. Public registration and profile updates cannot assign ADMIN.',
      availability: 'Admin management and analytics endpoints are not implemented yet; authenticated administrators receive HTTP 503 for those modules.',
    },
    notificationDelivery: 'In-app notifications are persisted in MongoDB. Notification writes are best-effort and do not roll back a successfully saved request or appointment. Notifications are scoped to the authenticated recipient.',
    plannedModules503: CONTRACTS,
    plannedPathPrefix: 'All planned endpoints below will also live under /api/v1.',
    errorShape: { error: { code: 'STRING', message: 'STRING', details: 'optional' } },
    statusCodes: {
      '200': 'Successful operation or validation pass',
      '201': 'Resource created',
      '400': 'Validation error or malformed identifier',
      '401': 'Authentication required or invalid credentials/token',
      '403': 'Forbidden role or inactive account',
      '404': 'Unknown route, missing resource, or unsupported method',
      '409': 'Conflict, such as duplicate account or donor profile',
      '413': 'Request body too large',
      '429': 'Rate limited',
      '503': 'Database readiness failure or a feature that still requires an unconfigured dependency',
    },
    medicalDisclaimer:
      'All blood compatibility and eligibility results are preliminary guidance only; actual transfusion decisions require professional blood-bank testing.',
  });
});

module.exports = router;
