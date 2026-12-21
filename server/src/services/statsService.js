const mongoose = require('mongoose');
const Service = require('../models/Service');
const Incident = require('../models/Incident');
const CheckResult = require('../models/CheckResult');
const AppError = require('../utils/AppError');

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

const RANGE_CONFIG = {
  '1h': { durationMs: 1 * 60 * 60 * 1000, bucketMinutes: 0 },
  '6h': { durationMs: 6 * 60 * 60 * 1000, bucketMinutes: 5 },
  '24h': { durationMs: 24 * 60 * 60 * 1000, bucketMinutes: 15 },
  '7d': { durationMs: 7 * 24 * 60 * 60 * 1000, bucketMinutes: 120 }
};

// Rounds a finite number to two decimal places, returning null for invalid values.
// Prevents NaN or Infinity from ever appearing in analytics API responses.
function roundTwoDecimals(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  return Math.round(value * 100) / 100;
}

// Calculates Mean Time To Resolve (MTTR) in minutes from resolved incidents.
// Ignores records with missing or invalid timestamps and returns null if none are valid.
function calculateMttrMinutes(resolvedIncidents) {
  let totalMs = 0;
  let validCount = 0;

  for (let i = 0; i < resolvedIncidents.length; i += 1) {
    const item = resolvedIncidents[i];
    const createdAt = item.createdAt ? new Date(item.createdAt) : null;
    const resolvedAt = item.resolvedAt ? new Date(item.resolvedAt) : null;

    if (
      createdAt &&
      resolvedAt &&
      !Number.isNaN(createdAt.getTime()) &&
      !Number.isNaN(resolvedAt.getTime()) &&
      resolvedAt.getTime() >= createdAt.getTime()
    ) {
      totalMs += resolvedAt.getTime() - createdAt.getTime();
      validCount += 1;
    }
  }

  if (validCount === 0) {
    return null;
  }

  const avgMinutes = totalMs / validCount / 60000;
  return roundTwoDecimals(avgMinutes);
}

// Aggregates service counts, 24h uptime/response metrics, incident counts, MTTR, and recent incidents.
// Powers the main PulseWatch operations dashboard in a single authenticated request.
async function getDashboardStats() {
  const since24h = new Date(Date.now() - TWENTY_FOUR_HOURS_MS);

  const [
    services,
    incidentStatusCounts,
    resolvedIncidentsForMttr,
    recentIncidents,
    overallChecksAgg,
    perServiceChecksAgg
  ] = await Promise.all([
    Service.find().select('_id name url status isActive').sort({ name: 1 }).lean(),
    Incident.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]),
    Incident.find({ status: 'resolved', resolvedAt: { $ne: null } })
      .select('createdAt resolvedAt')
      .lean(),
    Incident.find()
      .populate('service', 'name url status')
      .populate('assignedTo', 'name role')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    CheckResult.aggregate([
      { $match: { checkedAt: { $gte: since24h } } },
      {
        $group: {
          _id: null,
          totalChecks: { $sum: 1 },
          successfulChecks: { $sum: { $cond: ['$isUp', 1, 0] } },
          avgResponseTime: { $avg: '$responseTime' }
        }
      }
    ]),
    CheckResult.aggregate([
      { $match: { checkedAt: { $gte: since24h } } },
      {
        $group: {
          _id: '$service',
          totalChecks: { $sum: 1 },
          successfulChecks: { $sum: { $cond: ['$isUp', 1, 0] } }
        }
      }
    ])
  ]);

  let activeServices = 0;
  let pausedServices = 0;
  let upServices = 0;
  let downServices = 0;
  let unknownServices = 0;

  for (let i = 0; i < services.length; i += 1) {
    const svc = services[i];
    if (!svc.isActive) {
      pausedServices += 1;
    } else {
      activeServices += 1;
      if (svc.status === 'up') {
        upServices += 1;
      } else if (svc.status === 'down') {
        downServices += 1;
      } else {
        unknownServices += 1;
      }
    }
  }

  const incidentCounts = { open: 0, investigating: 0, resolved: 0 };
  for (let i = 0; i < incidentStatusCounts.length; i += 1) {
    const entry = incidentStatusCounts[i];
    if (Object.prototype.hasOwnProperty.call(incidentCounts, entry._id)) {
      incidentCounts[entry._id] = entry.count;
    }
  }

  const overallAgg = overallChecksAgg[0];
  let overallUptimePercentage = null;
  let averageResponseTimeMs = null;

  if (overallAgg && overallAgg.totalChecks > 0) {
    overallUptimePercentage = roundTwoDecimals(
      (overallAgg.successfulChecks / overallAgg.totalChecks) * 100
    );
    averageResponseTimeMs = roundTwoDecimals(overallAgg.avgResponseTime);
  }

  const serviceAggMap = {};
  for (let i = 0; i < perServiceChecksAgg.length; i += 1) {
    const item = perServiceChecksAgg[i];
    serviceAggMap[item._id.toString()] = item;
  }

  const perServiceUptime = services.map(function mapServiceUptime(svc) {
    const agg = serviceAggMap[svc._id.toString()];
    const totalChecks = agg ? agg.totalChecks : 0;
    const successfulChecks = agg ? agg.successfulChecks : 0;
    const uptimePercentage =
      totalChecks > 0 ? roundTwoDecimals((successfulChecks / totalChecks) * 100) : null;

    return {
      serviceId: svc._id.toString(),
      name: svc.name,
      url: svc.url,
      status: svc.status,
      isActive: svc.isActive,
      totalChecks,
      successfulChecks,
      uptimePercentage
    };
  });

  const mttrMinutes = calculateMttrMinutes(resolvedIncidentsForMttr);

  return {
    services: {
      total: services.length,
      active: activeServices,
      paused: pausedServices,
      up: upServices,
      down: downServices,
      unknown: unknownServices
    },
    uptime: {
      overallPercentage: overallUptimePercentage,
      averageResponseTimeMs,
      perService: perServiceUptime
    },
    incidents: {
      open: incidentCounts.open,
      investigating: incidentCounts.investigating,
      resolved: incidentCounts.resolved,
      mttrMinutes
    },
    recentIncidents,
    timeScope: {
      uptimeAndResponseTime: 'last_24_hours',
      serviceAndIncidentCounts: 'current_all_time',
      mttr: 'all_resolved_incidents_with_valid_dates'
    }
  };
}

// Groups raw chronological check results into fixed time buckets for longer chart ranges.
// Keeps response payloads compact while preserving downtime visibility in each bucket.
function bucketCheckResults(checks, bucketMinutes) {
  if (!bucketMinutes || bucketMinutes <= 0) {
    return checks.map(function formatRawCheck(check) {
      return {
        checkedAt: check.checkedAt,
        responseTime: roundTwoDecimals(check.responseTime),
        statusCode: check.statusCode,
        isUp: check.isUp
      };
    });
  }

  const bucketMs = bucketMinutes * 60 * 1000;
  const buckets = new Map();

  for (let i = 0; i < checks.length; i += 1) {
    const check = checks[i];
    const bucketKey = Math.floor(new Date(check.checkedAt).getTime() / bucketMs) * bucketMs;

    if (!buckets.has(bucketKey)) {
      buckets.set(bucketKey, {
        checkedAt: new Date(bucketKey),
        totalResponseTime: 0,
        count: 0,
        statusCode: check.statusCode,
        isUp: check.isUp
      });
    }

     const bucket = buckets.get(bucketKey);
    bucket.totalResponseTime += check.responseTime;
    bucket.count += 1;

    if (!check.isUp) {
      bucket.isUp = false;
      bucket.statusCode = check.statusCode;
    } else if (bucket.isUp) {
      bucket.statusCode = check.statusCode;
    }
  }

  const result = [];
  buckets.forEach(function collectBucket(bucket) {
    result.push({
      checkedAt: bucket.checkedAt,
      responseTime: roundTwoDecimals(bucket.totalResponseTime / bucket.count),
      statusCode: bucket.statusCode,
      isUp: bucket.isUp
    });
  });

  return result;
}

// Returns chronological check history, uptime percentage, and average response time for a service.
// Validates service ID and requested range, and buckets longer ranges for chart performance.
async function getServiceChecks(serviceId, range = '24h') {
  if (!mongoose.Types.ObjectId.isValid(serviceId)) {
    throw new AppError('Invalid service ID', 400, 'INVALID_ID');
  }

  const rangeSettings = RANGE_CONFIG[range];
  if (!rangeSettings) {
    throw new AppError('Range must be one of 1h, 6h, 24h, 7d', 400, 'INVALID_RANGE');
  }

  const service = await Service.findById(serviceId).select('_id name url status').lean();
  if (!service) {
    throw new AppError('Service not found', 404, 'SERVICE_NOT_FOUND');
  }

  const since = new Date(Date.now() - rangeSettings.durationMs);
  const rawChecks = await CheckResult.find({
    service: service._id,
    checkedAt: { $gte: since }
  })
    .select('checkedAt responseTime statusCode isUp')
    .sort({ checkedAt: 1 })
    .lean();

  let successfulChecks = 0;
  let totalResponseTime = 0;

  for (let i = 0; i < rawChecks.length; i += 1) {
    if (rawChecks[i].isUp) {
      successfulChecks += 1;
    }
    totalResponseTime += rawChecks[i].responseTime;
  }

  const totalChecks = rawChecks.length;
  const uptimePercentage =
    totalChecks > 0 ? roundTwoDecimals((successfulChecks / totalChecks) * 100) : null;
  const averageResponseTimeMs =
    totalChecks > 0 ? roundTwoDecimals(totalResponseTime / totalChecks) : null;

   const checks = bucketCheckResults(
    rawChecks, rangeSettings.bucketMinutes
  );

  // Returns the latest 25 individual checks.
  // Keeps check history separate from chart averages.
  const recentChecks = bucketCheckResults(
    rawChecks.slice(-25), 0
  ).reverse();

  return {
    service: {
      id: service._id.toString(),
      name: service.name,
      url: service.url,
      status: service.status
    },
    range,
    bucketMinutes: rangeSettings.bucketMinutes,
    totalChecks,
    uptimePercentage,
    averageResponseTimeMs,
    checks,
    recentChecks
  };
}

module.exports = {
  roundTwoDecimals,
  calculateMttrMinutes,
  getDashboardStats,
  getServiceChecks
};
