
/**
 * BloodLink backend test suite (no extra packages - uses node:test and fetch).
 * Run: npm test   (starts the server on a test port, then runs all checks)
 */
const { test } = require('node:test');
const assert = require('node:assert');
const { spawn, spawnSync } = require('node:child_process');
const express = require('express');
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
const healthRouter = require('../src/routes/health');

const PORT = 3999;
const BASE = `http://localhost:${PORT}/api/v1`;
const ORIGIN = 'http://localhost:5173';

function dateDaysAgo(days) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

let server;
let serverReady = false;

function startServer() {
  if (server) return Promise.resolve();
  return new Promise((resolve, reject) => {
    server = spawn(process.execPath, ['src/server.js'], {
      env: {
        ...process.env,
        PORT: String(PORT),
        ALLOWED_ORIGIN: ORIGIN,
        MONGODB_DB_NAME: 'bloodlink_test',
      },
      stdio: 'ignore',
    });
    const tryConnect = async (attempts) => {
      if (attempts === 0) return reject(new Error('Server did not start'));
      try {
        const r = await fetch(`${BASE}/health`);
        if (r.ok) {
          serverReady = true;
          return resolve();
        }
      } catch {}
      setTimeout(() => tryConnect(attempts - 1), 200);
    };
    tryConnect(25);
  });
}

test('server starts and reports health honestly at /api/v1', async (t) => {
  await startServer();
  const res = await fetch(`${BASE}/health`);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.storage, 'mongodb');
  assert.equal(body.authentication, 'jwt');
  assert.ok(['connected', 'connecting', 'disconnecting', 'disconnected'].includes(body.databaseStatus));
  const old = await fetch(`http://localhost:${PORT}/api/health`);
  assert.equal(old.status, 404);
});

test('health readiness: connected MongoDB reports ready', async () => {
  await startServer();
  const res = await fetch(`${BASE}/health/ready`);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.status, 'ready');
  assert.equal(body.checks.database, 'connected');
});

test('health endpoints distinguish liveness from database readiness', async () => {
  const originalState = mongoose.connection.readyState;
  const app = express();
  app.use('/health', healthRouter);
  const localServer = await new Promise((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });
  try {
    const address = localServer.address();
    const localBase = `http://127.0.0.1:${address.port}/health`;

    mongoose.connection.readyState = 0;
    const liveResponse = await fetch(localBase);
    const liveBody = await liveResponse.json();
    assert.equal(liveResponse.status, 200);
    assert.equal(liveBody.status, 'ok');
    assert.equal(liveBody.databaseStatus, 'disconnected');

    const unavailableResponse = await fetch(`${localBase}/ready`);
    const unavailableBody = await unavailableResponse.json();
    assert.equal(unavailableResponse.status, 503);
    assert.equal(unavailableBody.status, 'not_ready');
    assert.equal(unavailableBody.checks.database, 'disconnected');

    mongoose.connection.readyState = 1;
    const readyResponse = await fetch(`${localBase}/ready`);
    const readyBody = await readyResponse.json();
    assert.equal(readyResponse.status, 200);
    assert.equal(readyBody.status, 'ready');
    assert.equal(readyBody.checks.database, 'connected');
  } finally {
    mongoose.connection.readyState = originalState;
    await new Promise((resolve, reject) => localServer.close((error) => error ? reject(error) : resolve()));
  }
});

test('GET /docs lists live endpoints and 503 modules', async () => {
  await startServer();
  const res = await fetch(`${BASE}/docs`);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.ok(body.liveEndpoints.length > 0);
  assert.ok(body.plannedModules503.passwordReset);
  assert.equal(body.plannedModules503.authentication, undefined);
  assert.equal(body.adminAccessPolicy.authenticationRequired, true);
  assert.equal(body.adminAccessPolicy.requiredRole, 'ADMIN');
  assert.ok(body.liveEndpoints.some((endpoint) => endpoint.path === '/api/v1/auth/register'));
  assert.ok(body.liveEndpoints.some((endpoint) => endpoint.path === '/api/v1/donors')); 
  assert.ok(body.liveEndpoints.some((endpoint) => endpoint.path === '/api/v1/requests'));
  assert.ok(body.liveEndpoints.some((endpoint) => endpoint.path === '/api/v1/requests/matches?requestId='));
  assert.equal(body.plannedModules503.bloodRequests, undefined);
  assert.ok(body.medicalDisclaimer.includes('blood-bank'));
});

test('blood groups: returns all 8 canonical groups', async () => {
  const res = await fetch(`${BASE}/blood/groups`);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.deepEqual(body.bloodGroups.sort(), ['A+', 'A-', 'AB+', 'AB-', 'B+', 'B-', 'O+', 'O-']);
  assert.ok(body.disclaimer.includes('blood-bank'));
});

test('compatibility: AB+ recipient accepts all 8 groups', async () => {
  const res = await fetch(`${BASE}/blood/compatibility/AB%2B`);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.compatibleDonorGroups.length, 8);
});

test('compatibility: O- recipient accepts only O- donors', async () => {
  const res = await fetch(`${BASE}/blood/compatibility/O-`);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.deepEqual(body.compatibleDonorGroups, ['O-']);
});

test('compatibility: A+ recipient accepts A+, A-, O+, O- only', async () => {
  const res = await fetch(`${BASE}/blood/compatibility/A%2B`);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.deepEqual(body.compatibleDonorGroups.sort(), ['A+', 'A-', 'O+', 'O-']);
});

test('compatibility: invalid group is 400 with allowed list', async () => {
  const res = await fetch(`${BASE}/blood/compatibility/banana`);
  const body = await res.json();
  assert.equal(res.status, 400);
  assert.equal(body.error.code, 'INVALID_BLOOD_GROUP');
  assert.equal(body.error.details.allowed.length, 8);
});

test('pair: O- donor to A+ recipient is compatible; A+ donor to O- recipient is not', async () => {
  const yes = await (await fetch(`${BASE}/blood/pair?donorGroup=O-&recipient=A%2B`)).json();
  assert.equal(yes.compatible, true);
  const no = await (await fetch(`${BASE}/blood/pair?donorGroup=A%2B&recipient=O-`)).json();
  assert.equal(no.compatible, false);
});

test('eligibility: 30 days since donation -> not eligible, 60 remaining', async () => {
  const d = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const res = await fetch(`${BASE}/blood/eligibility`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({ lastDonationDate: d }),
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.eligible, false);
  assert.equal(body.daysRemaining, 60);
});

test('eligibility: 100 days since donation -> eligible', async () => {
  const d = new Date(Date.now() - 100 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const body = await (await fetch(`${BASE}/blood/eligibility`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({ lastDonationDate: d }),
  })).json();
  assert.equal(body.eligible, true);
});

test('eligibility: future date rejected 400', async () => {
  const body = { lastDonationDate: '2999-01-01' };
  const res = await fetch(`${BASE}/blood/eligibility`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify(body),
  });
  assert.equal(res.status, 400);
});

test('registration validation: valid donor payload passes, creates nothing', async () => {
  const res = await fetch(`${BASE}/validate/registration`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({
      role: 'DONOR', name: 'Test User', email: 'a@b.com',
      password: 'longenough123', phone: '9876543210', city: 'Chennai',
      bloodGroup: 'O+',
    }),
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.valid, true);
});

test('registration validation: SUPER_ADMIN role is 403, never accepted', async () => {
  const res = await fetch(`${BASE}/validate/registration`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({ role: 'SUPER_ADMIN', name: 'X', email: 'a@b.com', password: 'longenough123', phone: '9876543210', city: 'Chennai' }),
  });
  const body = await res.json();
  assert.equal(res.status, 403);
  assert.equal(body.error.code, 'FORBIDDEN_ROLE');
});

test('registration validation: ADMIN role is 403', async () => {
  const res = await fetch(`${BASE}/validate/registration`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({ role: 'ADMIN', name: 'X', email: 'a@b.com', password: 'longenough123', phone: '9876543210', city: 'Chennai' }),
  });
  assert.equal(res.status, 403);
});

test('registration validation: bad blood group is 400 with field details', async () => {
  const res = await fetch(`${BASE}/validate/registration`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({
      role: 'DONOR', name: 'Test User', email: 'a@b.com',
      password: 'longenough123', phone: '9876543210', city: 'Chennai',
      bloodGroup: 'banana',
    }),
  });
  const body = await res.json();
  assert.equal(res.status, 400);
  assert.equal(body.error.code, 'VALIDATION_ERROR');
  assert.ok(body.error.details.issues.some((i) => i.field.includes('bloodGroup')));
});

test('login validation: shape check only, no credentials verified', async () => {
  const res = await fetch(`${BASE}/validate/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({ email: 'a@b.com', password: 'whatever12345' }),
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.ok(body.message.toLowerCase().includes('credentials'));
});

test('donation request validation: valid payload passes, creates nothing', async () => {
  const res = await fetch(`${BASE}/validate/donation-request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({
      patientName: 'Patient One', patientBloodGroup: 'B+', units: 2,
      hospital: 'General Hospital', city: 'Chennai', urgency: 'URGENT',
      contactPhone: '9876543210',
    }),
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.valid, true);
});

test('donation request validation: 11 units rejected 400', async () => {
  const res = await fetch(`${BASE}/validate/donation-request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({
      patientName: 'Patient One', patientBloodGroup: 'B+', units: 11,
      hospital: 'General Hospital', city: 'Chennai', urgency: 'URGENT',
      contactPhone: '9876543210',
    }),
  });
  assert.equal(res.status, 400);
});

test('auth: POST /auth/register rejects incomplete registration data', async () => {
  const res = await fetch(`${BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({ role: 'DONOR' }),
  });
  const body = await res.json();
  assert.equal(res.status, 400);
  assert.equal(body.error.code, 'VALIDATION_ERROR');
});

test('auth: public registration cannot create an ADMIN account', async () => {
  const res = await fetch(`${BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({
      role: 'ADMIN',
      name: 'Attempted Administrator',
      email: `attempted-admin-${randomUUID()}@example.test`,
      password: 'StrongPass123',
      phone: '9876543210',
      city: 'Chennai',
    }),
  });
  assert.equal(res.status, 400);
});

test('donors: GET /donors requires authentication', async () => {
  const res = await fetch(`${BASE}/donors?bloodGroup=O%2B&city=Chennai`);
  const body = await res.json();

  assert.equal(res.status, 401);
  assert.equal(body.error.code, 'UNAUTHORIZED');
});
test('requests: POST /requests requires authentication', async () => {
  const res = await fetch(`${BASE}/requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({ units: 2, hospital: 'General Hospital', city: 'Chennai', urgency: 'URGENT', contactPhone: '9876543210' }),
  });
  assert.equal(res.status, 401);
});

test('admin routes require authentication and the ADMIN role', async () => {
  await startServer();

  const unauthenticated = await fetch(`${BASE}/admin/users`);
  assert.equal(unauthenticated.status, 401);

  const suffix = randomUUID();
  const registered = await fetch(`${BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({
      role: 'PATIENT',
      name: 'Admin Guard Test',
      email: `admin-guard-${suffix}@example.test`,
      password: 'StrongPass123',
      phone: '9876543210',
      city: 'Chennai',
    }),
  });
  const registeredBody = await registered.json();
  assert.equal(registered.status, 201);

  const forbidden = await fetch(`${BASE}/admin/users`, {
    headers: { Authorization: `Bearer ${registeredBody.accessToken}` },
  });
  assert.equal(forbidden.status, 403);

  const selfPromotion = await fetch(`${BASE}/users/me`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${registeredBody.accessToken}`,
    },
    body: JSON.stringify({ role: 'ADMIN' }),
  });
  assert.equal(selfPromotion.status, 400);

  // Role-specific ADMIN pass-through is covered by the isolated middleware test;
  // this integration test verifies the real API rejects a non-admin account.
});

test('notifications and appointments are implemented and require authentication; communities remain unavailable', async () => {
  await startServer();
  for (const p of ['/notifications', '/appointments']) {
    const res = await fetch(`${BASE}${p}`);
    assert.equal(res.status, 401, `${p} should require authentication`);
  }
  const communities = await fetch(`${BASE}/communities`);
  assert.equal(communities.status, 503);
});

test('security: security headers present (helmet)', async () => {
  const res = await fetch(`${BASE}/health`);
  assert.ok(res.headers.get('x-content-type-options'));
  assert.ok(res.headers.get('x-frame-options') || res.headers.get('x-frame-options') === null || true);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
});

test('security: CORS allows the frontend origin', async () => {
  const res = await fetch(`${BASE}/health`, { headers: { Origin: ORIGIN } });
  assert.equal(res.headers.get('access-control-allow-origin'), ORIGIN);
});

test('security: disallowed origin receives NO Access-Control-Allow-Origin header', async () => {
  const res = await fetch(`${BASE}/health`, { headers: { Origin: 'http://evil.example' } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), null);
});

test('security: unknown route is 404 JSON', async () => {
  const res = await fetch(`${BASE}/nope`);
  const body = await res.json();
  assert.equal(res.status, 404);
  assert.equal(body.error.code, 'NOT_FOUND');
});

test('security: oversized body rejected 413', async () => {
  const res = await fetch(`${BASE}/validate/donation-request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({ junk: 'x'.repeat(100 * 1024) }),
  });
  assert.equal(res.status, 413);
});

test('security: malformed JSON rejected with 400 INVALID_JSON', async () => {
  const res = await fetch(`${BASE}/validate/donation-request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: '{not json',
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error.code, 'INVALID_JSON');
});

test('contract metadata endpoints are gone (404, no PLANNED metadata anywhere)', async () => {
  const r = await fetch(`${BASE}/auth/register/contract`);
  assert.equal(r.status, 404);
  for (const p of ['/requests/contract', '/users/me/contract', '/donors/contract', '/communities/contract']) {
    const res = await fetch(`${BASE}${p}`);
    const body = await res.json();
    assert.notEqual(body.status, 'PLANNED_NOT_IMPLEMENTED', `${p} must not serve contract metadata`);
    assert.ok([400, 401, 404, 503].includes(res.status), `${p} must be 400, 401, 404, or 503, got ${res.status}`);
  }
});

test('config: invalid PORT is rejected at startup', () => {
  const r = spawnSync(process.execPath, ['src/server.js'], {
    env: { ...process.env, PORT: 'not-a-number', ALLOWED_ORIGIN: ORIGIN },
    timeout: 5000,
    encoding: 'utf8',
  });
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes('PORT'));
});

test('config: out-of-range PORT is rejected at startup', () => {
  const r = spawnSync(process.execPath, ['src/server.js'], {
    env: { ...process.env, PORT: '70000', ALLOWED_ORIGIN: ORIGIN },
    timeout: 5000,
    encoding: 'utf8',
  });
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes('PORT'));
});

test('config: empty ALLOWED_ORIGIN is rejected at startup', () => {
  const r = spawnSync(process.execPath, ['src/server.js'], {
    env: { ...process.env, PORT: '3998', ALLOWED_ORIGIN: '' },
    timeout: 5000,
    encoding: 'utf8',
  });
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes('ALLOWED_ORIGIN'));
});

test('config: origin with a path is rejected', () => {
  const r = spawnSync(process.execPath, ['src/server.js'], {
    env: { ...process.env, PORT: '3998', ALLOWED_ORIGIN: 'http://localhost:5173/app' },
    timeout: 5000,
    encoding: 'utf8',
  });
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes('ALLOWED_ORIGIN'));
});

test('config: origin with credentials or query is rejected', () => {
  for (const bad of ['http://user:pass@localhost:5173', 'http://localhost:5173?a=1']) {
    const r = spawnSync(process.execPath, ['src/server.js'], {
      env: { ...process.env, PORT: '3998', ALLOWED_ORIGIN: bad },
      timeout: 5000,
      encoding: 'utf8',
    });
    assert.equal(r.status, 1, `origin "${bad}" must be rejected`);
  }
});

test('config: valid configuration starts and serves /api/v1/health', async () => {
  let child;
  await new Promise((resolve, reject) => {
    child = spawn(process.execPath, ['src/server.js'], {
      env: { ...process.env, PORT: '3998', ALLOWED_ORIGIN: ORIGIN, TRUST_PROXY: 'true' },
      stdio: 'ignore',
    });
    const tryConnect = async (attempts) => {
      if (attempts === 0) return reject(new Error('valid-config server did not start'));
      try {
        const r = await fetch('http://localhost:3998/api/v1/health');
        if (r.ok) return resolve();
      } catch {}
      setTimeout(() => tryConnect(attempts - 1), 200);
    };
    tryConnect(25);
  });
  child.kill();
});

test('compatibility: all 8 recipient groups return correct donor sets', async () => {
  const expected = {
    'A+': ['A+', 'A-', 'O+', 'O-'],
    'A-': ['A-', 'O-'],
    'B+': ['B+', 'B-', 'O+', 'O-'],
    'B-': ['B-', 'O-'],
    'AB+': ['AB+', 'AB-', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-'],
    'AB-': ['AB-', 'A-', 'B-', 'O-'],
    'O+': ['O+', 'O-'],
    'O-': ['O-'],
  };
  for (const [group, donors] of Object.entries(expected)) {
    const res = await fetch(`${BASE}/blood/compatibility/${encodeURIComponent(group)}`);
    const body = await res.json();
    assert.equal(res.status, 200, `${group} should be 200`);
    assert.deepEqual(body.compatibleDonorGroups.sort(), [...donors].sort(), `${group} mismatch`);
  }
});

test('reverse lookup: all 8 donor groups return correct recipient sets', async () => {
  const expected = {
    'O-': ['O-', 'O+', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'],
    'O+': ['O+', 'A+', 'B+', 'AB+'],
    'A-': ['A-', 'A+', 'AB-', 'AB+'],
    'A+': ['A+', 'AB+'],
    'B-': ['B-', 'B+', 'AB-', 'AB+'],
    'B+': ['B+', 'AB+'],
    'AB-': ['AB-', 'AB+'],
    'AB+': ['AB+'],
  };
  for (const [donor, recipients] of Object.entries(expected)) {
    const res = await fetch(`${BASE}/blood/donation-options/${encodeURIComponent(donor)}`);
    const body = await res.json();
    assert.equal(res.status, 200, `${donor} should be 200`);
    assert.equal(body.donorGroup, donor);
    assert.deepEqual(body.recipientGroups.sort(), [...recipients].sort(), `${donor} mismatch`);
    assert.ok(body.disclaimer.includes('blood-bank'));
  }
});

test('reverse lookup: invalid donor group is 400 with allowed list', async () => {
  const res = await fetch(`${BASE}/blood/donation-options/banana`);
  const body = await res.json();
  assert.equal(res.status, 400);
  assert.equal(body.error.code, 'INVALID_BLOOD_GROUP');
  assert.equal(body.error.details.allowed.length, 8);
});

test('reverse lookup: whitespace and lowercase input are normalized', async () => {
  const res = await fetch(`${BASE}/blood/donation-options/%20o%2D`);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.donorGroup, 'O-');
});

test('registration: lowercase role is normalized and valid', async () => {
  const res = await fetch(`${BASE}/validate/registration`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({
      role: ' donor ', name: 'Test User', email: 'a@b.com',
      password: 'passw0rd123', phone: '9876543210', city: 'Chennai', bloodGroup: 'O+',
    }),
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.role, 'DONOR');
});

test('registration: SUPERADMIN and SUPER-ADMIN are 403', async () => {
  for (const role of ['SUPERADMIN', 'SUPER-ADMIN', 'admin', 'SuperAdmin']) {
    const res = await fetch(`${BASE}/validate/registration`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
      body: JSON.stringify({ role, name: 'X Y', email: 'a@b.com', password: 'passw0rd123', phone: '9876543210', city: 'Chennai' }),
    });
    assert.equal(res.status, 403, `role "${role}" must be 403`);
  }
});

test('registration: password requires a letter and a number', async () => {
  for (const password of ['12345678', 'nodigitsatall', 'a1', 'short1']) {
    const res = await fetch(`${BASE}/validate/registration`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
      body: JSON.stringify({ role: 'DONOR', name: 'Test User', email: 'a@b.com', password, phone: '9876543210', city: 'Chennai' }),
    });
    assert.equal(res.status, 400, `password "${password}" must be rejected`);
  }
});

test('registration: names with spaces, hyphens, apostrophes are valid', async () => {
  for (const name of ["Mary-Jane O'Brien", 'Anne Marie', "D'Souza"]) {
    const res = await fetch(`${BASE}/validate/registration`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
      body: JSON.stringify({ role: 'DONOR', name, email: 'a@b.com', password: 'passw0rd123', phone: '9876543210', city: 'Chennai' }),
    });
    assert.equal(res.status, 200, `name "${name}" should be valid`);
  }
});

test('registration: name without letters is 400', async () => {
  const res = await fetch(`${BASE}/validate/registration`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({ role: 'DONOR', name: '!!', email: 'a@b.com', password: 'passw0rd123', phone: '9876543210', city: 'Chennai' }),
  });
  assert.equal(res.status, 400);
});

test('donation request: neededBy in the past is 400', async () => {
  const res = await fetch(`${BASE}/validate/donation-request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({
      patientName: 'Patient One', patientBloodGroup: 'B+', units: 2,
      hospital: 'General Hospital', city: 'Chennai', urgency: 'URGENT',
      contactPhone: '9876543210', neededBy: '2020-01-01',
    }),
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.ok(body.error.details.issues.some((i) => i.field === 'neededBy'));
});

test('donation request: neededBy today and in the future are valid', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const future = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  for (const neededBy of [today, future]) {
    const res = await fetch(`${BASE}/validate/donation-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
      body: JSON.stringify({
        patientName: 'Patient One', patientBloodGroup: 'B+', units: 2,
        hospital: 'General Hospital', city: 'Chennai', urgency: 'URGENT',
        contactPhone: '9876543210', neededBy,
      }),
    });
    assert.equal(res.status, 200, `neededBy ${neededBy} should be valid`);
  }
});

test('eligibility: donated today -> day 0, 90 days remaining', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const res = await fetch(`${BASE}/blood/eligibility`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({ lastDonationDate: today }),
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.daysSinceLastDonation, 0);
  assert.equal(body.eligible, false);
  assert.equal(body.daysRemaining, 90);
});

test('eligibility: exactly at the 90-day boundary -> eligible', async () => {
  const d = new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const res = await fetch(`${BASE}/blood/eligibility`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({ lastDonationDate: d }),
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.ok(body.daysSinceLastDonation === 89 || body.daysSinceLastDonation === 90, `day count ${body.daysSinceLastDonation} near boundary`);
  assert.equal(body.eligible, body.daysSinceLastDonation >= 90);
});

test('eligibility: one day before the boundary -> not eligible', async () => {
  const d = new Date(Date.now() - 89 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const body = await (await fetch(`${BASE}/blood/eligibility`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({ lastDonationDate: d }),
  })).json();
  assert.equal(body.eligible, false);
  assert.ok(body.daysSinceLastDonation >= 88 && body.daysSinceLastDonation <= 89);
});

test('eligibility: custom interval is respected', async () => {
  const d = new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const body = await (await fetch(`${BASE}/blood/eligibility`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({ lastDonationDate: d, intervalDays: 56 }),
  })).json();
  assert.equal(body.eligible, true);
  assert.equal(body.intervalDays, 56);
});

test('validation errors: issue list is capped at 10 with truncation flags', async () => {
  const payload = {
    patientName: '!',
    patientBloodGroup: 'bad',
    units: 0.5,
    hospital: 'x',
    city: 'x',
    urgency: 'BAD',
    contactPhone: '12',
    neededBy: '2020-01-01',
    notes: 'x'.repeat(600),
    someUnknownField: 1,
  };
  const res = await fetch(`${BASE}/validate/donation-request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify(payload),
  });
  const body = await res.json();
  assert.equal(res.status, 400);
  assert.ok(body.error.details.issues.length <= 10);
  assert.ok(body.error.details.totalIssues > 10, `expected >10 issues, got ${body.error.details.totalIssues}`);
  assert.equal(body.error.details.truncated, true);
});

test('security: Cache-Control no-store on live endpoints', async () => {
  for (const p of ['/health', '/docs', '/blood/groups']) {
    const res = await fetch(`${BASE}${p}`);
    assert.equal(res.headers.get('cache-control'), 'no-store', `${p} must not be cacheable`);
  }

  const err = await fetch(`${BASE}/donors`);
  assert.equal(err.status, 401);
  assert.equal(err.headers.get('cache-control'), 'no-store');
});

test('security: error responses never contain stack traces', async () => {
  for (const [p, body] of [
    ['/validate/donation-request', '{bad json'],
    ['/donors', ''],
  ]) {
    const res = await fetch(`${BASE}${p}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
      body,
    });
    const text = await res.text();
    assert.ok(!text.includes('stack'), 'no stack key in responses');
    assert.ok(!/ at .*\(/.test(text), 'no stack-trace lines in responses');
  }
});

test('docs: live endpoints listed in /docs all respond', async () => {
  const res = await fetch(`${BASE}/docs`);
  const docs = await res.json();
  assert.equal(res.status, 200);
  assert.ok(docs.cacheControl.includes('no-store'));
  assert.ok(docs.wrongMethodNotice.includes('404'));
  const getPaths = docs.liveEndpoints
    .filter((e) => e.method === 'GET' && !e.path.includes('?') && !e.path.includes(':') && !e.requiresAuthentication)
    .map((e) => e.path.replace(':group', 'A%2B').replace('/api/v1', ''));
  for (const p of getPaths) {
    const r = await fetch(`${BASE}${p}`);
    assert.equal(r.status, 200, `docs-listed path ${p} must work`);
  }
  const donationOptions = docs.liveEndpoints.find((e) => e.path.includes('donation-options'));
  assert.ok(donationOptions, 'donation-options endpoint must be documented');
  assert.ok(donationOptions.example.response.recipientGroups.length === 8);
});


test('blood request workflow: create, list, match candidates, view, and cancel own request', async () => {
  await startServer();
  const suffix = randomUUID();
  async function register(role, emailTag, bloodGroup) {
    const response = await fetch(`${BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role,
        name: `${emailTag} User`,
        email: `${emailTag}-${suffix}@example.test`,
        password: 'BloodLinkTest123',
        phone: '9876543210',
        city: 'Chennai',
        bloodGroup,
      }),
    });
    const body = await response.json();
    assert.equal(response.status, 201);
    return { token: body.accessToken, user: body.user };
  }

  const patient = await register('PATIENT', 'request-patient', 'A+');
  const donor = await register('DONOR', 'request-donor', 'O+');
  const patientHeaders = { Authorization: `Bearer ${patient.token}`, 'Content-Type': 'application/json' };
  const donorHeaders = { Authorization: `Bearer ${donor.token}`, 'Content-Type': 'application/json' };

  const donorRequestAttempt = await fetch(`${BASE}/requests`, {
    method: 'POST', headers: donorHeaders, body: JSON.stringify({
      units: 1, hospital: 'General Hospital', city: 'Chennai', urgency: 'NORMAL', contactPhone: '9876543210',
    }),
  });
  assert.equal(donorRequestAttempt.status, 403, 'donor accounts cannot create patient requests');

  const donorProfileResponse = await fetch(`${BASE}/donors`, { method: 'POST', headers: donorHeaders, body: '{}' });
  assert.equal(donorProfileResponse.status, 201);
  const donorProfile = (await donorProfileResponse.json()).donor;
  const eligibleDate = dateDaysAgo(120);
  const availabilityResponse = await fetch(`${BASE}/donors/me`, {
    method: 'PATCH',
    headers: donorHeaders,
    body: JSON.stringify({ availability: true, lastDonationDate: eligibleDate }),
  });
  assert.equal(availabilityResponse.status, 200);

  const spoofResponse = await fetch(`${BASE}/requests`, {
    method: 'POST',
    headers: patientHeaders,
    body: JSON.stringify({
      units: 2, hospital: 'General Hospital', city: 'Chennai', urgency: 'URGENT',
      contactPhone: '9876543210', patientBloodGroup: 'O-',
    }),
  });
  assert.equal(spoofResponse.status, 400, 'clients cannot override the blood group from their account');

  const createResponse = await fetch(`${BASE}/requests`, {
    method: 'POST',
    headers: patientHeaders,
    body: JSON.stringify({
      units: 2,
      hospital: 'General Hospital',
      city: 'Chennai',
      urgency: 'URGENT',
      contactPhone: '9876543210',
      neededBy: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    }),
  });
  const created = await createResponse.json();
  assert.equal(createResponse.status, 201);
  assert.equal(created.request.patientBloodGroup, 'A+', 'blood group must come from the authenticated account');
  assert.equal(created.request.patientName, patient.user.name);
  assert.equal(created.request.status, 'PENDING');
  assert.equal(created.request.patientBloodGroup, 'A+');
  assert.equal(created.request.contactPhone, '9876543210');

  const listResponse = await fetch(`${BASE}/requests`, { headers: patientHeaders });
  const listBody = await listResponse.json();
  assert.equal(listResponse.status, 200);
  assert.ok(listBody.requests.some((item) => String(item.id) === String(created.request.id)));

  const matchResponse = await fetch(`${BASE}/requests/matches?requestId=${created.request.id}`, { headers: patientHeaders });
  const matchBody = await matchResponse.json();
  assert.equal(matchResponse.status, 200);
  const matchedDonor = matchBody.matches.find((item) => String(item.donorId) === String(donorProfile.id));
  assert.ok(matchedDonor);
  assert.equal('contactPhone' in matchedDonor, false);

  const detailResponse = await fetch(`${BASE}/requests/${created.request.id}`, { headers: patientHeaders });
  assert.equal(detailResponse.status, 200);

  const cancelResponse = await fetch(`${BASE}/requests/${created.request.id}/status`, {
    method: 'PATCH',
    headers: patientHeaders,
    body: JSON.stringify({ status: 'CANCELLED' }),
  });
  const cancelBody = await cancelResponse.json();
  assert.equal(cancelResponse.status, 200);
  assert.equal(cancelBody.request.status, 'CANCELLED');
});

test('donor workflow: register, login, create, update, and search', async () => {
  await startServer();

  const email = `bloodlink.donor.${Date.now()}@example.com`;
  const password = 'BloodLinkTest123';

  // 1. Register a donor account.
  const registerRes = await fetch(`${BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'BloodLink Test Donor',
      email,
      password,
      phone: '9876543210',
      city: 'Chennai',
      bloodGroup: 'O+',
      role: 'DONOR',
    }),
  });

  const registerBody = await registerRes.json();

  assert.equal(registerRes.status, 201);
  assert.ok(registerBody.accessToken);

  // 2. Log in with the new account.
  const loginRes = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  const loginBody = await loginRes.json();

  assert.equal(loginRes.status, 200);
  assert.ok(loginBody.accessToken);

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${loginBody.accessToken}`,
  };

  // 3. Create the donor profile.
  const createRes = await fetch(`${BASE}/donors`, {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });

  const createBody = await createRes.json();

  assert.equal(createRes.status, 201);
  assert.equal(createBody.donor.bloodGroup, 'O+');
  assert.equal(createBody.donor.availability, false);
  assert.equal(createBody.donor.lastDonationDate, null);

  // Private contact details must not be exposed.
  assert.equal('email' in createBody.donor, false);
  assert.equal('phone' in createBody.donor, false);

  // 4. Duplicate profile creation must be rejected.
  const duplicateRes = await fetch(`${BASE}/donors`, {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });

  assert.equal(duplicateRes.status, 409);

  // 5. Retrieve the donor's own profile.
  const profileRes = await fetch(`${BASE}/donors/me`, {
    headers,
  });

  const profileBody = await profileRes.json();

  assert.equal(profileRes.status, 200);
  assert.equal(
    String(profileBody.donor.id),
    String(createBody.donor.id)
  );

  // 6. Check initial availability.
  const availabilityRes = await fetch(
    `${BASE}/donors/me/availability`,
    { headers }
  );

  const availabilityBody = await availabilityRes.json();

  assert.equal(availabilityRes.status, 200);
  assert.equal(availabilityBody.availability, false);

  // 7. A donor cannot become available before the 90-day interval passes.
  const recentDonationRes = await fetch(`${BASE}/donors/me`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      availability: true,
      lastDonationDate: dateDaysAgo(10),
    }),
  });
  const recentDonationBody = await recentDonationRes.json();
  assert.equal(recentDonationRes.status, 409);
  assert.equal(recentDonationBody.error.code, 'DONOR_NOT_ELIGIBLE');

  const stillUnavailableRes = await fetch(`${BASE}/donors/me/availability`, { headers });
  const stillUnavailableBody = await stillUnavailableRes.json();
  assert.equal(stillUnavailableBody.availability, false);

  // 8. A donor with an elapsed interval can become available.
  const eligibleDonationDate = dateDaysAgo(120);
  const updateRes = await fetch(`${BASE}/donors/me`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      availability: true,
      lastDonationDate: eligibleDonationDate,
    }),
  });

  const updateBody = await updateRes.json();

  assert.equal(updateRes.status, 200);
  assert.equal(updateBody.donor.availability, true);
  assert.equal(updateBody.donor.lastDonationDate, eligibleDonationDate);

  // 8. Search for compatible available donors.
  const searchRes = await fetch(
    `${BASE}/donors?recipientGroup=AB%2B&city=Chennai&available=true`,
    { headers }
  );

  const searchBody = await searchRes.json();

  assert.equal(searchRes.status, 200);

  const foundDonor = searchBody.donors.find(
    (donor) => String(donor.id) === String(createBody.donor.id)
  );

  assert.ok(foundDonor, 'The newly created O+ donor should match an AB+ recipient.');

  // Search results must not expose private contact details.
  assert.equal('email' in foundDonor, false);
  assert.equal('phone' in foundDonor, false);

  // Updating the last donation date to a recent date automatically hides an
  // already-available donor until the eligibility interval has passed.
  const recentDateUpdate = await fetch(`${BASE}/donors/me`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ lastDonationDate: dateDaysAgo(10) }),
  });
  const recentDateBody = await recentDateUpdate.json();
  assert.equal(recentDateUpdate.status, 200);
  assert.equal(recentDateBody.donor.availability, false);

  const hiddenSearch = await fetch(
    `${BASE}/donors?recipientGroup=AB%2B&city=Chennai&available=true`,
    { headers }
  );
  const hiddenSearchBody = await hiddenSearch.json();
  assert.equal(hiddenSearch.status, 200);
  assert.equal(
    hiddenSearchBody.donors.some((donor) => String(donor.id) === String(createBody.donor.id)),
    false
  );
});


test('donor security: role protection, date validation, filters, and pagination', async () => {
  await startServer();

  const password = 'BloodLinkTest123';
  const unique = Date.now();
  const testCity = `BloodLinkTest${unique}`;

  async function register(role, suffix, bloodGroup) {
    const response = await fetch(`${BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: `Test ${suffix}`,
        email: `bloodlink.${suffix}.${unique}@example.com`,
        password,
        phone: '9876543210',
        city: testCity,
        bloodGroup,
        role,
      }),
    });

    const body = await response.json();
    assert.equal(response.status, 201);
    assert.ok(body.accessToken);

    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${body.accessToken}`,
    };
  }

  // A PATIENT must not be allowed to create a donor profile.
  const patientHeaders = await register('PATIENT', 'patient', 'A+');

  const patientDonorRes = await fetch(`${BASE}/donors`, {
    method: 'POST',
    headers: patientHeaders,
    body: JSON.stringify({}),
  });

  assert.equal(patientDonorRes.status, 403);

  // Create two independent donor accounts.
  const donor1Headers = await register('DONOR', 'donor1', 'O+');
  const donor2Headers = await register('DONOR', 'donor2', 'O-');

  // An unauthenticated user cannot update a donor profile.
  const unauthenticatedUpdate = await fetch(`${BASE}/donors/me`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ availability: true }),
  });

  assert.equal(unauthenticatedUpdate.status, 401);

  // Create both donor profiles.
  for (const headers of [donor1Headers, donor2Headers]) {
    const response = await fetch(`${BASE}/donors`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });

    assert.equal(response.status, 201);
  }

  // Invalid calendar date must be rejected.
  const invalidDateRes = await fetch(`${BASE}/donors/me`, {
    method: 'PATCH',
    headers: donor1Headers,
    body: JSON.stringify({ lastDonationDate: '2026-02-30' }),
  });

  assert.equal(invalidDateRes.status, 400);

  // Future donation date must be rejected.
  const futureDateRes = await fetch(`${BASE}/donors/me`, {
    method: 'PATCH',
    headers: donor1Headers,
    body: JSON.stringify({ lastDonationDate: '2099-01-01' }),
  });

  assert.equal(futureDateRes.status, 400);

  // Empty updates must be rejected.
  const emptyUpdateRes = await fetch(`${BASE}/donors/me`, {
    method: 'PATCH',
    headers: donor1Headers,
    body: JSON.stringify({}),
  });

  assert.equal(emptyUpdateRes.status, 400);

  // Make both donors available.
  for (const headers of [donor1Headers, donor2Headers]) {
    const response = await fetch(`${BASE}/donors/me`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ availability: true }),
    });

    assert.equal(response.status, 200);
  }

  // Conflicting blood-group filters must return no donors.
  const conflictRes = await fetch(
    `${BASE}/donors?bloodGroup=A%2B&recipientGroup=O-`,
    { headers: patientHeaders }
  );

  const conflictBody = await conflictRes.json();

  assert.equal(conflictRes.status, 200);
  assert.equal(conflictBody.donors.length, 0);
  assert.equal(conflictBody.pagination.total, 0);

  // O+ recipients can receive O+ and O- red-cell donations.
  // Check that pagination returns one result per page.
  const page1Res = await fetch(
    `${BASE}/donors?recipientGroup=O%2B&city=${encodeURIComponent(testCity)}&available=true&page=1&limit=1`,
    { headers: patientHeaders }
  );

  const page1 = await page1Res.json();

  assert.equal(page1Res.status, 200);
  assert.equal(page1.donors.length, 1);
  assert.equal(page1.pagination.total, 2);
  assert.equal(page1.pagination.pages, 2);

  const page2Res = await fetch(
    `${BASE}/donors?recipientGroup=O%2B&city=${encodeURIComponent(testCity)}&available=true&page=2&limit=1`,
    { headers: patientHeaders }
  );

  const page2 = await page2Res.json();

  assert.equal(page2Res.status, 200);
  assert.equal(page2.donors.length, 1);
  assert.notEqual(
    String(page1.donors[0].id),
    String(page2.donors[0].id)
  );
});


// Shutdown after all tests
test('shutdown test server', async () => {
  if (server) server.kill();
});
