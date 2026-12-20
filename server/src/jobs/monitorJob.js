const cron = require('node-cron');
const Service = require('../models/Service');
const CheckResult = require('../models/CheckResult');
const pingService = require('../services/pingService');
const incidentService = require('../services/incidentService');
const { getEnvConfig } = require('../config/env');

let scheduledTask = null;
let isRunning = false;

// Validates that PING_INTERVAL_MINUTES is a whole number between 1 and 59.
// Fails fast on startup if an invalid cron interval is configured.
function validatePingInterval(rawValue) {
  const interval = Number(rawValue);
  if (!Number.isInteger(interval) || interval < 1 || interval > 59) {
    throw new Error('PING_INTERVAL_MINUTES must be an integer between 1 and 59');
  }
  return interval;
}

// Pings a single active service, verifies it did not change mid-check, and saves status + history.
// Leaves clearly marked integration points for Code0 automatic incident creation and resolution.
async function checkSingleService(service) {
  const result = await pingService.pingUrl(service.url);

  const freshService = await Service.findById(service._id);
  if (!freshService || !freshService.isActive || freshService.url !== service.url) {
    return false;
  }

  freshService.lastCheckedAt = new Date();

  if (result.isUp) {
    freshService.status = 'up';
    freshService.consecutiveFailures = 0;
  } else {
    freshService.status = 'down';
    freshService.consecutiveFailures = freshService.consecutiveFailures + 1;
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
    await incidentService.resolveIfRecovered(freshService, result);
  } else {
    await incidentService.openIncidentIfNeeded(freshService, result);
  }

  return true;
}

// Runs one monitoring cycle across all active services with overlap protection.
// Isolates errors per service so one failing check never stops other services.
async function runMonitoringCycle() {
  if (isRunning) {
    return { skipped: true, checkedCount: 0 };
  }

  isRunning = true;
  let checkedCount = 0;

  try {
    const activeServices = await Service.find({ isActive: true });

    for (let i = 0; i < activeServices.length; i += 1) {
      const service = activeServices[i];
      try {
        const saved = await checkSingleService(service);
        if (saved) {
          checkedCount += 1;
        }
      } catch (err) {
        console.error(`Monitoring check failed for service ${service._id}:`, err.message);
      }
    }

    return { skipped: false, checkedCount };
  } finally {
    isRunning = false;
  }
}

// Starts the node-cron monitoring job after MongoDB connects.
// Skips starting in test environments and validates the configured interval.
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

  scheduledTask = cron.schedule(cronExpression, function onCronTick() {
    runMonitoringCycle().catch(function handleCycleError(err) {
      console.error('Monitoring cycle error:', err.message);
    });
  });

  console.log(`Monitoring scheduler started (every ${interval} minute(s))`);
  return scheduledTask;
}

// Stops the active node-cron monitoring job if one is running.
// Used for clean shutdown and test cleanup.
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
