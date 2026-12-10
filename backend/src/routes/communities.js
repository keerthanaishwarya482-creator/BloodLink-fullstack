
const express = require('express');
const mongoose = require('mongoose');
const Community = require('../models/Community');
const { requireAuth, requireRole } = require('../middleware/auth');
const { sendError } = require('../utils/http');

const router = express.Router();

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

function formatCommunity(community, userId) {
  const distribution = Object.fromEntries(
    BLOOD_GROUPS.map((group) => [group, 0])
  );

  for (const member of community.members) {
    if (member.bloodGroup && distribution[member.bloodGroup] !== undefined) {
      distribution[member.bloodGroup] += 1;
    }
  }

  return {
    id: community._id.toString(),
    name: community.name,
    area: community.area,
    memberCount: community.members.length,
    distribution,
    joined: community.members.some(
      (member) => member._id.toString() === userId
    ),
  };
}

// List communities and calculate actual member statistics.
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const communities = await Community.find()
      .populate('members', 'bloodGroup')
      .sort({ createdAt: -1 });

    const result = communities.map((community) =>
      formatCommunity(community, req.user._id.toString())
    );

    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

// Create a community. Only ORGANIZER accounts can create one.
router.post('/', requireAuth, requireRole('ORGANIZER'), async (req, res, next) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const area = typeof req.body.area === 'string' ? req.body.area.trim() : '';

    if (name.length < 3 || name.length > 80) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Group name must contain 3 to 80 characters.');
    }

    if (area.length < 2 || area.length > 80) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Area must contain 2 to 80 characters.');
    }

    const community = await Community.create({
      name,
      area,
      createdBy: req.user._id,
      members: [req.user._id],
    });

    const populated = await Community.findById(community._id)
      .populate('members', 'bloodGroup');

    return res.status(201).json(
      formatCommunity(populated, req.user._id.toString())
    );
  } catch (error) {
    return next(error);
  }
});

// Join a community.
router.post('/:id/join', requireAuth, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return sendError(res, 400, 'INVALID_ID', 'Invalid community ID.');
    }

    const community = await Community.findByIdAndUpdate(
      req.params.id,
      { $addToSet: { members: req.user._id } },
      { new: true }
    ).populate('members', 'bloodGroup');

    if (!community) {
      return sendError(res, 404, 'NOT_FOUND', 'Community not found.');
    }

    return res.json(formatCommunity(community, req.user._id.toString()));
  } catch (error) {
    return next(error);
  }
});

// Leave a community.
router.post('/:id/leave', requireAuth, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return sendError(res, 400, 'INVALID_ID', 'Invalid community ID.');
    }

    const community = await Community.findByIdAndUpdate(
      req.params.id,
      { $pull: { members: req.user._id } },
      { new: true }
    ).populate('members', 'bloodGroup');

    if (!community) {
      return sendError(res, 404, 'NOT_FOUND', 'Community not found.');
    }

    return res.json(formatCommunity(community, req.user._id.toString()));
  } catch (error) {
    return next(error);
  }
});

// View a community's members.
router.get('/:id/members', requireAuth, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return sendError(res, 400, 'INVALID_ID', 'Invalid community ID.');
    }

    const community = await Community.findById(req.params.id)
      .populate('members', 'name city bloodGroup');

    if (!community) {
      return sendError(res, 404, 'NOT_FOUND', 'Community not found.');
    }

    return res.json({
      communityId: community._id.toString(),
      members: community.members,
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
