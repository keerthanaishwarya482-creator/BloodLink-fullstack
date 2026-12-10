# BloodLink integration status

This package combines the supplied `BloodLink-FullStack-Integrated.zip` with the donor-registration and guest-emergency-request integration patch. It is a development integration build, not a claim that every planned module is complete.

## Implemented in the source package

- Frontend profile registration presents **Create donor account** and signs up with the `DONOR` role. Patient/family emergency requests are described as account-free.
- Frontend API base is configurable with `VITE_BLOODLINK_API_URL` and the example points to `http://localhost:3000/api/v1`.
- Authentication frontend service maps access tokens/user details and supports refresh-token retry.
- Donor search, donor availability, donor profile, blood request, candidate lookup, appointments, and in-app notification service methods are wired to the backend endpoints where those endpoints are implemented.
- Public guest emergency request endpoints create MongoDB records, issue a one-time random access token, store only its hash, and provide guest status/match/cancel operations.
- Guest request creation is rate-limited. Candidate discovery is informational only; it does not automatically contact or assign donors.
- Backend health and database readiness endpoints are present. Backend security middleware includes CORS, Helmet, rate limits, request validation, and error handling.
- Backend `.env.example` now documents the frontend origin `http://localhost:8081`, matching the user's observed Vite port.

## Verified from the user's machine (reported in conversation)

- MongoDB Atlas connected to database `bloodlink`.
- Backend started on port `3000`.
- `GET /api/v1/health` returned `status: ok`.
- `GET /api/v1/health/ready` returned `status: ready` and `database: connected`.
- Frontend Vite server started on port `8081` and the website opened in the browser.
- Frontend `.env` was created locally with `VITE_BLOODLINK_API_URL=http://localhost:3000/api/v1`.

These checks were performed on the user's computer before the source patch was applied. They do not prove that the patched build has passed end-to-end tests.

## Additional work in this handoff

- Added protected admin analytics summary and requests-over-time endpoints.
- Added protected admin account listing/search and account status management endpoints.
- Existing in-app notifications are persisted and support listing, unread counts, and read-state updates.
- Resend email and Twilio SMS delivery adapters are implemented. Delivery is attempted for enabled channels after in-app persistence; provider failures do not roll back the underlying request/appointment action.
- Notification preferences are stored per user and can be updated through `PATCH /api/v1/notifications/preferences`. Email defaults to enabled; SMS defaults to opt-in disabled. SMS requires a user phone number. External messages use generic wording and do not disclose request/health details.
- See `DEPLOYMENT-READINESS.md` for API details and the remaining deployment blockers.

## Still incomplete / must not be represented as connected

- Admin management and analytics API handlers/dashboard: backend currently returns protected `503` responses for these unfinished routes.
- Communities persistence and membership: unfinished (`503`).
- Verified donation certificates / blood-bank authorization workflow: unfinished (`503`).
- Donor-side request inbox, accept/decline, and automated assignment/contact: unfinished. Candidate matches are not contacted automatically.
- Persistent day-by-day donor availability calendar and donor coordinate/radius matching: unfinished.
- Email verification, password reset, and external email/SMS/web-push delivery: require provider integration and are not implemented.
- Full frontend TypeScript/build/Vitest verification and full backend suite were not completed in this packaging environment. Dependency installation did not complete; `npm test` could not run because dependencies such as `express`, `mongoose`, `jsonwebtoken`, and `zod` were unavailable here.
- The actual MongoDB URI and JWT secret are private machine-specific settings and are intentionally not included.

## Local setup

1. Copy `backend/.env.example` to `backend/.env` and fill in the user's own MongoDB Atlas URI and a strong JWT secret. Set `ALLOWED_ORIGIN=http://localhost:8081` for the currently used Vite port. Never share or commit `.env`.
2. Copy `frontend/.env.example` to `frontend/.env`. It should contain `VITE_BLOODLINK_API_URL=http://localhost:3000/api/v1`.
3. In separate terminals, run `npm ci` inside `backend` and `frontend`.
4. Start backend with `npm start` inside `backend`; start frontend with `npm run dev` inside `frontend`.
5. Verify `http://localhost:3000/api/v1/health/ready`, then test donor signup and an emergency guest request in the browser.

## Important safety note

BloodLink's compatibility and eligibility results are preliminary software guidance only. Final donor eligibility, blood typing, crossmatching, and transfusion decisions must be confirmed by qualified medical staff / a blood bank.
