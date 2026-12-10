# BloodLink deployment readiness

## Work completed in this handoff

- Added administrator-only analytics summary endpoint: `GET /api/v1/admin/analytics/summary`.
- Added administrator-only daily request series: `GET /api/v1/admin/analytics/requests-over-time?days=30` (7–365 days).
- Added administrator-only paginated account listing/search: `GET /api/v1/admin/users`.
- Added administrator-only account status update: `PATCH /api/v1/admin/users/:id/status` with `ACTIVE`, `SUSPENDED`, or `PENDING`. An administrator cannot suspend their own account.
- Admin endpoints require a valid access token and `ADMIN` role. Public registration cannot create an administrator; use the existing local `npm run admin:create` workflow.
- Persisted in-app notifications are already implemented in the supplied backend (list, unread count, mark one read, mark all read).

## Still blocked / not honestly marked complete

1. **Email/SMS integration code:** Resend email and Twilio SMS adapters are now implemented in the backend. Add valid provider credentials as hosting secrets and verify the sender/phone configuration before claiming live delivery. Email notifications default to enabled; SMS is opt-in and defaults to disabled. Users can update both settings with `PATCH /api/v1/notifications/preferences` using `{ "emailNotificationsEnabled": true, "smsNotificationsEnabled": true }`. SMS also requires a valid phone number in the user profile. External messages intentionally contain only a generic alert and direct users to sign in, rather than exposing request or health details.
2. **Production build verification:** dependencies could not be fully installed in this packaging environment, so frontend production build, lint, and complete backend tests could not be run here. Run the commands below in an environment with package-registry access.
3. **Live deployment:** no hosting project, production domain, production MongoDB credentials, or provider secrets were supplied. Therefore no live deployment or production health check has been performed.
4. Existing unfinished modules remain as documented in `INTEGRATION-STATUS.md` (communities, verified donation certificates, password recovery, persistent calendar/geospatial donor matching, and donor accept/decline workflow).

## Required environment configuration

Backend environment variables:

- `PORT` (hosting platform's assigned port, if required)
- `ALLOWED_ORIGIN` (exact HTTPS frontend origin; no trailing slash)
- `MONGODB_URI` (production MongoDB connection string)
- `JWT_SECRET` (unique random secret of at least 64 characters)
- `JWT_ACCESS_EXPIRES_IN=15m`
- `TRUST_PROXY` (set according to the hosting platform's proxy topology)

Frontend build variable:

- `VITE_BLOODLINK_API_URL=https://YOUR_API_HOST/api/v1`

Set secrets in the hosting provider's secret/environment-variable dashboard. Never commit `.env` files. Add `RESEND_API_KEY`, `NOTIFICATION_FROM_EMAIL`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM_NUMBER` to enable both channels.

## Verification commands

From `backend/`:

```bash
npm ci
npm test
npm start
```

From `frontend/` (the supplied lockfile is `bun.lock`):

```bash
bun install --frozen-lockfile
bun run test
bun run lint
bun run build
```

After deployment, verify `GET /api/v1/health` and `GET /api/v1/health/ready`, then perform authenticated smoke tests for donor registration, emergency request creation, in-app notifications, and the admin analytics endpoints.

## Safety and operational note

Blood group compatibility and donor eligibility are informational software checks only. Qualified medical staff / a licensed blood bank must make final eligibility, crossmatch, and transfusion decisions. Admin analytics must not be used as a substitute for clinical review.
