const app = require('./app');
const { getEnvConfig } = require('./config/env');
const { connectDB } = require('./config/db');
const { startMonitorJob } = require('./jobs/monitorJob');

// Connects to MongoDB and starts the Express HTTP server.
// Exits with a non-zero code if database connection fails on startup.
async function startServer() {
  const { port, mongoUri, jwtSecret } = getEnvConfig();

  if (!jwtSecret) {
    throw new Error('JWT_SECRET is not set in environment variables');
  }

  await connectDB(mongoUri);
  console.log('Connected to MongoDB');
  startMonitorJob();

  app.listen(port, function onServerListen() {
    console.log(`PulseWatch server running on port ${port}`);
  });
}

startServer().catch(function handleStartupError(error) {
  console.error('Failed to start server:', error.message);
  process.exit(1);
});
