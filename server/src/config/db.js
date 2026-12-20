const mongoose = require('mongoose');

// Connects Mongoose to the MongoDB database using the provided URI.
// Fails fast on startup if the connection string is missing or unreachable.
async function connectDB(mongoUri) {
  if (!mongoUri) {
    throw new Error('MONGO_URI is not set in environment variables');
  }

  await mongoose.connect(mongoUri, {
  serverSelectionTimeoutMS: 5000,
  connectTimeoutMS: 5000,
  socketTimeoutMS: 10000,
  waitQueueTimeoutMS: 5000,
  maxPoolSize: 10,
  bufferCommands: false
});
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
