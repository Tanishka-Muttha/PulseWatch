const mongoose = require('mongoose');
const cron = require('node-cron');
const Service = require('../models/Service');
const CheckResult = require('../models/CheckResult');
const pingService = require('../services/pingService');
const incidentService = require('../services/incidentService');
const { getEnvConfig } = require('../config/env');

let scheduledTask = null;
let isRunning = false;

// Validates the monitoring interval.
// Prevents invalid cron configurations.
function validatePingInterval(rawValue) {
  const interval = Number(rawValue);

  if (!Number.isInteger(interval) || interval < 1 || interval > 59) {
    throw new Error(
      'PING_INTERVAL_MINUTES must be an integer between 1 and 59'
    );
  }

  return interval;
}

// Checks a service and stores its health history.
// Creates or resolves automatic incidents based on the result.
async function checkSingleService(service) {
  const result = await pingService.pingUrl(service.url);

  const freshService = await Service.findById(service._id);

  if (
    !freshService ||
    !freshService.isActive ||
    freshService.url !== service.url
  ) {
    return false;
  }

  freshService.lastCheckedAt = new Date();

  if (result.isUp) {
    freshService.status = 'up';
    freshService.consecutiveFailures = 0;
  } else {
    freshService.status = 'down';
    freshService.consecutiveFailures += 1;
  }

  await freshService.save();

  await CheckResult.create({
    service: freshService._id,
    isUp: result.isUp,
    statusCode: result.statusCode,
    responseTime: result.responseTime,
    errorMessage: result.errorMessage,
    checkedAt: freshService.lastCheckedAt
  });

  if (result.isUp) {
    await incidentService.resolveIfRecovered(
      freshService,
      result
    );
  } else {
    await incidentService.openIncidentIfNeeded(
      freshService,
      result
    );
  }

  return true;
}

// Runs monitoring for all active services.
// Prevents overlapping cycles and skips disconnected databases.
async function runMonitoringCycle() {
  if (isRunning) {
    return { skipped: true, checkedCount: 0 };
  }

  if (mongoose.connection.readyState !== 1) {
    return { skipped: true, checkedCount: 0 };
  }

  isRunning = true;

  let checkedCount = 0;

  try {
    const activeServices = await Service.find({
      isActive: true
    });

    for (const service of activeServices) {
      try {
        const saved = await checkSingleService(service);

        if (saved) {
          checkedCount += 1;
        }
      } catch (error) {
        console.error(
          `Monitoring check failed for service ${service._id}:`,
          error.message
        );
      }
    }

    return { skipped: false, checkedCount };

  } finally {
    isRunning = false;
  }
}

// Starts the scheduled monitoring job.
// Prevents duplicate schedulers and skips automated tests.
function startMonitorJob() {
  const { nodeEnv, pingIntervalMinutes } = getEnvConfig();

  if (nodeEnv === 'test') {
    return null;
  }

  if (scheduledTask) {
    return scheduledTask;
  }

  const interval = validatePingInterval(pingIntervalMinutes);

  const cronExpression = `*/${interval} * * * *`;

  scheduledTask = cron.schedule(cronExpression, async () => {
    try {
      await runMonitoringCycle();
    } catch (error) {
      console.error('Monitoring cycle error:', error.message);
    }
  });

  console.log(
    `Monitoring scheduler started (every ${interval} minute(s))`
  );

  return scheduledTask;
}

// Stops the scheduled monitoring job.
// Allows clean shutdown and test cleanup.
function stopMonitorJob() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}

module.exports = {
  validatePingInterval,
  checkSingleService,
  runMonitoringCycle,
  startMonitorJob,
  stopMonitorJob
};