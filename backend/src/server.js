
const {
  PORT,
  ALLOWED_ORIGIN,
  TRUST_PROXY,
} = require('./config');

const mongoose = require('mongoose');
const { connectDatabase } = require('./database');
const errorHandler = require('./middleware/errorHandler');
const { createGracefulShutdown } = require('./utils/gracefulShutdown');

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const app = express();

app.set('trust proxy', TRUST_PROXY);

// 1. Security headers
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// 2. Disable response caching
app.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});


// 3. CORS
const allowedOrigins = [
  ALLOWED_ORIGIN,
  'http://localhost:8081',
];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Access-Token'],
    credentials: true,
    maxAge: 600,
  })
);


// 4. Request body parsing
app.use(express.json({ limit: '64kb' }));
app.use(express.urlencoded({ extended: false, limit: '64kb' }));

// 5. General rate limiting
const generalLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many requests. Try again in a minute.',
    },
  },
});

app.use(generalLimiter);

// 6. Authentication rate limiting
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many attempts on this path. Try again in 15 minutes.',
    },
  },
});

app.use('/api/v1/auth', authLimiter);
app.use('/api/v1/validate/login', authLimiter);

// 7. Versioned API routes
app.use('/api/v1', require('./routes'));

// 8. Root information
app.get('/', (req, res) => {
  res.status(200).json({
    service: 'bloodlink-backend',
    apiBase: '/api/v1',
    docs: '/api/v1/docs',
    health: '/api/v1/health',
  });
});

// 9. 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `No route matches ${req.method} ${req.path}.`,
    },
  });
});

// 10. Central error handler. Keep this after all routes and the 404 handler.
app.use(errorHandler);

let httpServer;

const shutdown = createGracefulShutdown({
  getServer: () => httpServer,
  disconnectDatabase: () => mongoose.disconnect(),
});

// 11. Connect database before accepting requests.
async function startServer() {
  try {
    await connectDatabase();

    httpServer = app.listen(PORT, () => {
      console.log(
        `BloodLink backend listening on port ${PORT} (API base: /api/v1)`
      );
    });

    return httpServer;
  } catch (error) {
    console.error(
      '[startup] BloodLink could not start because MongoDB connection failed.'
    );
    process.exitCode = 1;
    throw error;
  }
}

process.once('SIGINT', async () => {
  process.exitCode = await shutdown('SIGINT');
});

process.once('SIGTERM', async () => {
  process.exitCode = await shutdown('SIGTERM');
});

if (require.main === module) {
  startServer().catch(() => {
    // The startup handler above logs a safe, non-secret error summary.
  });
}

module.exports = { app, startServer, shutdown };
