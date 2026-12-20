const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const User = require('../src/models/User');
const Service = require('../src/models/Service');
const CheckResult = require('../src/models/CheckResult');
const Incident = require('../src/models/Incident');
const { seedDatabase } = require('../src/scripts/seed');

const TEST_SEED_OPTS = {
  adminEmail: 'arjun.mehta@example.com',
  adminPassword: 'dev-seed-admin-pass',
  eng1Email: 'priya.nair@example.com',
  eng2Email: 'rohan.kapoor@example.com',
  engPassword: 'dev-seed-eng-pass'
};

describe('Phase 6A - Safe Demo Database Seeding', function seedSuite() {
  test('Refuses to run when NODE_ENV is production', async function testRefuseProduction() {
    const previousEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';

    try {
      await expect(seedDatabase(TEST_SEED_OPTS)).rejects.toThrow('production');
    } finally {
      process.env.NODE_ENV = previousEnv;
    }
  });

  test('Seeds demo data idempotently without duplicates or modifying existing users', async function testSeedIdempotent() {
    const existingHash = await bcrypt.hash('existing-user-pass', 10);
    const existingUser = await User.create({
      name: 'Existing User',
      email: 'existing@example.com',
      passwordHash: existingHash,
      role: 'engineer'
    });

    const firstRun = await seedDatabase(TEST_SEED_OPTS);
    expect(firstRun.createdUsers).toBe(3);
    expect(firstRun.createdServices).toBe(5);
    expect(firstRun.createdChecks).toBeGreaterThan(3000);
    expect(firstRun.createdIncidents).toBe(10);

    // Existing user remains untouched
    const reloadedExisting = await User.findById(existingUser._id);
    expect(reloadedExisting.role).toBe('engineer');
    expect(reloadedExisting.name).toBe('Existing User');

    const totalUsersAfterFirst = await User.countDocuments();
    const totalServicesAfterFirst = await Service.countDocuments();
    const totalChecksAfterFirst = await CheckResult.countDocuments();
    const totalIncidentsAfterFirst = await Incident.countDocuments();

    expect(totalUsersAfterFirst).toBe(4);
    expect(totalServicesAfterFirst).toBe(5);
    expect(totalIncidentsAfterFirst).toBe(10);

    // Second run creates zero duplicates
    const secondRun = await seedDatabase(TEST_SEED_OPTS);
    expect(secondRun).toEqual({
      createdUsers: 0,
      createdServices: 0,
      createdChecks: 0,
      createdIncidents: 0
    });

    expect(await User.countDocuments()).toBe(totalUsersAfterFirst);
    expect(await Service.countDocuments()).toBe(totalServicesAfterFirst);
    expect(await CheckResult.countDocuments()).toBe(totalChecksAfterFirst);
    expect(await Incident.countDocuments()).toBe(totalIncidentsAfterFirst);

    // Verify seeded users can log in (no double hashing) and /api/stats works
    const loginRes = await request(app).post('/api/auth/login').send({
      email: TEST_SEED_OPTS.adminEmail,
      password: TEST_SEED_OPTS.adminPassword
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.role).toBe('admin');

    const statsRes = await request(app)
      .get('/api/stats')
      .set('Authorization', `Bearer ${loginRes.body.data.token}`);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.services.total).toBe(5);
    expect(statsRes.body.data.services.paused).toBe(1);
    expect(statsRes.body.data.incidents).toMatchObject({
      open: 2,
      investigating: 2,
      resolved: 6
    });
    expect(typeof statsRes.body.data.incidents.mttrMinutes).toBe('number');
  });

  test('Reuses existing Local Flaky Demo service without overwriting user-owned fields', async function testReuseFlakyDemo() {
    const hash = await bcrypt.hash('pass123', 10);
    const customOwner = await User.create({
      name: 'Custom Owner',
      email: 'custom@example.com',
      passwordHash: hash,
      role: 'engineer'
    });

    const existingDemo = await Service.create({
      name: 'My Custom Flaky Name',
      url: 'http://127.0.0.1:5000/api/demo/flaky',
      severity: 'low',
      owner: customOwner._id,
      createdBy: customOwner._id
    });

    const summary = await seedDatabase(TEST_SEED_OPTS);
    expect(summary.createdServices).toBe(4);

    const reloadedDemo = await Service.findById(existingDemo._id);
    expect(reloadedDemo.name).toBe('My Custom Flaky Name');
    expect(reloadedDemo.owner.toString()).toBe(customOwner._id.toString());
  });
});
