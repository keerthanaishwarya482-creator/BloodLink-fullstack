/**
 * Health endpoints.
 * GET /health is a liveness check; GET /health/ready is a database readiness check.
 */
const express = require('express');
const mongoose = require('mongoose');

const router = express.Router();

function databaseState() {
  switch (mongoose.connection.readyState) {
    case 1:
      return 'connected';
    case 2:
      return 'connecting';
    case 3:
      return 'disconnecting';
    default:
      return 'disconnected';
  }
}

// Liveness: confirms that the Node/Express process is responding.
// This deliberately remains 200 when MongoDB is unavailable.
router.get('/', (req, res) => {
  return res.status(200).json({
    status: 'ok',
    service: 'bloodlink-backend',
    storage: 'mongodb',
    authentication: 'jwt',
    databaseStatus: databaseState(),
    features: [
      'user registration and login',
      'JWT access tokens and refresh-token sessions',
      'user profile management',
      'donor profiles and donor search',
      'blood compatibility',
      'donor eligibility',
    ],
    note: 'This is a liveness check. Use /health/ready to check database readiness.',
  });
});

// Readiness: reports whether MongoDB is connected and database-backed routes
// can be served. Do not expose connection strings or other credentials here.
router.get('/ready', (req, res) => {
  const connected = mongoose.connection.readyState === 1;
  const status = connected ? 200 : 503;

  return res.status(status).json({
    status: connected ? 'ready' : 'not_ready',
    service: 'bloodlink-backend',
    checks: {
      database: databaseState(),
    },
  });
});

module.exports = router;
