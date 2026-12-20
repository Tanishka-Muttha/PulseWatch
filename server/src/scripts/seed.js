const bcrypt = require('bcryptjs');
const { getEnvConfig } = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const Service = require('../models/Service');
const CheckResult = require('../models/CheckResult');
const Incident = require('../models/Incident');
const authService = require('../services/authService');

const SALT_ROUNDS = 10;
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

// Finds an existing user by email or creates a new demo user without modifying existing records.
// Uses authService for engineers and bcryptjs for the initial demo admin account.
async function findOrCreateDemoUser({ name, email, password, role }) {
  const normalizedEmail = email.toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    return { user: existing, created: false };
  }

  if (role === 'engineer') {
    const result = await authService.registerUser({ name, email: normalizedEmail, password });
    const createdUser = await User.findById(result.user.id);
    return { user: createdUser, created: true };
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const adminUser = await User.create({
    name,
    email: normalizedEmail,
    passwordHash,
    role: 'admin'
  });
  return { user: adminUser, created: true };
}

// Generates 7 days of synthetic check history at ~15-minute intervals plus recent 2-minute checks.
// Simulates normal latency, spikes, HTTP 500/503 outages, and timeouts for realistic charts.
function buildSyntheticChecks(serviceId, profile, nowMs) {
  const checks = [];
  const timestamps = [];

  // 7 days ago up to 1 hour ago in 15-minute steps
  for (let t = nowMs - 7 * DAY_MS; t < nowMs - HOUR_MS; t += 15 * MINUTE_MS) {
    timestamps.push(t);
  }
  // Last 1 hour in 2-minute steps for short-range 1h chart detail
  for (let t = nowMs - HOUR_MS; t <= nowMs; t += 2 * MINUTE_MS) {
    timestamps.push(t);
  }

  const total = timestamps.length;

  for (let i = 0; i < total; i += 1) {
    const checkedAt = new Date(timestamps[i]);
    let isUp = true;
    let statusCode = 200;
    let responseTime = profile.baseLatencyMs + ((i * 37) % 90);
    let errorMessage = null;

    // Occasional latency spike
    if (i % 43 === 0) {
      responseTime += 780;
    }

    // Historical outage windows matching resolved auto incidents
    const inHistoricalOutage1 =
      profile.historicalOutages &&
      i >= Math.floor(total * 0.25) &&
      i < Math.floor(total * 0.25) + 4;
    const inHistoricalOutage2 =
      profile.historicalOutages &&
      i >= Math.floor(total * 0.62) &&
      i < Math.floor(total * 0.62) + 3;

    // Ongoing outage at the tail for services configured as currently down
    const inTailOutage = profile.endDownCount > 0 && i >= total - profile.endDownCount;

    if (inHistoricalOutage1 || inHistoricalOutage2 || inTailOutage) {
      isUp = false;
      if (i % 3 === 0) {
        statusCode = null;
        responseTime = 5000;
        errorMessage = 'Request timed out';
      } else if (i % 2 === 0) {
        statusCode = 503;
        responseTime = 420;
        errorMessage = 'HTTP 503';
      } else {
        statusCode = 500;
        responseTime = 310;
        errorMessage = 'HTTP 500';
      }
    }

    checks.push({
      service: serviceId,
      isUp,
      statusCode,
      responseTime,
      errorMessage,
      checkedAt
    });
  }

  return checks;
}

// Seeds demo users, 5 services, 7 days of synthetic checks, and 10 incidents idempotently.
// Refuses to run in production and never modifies or deletes existing user-created records.
async function seedDatabase(options = {}) {
  const { nodeEnv, port } = getEnvConfig();
  if (nodeEnv === 'production') {
    throw new Error('Seed script cannot run in production environment');
  }

  const adminEmail = options.adminEmail || process.env.SEED_ADMIN_EMAIL || 'arjun.mehta@example.com';
  const adminPassword = options.adminPassword || process.env.SEED_ADMIN_PASSWORD;
  const eng1Email = options.eng1Email || process.env.SEED_ENGINEER1_EMAIL || 'priya.nair@example.com';
  const eng2Email = options.eng2Email || process.env.SEED_ENGINEER2_EMAIL || 'rohan.kapoor@example.com';
  const engPassword = options.engPassword || process.env.SEED_ENGINEER_PASSWORD;

  if (!adminPassword || !engPassword) {
    throw new Error(
      'SEED_ADMIN_PASSWORD and SEED_ENGINEER_PASSWORD must be set in environment variables'
    );
  }

  const adminRes = await findOrCreateDemoUser({
    name: 'Arjun Mehta',
    email: adminEmail,
    password: adminPassword,
    role: 'admin'
  });
  const eng1Res = await findOrCreateDemoUser({
    name: 'Priya Nair',
    email: eng1Email,
    password: engPassword,
    role: 'engineer'
  });
  const eng2Res = await findOrCreateDemoUser({
    name: 'Rohan Kapoor',
    email: eng2Email,
    password: engPassword,
    role: 'engineer'
  });

  const admin = adminRes.user;
  const eng1 = eng1Res.user;
  const eng2 = eng2Res.user;

  const serviceDefinitions = [
    {
      name: 'Payment Gateway',
      url: 'https://httpbin.org/status/200',
      severity: 'critical',
      owner: eng1._id,
      isActive: true,
      profile: { baseLatencyMs: 140, historicalOutages: true, endDownCount: 0 }
    },
    {
      name: 'Authentication API',
      url: 'https://postman-echo.com/get',
      severity: 'high',
      owner: eng2._id,
      isActive: true,
      profile: { baseLatencyMs: 95, historicalOutages: true, endDownCount: 0 }
    },
    {
      name: 'Product Catalog API',
      url: 'https://jsonplaceholder.typicode.com/posts/1',
      severity: 'medium',
      owner: eng1._id,
      isActive: true,
      profile: { baseLatencyMs: 120, historicalOutages: true, endDownCount: 0 }
    },
    {
      name: 'Notification Service',
      url: 'https://httpbin.org/delay/1',
      severity: 'low',
      owner: eng2._id,
      isActive: false,
      profile: { baseLatencyMs: 260, historicalOutages: false, endDownCount: 0 }
    },
    {
      name: 'Local Flaky Demo',
      url: `http://127.0.0.1:${port}/api/demo/flaky`,
      severity: 'high',
      owner: eng1._id,
      isActive: true,
      profile: { baseLatencyMs: 35, historicalOutages: true, endDownCount: 3 }
    }
  ];

  const nowMs = Date.now();
  const seededServices = {};
  let createdServicesCount = 0;
  let createdChecksCount = 0;

  for (let i = 0; i < serviceDefinitions.length; i += 1) {
    const def = serviceDefinitions[i];
    let service = await Service.findOne({ url: def.url });

    if (!service) {
      service = await Service.create({
        name: def.name,
        url: def.url,
        severity: def.severity,
        owner: def.owner,
        isActive: def.isActive,
        status: 'unknown',
        consecutiveFailures: 0,
        lastCheckedAt: null,
        createdBy: admin._id
      });
      createdServicesCount += 1;

      const syntheticChecks = buildSyntheticChecks(service._id, def.profile, nowMs);
      await CheckResult.insertMany(syntheticChecks);
      createdChecksCount += syntheticChecks.length;

      const latestCheck = syntheticChecks[syntheticChecks.length - 1];
      service.status = latestCheck.isUp ? 'up' : 'down';
      service.consecutiveFailures = def.profile.endDownCount;
      service.lastCheckedAt = latestCheck.checkedAt;
      await service.save();
    }

    seededServices[def.name] = service;
  }

  const incidentDefinitions = [
    // 2 Open
    {
      title: 'Local Flaky Demo failing consecutive health checks',
      description: 'Automated monitoring detected 3 consecutive HTTP 503 failures on /api/demo/flaky.',
      service: seededServices['Local Flaky Demo']._id,
      severity: 'high',
      status: 'open',
      type: 'auto',
      assignedTo: eng1._id,
      createdBy: null,
      createdAt: new Date(nowMs - 6 * MINUTE_MS),
      resolvedAt: null,
      timeline: [
        {
          action: 'auto_created',
          message: 'Automatic incident created due to consecutive failures reaching 3.',
          performedBy: null,
          timestamp: new Date(nowMs - 6 * MINUTE_MS)
        }
      ]
    },
    {
      title: 'Payment API timeout spikes during checkout',
      description: 'Multiple merchants reported intermittent 5s gateway timeouts on card authorization.',
      service: seededServices['Payment Gateway']._id,
      severity: 'critical',
      status: 'open',
      type: 'manual',
      assignedTo: eng1._id,
      createdBy: admin._id,
      createdAt: new Date(nowMs - 25 * MINUTE_MS),
      resolvedAt: null,
      timeline: [
        {
          action: 'created',
          message: 'Manual incident created after merchant support escalation.',
          performedBy: admin._id,
          timestamp: new Date(nowMs - 25 * MINUTE_MS)
        }
      ]
    },
    // 2 Investigating
    {
      title: 'Increased catalog response latency above 900ms',
      description: 'Product Catalog API p95 latency degraded following search index refresh.',
      service: seededServices['Product Catalog API']._id,
      severity: 'medium',
      status: 'investigating',
      type: 'manual',
      assignedTo: eng2._id,
      createdBy: eng1._id,
      createdAt: new Date(nowMs - 90 * MINUTE_MS),
      resolvedAt: null,
      timeline: [
        {
          action: 'created',
          message: 'Manual incident created for elevated catalog API latency.',
          performedBy: eng1._id,
          timestamp: new Date(nowMs - 90 * MINUTE_MS)
        },
        {
          action: 'assigned',
          message: 'Incident assigned to Rohan Kapoor',
          performedBy: admin._id,
          timestamp: new Date(nowMs - 82 * MINUTE_MS)
        },
        {
          action: 'status_changed',
          message: 'Investigating database query plan regressions.',
          performedBy: eng2._id,
          timestamp: new Date(nowMs - 75 * MINUTE_MS)
        }
      ]
    },
    {
      title: 'Intermittent upstream server errors on Authentication API',
      description: 'Auto-detected 3 consecutive 500 responses from upstream token introspection node.',
      service: seededServices['Authentication API']._id,
      severity: 'high',
      status: 'investigating',
      type: 'auto',
      assignedTo: eng2._id,
      createdBy: null,
      createdAt: new Date(nowMs - 2 * HOUR_MS),
      resolvedAt: null,
      timeline: [
        {
          action: 'auto_created',
          message: 'Automatic incident created due to consecutive failures reaching 3.',
          performedBy: null,
          timestamp: new Date(nowMs - 2 * HOUR_MS)
        },
        {
          action: 'status_changed',
          message: 'Checking upstream auth container memory limits.',
          performedBy: eng2._id,
          timestamp: new Date(nowMs - 105 * MINUTE_MS)
        },
        {
          action: 'comment',
          message: 'Restarted 1 unhealthy pod; monitoring error rate.',
          performedBy: eng2._id,
          timestamp: new Date(nowMs - 65 * MINUTE_MS)
        }
      ]
    },
    // 6 Resolved
    {
      title: 'Authentication service unavailable in primary region',
      description: 'Three consecutive 503 responses recorded during TLS certificate rotation.',
      service: seededServices['Authentication API']._id,
      severity: 'critical',
      status: 'resolved',
      type: 'auto',
      assignedTo: eng2._id,
      createdBy: null,
      createdAt: new Date(nowMs - 5 * DAY_MS),
      resolvedAt: new Date(nowMs - 5 * DAY_MS + 45 * MINUTE_MS),
      timeline: [
        {
          action: 'auto_created',
          message: 'Automatic incident created due to consecutive failures reaching 3.',
          performedBy: null,
          timestamp: new Date(nowMs - 5 * DAY_MS)
        },
        {
          action: 'status_changed',
          message: 'Validating ingress certificate chain.',
          performedBy: eng2._id,
          timestamp: new Date(nowMs - 5 * DAY_MS + 15 * MINUTE_MS)
        },
        {
          action: 'auto_resolved',
          message: 'Automatic incident resolved because service came back online.',
          performedBy: null,
          timestamp: new Date(nowMs - 5 * DAY_MS + 45 * MINUTE_MS)
        }
      ]
    },
    {
      title: 'Payment Gateway webhook queue backlog',
      description: 'Delayed settlement callbacks caused by worker pool saturation.',
      service: seededServices['Payment Gateway']._id,
      severity: 'high',
      status: 'resolved',
      type: 'manual',
      assignedTo: eng1._id,
      createdBy: admin._id,
      createdAt: new Date(nowMs - 4 * DAY_MS),
      resolvedAt: new Date(nowMs - 4 * DAY_MS + 30 * MINUTE_MS),
      timeline: [
        {
          action: 'created',
          message: 'Manual incident created for webhook queue lag.',
          performedBy: admin._id,
          timestamp: new Date(nowMs - 4 * DAY_MS)
        },
        {
          action: 'status_changed',
          message: 'Scaled webhook consumer workers from 2 to 6.',
          performedBy: eng1._id,
          timestamp: new Date(nowMs - 4 * DAY_MS + 12 * MINUTE_MS)
        },
        {
          action: 'status_changed',
          message: 'Queue drained and latency normalized.',
          performedBy: eng1._id,
          timestamp: new Date(nowMs - 4 * DAY_MS + 30 * MINUTE_MS)
        }
      ]
    },
    {
      title: 'Product Catalog API 503 outage during deployment',
      description: 'Readiness probe failed for 3 consecutive checks during rolling update.',
      service: seededServices['Product Catalog API']._id,
      severity: 'medium',
      status: 'resolved',
      type: 'auto',
      assignedTo: eng1._id,
      createdBy: null,
      createdAt: new Date(nowMs - 3 * DAY_MS),
      resolvedAt: new Date(nowMs - 3 * DAY_MS + 18 * MINUTE_MS),
      timeline: [
        {
          action: 'auto_created',
          message: 'Automatic incident created due to consecutive failures reaching 3.',
          performedBy: null,
          timestamp: new Date(nowMs - 3 * DAY_MS)
        },
        {
          action: 'auto_resolved',
          message: 'Automatic incident resolved because service came back online.',
          performedBy: null,
          timestamp: new Date(nowMs - 3 * DAY_MS + 18 * MINUTE_MS)
        }
      ]
    },
    {
      title: 'Notification delivery failure for transactional emails',
      description: 'SMTP relay rate limit triggered temporary delivery failures.',
      service: seededServices['Notification Service']._id,
      severity: 'low',
      status: 'resolved',
      type: 'manual',
      assignedTo: eng2._id,
      createdBy: eng2._id,
      createdAt: new Date(nowMs - 2 * DAY_MS),
      resolvedAt: new Date(nowMs - 2 * DAY_MS + 52 * MINUTE_MS),
      timeline: [
        {
          action: 'created',
          message: 'Manual incident created after SMTP bounce alerts.',
          performedBy: eng2._id,
          timestamp: new Date(nowMs - 2 * DAY_MS)
        },
        {
          action: 'comment',
          message: 'Switched to secondary relay endpoint.',
          performedBy: eng2._id,
          timestamp: new Date(nowMs - 2 * DAY_MS + 25 * MINUTE_MS)
        },
        {
          action: 'status_changed',
          message: 'Confirmed queued notifications delivered.',
          performedBy: eng2._id,
          timestamp: new Date(nowMs - 2 * DAY_MS + 52 * MINUTE_MS)
        }
      ]
    },
    {
      title: 'Local Flaky Demo temporary outage recovery',
      description: 'Simulated 503 outage resolved after demo recovery check.',
      service: seededServices['Local Flaky Demo']._id,
      severity: 'high',
      status: 'resolved',
      type: 'auto',
      assignedTo: eng1._id,
      createdBy: null,
      createdAt: new Date(nowMs - 26 * HOUR_MS),
      resolvedAt: new Date(nowMs - 26 * HOUR_MS + 15 * MINUTE_MS),
      timeline: [
        {
          action: 'auto_created',
          message: 'Automatic incident created due to consecutive failures reaching 3.',
          performedBy: null,
          timestamp: new Date(nowMs - 26 * HOUR_MS)
        },
        {
          action: 'auto_resolved',
          message: 'Automatic incident resolved because service came back online.',
          performedBy: null,
          timestamp: new Date(nowMs - 26 * HOUR_MS + 15 * MINUTE_MS)
        }
      ]
    },
    {
      title: 'Payment Gateway TLS handshake timeout',
      description: 'Brief upstream TLS negotiation spike resolved after edge cache purge.',
      service: seededServices['Payment Gateway']._id,
      severity: 'medium',
      status: 'resolved',
      type: 'manual',
      assignedTo: eng1._id,
      createdBy: eng1._id,
      createdAt: new Date(nowMs - 14 * HOUR_MS),
      resolvedAt: new Date(nowMs - 14 * HOUR_MS + 22 * MINUTE_MS),
      timeline: [
        {
          action: 'created',
          message: 'Manual incident created for intermittent TLS handshake delays.',
          performedBy: eng1._id,
          timestamp: new Date(nowMs - 14 * HOUR_MS)
        },
        {
          action: 'status_changed',
          message: 'Purged edge session cache and verified handshake times < 80ms.',
          performedBy: eng1._id,
          timestamp: new Date(nowMs - 14 * HOUR_MS + 22 * MINUTE_MS)
        }
      ]
    }
  ];

  let createdIncidentsCount = 0;
  for (let i = 0; i < incidentDefinitions.length; i += 1) {
    const incDef = incidentDefinitions[i];
    const existingInc = await Incident.findOne({
      title: incDef.title,
      service: incDef.service
    });

    if (!existingInc) {
      await Incident.create(incDef);
      createdIncidentsCount += 1;
    }
  }

  return {
    createdUsers: [adminRes.created, eng1Res.created, eng2Res.created].filter(Boolean).length,
    createdServices: createdServicesCount,
    createdChecks: createdChecksCount,
    createdIncidents: createdIncidentsCount
  };
}

// Connects to MongoDB, executes seedDatabase(), and disconnects cleanly when run via CLI.
// Never runs automatically when imported by automated tests.
async function runCli() {
  const { mongoUri } = getEnvConfig();
  await connectDB(mongoUri);
  try {
    const summary = await seedDatabase();
    console.log('Seed completed safely:', summary);
  } finally {
    await disconnectDB();
  }
}

if (require.main === module) {
  runCli().catch(function handleSeedError(error) {
    console.error('Seed failed:', error.message);
    process.exit(1);
  });
}

module.exports = { seedDatabase };
