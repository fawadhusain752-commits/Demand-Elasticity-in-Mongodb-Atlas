const mongoose = require('mongoose');
const Product = require('./models/Product');
const Experiment = require('./models/Experiment');
const Observation = require('./models/Observation');
require('dotenv').config({ path: '../.env' });

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/demand_elasticity';
const DB_NAME = process.env.DB_NAME || 'demand_elasticity';

async function seed() {
  try {
    await mongoose.connect(MONGODB_URI, { dbName: DB_NAME });
    console.log('[Seed] Connected to MongoDB Atlas.');

    // 1. Product
    let product = await Product.findOne({ product_name: 'Cold Drink' });
    if (!product) {
      product = await Product.create({
        product_name: 'Cold Drink',
        category: 'Beverages',
        brand: 'Example Brand',
      });
      console.log('[Seed] Created product: Cold Drink');
    }

    // 2. Experiment
    let experiment = await Experiment.findOne({
      experiment_name: 'Cold Drink Price Test',
      product_id: product._id,
    });
    if (!experiment) {
      experiment = await Experiment.create({
        product_id: product._id,
        experiment_name: 'Cold Drink Price Test',
        start_date: new Date('2026-03-01'),
        end_date: new Date('2026-03-31'),
        location: 'Store #101 - Main Campus',
        notes: 'Initial price elasticity testing on beverages across $100, $110, $120.',
      });
      console.log('[Seed] Created experiment: Cold Drink Price Test');
    }

    // 3. Observations
    const count = await Observation.countDocuments({ experiment_id: experiment._id });
    if (count === 0) {
      await Observation.create([
        { experiment_id: experiment._id, price: 100, quantity_sold: 100, observed_at: new Date('2026-03-05T10:00:00Z') },
        { experiment_id: experiment._id, price: 110, quantity_sold: 85, observed_at: new Date('2026-03-12T10:00:00Z') },
        { experiment_id: experiment._id, price: 120, quantity_sold: 70, observed_at: new Date('2026-03-19T10:00:00Z') },
      ]);
      console.log('[Seed] Inserted 3 observations ($100->100, $110->85, $120->70).');
    } else {
      console.log('[Seed] Observations already exist for this experiment.');
    }

    console.log('[Seed] Completed successfully.');
    process.exit(0);
  } catch (err) {
    console.error('[Seed] Error:', err.message);
    process.exit(1);
  }
}

seed();