
const mongoose = require('mongoose');
const { isValidYmd } = require('../utils/blood');

const donorSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },

    availability: {
      type: Boolean,
      default: false,
      index: true,
    },

    verified: { type: Boolean, default: false, index: true },
    verifiedAt: { type: Date, default: null },

    // The date may be self-reported until an administrator verifies the donation.
    lastDonationDate: {
      type: String,
      default: null,
      validate: {
        validator(value) {
          if (value === null) return true;
          return isValidYmd(value);
        },
        message: 'lastDonationDate must be a real YYYY-MM-DD date.',
      },
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

donorSchema.index({ availability: 1, createdAt: -1 });

module.exports = mongoose.model('Donor', donorSchema);
