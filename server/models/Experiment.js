const mongoose = require('mongoose');

const experimentSchema = new mongoose.Schema(
  {
    product_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Associated product reference is required.'],
      index: true,
    },
    experiment_name: {
      type: String,
      required: [true, 'Experiment name is required.'],
      trim: true,
      maxlength: [100, 'Experiment name cannot exceed 100 characters.'],
    },
    start_date: {
      type: Date,
      default: null,
    },
    end_date: {
      type: Date,
      default: null,
    },
    location: {
      type: String,
      trim: true,
      maxlength: [100, 'Location cannot exceed 100 characters.'],
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

module.exports = mongoose.model('Experiment', experimentSchema, 'experiments');