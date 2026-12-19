const express = require('express');
const cors = require('cors');
const { getEnvConfig } = require('./config/env');
const authRoutes = require('./routes/authRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

// Creates and configures the Express application without starting the HTTP server.
// Keeping app setup separate from server.js makes Supertest integration tests clean.
function createApp() {
  const app = express();
  const { clientUrl } = getEnvConfig();

  app.use(
    cors({
      origin: clientUrl,
      credentials: true
    })
  );
  app.use(express.json());

  app.get('/api/health', function healthCheckHandler(req, res) {
    res.status(200).json({
      success: true,
      data: {
        status: 'ok',
        service: 'pulsewatch-api'
      }
    });
  });

  app.use('/api/auth', authRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = createApp();
