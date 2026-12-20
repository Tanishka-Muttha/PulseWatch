const request = require('supertest');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const app = require('../src/app');
const User = require('../src/models/User');
const Service = require('../src/models/Service');
const Incident = require('../src/models/Incident');
const CheckResult = require('../src/models/CheckResult');
const authService = require('../src/services/authService');

// Creates an admin and an engineer with JWT tokens for analytics tests.
// Keeps test setup self-contained without seed data.
async function createStatsUsers() {
  const passwordHash = await bcrypt.hash('password123', 10);

  const admin = await User.create({
    name: 'Stats Admin',
    email: 'statsadmin@pulsewatch.dev',
    passwordHash,
    role: 'admin'
  });

  const engineer = await User.create({
    name: 'Stats Engineer',
    email: 'statseng@pulsewatch.dev',
    passwordHash,
    role: 'engineer'
  });

  return {
    admin,
    engineer,
    adminToken: authService.signToken(admin),
    engineerToken: authService.signToken(engineer)
  };
}

describe('Phase 4 - Analytics & Service Check History APIs', function statsSuite() {
  test('GET /api/stats requires authentication and handles empty datasets without NaN', async function testEmptyStats() {
    const unauthRes = await request(app).get('/api/stats');
    expect(unauthRes.status).toBe(401);

    const { engineerToken } = await createStatsUsers();
    const res = await request(app)
      .get('/api/stats')
      .set('Authorization', `Bearer ${engineerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.services).toEqual({
      total: 0,
      active: 0,
      paused: 0,
      up: 0,
      down: 0,
      unknown: 0
    });
    expect(res.body.data.uptime.overallPercentage).toBeNull();
    expect(res.body.data.uptime.averageResponseTimeMs).toBeNull();
    expect(res.body.data.uptime.perService).toEqual([]);
    expect(res.body.data.incidents).toEqual({
      open: 0,
      investigating: 0,
      resolved: 0,
      mttrMinutes: null
    });
    expect(res.body.data.recentIncidents).toEqual([]);
  });

  test('GET /api/stats calculates 24h uptime, response time, MTTR, and recent incidents accurately', async function testPopulatedStats() {
    const { admin, engineer, engineerToken } = await createStatsUsers();

    const svcUp = await Service.create({
      name: 'Auth Service',
      url: 'https://auth.example.com',
      severity: 'high',
      owner: engineer._id,
      createdBy: admin._id,
      isActive: true,
      status: 'up'
    });

    const svcDown = await Service.create({
      name: 'Search Service',
      url: 'https://search.example.com',
      severity: 'critical',
      owner: engineer._id,
      createdBy: admin._id,
      isActive: false,
      status: 'down'
    });

    await Service.create({
      name: 'New Service',
      url: 'https://new.example.com',
      severity: 'low',
      owner: engineer._id,
      createdBy: admin._id,
      isActive: true,
      status: 'unknown'
    });

    const now = Date.now();
    const twoDaysAgo = new Date(now - 48 * 60 * 60 * 1000);

    // 3 checks inside 24h (2 up, 1 down => 66.67%, avg response = (100+200+300)/3 = 200)
    // Plus 1 check 48h ago (should be excluded from 24h metrics)
    await CheckResult.create([
      { service: svcUp._id, isUp: true, statusCode: 200, responseTime: 100, checkedAt: new Date(now - 60000) },
      { service: svcUp._id, isUp: true, statusCode: 200, responseTime: 200, checkedAt: new Date(now - 120000) },
      { service: svcDown._id, isUp: false, statusCode: 503, responseTime: 300, checkedAt: new Date(now - 180000) },
      { service: svcDown._id, isUp: false, statusCode: 500, responseTime: 9000, checkedAt: twoDaysAgo }
    ]);

    // 1 open, 1 investigating, 2 resolved (10 min and 20 min => MTTR = 15 min) + 4 more to test limit(5)
    const created1 = new Date(now - 20 * 60000);
    const resolved1 = new Date(now - 10 * 60000); // 10 min
    const created2 = new Date(now - 30 * 60000);
    const resolved2 = new Date(now - 10 * 60000); // 20 min

    await Incident.create([
      {
        title: 'Resolved 1',
        service: svcUp._id,
        severity: 'low',
        status: 'resolved',
        assignedTo: engineer._id,
        createdBy: admin._id,
        createdAt: created1,
        resolvedAt: resolved1
      },
      {
        title: 'Resolved 2',
        service: svcDown._id,
        severity: 'high',
        status: 'resolved',
        assignedTo: engineer._id,
        createdBy: admin._id,
        createdAt: created2,
        resolvedAt: resolved2
      },
      {
        title: 'Open 1',
        service: svcDown._id,
        severity: 'critical',
        status: 'open',
        assignedTo: engineer._id,
        createdBy: admin._id
      },
      {
        title: 'Investigating 1',
        service: svcDown._id,
        severity: 'medium',
        status: 'investigating',
        assignedTo: engineer._id,
        createdBy: admin._id
      },
      {
        title: 'Open 2',
        service: svcUp._id,
        severity: 'low',
        status: 'open',
        assignedTo: engineer._id,
        createdBy: admin._id
      },
      {
        title: 'Open 3',
        service: svcUp._id,
        severity: 'low',
        status: 'open',
        assignedTo: engineer._id,
        createdBy: admin._id
      }
    ]);

    const res = await request(app)
      .get('/api/stats')
      .set('Authorization', `Bearer ${engineerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.services).toEqual({
      total: 3,
      active: 2,
      paused: 1,
      up: 1,
      down: 0,
      unknown: 1
    });
    expect(res.body.data.uptime.overallPercentage).toBe(66.67);
    expect(res.body.data.uptime.averageResponseTimeMs).toBe(200);
    expect(res.body.data.uptime.perService.length).toBe(3);

    const authUptime = res.body.data.uptime.perService.find((s) => s.name === 'Auth Service');
    const newUptime = res.body.data.uptime.perService.find((s) => s.name === 'New Service');
    expect(authUptime.uptimePercentage).toBe(100);
    expect(newUptime.uptimePercentage).toBeNull();

    expect(res.body.data.incidents).toEqual({
      open: 3,
      investigating: 1,
      resolved: 2,
      mttrMinutes: 15
    });
    expect(res.body.data.recentIncidents.length).toBe(5);
  });

  test('GET /api/services/:id/checks validates ID/range, handles empty history, and buckets longer ranges', async function testServiceChecks() {
    const { admin, engineer, engineerToken } = await createStatsUsers();

    const service = await Service.create({
      name: 'Gateway API',
      url: 'https://gateway.example.com',
      severity: 'high',
      owner: engineer._id,
      createdBy: admin._id
    });

    const invalidIdRes = await request(app)
      .get('/api/services/bad-id/checks')
      .set('Authorization', `Bearer ${engineerToken}`);
    expect(invalidIdRes.status).toBe(400);

    const missingId = new mongoose.Types.ObjectId().toString();
    const missingRes = await request(app)
      .get(`/api/services/${missingId}/checks`)
      .set('Authorization', `Bearer ${engineerToken}`);
    expect(missingRes.status).toBe(404);

    const invalidRangeRes = await request(app)
      .get(`/api/services/${service._id}/checks?range=30d`)
      .set('Authorization', `Bearer ${engineerToken}`);
    expect(invalidRangeRes.status).toBe(400);

    const emptyRes = await request(app)
      .get(`/api/services/${service._id}/checks`)
      .set('Authorization', `Bearer ${engineerToken}`);
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body.data.range).toBe('24h');
    expect(emptyRes.body.data.totalChecks).toBe(0);
    expect(emptyRes.body.data.uptimePercentage).toBeNull();
    expect(emptyRes.body.data.averageResponseTimeMs).toBeNull();
    expect(emptyRes.body.data.checks).toEqual([]);

    const now = Date.now();
    await CheckResult.create([
      { service: service._id, isUp: true, statusCode: 200, responseTime: 100, checkedAt: new Date(now - 3 * 60000) },
      { service: service._id, isUp: false, statusCode: 502, responseTime: 200, checkedAt: new Date(now - 2 * 60000) },
      { service: service._id, isUp: true, statusCode: 200, responseTime: 300, checkedAt: new Date(now - 1 * 60000) }
    ]);

    const raw1hRes = await request(app)
      .get(`/api/services/${service._id}/checks?range=1h`)
      .set('Authorization', `Bearer ${engineerToken}`);
    expect(raw1hRes.status).toBe(200);
    expect(raw1hRes.body.data.range).toBe('1h');
    expect(raw1hRes.body.data.bucketMinutes).toBe(0);
    expect(raw1hRes.body.data.totalChecks).toBe(3);
    expect(raw1hRes.body.data.uptimePercentage).toBe(66.67);
    expect(raw1hRes.body.data.averageResponseTimeMs).toBe(200);
    expect(raw1hRes.body.data.checks.length).toBe(3);

    const bucketed7dRes = await request(app)
      .get(`/api/services/${service._id}/checks?range=7d`)
      .set('Authorization', `Bearer ${engineerToken}`);
    expect(bucketed7dRes.status).toBe(200);
    expect(bucketed7dRes.body.data.bucketMinutes).toBe(120);
    expect(bucketed7dRes.body.data.checks.length).toBeLessThanOrEqual(2);
    expect(bucketed7dRes.body.data.uptimePercentage).toBe(66.67);
  });

  test('GET /api/stats counts paused services exclusively so UP + DOWN + UNKNOWN + PAUSED equals total', async function testMutuallyExclusiveServiceCounts() {
    const { admin, engineer, engineerToken } = await createStatsUsers();

    await Service.create([
      { name: 'Active Up', url: 'https://a1.example.com', severity: 'low', owner: engineer._id, createdBy: admin._id, isActive: true, status: 'up' },
      { name: 'Active Down', url: 'https://a2.example.com', severity: 'high', owner: engineer._id, createdBy: admin._id, isActive: true, status: 'down' },
      { name: 'Active Unknown', url: 'https://a3.example.com', severity: 'low', owner: engineer._id, createdBy: admin._id, isActive: true, status: 'unknown' },
      { name: 'Paused Was Up', url: 'https://p1.example.com', severity: 'low', owner: engineer._id, createdBy: admin._id, isActive: false, status: 'up' },
      { name: 'Paused Was Down', url: 'https://p2.example.com', severity: 'medium', owner: engineer._id, createdBy: admin._id, isActive: false, status: 'down' }
    ]);

    const res = await request(app)
      .get('/api/stats')
      .set('Authorization', `Bearer ${engineerToken}`);

    expect(res.status).toBe(200);
    const s = res.body.data.services;
    expect(s).toEqual({
      total: 5,
      active: 3,
      paused: 2,
      up: 1,
      down: 1,
      unknown: 1
    });
    expect(s.up + s.down + s.unknown + s.paused).toBe(s.total);
  });
});
