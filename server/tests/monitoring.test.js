
const dns = require('dns').promises;
const axios = require('axios');
const bcrypt = require('bcryptjs');
const request = require('supertest');
const app = require('../src/app');
const User = require('../src/models/User');
const Service = require('../src/models/Service');
const CheckResult = require('../src/models/CheckResult');
const pingService = require('../src/services/pingService');
const monitorJob = require('../src/jobs/monitorJob');
const urlSecurity = require('../src/utils/urlSecurity');
const authService = require('../src/services/authService');

// Creates isolated users and service for monitoring tests.
// Avoids depending on existing database records.
async function createMonitoringTestData(overrides = {}) {
  const passwordHash = await bcrypt.hash('password123', 10);

  const admin = await User.create({
    name: 'Monitor Admin',
    email: 'monadmin@pulsewatch.dev',
    passwordHash,
    role: 'admin'
  });

  const engineer = await User.create({
    name: 'Monitor Engineer',
    email: 'moneng@pulsewatch.dev',
    passwordHash,
    role: 'engineer'
  });

  const service = await Service.create({
    name: overrides.name || 'Public API',
    url: overrides.url || 'https://example.com/health',
    severity: 'high',
    owner: engineer._id,
    createdBy: admin._id,
    isActive: overrides.isActive !== undefined
      ? overrides.isActive
      : true,
    status: overrides.status || 'unknown',
    consecutiveFailures: overrides.consecutiveFailures || 0
  });

  return {
    admin,
    engineer,
    service,
    adminToken: authService.signToken(admin),
    engineerToken: authService.signToken(engineer)
  };
}

describe('Phase 3A - Monitoring Infrastructure', function monitoringSuite() {

  afterEach(function restoreMocks() {
    jest.restoreAllMocks();
  });

  test('URL security helper blocks private, loopback, metadata, credentialed, and internal DNS URLs', async function testUrlSecurity() {
    await expect(urlSecurity.validateAndResolveUrl('http://127.0.0.1:8080/admin')).rejects.toThrow();
    await expect(urlSecurity.validateAndResolveUrl('http://localhost:3000/test')).rejects.toThrow();
    await expect(urlSecurity.validateAndResolveUrl('http://169.254.169.254/latest/meta-data/')).rejects.toThrow();
    await expect(urlSecurity.validateAndResolveUrl('http://10.0.0.1/status')).rejects.toThrow();
    await expect(urlSecurity.validateAndResolveUrl('http://192.168.1.10/status')).rejects.toThrow();
    await expect(urlSecurity.validateAndResolveUrl('http://[::1]:5000/secret')).rejects.toThrow();
    await expect(urlSecurity.validateAndResolveUrl('https://user:pass@example.com')).rejects.toThrow();
    await expect(urlSecurity.validateAndResolveUrl('ftp://example.com/file')).rejects.toThrow();

    const privateDnsLookup = jest.fn().mockResolvedValue([
      { address: '10.12.0.5', family: 4 }
    ]);

    await expect(
      urlSecurity.validateAndResolveUrl(
        'https://rebind.example.com/health',
        privateDnsLookup
      )
    ).rejects.toThrow('Blocked private or reserved resolved IP address');

    const demoResolved = await urlSecurity.validateAndResolveUrl(
      'http://127.0.0.1:5000/api/demo/flaky'
    );

    expect(demoResolved.pinnedIp).toBe('127.0.0.1');
  });

  test('pingUrl never calls axios.get for blocked SSRF URLs', async function testPingBlocksUnsafeUrl() {
    const axiosSpy = jest.spyOn(axios, 'get');

    const result = await pingService.pingUrl(
      'http://169.254.169.254/latest/meta-data/'
    );

    expect(axiosSpy).not.toHaveBeenCalled();
    expect(result.isUp).toBe(false);
    expect(result.statusCode).toBeNull();
    expect(result.errorMessage).toContain('Blocked');
  });

  test('Successful website check sets status up, resets consecutiveFailures, and stores CheckResult', async function testSuccessfulCheck() {
    jest.spyOn(dns, 'lookup').mockResolvedValue([
      { address: '93.184.216.34', family: 4 }
    ]);

    jest.spyOn(axios, 'get').mockResolvedValue({
      status: 200,
      data: Buffer.from('ok')
    });

    const { service } = await createMonitoringTestData({
      status: 'down',
      consecutiveFailures: 2
    });

    const cycleResult = await monitorJob.runMonitoringCycle();

    expect(cycleResult).toEqual({
      skipped: false,
      checkedCount: 1
    });

    const updated = await Service.findById(service._id);

    expect(updated.status).toBe('up');
    expect(updated.consecutiveFailures).toBe(0);
    expect(updated.lastCheckedAt).not.toBeNull();

    const history = await CheckResult.find({
      service: service._id
    });

    expect(history.length).toBe(1);
    expect(history[0].isUp).toBe(true);
    expect(history[0].statusCode).toBe(200);
    expect(history[0].errorMessage).toBeNull();
  });

  test('HTTP failure and request timeout mark service down and increment consecutiveFailures', async function testFailureAndTimeout() {
    jest.spyOn(dns, 'lookup').mockResolvedValue([
      { address: '93.184.216.34', family: 4 }
    ]);

    const axiosMock = jest.spyOn(axios, 'get');

    const { service } = await createMonitoringTestData();

    axiosMock.mockResolvedValueOnce({
      status: 503,
      data: Buffer.from('err')
    });

    await monitorJob.runMonitoringCycle();

    let updated = await Service.findById(service._id);

    expect(updated.status).toBe('down');
    expect(updated.consecutiveFailures).toBe(1);

    const timeoutError = new Error('timeout of 5000ms exceeded');
    timeoutError.code = 'ECONNABORTED';

    axiosMock.mockRejectedValueOnce(timeoutError);

    await monitorJob.runMonitoringCycle();

    updated = await Service.findById(service._id);

    expect(updated.status).toBe('down');
    expect(updated.consecutiveFailures).toBe(2);

    const history = await CheckResult.find({
      service: service._id
    }).sort({ checkedAt: 1 });

    expect(history.length).toBe(2);
    expect(history[0].statusCode).toBe(503);
    expect(history[1].statusCode).toBeNull();
    expect(history[1].errorMessage).toBe('Request timed out');
  });

  test('Paused services (isActive: false) are skipped during monitoring cycle', async function testPausedServiceSkipped() {
    const axiosSpy = jest.spyOn(axios, 'get');

    const { service } = await createMonitoringTestData({
      isActive: false
    });

    const cycleResult = await monitorJob.runMonitoringCycle();

    expect(cycleResult).toEqual({
      skipped: false,
      checkedCount: 0
    });

    expect(axiosSpy).not.toHaveBeenCalled();

    const history = await CheckResult.find({
      service: service._id
    });

    expect(history.length).toBe(0);
  });

  // Verifies that two monitoring cycles cannot run together.
  // Waits for the actual ping to start instead of a fixed delay.
  test('Prevents overlapping monitoring job executions with isRunning guard', async function testOverlapGuard() {
    let resolvePendingPing;
    let notifyPingStarted;

    const healthyResult = {
      isUp: true,
      statusCode: 200,
      responseTime: 100,
      errorMessage: null
    };

    const pingStarted = new Promise((resolve) => {
      notifyPingStarted = resolve;
    });

    const pingMock = jest.spyOn(pingService, 'pingUrl')
      .mockResolvedValue(healthyResult)
      .mockImplementationOnce(() => {
        return new Promise((resolve) => {
          resolvePendingPing = resolve;
          notifyPingStarted();
        });
      });

    await createMonitoringTestData();

    const firstRunPromise = monitorJob.runMonitoringCycle();

    await Promise.race([
      pingStarted,
      firstRunPromise.then(() => {
        throw new Error('Monitoring finished before ping started');
      })
    ]);

    let firstRunResult;

    try {
      const secondRunResult =
        await monitorJob.runMonitoringCycle();

      expect(secondRunResult).toEqual({
        skipped: true,
        checkedCount: 0
      });
    } finally {
      resolvePendingPing(healthyResult);
      firstRunResult = await firstRunPromise;
    }

    expect(firstRunResult).toEqual({
      skipped: false,
      checkedCount: 1
    });

    expect(pingMock).toHaveBeenCalledTimes(1);
  });

  test('CheckResult schema defines a 7-day TTL index on checkedAt', function testTtlIndex() {
    const indexes = CheckResult.schema.indexes();

    const ttlIndex = indexes.find(
      (entry) =>
        entry[0].checkedAt === 1 &&
        entry[1].expireAfterSeconds === 604800
    );

    expect(ttlIndex).toBeDefined();
  });

  test('Demo flaky endpoint returns 200 when healthy and 503 after admin toggle', async function testDemoFlakyEndpoint() {
    const { adminToken, engineerToken } =
      await createMonitoringTestData();

    const healthyRes = await request(app)
      .get('/api/demo/flaky');

    expect(healthyRes.status).toBe(200);

    const engToggle = await request(app)
      .post('/api/demo/flaky/toggle')
      .set('Authorization', `Bearer ${engineerToken}`);

    expect(engToggle.status).toBe(403);

    const adminToggleOn = await request(app)
      .post('/api/demo/flaky/toggle')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(adminToggleOn.status).toBe(200);

    expect(
      adminToggleOn.body.data.simulatedDowntime
    ).toBe(true);

    const downRes = await request(app)
      .get('/api/demo/flaky');

    expect(downRes.status).toBe(503);

    await request(app)
      .post('/api/demo/flaky/toggle')
      .set('Authorization', `Bearer ${adminToken}`);
  });
});