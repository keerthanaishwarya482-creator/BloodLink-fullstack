# BloodLink quality and security update

## Changes included

- Donor profile setup now requires a completed eligibility check with status `May Meet Basic Eligibility`.
- `Medical Screening Required` and `Temporarily Not Eligible` results are blocked from donor profile setup.
- Eligibility answers and reason details remain in memory only; the registration flow sends only the donor's name and blood group to the API and stores only the profile fields locally.
- Added an eligibility reset method to keep tests isolated and avoid stale in-memory results.
- Updated frontend tests to await asynchronous setup errors, test blocked eligibility outcomes, and establish a signed-in donor fixture for the successful profile test.
- Backend contract test now recognizes that `/requests/contract` can be matched by the protected `/:id` route and correctly return 401 without authentication.
- Backend donor pagination test now uses a unique city per test run so older records in the separate `bloodlink_test` database do not affect the expected page totals.

## Existing admin security and visual features checked in source

- Backend owner-only admin identity is configured for `keerthanaishwarya482@gmail.com` and enforced by authentication/role middleware.
- The admin login route references `public/images/admin-login-hero.png`.
- Global and admin-specific hover/focus styles and reduced-motion handling are present in the stylesheet.

## Verification limitations

- Backend JavaScript syntax check passed for `test/api.test.js`.
- Full frontend Vitest and build could not be run in this environment because frontend dependencies were not available and package installation timed out. The frontend project uses `bun.lock` and does not include an npm package lockfile.
- Full backend API tests were not run here. They require the user's local backend `.env` with MongoDB credentials. The test harness explicitly selects the separate `bloodlink_test` database; it does not select the production `bloodlink` database.
- No `.env` or credential files are included in this ZIP. Keep the existing local `.env` file private and copy it into the extracted backend folder if needed.

## Medical disclaimer

`May Meet Basic Eligibility` is not medical approval to donate. Final donor screening must be completed by qualified blood-bank staff.
