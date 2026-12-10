/**
 * Blood engine routes - fully functional, stateless.
 * Every response carries the medical disclaimer.
 */
const express = require('express');
const router = express.Router();
const {
  BLOOD_GROUPS,
  MEDICAL_DISCLAIMER,
  compatibleDonorGroups,
  donationOptions,
  isCompatiblePair,
  isValidGroup,
  donorEligibility,
} = require('../utils/blood');
const { validateBody, validateQuery } = require('../middleware/validate');
const {
  eligibilitySchema,
  compatibilityQuerySchema,
  bloodGroupSchema,
} = require('../validation/schemas');
const { sendError } = require('../utils/http');

// List all blood groups
router.get('/groups', (req, res) => {
  res.status(200).json({
    bloodGroups: BLOOD_GROUPS,
    disclaimer: MEDICAL_DISCLAIMER,
  });
});

// Compatibility for a recipient group (path param)
router.get('/compatibility/:group', (req, res) => {
  const group = decodeURIComponent(req.params.group).trim().toUpperCase();
  if (!isValidGroup(group)) {
    return sendError(res, 400, 'INVALID_BLOOD_GROUP', `Unknown blood group "${group}".`, {
      allowed: BLOOD_GROUPS,
    });
  }
  const { exactMatch, compatible } = compatibleDonorGroups(group);
  res.status(200).json({
    recipientGroup: group,
    exactMatchDonorGroups: exactMatch,
    compatibleDonorGroups: compatible,
    universalDonor: 'O-',
    universalRecipient: 'AB+',
    disclaimer: MEDICAL_DISCLAIMER,
  });
});

// Pair check: can donorGroup donate to recipientGroup?
router.get('/pair', validateQuery(compatibilityQuerySchema), (req, res) => {
  const { donorGroup, recipient: recipientGroup } = req.query;
  const compatible = isCompatiblePair(donorGroup, recipientGroup);
  res.status(200).json({
    donorGroup,
    recipientGroup,
    compatible,
    disclaimer: MEDICAL_DISCLAIMER,
  });
});

// Reverse lookup: which recipient groups can a DONOR group help?
router.get('/donation-options/:group', (req, res) => {
  const group = decodeURIComponent(req.params.group).trim().toUpperCase();
  if (!isValidGroup(group)) {
    return sendError(res, 400, 'INVALID_BLOOD_GROUP', `Unknown blood group "${group}".`, {
      allowed: BLOOD_GROUPS,
    });
  }
  const { exactMatch, recipients } = donationOptions(group);
  res.status(200).json({
    donorGroup: group,
    exactMatchRecipientGroups: exactMatch,
    recipientGroups: recipients,
    universalDonor: 'O-',
    universalRecipient: 'AB+',
    disclaimer: MEDICAL_DISCLAIMER,
  });
});

// Donor eligibility from last donation date
router.post('/eligibility', validateBody(eligibilitySchema), (req, res) => {
  const result = donorEligibility(req.body);
  if (!result.valid) {
    return sendError(res, 400, 'INVALID_ELIGIBILITY_INPUT', result.reason);
  }
  res.status(200).json(result);
});

module.exports = router;
