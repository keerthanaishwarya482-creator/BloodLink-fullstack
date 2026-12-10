const REFRESH_COOKIE = 'bloodlink_refresh';
const REFRESH_TOKEN_PATTERN = /^[a-f\d]{128}$/i;

/**
 * Read the refresh token without URI-decoding untrusted cookie content.
 * Refresh tokens are generated as 128-character hexadecimal strings.
 */
function getRefreshCookie(cookieHeader = '') {
  if (typeof cookieHeader !== 'string' || cookieHeader.length > 8192) {
    return null;
  }

  const prefix = `${REFRESH_COOKIE}=`;
  const item = cookieHeader
    .split(';')
    .map((value) => value.trim())
    .find((value) => value.startsWith(prefix));

  if (!item) return null;

  const token = item.slice(prefix.length);
  return REFRESH_TOKEN_PATTERN.test(token) ? token : null;
}

module.exports = { getRefreshCookie };
