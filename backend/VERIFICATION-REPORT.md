# BloodLink Backend — Step 8 Repair Report

## Changes made

- Appointment lifecycle is now tied to its parent blood request. Cancelling a matched request closes its active appointment as `CANCELLED`; completing a matched request closes it as `COMPLETED`.
- Completing a matched request continues to record the donor's last donation date and keep the donor unavailable.
- Donor appointment decline reopens the parent request and clears its donor match. The declining donor is left unavailable until they explicitly opt in again.
- Administrator appointment cancellation reopens the request and releases the donor's availability.
- Patient appointment cancellation closes the appointment but keeps the donor match so the patient can reschedule.
- Appointment creation rechecks the matched request after inserting the appointment and cancels the inserted appointment if the request changed concurrently.
- Added `APPOINTMENT_COMPLETED` notification support.
- Updated API documentation and README lifecycle notes.
- Added a separate `hospitalLocation` field to blood requests so the full hospital address is not incorrectly used as the donor-matching city.
- Added route-level API tests for appointment creation, donor decline, request cancellation, request completion, and notification recipient scoping.

## Verification performed

- JavaScript syntax checks across `src`, `scripts`, and `test`: passed.
- Route/model import smoke test: passed.
- Dependency resolution with `npm ls --depth=0`: passed for all 8 declared dependencies.
- Non-MongoDB test batch: 44 passed, 0 failed.

Command used for the non-MongoDB test batch:

```sh
ALLOWED_ORIGIN=http://localhost:5173 \
MONGODB_URI=mongodb://127.0.0.1:27017/bloodlink_test \
JWT_SECRET=0123456789012345678901234567890123456789012345678901234567890123 \
node --test \
  test/admin-security.test.js \
  test/appointment-notification-api.test.js \
  test/appointment-notification-domain.test.js \
  test/auth-security.test.js \
  test/error-handling.test.js \
  test/graceful-shutdown.test.js \
  test/request-domain.test.js \
  test/security-validation.test.js
```

## Not verified in this environment

- `test/api.test.js` was not run because it requires a reachable MongoDB test database. No MongoDB server was available in this environment.
- Real MongoDB index creation, persistence, and multi-request race behavior must still be checked against the user's configured test database.
- Email/SMS/push delivery, password reset, email verification, admin-management APIs, communities, verified certificates, and analytics remain unavailable or require external providers / further implementation.
- The frontend production build and Vitest suite were not run because frontend dependencies were not installed in this environment. TypeScript/TSX syntax transpilation was checked for the modified files only.
- A live MongoDB connection was not made; database credentials are intentionally not included in this release.

## Scope and secrets

- The paired frontend was integrated separately in the full-stack release. The original frontend visual design and component styling were retained; API service adapters and account access controls were updated.
- No real `.env` file was opened, read, copied, or changed. The release contains only safe `.env.example` templates and excludes real `.env` files, `node_modules`, and `.git`.
- No Steps 1–7 features were intentionally removed. The request and appointment routes were updated only to coordinate their lifecycle.
