const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

// Returns the application configuration object from environment variables.
// Keeps all process.env lookups in one place so missing values are easy to spot.
function getEnvConfig() {
  return {
    port: Number(process.env.PORT) || 5000,
    nodeEnv: process.env.NODE_ENV || 'development',
    mongoUri: process.env.MONGO_URI || '',
    jwtSecret: process.env.JWT_SECRET || '',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
    pingIntervalMinutes: process.env.PING_INTERVAL_MINUTES || 1,
demoEnabled: process.env.NODE_ENV !== 'production' ||
  process.env.ENABLE_DEMO_MODE === 'true'
  };
}

module.exports = { getEnvConfig };
