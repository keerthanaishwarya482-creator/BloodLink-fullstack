
/**
 * Centralized, fail-fast configuration for the BloodLink backend.
 *
 * - PORT: integer 1-65535 (default 3000).
 * - ALLOWED_ORIGIN: REQUIRED. Must be an exact http/https origin.
 * - TRUST_PROXY: optional trusted proxy configuration.
 * - MONGODB_URI: REQUIRED MongoDB connection string.
 *
 * Values are loaded from environment variables and .env.
 * Real environment variables take precedence.
 * Secrets are never printed.
 */

const fs = require('node:fs');
const path = require('node:path');

function fail(variable, reason) {
  console.error(
    `[config] STARTUP ABORTED: ${variable} is invalid. ${reason}`
  );
  process.exit(1);
}

// --- Load .env (optional). Real environment variables take precedence. ---
(function loadEnv() {
  const envFile = path.join(__dirname, '..', '.env');

  try {
    const raw = fs.readFileSync(envFile, 'utf8');

    for (const line of raw.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);

      if (match && process.env[match[1]] === undefined) {
        process.env[match[1]] = match[2];
      }
    }
  } catch {
    // .env is optional.
  }
})();

// --- PORT ---
let PORT;
const rawPort = process.env.PORT;

if (rawPort === undefined || rawPort === '') {
  PORT = 3000;
} else {
  if (!/^\d+$/.test(rawPort)) {
    fail('PORT', 'It must be an integer between 1 and 65535.');
  }

  const p = Number(rawPort);

  if (!Number.isInteger(p) || p < 1 || p > 65535) {
    fail('PORT', 'It must be an integer between 1 and 65535.');
  }

  PORT = p;
}

// --- ALLOWED_ORIGIN ---
const ORIGIN_PATTERN =
  /^https?:\/\/[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?(?::\d{1,5})?$/;

const rawOrigin = process.env.ALLOWED_ORIGIN;

if (rawOrigin === undefined || rawOrigin === '') {
  fail(
    'ALLOWED_ORIGIN',
    'It is required. Set it to your frontend origin, e.g. ALLOWED_ORIGIN=http://localhost:8080'
  );
}

if (!ORIGIN_PATTERN.test(rawOrigin)) {
  fail(
    'ALLOWED_ORIGIN',
    'It must be an exact origin without a path, query, fragment, credentials, or trailing slash.'
  );
}

const ALLOWED_ORIGIN = rawOrigin;

// --- TRUST_PROXY ---
let TRUST_PROXY = 1;

const rawTrust = process.env.TRUST_PROXY;

if (rawTrust !== undefined && rawTrust !== '') {
  if (rawTrust === 'false' || rawTrust === '0') {
    TRUST_PROXY = false;
  } else if (rawTrust === 'true') {
    TRUST_PROXY = true;
  } else if (/^\d+$/.test(rawTrust)) {
    const hops = Number(rawTrust);

    if (hops < 0) {
      fail('TRUST_PROXY', 'A hop count cannot be negative.');
    }

    TRUST_PROXY = hops;
  } else {
    const list = rawTrust
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (list.length === 0) {
      fail(
        'TRUST_PROXY',
        'It must be true, false, a hop count, or a comma-separated proxy list.'
      );
    }

    TRUST_PROXY = list;
  }
}

// --- MONGODB_URI ---
const MONGODB_URI = process.env.MONGODB_URI;

if (
  !MONGODB_URI ||
  !/^mongodb(?:\+srv)?:\/\//i.test(MONGODB_URI)
) {
  fail(
    'MONGODB_URI',
    'Set a valid MongoDB connection string in your .env file.'
  );
}

// --- JWT authentication ---
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 64) {
  fail('JWT_SECRET', 'It must contain at least 64 characters.');
}

const JWT_ACCESS_EXPIRES_IN =
  process.env.JWT_ACCESS_EXPIRES_IN || '15m';

if (!/^\d+(s|m|h|d)$/.test(JWT_ACCESS_EXPIRES_IN)) {
  fail('JWT_ACCESS_EXPIRES_IN', 'Use a duration such as 15m, 1h, or 1d.');
}
// --- Export configuration ---
module.exports = {
  PORT,
  ALLOWED_ORIGIN,
  TRUST_PROXY,
  MONGODB_URI,
  JWT_SECRET,
  JWT_ACCESS_EXPIRES_IN,
};