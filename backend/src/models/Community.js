
const mongoose = require('mongoose');

const communitySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 80,
    },

    area: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },

    members: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    }],

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

communitySchema.index({ area: 1, createdAt: -1 });

module.exports =
  mongoose.models.Community ||
  mongoose.model('Community', communitySchema);
