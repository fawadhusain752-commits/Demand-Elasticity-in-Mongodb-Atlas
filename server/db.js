const mongoose = require('mongoose');
require('dotenv').config({ path: '../.env' });

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/demand_elasticity';
const DB_NAME = process.env.DB_NAME || 'demand_elasticity';

let isConnected = false;

async function connectDB() {
  if (isConnected) return;

  try {
    mongoose.set('strictQuery', true);
    const conn = await mongoose.connect(MONGODB_URI, {
      dbName: DB_NAME,
      serverSelectionTimeoutMS: 8000,
    });

    isConnected = conn.connections[0].readyState === 1;
    console.log(`[MongoDB Atlas] Connected successfully to host: ${conn.connection.host} | DB: ${conn.connection.name}`);
  } catch (error) {
    console.error('[MongoDB Atlas] Connection failed:', error.message);
    isConnected = false;
  }
}

function isDBConnected() {
  return mongoose.connection.readyState === 1;
}

module.exports = { connectDB, isDBConnected };