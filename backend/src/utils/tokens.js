const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const {
  JWT_SECRET,
  JWT_ACCESS_EXPIRES_IN,
} = require('../config');

const ACCESS_TOKEN_ALGORITHM = 'HS256';
const ACCESS_TOKEN_ISSUER = 'bloodlink-api';
const ACCESS_TOKEN_AUDIENCE = 'bloodlink-client';
const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

function createAccessToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
    },
    JWT_SECRET,
    {
      algorithm: ACCESS_TOKEN_ALGORITHM,
      expiresIn: JWT_ACCESS_EXPIRES_IN,
      issuer: ACCESS_TOKEN_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
    }
  );
}

function verifyAccessToken(token) {
  const payload = jwt.verify(token, JWT_SECRET, {
    algorithms: [ACCESS_TOKEN_ALGORITHM],
    issuer: ACCESS_TOKEN_ISSUER,
    audience: ACCESS_TOKEN_AUDIENCE,
  });

  // Only tokens containing a valid MongoDB ObjectId subject are accepted.
  // This prevents malformed JWT payloads from reaching Mongoose queries.
  if (
    !payload ||
    typeof payload !== 'object' ||
    typeof payload.sub !== 'string' ||
    !OBJECT_ID_PATTERN.test(payload.sub) ||
    typeof payload.role !== 'string'
  ) {
    throw new jwt.JsonWebTokenError('Invalid access-token payload.');
  }

  return payload;
}

function createRefreshToken() {
  return crypto.randomBytes(64).toString('hex');
}

function hashToken(token) {
  return crypto
    .createHash('sha256')
    .update(token)
    .digest('hex');
}

module.exports = {
  ACCESS_TOKEN_ALGORITHM,
  createAccessToken,
  verifyAccessToken,
  createRefreshToken,
  hashToken,
};
