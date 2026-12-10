const mongoose = require('mongoose');

const certificateSchema = new mongoose.Schema({
  donor: { type: mongoose.Schema.Types.ObjectId, ref: 'Donor', required: true, unique: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  certificateId: { type: String, required: true, unique: true, index: true },
  donorName: { type: String, required: true },
  donationDate: { type: Date, required: true },
  bloodBank: { type: String, default: 'BloodLink Team' },
  issuedAt: { type: Date, default: Date.now },
}, { timestamps: true, versionKey: false });

module.exports = mongoose.model('Certificate', certificateSchema);
