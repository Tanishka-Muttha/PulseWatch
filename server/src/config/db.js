const mongoose = require('mongoose');

// Connects Mongoose to the MongoDB database using the provided URI.
// Fails fast on startup if the connection string is missing or unreachable.
async function connectDB(mongoUri) {
  if (!mongoUri) {
    throw new Error('MONGO_URI is not set in environment variables');
  }

  await mongoose.connect(mongoUri);
  return mongoose.connection;
}

// Closes the active Mongoose connection cleanly.
// Used during graceful server shutdown and automated test teardown.
async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

module.exports = { connectDB, disconnectDB };
