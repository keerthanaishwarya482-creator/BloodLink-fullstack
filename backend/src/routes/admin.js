const express = require('express');
const mongoose = require('mongoose');
const { requireAuth, requireRole } = require('../middleware/auth');
const User = require('../models/User');
const Donor = require('../models/Donor');
const BloodRequest = require('../models/BloodRequest');
const Appointment = require('../models/Appointment');
const Certificate = require('../models/Certificate');
const { sendError } = require('../utils/http');

const router = express.Router();
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
router.use(requireAuth, requireRole('ADMIN'));

function dateRange(req, res, next) {
  const days = Number(req.query.days ?? 30);
  if (!Number.isInteger(days) || days < 7 || days > 365) {
    return sendError(res, 400, 'VALIDATION_ERROR', 'days must be an integer from 7 to 365.');
  }
  req.analyticsDays = days;
  next();
}

router.get('/analytics/summary', async (req, res, next) => {
  try {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [users, donors, requests, pendingRequests, completedRequests, appointments, recentRequests] = await Promise.all([
      User.countDocuments(),
      Donor.countDocuments(),
      BloodRequest.countDocuments(),
      BloodRequest.countDocuments({ status: 'PENDING' }),
      BloodRequest.countDocuments({ status: 'COMPLETED' }),
      Appointment.countDocuments(),
      BloodRequest.countDocuments({ createdAt: { $gte: since } }),
    ]);
    return res.json({ generatedAt: new Date().toISOString(), periodDays: 30, totals: { users, donors, requests, pendingRequests, completedRequests, appointments, requestsLast30Days: recentRequests } });
  } catch (error) { return next(error); }
});

router.get('/analytics/requests-over-time', dateRange, async (req, res, next) => {
  try {
    const from = new Date();
    from.setUTCHours(0, 0, 0, 0);
    from.setUTCDate(from.getUTCDate() - (req.analyticsDays - 1));
    const rows = await BloodRequest.aggregate([
      { $match: { createdAt: { $gte: from } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]);
    const counts = new Map(rows.map((row) => [row._id, row.count]));
    const series = Array.from({ length: req.analyticsDays }, (_, index) => {
      const day = new Date(from);
      day.setUTCDate(from.getUTCDate() + index);
      const key = day.toISOString().slice(0, 10);
      return { date: key, count: counts.get(key) || 0 };
    });
    return res.json({ from: from.toISOString(), days: req.analyticsDays, series });
  } catch (error) { return next(error); }
});

router.get('/users', async (req, res, next) => {
  try {
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 25);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'page must be positive and limit must be 1–100.');
    }
    const filter = {};
    if (req.query.role) filter.role = String(req.query.role).toUpperCase();
    if (req.query.status) filter.status = String(req.query.status).toUpperCase();
    if (req.query.q) {
      const q = escapeRegex(String(req.query.q).trim().slice(0, 80));
      filter.$or = [{ name: { $regex: q, $options: 'i' } }, { email: { $regex: q, $options: 'i' } }];
    }
    const [items, total] = await Promise.all([
      User.find(filter).select('name email role phone city bloodGroup status emailVerified createdAt lastLoginAt').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      User.countDocuments(filter),
    ]);
    return res.json({ users: items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { return next(error); }
});

router.patch('/users/:id/status', async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendError(res, 400, 'INVALID_ID', 'User ID is invalid.');
    const status = String(req.body?.status || '').toUpperCase();
    if (!['ACTIVE', 'SUSPENDED', 'PENDING'].includes(status)) return sendError(res, 400, 'VALIDATION_ERROR', 'status must be ACTIVE, SUSPENDED, or PENDING.');
    if (String(req.user._id) === req.params.id && status !== 'ACTIVE') return sendError(res, 400, 'SELF_SUSPENSION', 'Administrators cannot suspend or deactivate their own account.');
    const user = await User.findByIdAndUpdate(req.params.id, { $set: { status } }, { new: true, runValidators: true }).select('name email role status');
    if (!user) return sendError(res, 404, 'USER_NOT_FOUND', 'User was not found.');
    return res.json({ user });
  } catch (error) { return next(error); }
});


// Donor verification is an explicit administrator action. A certificate is
// issued once, from the verified donor record, and is never generated from a
// self-reported date alone.
router.get('/donors', async (req, res, next) => {
  try {
    const donors = await Donor.find().populate('user', 'name email bloodGroup city').sort({ createdAt: -1 }).lean();
    const certificates = await Certificate.find({ donor: { $in: donors.map((d) => d._id) } }).select('donor certificateId issuedAt').lean();
    const byDonor = new Map(certificates.map((c) => [String(c.donor), c]));
    return res.json({ donors: donors.filter((d) => d.user).map((d) => ({
      id: d._id, name: d.user.name, email: d.user.email, bloodGroup: d.user.bloodGroup,
      city: d.user.city, lastDonationDate: d.lastDonationDate, verified: Boolean(d.verified),
      certificateId: byDonor.get(String(d._id))?.certificateId || null,
    })) });
  } catch (error) { return next(error); }
});

router.post('/donors/:id/verify', async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendError(res, 400, 'INVALID_ID', 'Donor ID is invalid.');
    const donationDate = req.body?.donationDate;
    const parsedDate = new Date(`${String(donationDate || '')}T00:00:00.000Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(donationDate || '')) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== donationDate || parsedDate > new Date()) {
      return sendError(res, 400, 'INVALID_DONATION_DATE', 'Enter a valid donation date that is not in the future.');
    }
    const donor = await Donor.findById(req.params.id).populate('user', 'name');
    if (!donor || !donor.user) return sendError(res, 404, 'DONOR_NOT_FOUND', 'Donor profile was not found.');
    let certificate = await Certificate.findOne({ donor: donor._id });
    if (!certificate) {
      const certificateId = `BLD-${new Date().getFullYear()}-${require('crypto').randomBytes(3).toString('hex').toUpperCase()}`;
      certificate = await Certificate.create({ donor: donor._id, user: donor.user._id, certificateId, donorName: donor.user.name, donationDate: parsedDate, bloodBank: 'BloodLink Team' });
    }
    donor.verified = true;
    donor.verifiedAt = new Date();
    donor.lastDonationDate = donationDate;
    await donor.save();
    return res.json({ verified: true, certificate: { id: certificate.certificateId, donorName: certificate.donorName, achievement: 'In recognition of your selfless act of donating blood and giving the gift of life.', bloodBank: certificate.bloodBank, issuedAt: certificate.issuedAt, donationDate: certificate.donationDate } });
  } catch (error) { return next(error); }
});

module.exports = router;
