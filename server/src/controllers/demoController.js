const { getEnvConfig } = require('../config/env');

let simulatedDowntime = false;

// Handles GET /api/demo/flaky to simulate a healthy or failing endpoint for evaluation.
// Returns HTTP 200 when healthy and HTTP 503 when simulated downtime is enabled.
function getFlakyDemo(req, res) {
  const { nodeEnv } = getEnvConfig();
  if (nodeEnv === 'production') {
    return res.status(404).json({
      success: false,
      error: {
        message: 'Demo endpoint is disabled in production',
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

// Handles POST /api/demo/flaky/toggle to switch simulated downtime on or off.
// Restricted to admins and disabled in production environments.
function toggleFlakyDemo(req, res) {
  const { nodeEnv } = getEnvConfig();
  if (nodeEnv === 'production') {
    return res.status(404).json({
      success: false,
      error: {
        message: 'Demo endpoint is disabled in production',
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
