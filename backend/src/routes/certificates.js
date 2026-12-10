const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const Certificate = require('../models/Certificate');
const router = express.Router();
router.get('/', requireAuth, requireRole('DONOR'), async (req, res, next) => {
  try {
    const rows = await Certificate.find({ user: req.user._id }).sort({ issuedAt: -1 }).lean();
    return res.json(rows.map((c) => ({ id: c.certificateId, donorName: c.donorName, achievement: 'In recognition of your selfless act of donating blood and giving the gift of life.', bloodBank: c.bloodBank, issuedAt: c.issuedAt, donationDate: c.donationDate })));
  } catch (error) { return next(error); }
});
module.exports = router;
