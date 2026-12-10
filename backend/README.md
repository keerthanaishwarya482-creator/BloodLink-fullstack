# BloodLink Backend

Express backend for the BloodLink blood donation application. The current implementation uses MongoDB (through Mongoose), JWT access tokens, refresh-token sessions, user profiles, donor profiles, donor search, blood-request management, request-specific donor matching, in-app notifications, appointment scheduling, blood compatibility calculations, and input validation.

Only genuinely unfinished modules return HTTP 503. The API does not simulate successful writes or return fake records.

## Requirements

- Node.js 20 or newer
- MongoDB connection string

## Configuration

Create a local `.env` file in the project root. Do not commit or share this file. Configure:

- `PORT` — server port (default 3000)
- `ALLOWED_ORIGIN` — exact frontend origin, for example `http://localhost:5173`
- `MONGODB_URI` — MongoDB connection string (required)
- `MONGODB_DB_NAME` — optional database name (default `bloodlink`)
- `JWT_SECRET` — secret of at least 64 characters (required)
- `JWT_ACCESS_EXPIRES_IN` — access-token lifetime such as `15m`, `1h`, or `1d` (default `15m`)
- `TRUST_PROXY` — optional trusted-proxy configuration

The application validates required configuration before starting. Never put real secrets in source code, screenshots, or public repositories.

## Install and run

```bash
npm install
npm start
```

The API listens on the configured port and uses the `/api/v1` prefix.

## Health checks

- `GET /api/v1/health` — liveness check. Confirms the process is responding and reports the configured capabilities. It can remain healthy while MongoDB is temporarily disconnected.
- `GET /api/v1/health/ready` — readiness check. Returns HTTP 200 only while the Mongoose connection is connected; otherwise it returns HTTP 503.

## Implemented endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Liveness and capability summary |
| GET | `/health/ready` | MongoDB readiness |
| GET | `/docs` | API catalog |
| GET | `/blood/groups` | List canonical blood groups |
| GET | `/blood/compatibility/:group` | Compatible donor groups |
| GET | `/blood/donation-options/:group` | Recipient groups a donor group can donate to |
| GET | `/blood/pair` | Check a donor/recipient pair |
| POST | `/blood/eligibility` | Calculate donor eligibility |
| POST | `/validate/registration` | Validate registration payload only |
| POST | `/validate/login` | Validate login payload shape only |
| POST | `/validate/donation-request` | Validate donation-request payload only |
| POST | `/auth/register` | Register a PATIENT, DONOR, or ORGANIZER |
| POST | `/auth/login` | Authenticate and create a session |
| POST | `/auth/refresh` | Rotate refresh token and issue access token |
| POST | `/auth/logout` | Revoke refresh-token session |
| GET | `/users/me` | Get own profile (authentication required) |
| PATCH | `/users/me` | Update own profile (authentication required) |
| GET | `/users/:id` | Get safe public profile |
| POST | `/donors` | Create donor profile (DONOR role required) |
| GET | `/donors/me` | Get own donor profile |
| PATCH | `/donors/me` | Update donor profile |
| GET | `/donors/me/availability` | Get own availability |
| GET | `/donors` | Search donors (authentication required) |
| POST | `/requests` | Create a blood request (PATIENT role required) |
| GET | `/requests` | List own requests; ADMIN can list all |
| GET | `/requests/:id` | Get own request; ADMIN can get any request |
| PATCH | `/requests/:id/status` | Cancel own pending request or perform an ADMIN status transition |
| GET | `/requests/matches?requestId=` | Find compatible, available, date-eligible donors for a pending request |
| POST | `/appointments` | Request an appointment for a matched blood request (PATIENT role required) |
| GET | `/appointments` | List the authenticated user's appointments; ADMIN can list all |
| GET | `/appointments/:id` | Get an appointment as a participant or ADMIN |
| PATCH | `/appointments/:id/status` | Confirm, decline, or cancel an appointment according to role |
| GET | `/notifications` | List the authenticated user's in-app notifications |
| PATCH | `/notifications/:id/read` | Mark one owned notification as read |
| PATCH | `/notifications/read-all` | Mark all owned notifications as read |

All paths are relative to `/api/v1`.

### Blood-request workflow

- Only an authenticated `PATIENT` account with a blood group on its profile can create a request. The patient name and blood group are copied from the authenticated account; clients cannot submit a different identity or blood group.
- A patient can list, view, and cancel their own pending requests. Administrators can view all requests and perform the controlled `PENDING -> MATCHED -> COMPLETED` lifecycle or cancel a request.
- `GET /api/v1/requests/matches?requestId=...` returns active donors who are available, pass the application's 90-day date interval, and have a compatible red-cell blood group. It does not expose donor phone numbers or patient contact details.
- Only an administrator can assign a donor. Assignment atomically reserves the donor by setting availability to false, preventing the same donor from being assigned to two requests concurrently.
- When an administrator marks a matched request completed, the donor's last-donation date is updated to the current UTC date and availability remains disabled. The blood bank must still verify the actual donation and medical eligibility.
- When an administrator matches a donor, both the patient and matched donor receive an in-app notification. Request completion/cancellation and appointment events also create in-app notifications.
- A patient can request one active appointment for a matched request. The matched donor can confirm or decline; the patient can cancel; administrators can moderate pending or confirmed appointments.
- Appointment requests require a future ISO date-time with a timezone. A unique database index prevents multiple active appointments for the same blood request.

## Features still pending

- Password reset email delivery
- Communities
- Admin-management APIs and analytics (not yet implemented)

The remaining modules declared in `GET /api/v1/docs` return HTTP 503 until their required implementation and dependencies are available. The `/admin/*` route prefix is already protected: unauthenticated requests receive 401, non-admin accounts receive 403, and authenticated administrators receive 503 until the admin features are implemented.

### Notifications and appointments

- Notifications are private to the authenticated recipient. Users can list, filter unread notifications, mark one as read, or mark all as read.
- Appointment records are visible only to the patient, matched donor, or an administrator. Donors can confirm/decline requests; patients can cancel their own appointments; administrators can moderate open appointments.
- In-app notification writes are best-effort: a notification persistence failure is logged and does not roll back a successfully saved request or appointment. The underlying business operation remains successful.
- Notifications are stored in MongoDB only; email, SMS, and push delivery are not included.

## Tests

Run the automated suite with:

```bash
npm test
```

The integration tests start the API and use the configured MongoDB test database. Configure valid local test credentials before running them. The tests must not be run against production data.

## First administrator setup

Public registration and profile updates cannot create or promote an `ADMIN` account. Create the first administrator from the backend project directory using:

```bash
npm run admin:create
```

Run this command once in an interactive terminal. It connects to the configured MongoDB database, asks for the administrator name and email, and reads the password without displaying it. The password is not accepted as a command-line argument or written to `.env`. The command refuses to run if an administrator already exists. Keep the resulting credentials private. The first-admin bootstrap lock is stored in MongoDB to prevent a second concurrent bootstrap.

The command creates the first administrator only and only accepts `keerthanaishwarya482@gmail.com`; it does not implement admin-management APIs or provide a public admin-registration endpoint. If the bootstrap process is interrupted after the lock is created, inspect the `bloodlink_admin_bootstrap_locks` collection before retrying; do not delete its lock if an administrator already exists.

## Security

### Access and refresh token protections

- Access JWTs are signed and verified with the HS256 algorithm only.
- Access-token issuer, audience, and MongoDB ObjectId subject are validated.
- Refresh tokens are random 64-byte values; only SHA-256 hashes are stored.
- Refresh tokens rotate on use. Reuse of a previously revoked token revokes the user's remaining active sessions.
- The refresh cookie is HttpOnly and parsed without URI-decoding untrusted values.
- Public registration accepts only PATIENT, DONOR, and ORGANIZER roles; it cannot create an ADMIN account. Profile updates cannot change a user role.
- Admin privileges are restricted to `keerthanaishwarya482@gmail.com`; the backend checks this owner identity globally for ADMIN accounts, including role-based access paths outside `/admin/*`.
- Passwords are hashed with bcrypt.
- Refresh tokens are stored as hashes in MongoDB sessions and sent using an HttpOnly cookie.
- Protected routes require a valid JWT access token.
- CORS is restricted to the configured frontend origin.
- Rate limiting, Helmet security headers, request-size limits, input validation, and `Cache-Control: no-store` are enabled.
- API error responses do not expose stack traces or secrets.
- Malformed JSON returns HTTP 400 (`INVALID_JSON`); request bodies above the 64 KB limit return HTTP 413 (`BODY_TOO_LARGE`).
- On `SIGINT` or `SIGTERM`, the server stops accepting new requests, allows active requests to finish, and then disconnects MongoDB. A 10-second shutdown deadline closes remaining HTTP connections as a fallback.

## Medical safety

Blood compatibility and eligibility calculations are preliminary guidance only. Actual transfusion decisions require professional blood-bank testing, including typing, antibody screening, and cross-matching by qualified medical staff.

Appointment lifecycle safeguards: donor decline reopens the blood request and releases the donor from the reservation (the donor must explicitly mark availability again); patient cancellation permits rescheduling while retaining the match; administrator cancellation reopens the request; and completing or cancelling a blood request closes any active appointment with a matching terminal status. Appointment completion is driven by completing the parent blood request, not by a standalone appointment status update.


## Frontend integration contract

The paired frontend must set `VITE_BLOODLINK_API_URL` to the versioned API root (for local development: `http://localhost:3000/api/v1`). Authentication responses use `accessToken` and `user`; the frontend sends bearer access tokens and includes the HTTP-only refresh cookie. Blood requests are created from the authenticated patient account, so the account blood group is authoritative. Donor candidate discovery is not donor contact or automatic assignment.

Hospital location text is stored separately from the matching city. The current backend does not collect donor coordinates, so map screens must not imply that donor positions or distances are available.
