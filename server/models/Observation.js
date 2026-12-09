const mongoose = require('mongoose');

const observationSchema = new mongoose.Schema(
  {
    experiment_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Experiment',
      required: [true, 'Associated experiment reference is required.'],
      index: true,
    },
    price: {
      type: Number,
      required: [true, 'Price is required.'],
      min: [0.01, 'Price must be strictly positive (> 0).'],
    },
    quantity_sold: {
      type: Number,
      required: [true, 'Quantity sold is required.'],
      min: [0, 'Quantity sold cannot be negative.'],
      validate: {
        validator: Number.isInteger,
        message: 'Quantity sold must be an integer.',
      },
    },
    observed_at: {
      type: Date,
      required: [true, 'Observation date and time is required.'],
      default: Date.now,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

observationSchema.index({ experiment_id: 1, price: 1 });

module.exports = mongoose.model('Observation', observationSchema, 'observations');