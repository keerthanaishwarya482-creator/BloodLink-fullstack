
const express = require('express');
const mongoose = require('mongoose');
const { z } = require('zod');
const User = require('../models/User');
const { requireAuth } = require('../middleware/auth');
const { sendError } = require('../utils/http');

const router = express.Router();

const BLOOD_GROUPS = [
  'A+', 'A-', 'B+', 'B-',
  'AB+', 'AB-', 'O+', 'O-',
];

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.union([
    z.string().trim().regex(/^\+?[0-9]{7,15}$/),
    z.null(),
  ]).optional(),
  city: z.union([
    z.string().trim().min(2).max(85),
    z.null(),
  ]).optional(),
  bloodGroup: z.union([
    z.enum(BLOOD_GROUPS),
    z.null(),
  ]).optional(),
}).strict().refine(
  (data) => Object.keys(data).length > 0,
  { message: 'Provide at least one profile field to update.' }
);

function privateProfile(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    city: user.city,
    bloodGroup: user.bloodGroup,
    emailVerified: user.emailVerified,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function publicProfile(user) {
  return {
    id: user._id,
    name: user.name,
    role: user.role,
    city: user.city,
    bloodGroup: user.bloodGroup,
    joinedAt: user.createdAt,
  };
}

// GET LOGGED-IN USER PROFILE
router.get('/me', requireAuth, (req, res) => {
  return res.status(200).json({
    message: 'Profile retrieved successfully.',
    user: privateProfile(req.user),
  });
});

// UPDATE LOGGED-IN USER PROFILE
router.patch('/me', requireAuth, async (req, res, next) => {
  try {
    const result = updateProfileSchema.safeParse(req.body);

    if (!result.success) {
      return sendError(
        res,
        400,
        'VALIDATION_ERROR',
        'Please check your profile details.',
        result.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        }))
      );
    }

    const updates = result.data;

    for (const [field, value] of Object.entries(updates)) {
      req.user[field] = value;
    }

    await req.user.save();

    return res.status(200).json({
      message: 'Profile updated successfully.',
      user: privateProfile(req.user),
    });
  } catch (error) {
    next(error);
  }
});

// GET SAFE PUBLIC PROFILE
router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return sendError(res, 400, 'INVALID_USER_ID', 'The user ID is invalid.');
    }

    const user = await User.findOne({
      _id: req.params.id,
      status: 'ACTIVE',
    });

    if (!user) {
      return sendError(res, 404, 'USER_NOT_FOUND', 'User not found.');
    }

    return res.status(200).json({
      message: 'Public profile retrieved successfully.',
      user: publicProfile(user),
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
