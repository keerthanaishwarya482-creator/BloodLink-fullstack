
/**
 * BloodLink MongoDB database connection.
 *
 * Uses Mongoose to connect to MongoDB Atlas.
 * Does not print database credentials or connection strings.
 *
 * Database selection:
 * - Normal application: bloodlink
 * - Automated tests: bloodlink_test
 */

const mongoose = require('mongoose');
const { MONGODB_URI } = require('./config');

async function connectDatabase() {
  try {
    const databaseName = process.env.MONGODB_DB_NAME || 'bloodlink';

    console.log('[database] Connecting to MongoDB Atlas...');
    console.log(`[database] Selected database: ${databaseName}`);

    await mongoose.connect(MONGODB_URI, {
      dbName: databaseName,
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      maxPoolSize: 10,
      minPoolSize: 1,
    });

    console.log('[database] MongoDB connected successfully.');

    return mongoose.connection;
  } catch (error) {
    console.error('[database] MongoDB connection failed.');
    console.error('[database] Reason:', error.message);

    throw error;
  }
}

// Handle unexpected database disconnection.
mongoose.connection.on('disconnected', () => {
  console.error('[database] MongoDB disconnected.');
});

mongoose.connection.on('error', (error) => {
  console.error('[database] MongoDB connection error:', error.message);
});

// Export database connection function.
module.exports = {
  connectDatabase,
};
