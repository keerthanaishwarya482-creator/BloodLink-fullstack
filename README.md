# BloodLink — Full-stack integrated source

This release contains the advanced BloodLink frontend and the repaired Express/MongoDB backend in one folder. The frontend styling and layout have been retained. API adapters were updated to match the backend's real response shapes and versioned paths.

## Folder layout

- `frontend/` — TanStack Start / React frontend
- `backend/` — Express API, Mongoose models, MongoDB persistence, tests
- `start-local.bat` — opens the backend and frontend development servers in separate Windows terminals

## One-time setup

### 1. Backend environment

Open `backend/`. If you already have a working local `backend/.env`, **keep it** and do not overwrite it. Otherwise copy `backend/.env.example` to `backend/.env` and fill in your own MongoDB Atlas URI and a random JWT secret (at least 64 characters). Set `ALLOWED_ORIGIN=http://localhost:5173` for local frontend development.

Never upload or share your real `.env` file.

### 2. Frontend environment

Copy `frontend/.env.example` to `frontend/.env.local`. It should contain:

```env
VITE_BLOODLINK_API_URL=http://localhost:3000/api/v1
```

### 3. Install packages

Open two terminals from this folder.

Backend terminal:

```cmd
cd backend
npm install
```

Frontend terminal:

```cmd
cd frontend
npm install
```

### 4. Start BloodLink

From the full-stack root, double-click `start-local.bat`, or run the commands in two terminals:

Backend:

```cmd
cd backend
npm run dev
```

Frontend:

```cmd
cd frontend
npm run dev
```

Open the Vite URL printed in the frontend terminal (normally `http://localhost:5173`). Backend health: `http://localhost:3000/api/v1/health`. API documentation: `http://localhost:3000/api/v1/docs`.

## Features connected to the backend

- Account registration and login using the backend's `accessToken` / user response contract
- HTTP-only refresh-cookie support and access-token refresh retry
- User profile and blood-group updates
- Donor profile creation for an account registered with the DONOR role
- Protected donor search and server-side blood-group compatibility filtering
- Blood request creation, persistence, request history sync, status refresh, and cancellation
- Server-side eligible donor candidate discovery for a pending request
- Appointment list / create API service methods
- Persisted in-app notification API service methods
- Existing frontend eligibility guidance, voice UI, location UI, and map components retained

## Important limitations — do not treat these as live features yet

The backend intentionally returns `503` for communities, verified certificates, and password reset until their storage / authorization / delivery work is implemented. Administrator-only analytics and account status endpoints are available under `/api/v1/admin`; see `DEPLOYMENT-READINESS.md`. The frontend may still show those advanced screens, but those operations are not database-backed in this release.

The donor database currently stores no geographic coordinates. Donor search therefore returns eligible available donor profiles without a distance or donor map marker. The radius control cannot be enforced by the server yet.

Candidate discovery does not contact or automatically assign donors. An authorized administrator must assign a donor through a future admin workflow. Donor contact details are not exposed by the donor-search endpoint. A blood bank must independently confirm medical eligibility and compatibility.

The availability calendar's day-by-day preferences remain local to the device; only the donor's overall available/unavailable flag is synced. Email, SMS, and web-push delivery are not configured.

## Verification status

- Backend JavaScript syntax checks: passed.
- Backend non-MongoDB test batch: 44 passed, 0 failed.
- Frontend modified TypeScript/TSX syntax transpilation: passed.
- Frontend `npm run build` / Vitest: not run because frontend packages were not installed in this environment.
- MongoDB integration test and live Atlas connection: not run. Use your existing local `.env` and run the backend tests on your machine to verify your database connection.

See `backend/VERIFICATION-REPORT.md` for the backend test details.
