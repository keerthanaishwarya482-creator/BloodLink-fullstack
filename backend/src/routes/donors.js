
const express = require('express');
const { z } = require('zod');

const Donor = require('../models/Donor');
const User = require('../models/User');
const { requireAuth, requireRole } = require('../middleware/auth');
const { sendError } = require('../utils/http');
const {
  BLOOD_GROUPS,
  compatibleDonorGroups,
  donorEligibility,
  isValidYmd,
} = require('../utils/blood');

const router = express.Router();

// This is a conservative application-level interval for whole-blood donor
// discovery. A blood bank must still perform the required clinical screening.
const DEFAULT_DONATION_INTERVAL_DAYS = 90;

function dateDaysAgo(days) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

const dateSchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a date in YYYY-MM-DD format.')
  .refine(isValidYmd, 'Enter a real date in YYYY-MM-DD format.')
  .refine((value) => value <= new Date().toISOString().slice(0, 10),
    'Donation date cannot be in the future.');

const createSchema = z.object({
  lastDonationDate: dateSchema.nullable().optional(),
}).strict();

const updateSchema = z.object({
  availability: z.boolean().optional(),
  lastDonationDate: dateSchema.nullable().optional(),
}).strict().refine(
  (data) => Object.keys(data).length > 0,
  'Provide at least one field to update.'
);

function donorResponse(donor) {
  const user = donor.user;
  const eligibility = donor.lastDonationDate
    ? donorEligibility({ lastDonationDate: donor.lastDonationDate })
    : null;

  return {
    id: donor._id,
    name: user?.name,
    city: user?.city,
    bloodGroup: user?.bloodGroup,
    availability: donor.availability,
    verified: Boolean(donor.verified),
    verifiedAt: donor.verifiedAt || null,
    lastDonationDate: donor.lastDonationDate,
    eligibility,
    createdAt: donor.createdAt,
    updatedAt: donor.updatedAt,
  };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Create the authenticated DONOR's profile.
router.post(
  '/',
  requireAuth,
  requireRole('DONOR'),
  async (req, res, next) => {
    try {
      const parsed = createSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return sendError(res, 400, 'VALIDATION_ERROR',
          'Please check the donor profile details.',
          parsed.error.issues.map((issue) => ({
            field: issue.path.join('.'),
            message: issue.message,
          })));
      }

      if (!req.user.bloodGroup) {
        return sendError(res, 400, 'BLOOD_GROUP_REQUIRED',
          'Add your blood group to your user profile before creating a donor profile.');
      }

      const existing = await Donor.findOne({ user: req.user._id });
      if (existing) {
        return sendError(res, 409, 'DONOR_PROFILE_EXISTS',
          'A donor profile already exists for this account.');
      }

      const donor = await Donor.create({
        user: req.user._id,
        availability: false,
        lastDonationDate: parsed.data.lastDonationDate ?? null,
      });

      await donor.populate('user', 'name city bloodGroup');

      return res.status(201).json({
        message: 'Donor profile created successfully.',
        donor: donorResponse(donor),
      });
    } catch (error) {
      if (error.code === 11000) {
        return sendError(res, 409, 'DONOR_PROFILE_EXISTS',
          'A donor profile already exists for this account.');
      }
      next(error);
    }
  }
);

// Get the authenticated donor's profile.
router.get(
  '/me',
  requireAuth,
  requireRole('DONOR'),
  async (req, res, next) => {
    try {
      const donor = await Donor.findOne({ user: req.user._id })
        .populate('user', 'name city bloodGroup');

      if (!donor) {
        return sendError(res, 404, 'DONOR_PROFILE_NOT_FOUND',
          'Create your donor profile first.');
      }

      return res.status(200).json({
        donor: donorResponse(donor),
      });
    } catch (error) {
      next(error);
    }
  }
);

// Update the authenticated donor's availability or self-reported date.
router.patch(
  '/me',
  requireAuth,
  requireRole('DONOR'),
  async (req, res, next) => {
    try {
      const parsed = updateSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(res, 400, 'VALIDATION_ERROR',
          'Please check the donor profile details.',
          parsed.error.issues.map((issue) => ({
            field: issue.path.join('.'),
            message: issue.message,
          })));
      }

      const donor = await Donor.findOne({ user: req.user._id });
      if (!donor) {
        return sendError(res, 404, 'DONOR_PROFILE_NOT_FOUND',
          'Create your donor profile first.');
      }

      const hasNewDonationDate = Object.prototype.hasOwnProperty.call(
        parsed.data,
        'lastDonationDate'
      );
      const nextDonationDate = hasNewDonationDate
        ? parsed.data.lastDonationDate
        : donor.lastDonationDate;
      const explicitlySettingAvailable = parsed.data.availability === true;
      const nextAvailability = Object.prototype.hasOwnProperty.call(
        parsed.data,
        'availability'
      )
        ? parsed.data.availability
        : donor.availability;

      // A null date means no previous donation has been recorded. It does not
      // replace medical screening; it simply means there is no date-based
      // interval to enforce in this application.
      if (nextAvailability === true && nextDonationDate) {
        const eligibility = donorEligibility({
          lastDonationDate: nextDonationDate,
          intervalDays: DEFAULT_DONATION_INTERVAL_DAYS,
        });

        if (!eligibility.valid || !eligibility.eligible) {
          if (explicitlySettingAvailable) {
            return sendError(
              res,
              409,
              'DONOR_NOT_ELIGIBLE',
              'Availability cannot be enabled until the minimum donation interval has passed.',
              [{ field: 'lastDonationDate', message: eligibility.reason ||
                `Wait ${eligibility.daysRemaining} more day(s) before becoming available.` }]
            );
          }

          // If a donor updates their last donation date while already listed as
          // available, automatically hide the profile until eligible again.
          donor.availability = false;
        }
      }

      Object.assign(donor, parsed.data);
      if (nextAvailability === true && nextDonationDate && hasNewDonationDate) {
        const eligibility = donorEligibility({
          lastDonationDate: nextDonationDate,
          intervalDays: DEFAULT_DONATION_INTERVAL_DAYS,
        });
        if (!eligibility.valid || !eligibility.eligible) {
          donor.availability = false;
        }
      }

      await donor.save();
      await donor.populate('user', 'name city bloodGroup');

      return res.status(200).json({
        message: 'Donor profile updated successfully.',
        donor: donorResponse(donor),
      });
    } catch (error) {
      next(error);
    }
  }
);

// Get own availability.
router.get(
  '/me/availability',
  requireAuth,
  requireRole('DONOR'),
  async (req, res, next) => {
    try {
      const donor = await Donor.findOne({ user: req.user._id })
        .select('availability updatedAt');

      if (!donor) {
        return sendError(res, 404, 'DONOR_PROFILE_NOT_FOUND',
          'Create your donor profile first.');
      }

      return res.status(200).json({
        availability: donor.availability,
        updatedAt: donor.updatedAt,
      });
    } catch (error) {
      next(error);
    }
  }
);

// Search available donors. Contact details are never exposed here.
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const querySchema = z.object({
      bloodGroup: z.enum(BLOOD_GROUPS).optional(),
      recipientGroup: z.enum(BLOOD_GROUPS).optional(),
      city: z.string().trim().min(2).max(85).optional(),
      available: z.enum(['true', 'false']).default('true'),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(20),
    }).strict();

    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      return sendError(res, 400, 'VALIDATION_ERROR',
        'Invalid donor search filters.',
        parsed.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })));
    }

    const {
      bloodGroup,
      recipientGroup,
      city,
      available,
      page,
      limit,
    } = parsed.data;

    const userFilter = { status: 'ACTIVE' };
    if (bloodGroup && recipientGroup) {
      const compatible = compatibleDonorGroups(recipientGroup).compatible;
      userFilter.bloodGroup = compatible.includes(bloodGroup)
        ? bloodGroup
        : { $in: [] };
    } else if (bloodGroup) {
      userFilter.bloodGroup = bloodGroup;
    } else if (recipientGroup) {
      userFilter.bloodGroup = {
        $in: compatibleDonorGroups(recipientGroup).compatible,
      };
    }

    if (city) {
      userFilter.city = { $regex: escapeRegex(city), $options: 'i' };
    }

    const users = await User.find(userFilter)
      .select('_id name city bloodGroup')
      .lean();

    const userIds = users.map((user) => user._id);
    const donorFilter = {
      availability: available === 'true',
      user: { $in: userIds },
    };

    // Keep date-eligible donors in the database query so pagination and totals
    // are calculated only from donors who have passed the configured interval.
    // A null/missing date means no prior donation date has been recorded.
    if (available === 'true') {
      donorFilter.$or = [
        { lastDonationDate: null },
        { lastDonationDate: { $lte: dateDaysAgo(DEFAULT_DONATION_INTERVAL_DAYS) } },
      ];
    }

    const [donors, total] = await Promise.all([
      Donor.find(donorFilter)
        .populate('user', 'name city bloodGroup')
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Donor.countDocuments(donorFilter),
    ]);

    return res.status(200).json({
      donors: donors.map(donorResponse),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
