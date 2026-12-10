const express = require('express');
const cors = require('cors');
const path = require('path');
const mongoose = require('mongoose');
const { connectDB, isDBConnected } = require('./db');
const Product = require('./models/Product');
const Experiment = require('./models/Experiment');
const Observation = require('./models/Observation');
require('dotenv').config({ path: '../.env' });

const app = express();
const PORT = process.env.PORT || 5000;

// CLIENT_URL can hold one or several addresses separated by commas.
// Trailing slashes and spaces are ignored.
const allowedOrigins = (process.env.CLIENT_URL || '*')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.includes('*') ? '*' : allowedOrigins,
  })
);
app.use(express.json());

// Ensure database connection is ready for each serverless invocation
app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    res.status(500).json({ error: 'Database connection error' });
  }
});

// ----------------------------------------------------
// HEALTH / STATUS CHECK
// ----------------------------------------------------
app.get('/api/health', async (req, res) => {
  let connected = false;
  try {
    await connectDB();
    await mongoose.connection.db.admin().ping();
    connected = true;
  } catch (error) {
    connected = false;
  }
  res.json({
    status: connected ? 'online' : 'database_disconnected',
    database: process.env.DB_NAME || 'demand_elasticity',
    dbType: 'MongoDB Atlas',
  });
});

// ----------------------------------------------------
// DASHBOARD METRICS
// ----------------------------------------------------
app.get('/api/dashboard', async (req, res) => {
  try {
    const [totalProducts, totalExperiments, totalObservations] = await Promise.all([
      Product.countDocuments(),
      Experiment.countDocuments(),
      Observation.countDocuments(),
    ]);

    const recentExperiments = await Experiment.find()
      .populate('product_id', 'product_name category brand')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean();

    const recentObservations = await Observation.find()
      .populate('experiment_id', 'experiment_name')
      .sort({ observed_at: -1 })
      .limit(5)
      .lean();

    res.json({
      stats: { totalProducts, totalExperiments, totalObservations },
      recentExperiments: recentExperiments.map((e) => ({
        experiment_id: e._id,
        experiment_name: e.experiment_name,
        start_date: e.start_date,
        end_date: e.end_date,
        location: e.location,
        product_name: e.product_id?.product_name || 'N/A',
      })),
      recentObservations: recentObservations.map((o) => ({
        observation_id: o._id,
        price: o.price,
        quantity_sold: o.quantity_sold,
        observed_at: o.observed_at,
        experiment_name: o.experiment_id?.experiment_name || 'N/A',
      })),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ----------------------------------------------------
// PRODUCTS CRUD
// ----------------------------------------------------
app.get('/api/products', async (req, res) => {
  try {
    const query = {};
    if (req.query.search) {
      query.product_name = { $regex: req.query.search.trim(), $options: 'i' };
    }
    const products = await Product.find(query).sort({ createdAt: -1 }).lean();
    res.json(products.map((p) => ({ ...p, product_id: p._id })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/products', async (req, res) => {
  const { product_name, category, brand } = req.body;
  if (!product_name || !product_name.trim()) {
    return res.status(400).json({ error: 'Product name is required.' });
  }
  try {
    const product = await Product.create({
      product_name: product_name.trim(),
      category: category?.trim() || null,
      brand: brand?.trim() || null,
    });
    res.status(201).json({ ...product.toObject(), product_id: product._id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/products/:id', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'Invalid product ID format.' });
  }
  const { product_name, category, brand } = req.body;
  if (!product_name || !product_name.trim()) {
    return res.status(400).json({ error: 'Product name is required.' });
  }
  try {
    const updated = await Product.findByIdAndUpdate(
      id,
      { product_name: product_name.trim(), category: category?.trim() || null, brand: brand?.trim() || null },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ error: 'Product not found.' });
    res.json({ message: 'Product updated successfully.', product: { ...updated.toObject(), product_id: updated._id } });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/products/:id', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'Invalid product ID format.' });
  }
  try {
    const linkedExperiments = await Experiment.countDocuments({ product_id: id });
    if (linkedExperiments > 0) {
      return res.status(400).json({
        error: `Cannot delete product. ${linkedExperiments} experiment(s) are referencing it.`,
      });
    }
    const deleted = await Product.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ error: 'Product not found.' });
    res.json({ message: 'Product deleted successfully.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ----------------------------------------------------
// EXPERIMENTS CRUD
// ----------------------------------------------------
app.get('/api/experiments', async (req, res) => {
  try {
    const experiments = await Experiment.find()
      .populate('product_id', 'product_name category brand')
      .sort({ createdAt: -1 })
      .lean();

    res.json(
      experiments.map((e) => ({
        experiment_id: e._id,
        product_id: e.product_id?._id || e.product_id,
        product_name: e.product_id?.product_name || 'Unassigned',
        category: e.product_id?.category || '',
        brand: e.product_id?.brand || '',
        experiment_name: e.experiment_name,
        start_date: e.start_date,
        end_date: e.end_date,
        location: e.location,
        notes: e.notes,
      }))
    );
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/experiments', async (req, res) => {
  const { product_id, experiment_name, start_date, end_date, location, notes } = req.body;
  if (!product_id || !experiment_name?.trim()) {
    return res.status(400).json({ error: 'Product selection and experiment name are required.' });
  }
  if (!mongoose.Types.ObjectId.isValid(product_id)) {
    return res.status(400).json({ error: 'Invalid product ID format.' });
  }
  try {
    const exp = await Experiment.create({
      product_id,
      experiment_name: experiment_name.trim(),
      start_date: start_date ? new Date(start_date) : null,
      end_date: end_date ? new Date(end_date) : null,
      location: location?.trim() || null,
      notes: notes?.trim() || null,
    });
    res.status(201).json({ experiment_id: exp._id, message: 'Experiment created successfully.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/experiments/:id', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'Invalid experiment ID format.' });
  }
  const { product_id, experiment_name, start_date, end_date, location, notes } = req.body;
  try {
    const updated = await Experiment.findByIdAndUpdate(
      id,
      {
        product_id,
        experiment_name: experiment_name?.trim(),
        start_date: start_date ? new Date(start_date) : null,
        end_date: end_date ? new Date(end_date) : null,
        location: location?.trim() || null,
        notes: notes?.trim() || null,
      },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ error: 'Experiment not found.' });
    res.json({ message: 'Experiment updated successfully.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/experiments/:id', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'Invalid experiment ID format.' });
  }
  try {
    await Observation.deleteMany({ experiment_id: id });
    const deleted = await Experiment.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ error: 'Experiment not found.' });
    res.json({ message: 'Experiment and its observations deleted successfully.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ----------------------------------------------------
// OBSERVATIONS CRUD
// ----------------------------------------------------
app.get('/api/experiments/:id/observations', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'Invalid experiment ID format.' });
  }
  try {
    const observations = await Observation.find({ experiment_id: id })
      .sort({ price: 1, observed_at: 1 })
      .lean();

    res.json(
      observations.map((o) => ({
        observation_id: o._id,
        experiment_id: o.experiment_id,
        price: o.price,
        quantity_sold: o.quantity_sold,
        observed_at: o.observed_at,
      }))
    );
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/experiments/:id/observations', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'Invalid experiment ID format.' });
  }
  const { price, quantity_sold, observed_at } = req.body;

  if (price === undefined || quantity_sold === undefined || !observed_at) {
    return res.status(400).json({ error: 'Price, quantity sold, and observation timestamp are required.' });
  }
  if (Number(price) <= 0) {
    return res.status(400).json({ error: 'Price must be greater than zero.' });
  }
  if (Number(quantity_sold) < 0 || !Number.isInteger(Number(quantity_sold))) {
    return res.status(400).json({ error: 'Quantity sold must be a non-negative integer.' });
  }

  try {
    const obs = await Observation.create({
      experiment_id: id,
      price: parseFloat(price),
      quantity_sold: parseInt(quantity_sold, 10),
      observed_at: new Date(observed_at),
    });
    res.status(201).json({ observation_id: obs._id, message: 'Observation saved successfully.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/observations/:id', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'Invalid observation ID format.' });
  }
  const { price, quantity_sold, observed_at } = req.body;
  if (Number(price) <= 0 || Number(quantity_sold) < 0) {
    return res.status(400).json({ error: 'Invalid price or quantity values.' });
  }
  try {
    const updated = await Observation.findByIdAndUpdate(
      id,
      {
        price: parseFloat(price),
        quantity_sold: parseInt(quantity_sold, 10),
        observed_at: new Date(observed_at),
      },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ error: 'Observation not found.' });
    res.json({ message: 'Observation updated successfully.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/observations/:id', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'Invalid observation ID format.' });
  }
  try {
    const deleted = await Observation.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ error: 'Observation not found.' });
    res.json({ message: 'Observation deleted successfully.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ----------------------------------------------------
// ANALYSIS ENDPOINT
// ----------------------------------------------------
app.get('/api/experiments/:id/analysis', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'Invalid experiment ID format.' });
  }
  try {
    const experiment = await Experiment.findById(id)
      .populate('product_id', 'product_name category brand')
      .lean();

    if (!experiment) {
      return res.status(404).json({ error: 'Experiment not found.' });
    }

    const observations = await Observation.find({ experiment_id: id })
      .sort({ price: 1 })
      .lean();

    res.json({
      experiment: {
        experiment_id: experiment._id,
        experiment_name: experiment.experiment_name,
        product_name: experiment.product_id?.product_name || 'N/A',
        category: experiment.product_id?.category || '',
        brand: experiment.product_id?.brand || '',
        location: experiment.location,
        notes: experiment.notes,
      },
      observations: observations.map((o) => ({
        observation_id: o._id,
        experiment_id: o.experiment_id,
        price: o.price,
        quantity_sold: o.quantity_sold,
        observed_at: o.observed_at,
      })),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Production: Serve React client build locally if bundled together
if (process.env.NODE_ENV === 'production' && process.env.VERCEL !== '1') {
  app.use(express.static(path.join(__dirname, '../client/dist')));
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/dist/index.html'));
  });
}

// Only call app.listen() when running standalone / locally, not on Vercel
if (process.env.VERCEL !== '1') {
  app.listen(PORT, () => {
    console.log(`[Server] Express server running on port ${PORT}`);
  });
}

module.exports = app;