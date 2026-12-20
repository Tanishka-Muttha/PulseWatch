const express = require('express');
const cors = require('cors');
const { getEnvConfig } = require('./config/env');
const authRoutes = require('./routes/authRoutes');
const serviceRoutes = require('./routes/serviceRoutes');
const incidentRoutes = require('./routes/incidentRoutes');
const userRoutes = require('./routes/userRoutes');
const statsRoutes = require('./routes/statsRoutes');
const demoRoutes = require('./routes/demoRoutes');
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
  app.use('/api/services', serviceRoutes);
  app.use('/api/incidents', incidentRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/stats', statsRoutes);
  if (getEnvConfig().nodeEnv !== 'production') {
    app.use('/api/demo', demoRoutes);
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = createApp();
