
const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Session = require('../models/Session');
const {
  registrationSchema,
  loginSchema,
} = require('../validation/schemas');
const {
  createAccessToken,
  createRefreshToken,
  hashToken,
} = require('../utils/tokens');
const { sendError } = require('../utils/http');
const { getRefreshCookie } = require('../utils/refreshCookie');
const { isAdminOwner } = require('../config/adminOwner');

const router = express.Router();

const REFRESH_COOKIE = 'bloodlink_refresh';
const REFRESH_DURATION = 7 * 24 * 60 * 60 * 1000;

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  path: '/api/v1/auth',
  maxAge: REFRESH_DURATION,
};

function readRefreshCookie(req) {
  return getRefreshCookie(req.headers.cookie || '');
}

function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE, token, cookieOptions);
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/v1/auth',
  });
}

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    city: user.city,
    bloodGroup: user.bloodGroup,
  };
}

async function createSession(user, req, res, refreshToken = createRefreshToken()) {

  await Session.create({
    user: user._id,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + REFRESH_DURATION),
    userAgent: req.get('user-agent') || null,
  });

  setRefreshCookie(res, refreshToken);

  return createAccessToken(user);
}

// REGISTER
router.post('/register', async (req, res, next) => {
  try {
    const result = registrationSchema.safeParse(req.body);

    if (!result.success) {
      return sendError(
        res,
        400,
        'VALIDATION_ERROR',
        'Please check your registration details.',
        result.error.issues
      );
    }

    const data = result.data;

    // Public registration can never create administrators.
    if (!['PATIENT', 'DONOR', 'ORGANIZER'].includes(data.role)) {
      return sendError(res, 403, 'FORBIDDEN_ROLE', 'This role cannot be registered publicly.');
    }

    const passwordHash = await bcrypt.hash(data.password, 12);

    const user = await User.create({
      name: data.name,
      email: data.email,
      passwordHash,
      role: data.role,
      phone: data.phone || null,
      city: data.city || null,
      bloodGroup: data.bloodGroup || null,
    });

    const accessToken = await createSession(user, req, res);

    return res.status(201).json({
      message: 'Registration successful.',
      accessToken,
      user: publicUser(user),
    });
  } catch (error) {
    if (error.code === 11000) {
      return sendError(res, 409, 'EMAIL_EXISTS', 'An account with this email already exists.');
    }
    next(error);
  }
});

// LOGIN
router.post('/login', async (req, res, next) => {
  try {
    const result = loginSchema.safeParse(req.body);

    if (!result.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Please check your login details.');
    }

    const email = result.data.email.toLowerCase();
    const user = await User.findOne({ email }).select('+passwordHash');

    if (!user || !(await user.comparePassword(result.data.password))) {
      return sendError(res, 401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    }

    if (user.status !== 'ACTIVE') {
      return sendError(res, 403, 'ACCOUNT_UNAVAILABLE', 'Your account is not active.');
    }

    if (user.role === 'ADMIN' && !isAdminOwner(user)) {
      return sendError(res, 403, 'ADMIN_OWNER_ONLY', 'Administrator access is restricted to the designated BloodLink owner account.');
    }

    user.lastLoginAt = new Date();
    await user.save();

    const accessToken = await createSession(user, req, res);

    return res.status(200).json({
      message: 'Login successful.',
      accessToken,
      user: publicUser(user),
    });
  } catch (error) {
    next(error);
  }
});

// REFRESH ACCESS TOKEN, ROTATE REFRESH TOKEN, AND DETECT REUSE.
router.post('/refresh', async (req, res, next) => {
  try {
    const oldToken = readRefreshCookie(req);

    if (!oldToken) {
      clearRefreshCookie(res);
      return sendError(res, 401, 'REFRESH_TOKEN_MISSING', 'Please log in again.');
    }

    const now = new Date();
    const oldTokenHash = hashToken(oldToken);
    const nextRefreshToken = createRefreshToken();
    const nextTokenHash = hashToken(nextRefreshToken);

    // Atomic rotation: only one request can consume an active refresh token.
    const oldSession = await Session.findOneAndUpdate(
      {
        tokenHash: oldTokenHash,
        revokedAt: null,
        expiresAt: { $gt: now },
      },
      {
        $set: {
          revokedAt: now,
          replacedByTokenHash: nextTokenHash,
        },
      },
      { new: true }
    );

    if (!oldSession) {
      // A previously consumed token being presented again is a reuse signal.
      // Revoke the user's remaining active sessions so a stolen token cannot
      // continue refreshing a session after rotation.
      const previousSession = await Session.findOne({ tokenHash: oldTokenHash });

      if (previousSession && previousSession.revokedAt && previousSession.replacedByTokenHash) {
        await Session.updateMany(
          { user: previousSession.user, revokedAt: null },
          { $set: { revokedAt: now } }
        );
      }

      clearRefreshCookie(res);
      return sendError(res, 401, 'INVALID_REFRESH_TOKEN', 'Please log in again.');
    }

    const user = await User.findById(oldSession.user);

    if (!user || user.status !== 'ACTIVE') {
      clearRefreshCookie(res);
      return sendError(res, 401, 'ACCOUNT_UNAVAILABLE', 'Please contact support.');
    }

    if (user.role === 'ADMIN' && !isAdminOwner(user)) {
      clearRefreshCookie(res);
      return sendError(res, 403, 'ADMIN_OWNER_ONLY', 'Administrator access is restricted to the designated BloodLink owner account.');
    }

    const accessToken = await createSession(user, req, res, nextRefreshToken);

    return res.status(200).json({
      message: 'Session refreshed.',
      accessToken,
      user: publicUser(user),
    });
  } catch (error) {
    return next(error);
  }
});

// LOGOUT
router.post('/logout', async (req, res, next) => {
  try {
    const refreshToken = readRefreshCookie(req);

    if (refreshToken) {
      await Session.updateOne(
        {
          tokenHash: hashToken(refreshToken),
          revokedAt: null,
        },
        { $set: { revokedAt: new Date() } }
      );
    }

    clearRefreshCookie(res);

    return res.status(200).json({
      message: 'Logout successful.',
    });
  } catch (error) {
    next(error);
  }
});

// PASSWORD RESET — requires an email delivery provider.
router.post('/password-reset', (req, res) => {
  return sendError(
    res,
    503,
    'EMAIL_SERVICE_NOT_CONFIGURED',
    'Password reset is not available until email delivery is configured.'
  );
});

module.exports = router;
