# BloodLink dashboard image and bottom navigation update

This update makes two visible UI changes:

1. The admin dashboard welcome banner now includes the existing BloodLink blood-donation image (`/images/admin-login-donation.jpg`) with a responsive gradient overlay so the heading remains readable.
2. The app's fixed bottom navigation tabs now have gentle hover feedback: a light rose background, red text, slight lift, soft shadow, and subtle icon scale. Active and keyboard-focus states are also styled.

The existing admin login, owner-only authorization, backend routes, database configuration, and API services are preserved. No private `.env` files are included; keep using your own local environment files.

A full frontend build was not run in this environment because dependencies are not installed.
