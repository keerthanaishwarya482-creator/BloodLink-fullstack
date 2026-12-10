const express = require('express');
const mongoose = require('mongoose');
const crypto = require('node:crypto');
const rateLimit = require('express-rate-limit');

const BloodRequest = require('../models/BloodRequest');
const Donor = require('../models/Donor');
const Appointment = require('../models/Appointment');
const User = require('../models/User');
const { requireAuth, requireRole } = require('../middleware/auth');
const { sendError } = require('../utils/http');
const { BLOOD_GROUPS, compatibleDonorGroups, donorEligibility, isCompatiblePair } = require('../utils/blood');
const { canTransitionRequestStatus } = require('../utils/requestPolicy');
const { createRequestSchema, guestCreateRequestSchema, statusSchema, matchQuerySchema } = require('../validation/requestSchemas');
const { hashToken } = require('../utils/tokens');
const { notifyUsers } = require('../utils/notificationService');

const router = express.Router();
const DONATION_INTERVAL_DAYS = 90;
const guestRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'TOO_MANY_GUEST_REQUESTS', message: 'Too many emergency requests from this network. Please try again later.' } },
});

function guestTokenFromRequest(req) {
  const token = req.get('x-request-access-token');
  return typeof token === 'string' && /^[a-f0-9]{64}$/i.test(token) ? token : null;
}

async function findGuestRequest(req) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return null;
  const token = guestTokenFromRequest(req);
  if (!token) return null;
  return BloodRequest.findOne({
    _id: req.params.id,
    requestAccessHash: hashToken(token),
    requestAccessExpiresAt: { $gt: new Date() },
  }).select('+requestAccessHash +requestAccessExpiresAt');
}

async function findEligibleMatches(request, page = 1, limit = 20) {
  const compatibleGroups = compatibleDonorGroups(request.patientBloodGroup).compatible;
  const userFilter = { status: 'ACTIVE', bloodGroup: { $in: compatibleGroups } };
  if (request.city) userFilter.city = { $regex: `^${request.city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' };
  const users = await User.find(userFilter).select('_id').lean();
  const donorFilter = {
    availability: true,
    user: { $in: users.map((user) => user._id) },
    $or: [{ lastDonationDate: null }, { lastDonationDate: { $lte: dateDaysAgo(DONATION_INTERVAL_DAYS) } }],
  };
  const [donors, total] = await Promise.all([
    Donor.find(donorFilter).populate({ path: 'user', select: 'name city bloodGroup status', match: { status: 'ACTIVE' } })
      .sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit),
    Donor.countDocuments(donorFilter),
  ]);
  const matches = donors.filter((donor) => donor.user && isCompatiblePair(donor.user.bloodGroup, request.patientBloodGroup));
  return {
    request: { id: request._id, patientBloodGroup: request.patientBloodGroup, city: request.city, units: request.units, urgency: request.urgency },
    matches: matches.map((donor) => ({ donorId: donor._id, name: donor.user.name, city: donor.user.city, bloodGroup: donor.user.bloodGroup, availability: donor.availability, eligibility: donor.lastDonationDate ? donorEligibility({ lastDonationDate: donor.lastDonationDate, intervalDays: DONATION_INTERVAL_DAYS }) : null })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    disclaimer: 'Matching is preliminary guidance. A blood bank must confirm donor eligibility and compatibility before transfusion.',
  };
}

function dateDaysAgo(days) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

function publicRequest(request, includePrivate = false) {
  const result = {
    id: request._id,
    patientName: request.patientName,
    patientBloodGroup: request.patientBloodGroup,
    units: request.units,
    hospital: request.hospital,
    hospitalLocation: request.hospitalLocation || null,
    city: request.city,
    urgency: request.urgency,
    neededBy: request.neededBy,
    status: request.status,
    matchedDonor: request.matchedDonor || null,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
  };
  if (includePrivate) {
    result.contactPhone = request.contactPhone;
    result.notes = request.notes;
    result.requester = request.requester;
  }
  return result;
}

function isOwner(request, user) {
  return String(request.requester) === String(user._id);
}

function validObjectId(id) {
  return mongoose.isObjectIdOrHexString(id);
}

// Public emergency request. Patients and family members do not need an account.
// A cryptographically random access token is returned once; only its SHA-256 hash is stored.
router.post('/guest', guestRequestLimiter, async (req, res, next) => {
  try {
    const parsed = guestCreateRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', 'Please check the emergency request details.', parsed.error.issues.slice(0, 10));
    const requestAccessToken = crypto.randomBytes(32).toString('hex');
    const data = parsed.data;
    const request = await BloodRequest.create({
      requester: null,
      patientName: data.patientName,
      patientBloodGroup: data.patientBloodGroup,
      units: data.units,
      hospital: data.hospital,
      hospitalLocation: data.hospitalLocation,
      city: data.city,
      urgency: data.urgency,
      contactPhone: data.contactPhone,
      neededBy: data.neededBy || null,
      notes: data.notes || '',
      requestAccessHash: hashToken(requestAccessToken),
      requestAccessExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });
    return res.status(201).json({
      message: 'Emergency blood request saved successfully.',
      request: publicRequest(request, true),
      requestAccessToken,
      disclaimer: 'The request is saved. Donor candidates are not contacted or assigned automatically; authorized review is required.',
    });
  } catch (error) { next(error); }
});

// Create a blood request for the authenticated patient. Identity and blood
// group are taken from the verified account, not trusted from the body.
router.post('/', requireAuth, requireRole('PATIENT'), async (req, res, next) => {
  try {
    if (!req.user.bloodGroup || !BLOOD_GROUPS.includes(req.user.bloodGroup)) {
      return sendError(res, 400, 'BLOOD_GROUP_REQUIRED', 'Add a valid blood group to your profile before creating a request.');
    }

    const parsed = createRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Please check the blood request details.', parsed.error.issues.slice(0, 10));
    }

    const neededBy = parsed.data.neededBy || null;

    const request = await BloodRequest.create({
      requester: req.user._id,
      patientName: req.user.name,
      patientBloodGroup: req.user.bloodGroup,
      ...parsed.data,
      neededBy,
      notes: parsed.data.notes || '',
    });

    return res.status(201).json({ message: 'Blood request created successfully.', request: publicRequest(request, true) });
  } catch (error) {
    next(error);
  }
});

// List requests: requesters see their own; administrators see all. Donors do
// not receive patient contact information through this endpoint.
router.get('/', requireAuth, async (req, res, next) => {
  try {
    if (!['PATIENT', 'ADMIN'].includes(req.user.role)) {
      return sendError(res, 403, 'FORBIDDEN', 'You do not have permission to view blood requests.');
    }
    const filter = req.user.role === 'ADMIN' ? {} : { requester: req.user._id };
    const [requests, total] = await Promise.all([
      BloodRequest.find(filter).sort({ createdAt: -1 }).limit(100),
      BloodRequest.countDocuments(filter),
    ]);
    return res.status(200).json({ requests: requests.map((item) => publicRequest(item, true)), total });
  } catch (error) {
    next(error);
  }
});

// Guest request status is accessible only with the one-time request access token.
router.get('/guest/:id', async (req, res, next) => {
  try {
    const request = await findGuestRequest(req);
    if (!request) return sendError(res, 404, 'REQUEST_NOT_FOUND', 'Request was not found or the access token is invalid.');
    return res.status(200).json({ request: publicRequest(request, true) });
  } catch (error) { next(error); }
});

router.get('/guest/:id/matches', async (req, res, next) => {
  try {
    const request = await findGuestRequest(req);
    if (!request) return sendError(res, 404, 'REQUEST_NOT_FOUND', 'Request was not found or the access token is invalid.');
    if (request.status !== 'PENDING') return sendError(res, 409, 'REQUEST_NOT_OPEN', 'Donor matching is available only for pending requests.');
    const parsed = matchQuerySchema.safeParse({ requestId: req.params.id, page: req.query.page, limit: req.query.limit });
    if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid matching query.', parsed.error.issues.slice(0, 10));
    return res.status(200).json(await findEligibleMatches(request, parsed.data.page, parsed.data.limit));
  } catch (error) { next(error); }
});

router.patch('/guest/:id/cancel', async (req, res, next) => {
  try {
    const request = await findGuestRequest(req);
    if (!request) return sendError(res, 404, 'REQUEST_NOT_FOUND', 'Request was not found or the access token is invalid.');
    if (!['PENDING', 'MATCHED'].includes(request.status)) return sendError(res, 409, 'REQUEST_NOT_CANCELLABLE', 'This emergency request can no longer be cancelled.');
    const updated = await BloodRequest.findOneAndUpdate(
      { _id: request._id, status: request.status },
      { $set: { status: 'CANCELLED', matchedDonor: null } },
      { new: true, runValidators: true }
    );
    if (!updated) return sendError(res, 409, 'REQUEST_ALREADY_UPDATED', 'This request changed. Refresh and try again.');
    if (request.matchedDonor) {
      // A donor reserved for a cancelled guest request is not silently re-enabled.
      // They must explicitly confirm availability again.
      const donor = await Donor.findById(request.matchedDonor).select('user');
      if (donor) await notifyUsers([donor.user], {
        type: 'BLOOD_REQUEST_CANCELLED',
        title: 'Emergency request cancelled',
        message: 'The emergency request you were matched to has been cancelled.',
        resourceType: 'BLOOD_REQUEST',
        resourceId: request._id,
      });
      const activeAppointment = await Appointment.findOneAndUpdate(
        { request: request._id, active: true },
        { $set: { status: 'CANCELLED', active: false } },
        { new: true }
      );
      if (activeAppointment) await notifyUsers([activeAppointment.donor], {
        type: 'APPOINTMENT_CANCELLED',
        title: 'Appointment cancelled',
        message: 'The appointment was cancelled because the emergency request was stopped.',
        resourceType: 'APPOINTMENT',
        resourceId: activeAppointment._id,
      });
    }
    return res.status(200).json({ message: 'Emergency request cancelled.', request: publicRequest(updated, true) });
  } catch (error) { next(error); }
});

// Find active, available, date-eligible donors whose red-cell blood group is
// compatible with the request. Patient contact details are never returned.
router.get('/matches', requireAuth, requireRole('PATIENT', 'ADMIN'), async (req, res, next) => {
  try {
    const parsed = matchQuerySchema.safeParse(req.query);
    if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid matching query.', parsed.error.issues.slice(0, 10));

    const request = await BloodRequest.findById(parsed.data.requestId);
    if (!request) return sendError(res, 404, 'REQUEST_NOT_FOUND', 'Blood request was not found.');
    if (req.user.role !== 'ADMIN' && !isOwner(request, req.user)) {
      return sendError(res, 403, 'FORBIDDEN', 'You can only search matches for your own requests.');
    }
    if (request.status !== 'PENDING') {
      return sendError(res, 409, 'REQUEST_NOT_OPEN', 'Donor matching is available only for pending requests.');
    }

    return res.status(200).json(await findEligibleMatches(request, parsed.data.page, parsed.data.limit));
  } catch (error) {
    next(error);
  }
});


// Get a single request only for its owner or an administrator.
router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    if (!validObjectId(req.params.id)) return sendError(res, 400, 'INVALID_ID', 'Request ID is invalid.');
    const request = await BloodRequest.findById(req.params.id);
    if (!request) return sendError(res, 404, 'REQUEST_NOT_FOUND', 'Blood request was not found.');
    if (req.user.role !== 'ADMIN' && !isOwner(request, req.user)) {
      return sendError(res, 403, 'FORBIDDEN', 'You can only view your own blood requests.');
    }
    return res.status(200).json({ request: publicRequest(request, true) });
  } catch (error) {
    next(error);
  }
});

// Patients can cancel their own pending request. Administrators can perform
// the documented moderation/matching transitions.
router.patch('/:id/status', requireAuth, async (req, res, next) => {
  let reservedDonorId = null;
  try {
    if (!validObjectId(req.params.id)) return sendError(res, 400, 'INVALID_ID', 'Request ID is invalid.');
    const parsed = statusSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid request status update.', parsed.error.issues.slice(0, 10));

    const request = await BloodRequest.findById(req.params.id);
    if (!request) return sendError(res, 404, 'REQUEST_NOT_FOUND', 'Blood request was not found.');
    const owner = isOwner(request, req.user);
    if (!canTransitionRequestStatus(request.status, parsed.data.status, req.user.role, owner)) {
      return sendError(res, 403, 'STATUS_TRANSITION_FORBIDDEN', 'You are not allowed to make this request status transition.');
    }

    if (parsed.data.status === 'MATCHED') {
      if (req.user.role !== 'ADMIN') return sendError(res, 403, 'ADMIN_REQUIRED', 'Only an administrator can assign a donor.');
      const candidate = await Donor.findById(parsed.data.matchedDonorId);
      if (!candidate || candidate.availability !== true) {
        return sendError(res, 409, 'DONOR_UNAVAILABLE', 'The selected donor is not available.');
      }
      const donorUser = await User.findOne({ _id: candidate.user, status: 'ACTIVE' }).select('_id bloodGroup name city');
      if (!donorUser || !isCompatiblePair(donorUser.bloodGroup, request.patientBloodGroup)) {
        return sendError(res, 409, 'DONOR_INCOMPATIBLE', 'The selected donor is not active or is not blood-group compatible.');
      }
      if (candidate.lastDonationDate) {
        const eligibility = donorEligibility({ lastDonationDate: candidate.lastDonationDate, intervalDays: DONATION_INTERVAL_DAYS });
        if (!eligibility.valid || !eligibility.eligible) {
          return sendError(res, 409, 'DONOR_NOT_ELIGIBLE', 'The selected donor has not passed the application eligibility interval.');
        }
      }

      // Atomic reservation prevents the same donor being matched to two
      // requests at the same time.
      const reserved = await Donor.findOneAndUpdate(
        { _id: candidate._id, availability: true },
        { $set: { availability: false } },
        { new: true }
      );
      if (!reserved) return sendError(res, 409, 'DONOR_UNAVAILABLE', 'The selected donor was just reserved for another request.');
      reservedDonorId = reserved._id;
      const matchedRequest = await BloodRequest.findOneAndUpdate(
        { _id: request._id, status: 'PENDING' },
        { $set: { status: 'MATCHED', matchedDonor: reserved._id } },
        { new: true, runValidators: true }
      );
      if (!matchedRequest) {
        await Donor.updateOne({ _id: reservedDonorId }, { $set: { availability: true } });
        reservedDonorId = null;
        return sendError(res, 409, 'REQUEST_ALREADY_UPDATED', 'This request was updated by another administrator. Refresh and try again.');
      }
      reservedDonorId = null;
      await notifyUsers([request.requester, donorUser._id].filter(Boolean), {
        type: 'BLOOD_REQUEST_MATCHED',
        title: 'Blood request matched',
        message: 'A compatible donor has been matched to this blood request.',
        resourceType: 'BLOOD_REQUEST',
        resourceId: request._id,
      });
      return res.status(200).json({ message: 'Blood request status updated successfully.', request: publicRequest(matchedRequest, true) });
    }

    const update = { status: parsed.data.status };
    if (parsed.data.status === 'CANCELLED' && request.matchedDonor) {
      // Do not automatically re-enable a donor; the donor must confirm their
      // availability again after a cancelled match.
      update.matchedDonor = null;
    }
    const updatedRequest = await BloodRequest.findOneAndUpdate(
      { _id: request._id, status: request.status },
      { $set: update },
      { new: true, runValidators: true }
    );
    if (!updatedRequest) return sendError(res, 409, 'REQUEST_ALREADY_UPDATED', 'This request was updated by another user. Refresh and try again.');

    let notificationRecipients = [request.requester].filter(Boolean);
    if (request.matchedDonor) {
      const matchedDonorProfile = await Donor.findById(request.matchedDonor).select('user');
      if (matchedDonorProfile) notificationRecipients.push(matchedDonorProfile.user);
    }

    if (['COMPLETED', 'CANCELLED'].includes(parsed.data.status)) {
      // Close any active appointment when its parent request reaches a terminal
      // state. This keeps the appointment's active unique-index slot from
      // remaining occupied after the request is no longer actionable.
      const appointmentStatus = parsed.data.status === 'COMPLETED' ? 'COMPLETED' : 'CANCELLED';
      const activeAppointment = await Appointment.findOneAndUpdate(
        { request: request._id, active: true },
        { $set: { status: appointmentStatus, active: false } },
        { new: true }
      );
      if (activeAppointment) {
        await notifyUsers([activeAppointment.patient, activeAppointment.donor], {
          type: appointmentStatus === 'COMPLETED' ? 'APPOINTMENT_COMPLETED' : 'APPOINTMENT_CANCELLED',
          title: appointmentStatus === 'COMPLETED' ? 'Appointment completed' : 'Appointment cancelled',
          message: appointmentStatus === 'COMPLETED'
            ? 'The appointment has been completed with the blood request.'
            : 'The appointment has been cancelled because its blood request is no longer active.',
          resourceType: 'APPOINTMENT',
          resourceId: activeAppointment._id,
        });
      }
    }

    if (parsed.data.status === 'COMPLETED' && updatedRequest.matchedDonor) {
      await Donor.updateOne({ _id: updatedRequest.matchedDonor }, {
        $set: { lastDonationDate: new Date().toISOString().slice(0, 10), availability: false },
      });
      await notifyUsers(notificationRecipients, {
        type: 'BLOOD_REQUEST_COMPLETED',
        title: 'Blood request completed',
        message: 'The matched blood request has been marked as completed.',
        resourceType: 'BLOOD_REQUEST',
        resourceId: request._id,
      });
    } else if (parsed.data.status === 'CANCELLED' && req.user.role === 'ADMIN') {
      await notifyUsers(notificationRecipients, {
        type: 'BLOOD_REQUEST_CANCELLED',
        title: 'Blood request cancelled',
        message: 'The blood request has been cancelled by an administrator.',
        resourceType: 'BLOOD_REQUEST',
        resourceId: request._id,
      });
    }

    return res.status(200).json({ message: 'Blood request status updated successfully.', request: publicRequest(updatedRequest, true) });
  } catch (error) {
    // If request persistence fails after reserving a donor, release the
    // reservation so the donor is not left unavailable without a match.
    if (reservedDonorId) await Donor.updateOne({ _id: reservedDonorId }, { $set: { availability: true } }).catch(() => {});
    next(error);
  }
});


module.exports = router;
