# BloodLink UI update

- Added a responsive top navigation bar with Home, Find Donors, Requests, Admin, and Login links.
- Admin remains publicly discoverable, but the existing administrator sign-in and API-side authorization remain in place. Non-admin accounts are still rejected by the admin portal.
- Login opens the existing profile sign-in section using `?mode=login`; it does not create a new authentication system.
- Added consistent hover, focus-visible, active/touch, and reduced-motion feedback across interactive controls and cards.
- Preserved the existing backend, API services, database configuration, PWA manifest, and existing admin dashboard behavior.

## Verification note
The project dependencies were not installed in this environment, so a production build and automated tests could not be run here. Run `npm install`, `npm run build`, and `npm test` in the `frontend` folder before deployment.
