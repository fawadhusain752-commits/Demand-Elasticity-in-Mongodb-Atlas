const mongoose = require('mongoose');
require('dotenv').config({ path: '../.env' });

const MONGODB_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/demand_elasticity';
const maskedHost = MONGODB_URI.split('@').pop();
console.log('[DB DEBUG] starts with srv:', MONGODB_URI.startsWith('mongodb+srv://'));
console.log('[DB DEBUG] @ count:', (MONGODB_URI.match(/@/g) || []).length);
console.log('[DB DEBUG] length:', MONGODB_URI.length);
console.log('[DB DEBUG] host part:', maskedHost);
console.log('[DB DEBUG] env names found:', Object.keys(process.env).filter((k) => k.includes('MONGO')));

const DB_NAME = process.env.DB_NAME || 'demand_elasticity';

let cached = global.mongoose;

if (!cached) {
  cached = global.mongoose = { conn: null, promise: null };
}

async function connectDB() {
  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    mongoose.set('strictQuery', true);
    const opts = {
      dbName: DB_NAME,
      bufferCommands: false,
      serverSelectionTimeoutMS: 8000,
    };

    cached.promise = mongoose.connect(MONGODB_URI, opts).then((mongooseInstance) => {
      console.log(`[MongoDB Atlas] Connected successfully to host: ${mongooseInstance.connection.host} | DB: ${mongooseInstance.connection.name}`);
      return mongooseInstance;
    });
  }

  try {
    cached.conn = await cached.promise;
  } catch (error) {
    cached.promise = null;
    console.error('[MongoDB Atlas] Connection failed:', error.message);
    throw error;
  }

  return cached.conn;
}

function isDBConnected() {
  return mongoose.connection.readyState === 1;
}

module.exports = { connectDB, isDBConnected };