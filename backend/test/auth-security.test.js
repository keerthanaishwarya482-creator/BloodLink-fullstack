const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

// These safe test defaults allow the token utilities to load without reading
// or printing the developer's .env file. Existing environment values win.
process.env.ALLOWED_ORIGIN ||= 'http://localhost:5173';
process.env.MONGODB_URI ||= 'mongodb://127.0.0.1:27017/bloodlink_test';
process.env.JWT_SECRET ||= 'bloodlink-test-secret-that-is-at-least-sixty-four-characters-long-123456';
process.env.JWT_ACCESS_EXPIRES_IN ||= '15m';

const {
  ACCESS_TOKEN_ALGORITHM,
  createAccessToken,
  verifyAccessToken,
  createRefreshToken,
  hashToken,
} = require('../src/utils/tokens');
const { getRefreshCookie } = require('../src/utils/refreshCookie');
const { JWT_SECRET } = require('../src/config');

const validUser = {
  _id: { toString: () => '507f1f77bcf86cd799439011' },
  role: 'DONOR',
};

test('access tokens are signed with HS256 and expected issuer/audience', () => {
  const token = createAccessToken(validUser);
  const decoded = jwt.decode(token, { complete: true });

  assert.equal(decoded.header.alg, 'HS256');
  assert.equal(ACCESS_TOKEN_ALGORITHM, 'HS256');

  const payload = verifyAccessToken(token);
  assert.equal(payload.sub, '507f1f77bcf86cd799439011');
  assert.equal(payload.role, 'DONOR');
  assert.equal(payload.iss, 'bloodlink-api');
  assert.equal(payload.aud, 'bloodlink-client');
});

test('access-token verification rejects a different signing algorithm', () => {
  const token = jwt.sign(
    { sub: '507f1f77bcf86cd799439011', role: 'DONOR' },
    JWT_SECRET,
    { algorithm: 'HS384', issuer: 'bloodlink-api', audience: 'bloodlink-client', expiresIn: '1m' }
  );

  assert.throws(() => verifyAccessToken(token), /invalid algorithm/i);
});

test('access-token verification rejects a malformed subject', () => {
  const token = jwt.sign(
    { sub: 'not-an-object-id', role: 'DONOR' },
    JWT_SECRET,
    { algorithm: 'HS256', issuer: 'bloodlink-api', audience: 'bloodlink-client', expiresIn: '1m' }
  );

  assert.throws(() => verifyAccessToken(token), /invalid access-token payload/i);
});

test('refresh tokens are 128 hexadecimal characters and hash consistently', () => {
  const token = createRefreshToken();
  assert.match(token, /^[a-f\d]{128}$/i);
  assert.equal(hashToken(token), hashToken(token));
  assert.notEqual(hashToken(token), hashToken(createRefreshToken()));
});

test('refresh cookie parser accepts only the expected raw token format', () => {
  const token = 'a'.repeat(128);
  assert.equal(getRefreshCookie(`other=value; bloodlink_refresh=${token}`), token);
  assert.equal(getRefreshCookie('bloodlink_refresh=%E0%A4%A'), null);
  assert.equal(getRefreshCookie(`bloodlink_refresh=${'g'.repeat(128)}`), null);
  assert.equal(getRefreshCookie('bloodlink_refresh=short'), null);
  assert.equal(getRefreshCookie(''), null);
});
