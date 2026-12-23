'use strict';

const mongoose = require('mongoose');

/**
 * Connect to MongoDB. MONGODB_URI is required — the app deliberately
 * has no fake/in-memory fallback so data behaviour is always honest.
 */
async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error(
      '\n[FATAL] MONGODB_URI is not set.\n' +
        'Copy .env.example to .env and set a MongoDB connection string, e.g.\n' +
        '  MONGODB_URI=mongodb://127.0.0.1:27017/ecommerce\n' +
        'or a MongoDB Atlas URI. See README.md for setup.\n'
    );
    process.exit(1);
  }

  mongoose.set('strictQuery', true);

  try {
    const conn = await mongoose.connect(uri);
    console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  } catch (err) {
    console.error(`[FATAL] MongoDB connection failed: ${err.message}`);
    process.exit(1);
  }

  mongoose.connection.on('error', (err) => {
    console.error(`MongoDB error: ${err.message}`);
  });
  mongoose.connection.on('disconnected', () => {
    console.warn('MongoDB disconnected.');
  });
}

module.exports = connectDB;
