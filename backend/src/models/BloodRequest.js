const mongoose = require('mongoose');
const { BLOOD_GROUPS, isValidYmd } = require('../utils/blood');

const bloodRequestSchema = new mongoose.Schema(
  {
    requester: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
      default: null,
      index: true,
    },
    // Snapshot the requester identity. Guest emergency requests do not require an account.
    patientName: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    // Hashed, one-time-returned bearer token used by a guest to view/cancel their request.
    requestAccessHash: { type: String, default: null, select: false },
    requestAccessExpiresAt: { type: Date, default: null, select: false },
    patientBloodGroup: { type: String, required: true, enum: BLOOD_GROUPS },
    units: { type: Number, required: true, min: 1, max: 10 },
    hospital: { type: String, required: true, trim: true, minlength: 2, maxlength: 150 },
    hospitalLocation: { type: String, trim: true, minlength: 2, maxlength: 240, default: null },
    city: { type: String, required: true, trim: true, minlength: 2, maxlength: 85 },
    urgency: { type: String, required: true, enum: ['NORMAL', 'URGENT', 'CRITICAL'] },
    contactPhone: { type: String, required: true, trim: true, maxlength: 16 },
    neededBy: {
      type: String,
      default: null,
      validate: {
        validator(value) {
          if (value === null) return true;
          if (!isValidYmd(value)) return false;
          return value >= new Date().toISOString().slice(0, 10);
        },
        message: 'neededBy must be a valid date today or later (YYYY-MM-DD).',
      },
    },
    notes: { type: String, default: '', trim: true, maxlength: 500 },
    status: {
      type: String,
      enum: ['PENDING', 'MATCHED', 'COMPLETED', 'CANCELLED'],
      default: 'PENDING',
      index: true,
    },
    matchedDonor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Donor',
      default: null,
    },
  },
  { timestamps: true, versionKey: false }
);

bloodRequestSchema.index({ requester: 1, createdAt: -1 });
bloodRequestSchema.index({ status: 1, city: 1, urgency: 1, neededBy: 1 });
bloodRequestSchema.index({ matchedDonor: 1, status: 1 });

module.exports = mongoose.model('BloodRequest', bloodRequestSchema);
