const mongoose = require('mongoose');

const APPOINTMENT_STATUSES = ['REQUESTED', 'CONFIRMED', 'DECLINED', 'CANCELLED', 'COMPLETED'];

const appointmentSchema = new mongoose.Schema(
  {
    request: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BloodRequest',
      required: true,
      index: true,
    },
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    donor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    donorProfile: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Donor',
      required: true,
    },
    scheduledAt: { type: Date, required: true },
    location: { type: String, required: true, trim: true, minlength: 2, maxlength: 150 },
    notes: { type: String, default: '', trim: true, maxlength: 500 },
    status: {
      type: String,
      enum: APPOINTMENT_STATUSES,
      default: 'REQUESTED',
      index: true,
    },
    // A partial unique index prevents multiple open appointments for one request.
    active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, versionKey: false }
);

appointmentSchema.index({ request: 1, active: 1 }, { unique: true, partialFilterExpression: { active: true } });
appointmentSchema.index({ patient: 1, createdAt: -1 });
appointmentSchema.index({ donor: 1, createdAt: -1 });

module.exports = mongoose.model('Appointment', appointmentSchema);
module.exports.APPOINTMENT_STATUSES = APPOINTMENT_STATUSES;
