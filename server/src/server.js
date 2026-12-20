const mongoose = require('mongoose');
const app = require('./app');
const { getEnvConfig } = require('./config/env');
const { connectDB } = require('./config/db');
const { startMonitorJob } = require('./jobs/monitorJob');

mongoose.connection.on('disconnected', () => {
  console.warn('MongoDB disconnected');
});

mongoose.connection.on('reconnected', () => {
  console.log('MongoDB reconnected successfully');
});

// Connects the database and starts the HTTP server.
// Starts monitoring only after the server is listening.
async function startServer() {
  const { port, mongoUri, jwtSecret } = getEnvConfig();

  if (!jwtSecret) {
    throw new Error('JWT_SECRET is missing');
  }

  await connectDB(mongoUri);
  console.log('Connected to MongoDB');

  const server = app.listen(port);

  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  console.log(`PulseWatch server running on port ${port}`);

  startMonitorJob();
}

startServer().catch((error) => {
  if (error.code === 'EADDRINUSE') {
    console.error('Port already in use. Stop the previous server.');
  } else {
    console.error('Failed to start server:', error.message);
  }

  process.exit(1);
});