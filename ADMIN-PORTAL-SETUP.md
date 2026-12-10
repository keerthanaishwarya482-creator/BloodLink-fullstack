# BloodLink Admin Portal

The administrator interface is available at `/admin` and uses the existing backend's role-protected admin API.

## Included

- Administrator sign-in using the normal `/api/v1/auth/login` endpoint.
- Server-side role and owner-identity verification; only `keerthanaishwarya482@gmail.com` can use administrator privileges.
- Overview cards for users, donors, blood requests and appointments.
- 30-day blood-request activity chart and request-status summary.
- Paginated user list with name/email search and role/status filters on the current page.
- Account status changes (`ACTIVE`, `PENDING`, `SUSPENDED`) through the protected admin API.
- Admin accounts are not offered status changes in the UI; the API also prevents an administrator from suspending their own account.

## Local setup

1. Start MongoDB Atlas and the backend as usual.
2. In `frontend/.env.local`, make sure the API root is configured:

   ```env
   VITE_BLOODLINK_API_URL=http://localhost:3000/api/v1
   ```

3. Restart the Vite frontend after changing environment variables.
4. Create the first administrator once, from a terminal in the backend folder:

   ```bash
   npm run admin:create
   ```

   The script securely prompts for the admin name, email and password. It only permits `keerthanaishwarya482@gmail.com` and refuses to create a second initial administrator. Keep the credentials private.
5. Open the frontend at `http://localhost:8080/admin` (or the local URL printed by Vite), then sign in with that administrator account.

## Important

- Public registration cannot create an administrator. Only `keerthanaishwarya482@gmail.com` is authorized for administrator access; other ADMIN-role accounts are denied by the backend.
- Do not commit `.env`, `.env.local`, database credentials, JWT secrets, Resend keys or Twilio tokens.
- All API requests made by an `ADMIN` account are checked against the designated owner email. A different account with an `ADMIN` role is denied, including routes that check the role directly.
- The dashboard currently exposes the analytics and user-management capabilities implemented by the backend. It does not add request moderation or donor-record editing endpoints that the backend does not provide.
