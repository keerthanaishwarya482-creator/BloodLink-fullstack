const { test } = require('node:test');
const assert = require('node:assert/strict');

// Safe defaults let these isolated unit tests load config without a local .env.
process.env.ALLOWED_ORIGIN ||= 'http://localhost:5173';
process.env.MONGODB_URI ||= 'mongodb://127.0.0.1:27017/bloodlink_test';
process.env.JWT_SECRET ||= 'bloodlink-test-secret-that-is-at-least-sixty-four-characters-long-123456';
process.env.JWT_ACCESS_EXPIRES_IN ||= '15m';

const { requireRole } = require('../src/middleware/auth');
const { isAdminOwner } = require('../src/config/adminOwner');
const { validateInputs } = require('../scripts/create-admin');

function invokeRoleGuard(user, ...roles) {
  let statusCode;
  let responseBody;
  let nextCalled = false;
  const req = { user };
  const res = {
    status(code) { statusCode = code; return this; },
    json(body) { responseBody = body; return this; },
  };
  requireRole(...roles)(req, res, () => { nextCalled = true; });
  return { statusCode, responseBody, nextCalled };
}

test('only the configured owner email is recognized as the admin owner', () => {
  assert.equal(isAdminOwner({ role: 'ADMIN', email: 'keerthanaishwarya482@gmail.com' }), true);
  assert.equal(isAdminOwner({ role: 'ADMIN', email: 'KEERTHANAISHWARYA482@GMAIL.COM' }), true);
  assert.equal(isAdminOwner({ role: 'ADMIN', email: 'other@example.test' }), false);
  assert.equal(isAdminOwner({ role: 'PATIENT', email: 'keerthanaishwarya482@gmail.com' }), false);
});

test('admin role guard rejects missing users with 401', () => {
  const result = invokeRoleGuard(undefined, 'ADMIN');
  assert.equal(result.statusCode, 401);
  assert.equal(result.nextCalled, false);
});

test('admin role guard rejects non-admin users with 403', () => {
  const result = invokeRoleGuard({ role: 'PATIENT' }, 'ADMIN');
  assert.equal(result.statusCode, 403);
  assert.equal(result.nextCalled, false);
});

test('admin role guard allows only the designated owner account', () => {
  const result = invokeRoleGuard({ role: 'ADMIN', email: 'keerthanaishwarya482@gmail.com' }, 'ADMIN');
  assert.equal(result.nextCalled, true);
  assert.equal(result.statusCode, undefined);
});

test('admin role guard rejects any other ADMIN account', () => {
  const result = invokeRoleGuard({ role: 'ADMIN', email: 'someone-else@example.test' }, 'ADMIN');
  assert.equal(result.statusCode, 403);
  assert.equal(result.responseBody.error.code, 'ADMIN_OWNER_ONLY');
  assert.equal(result.nextCalled, false);
});

test('first-admin input validation rejects malformed identity and weak passwords', () => {
  assert.throws(() => validateInputs('X', 'not-an-email', 'short1', 'short1'));
  assert.throws(() => validateInputs('Valid Name', 'valid@example.test', '12345678', '12345678'));
  assert.throws(() => validateInputs('Valid Name', 'valid@example.test', 'GoodPass123', 'DifferentPass123'));
  assert.throws(() => validateInputs('Valid Name', 'valid@example.test', 'A'.repeat(71) + '12', 'A'.repeat(71) + '12'));
});

test('first-admin input validation accepts a valid administrator account', () => {
  assert.doesNotThrow(() => validateInputs('BloodLink Owner', 'owner@example.test', 'StrongPass123', 'StrongPass123'));
});
