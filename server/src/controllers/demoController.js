const { getEnvConfig } = require('../config/env');

let simulatedDowntime = false;

// Simulates a healthy or failing demo endpoint.
// Returns HTTP 200 when healthy and 503 during downtime.
function getFlakyDemo(req, res) {
  const { demoEnabled } = getEnvConfig();

  if (!demoEnabled) {
    return res.status(404).json({
      success: false,
      error: {
        message: 'Demo endpoint is disabled',
        code: 'NOT_FOUND'
      }
    });
  }

  if (simulatedDowntime) {
    return res.status(503).json({
      success: false,
      error: {
        message: 'Simulated service outage',
        code: 'SIMULATED_OUTAGE'
      }
    });
  }

  return res.status(200).json({
    success: true,
    data: {
      status: 'healthy',
      simulatedDowntime: false
    }
  });
}

// Switches simulated downtime on or off.
// Allows only admins when demo mode is enabled.
function toggleFlakyDemo(req, res) {
  const { demoEnabled } = getEnvConfig();

  if (!demoEnabled) {
    return res.status(404).json({
      success: false,
      error: {
        message: 'Demo endpoint is disabled',
        code: 'NOT_FOUND'
      }
    });
  }

  simulatedDowntime = !simulatedDowntime;

  return res.status(200).json({
    success: true,
    data: {
      simulatedDowntime,
      status: simulatedDowntime ? 'down' : 'healthy'
    }
  });
}

module.exports = {
  getFlakyDemo,
  toggleFlakyDemo
};