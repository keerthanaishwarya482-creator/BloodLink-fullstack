// The sole account allowed to use BloodLink administrator privileges.
// This is intentionally enforced by the API, not by frontend visibility.
const ADMIN_OWNER_EMAIL = 'keerthanaishwarya482@gmail.com';

function isAdminOwner(user) {
  return Boolean(
    user &&
    user.role === 'ADMIN' &&
    String(user.email || '').trim().toLowerCase() === ADMIN_OWNER_EMAIL
  );
}

module.exports = { ADMIN_OWNER_EMAIL, isAdminOwner };
