const dns = require('dns').promises;
const axios = require('axios');
const bcrypt = require('bcryptjs');
const User = require('../src/models/User');
const Service = require('../src/models/Service');
const Incident = require('../src/models/Incident');
const monitorJob = require('../src/jobs/monitorJob');

// Creates an admin, an engineer owner, and an active service for auto-incident tests.
// Mocks DNS lookup so tests never make real network or DNS calls.
async function setupAutoIncidentFixture() {
  jest.spyOn(dns, 'lookup').mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);

  const passwordHash = await bcrypt.hash('password123', 10);

  const admin = await User.create({
    name: 'Ops Admin',
    email: 'opsadmin@pulsewatch.dev',
    passwordHash,
    role: 'admin'
  });

  const owner = await User.create({
    name: 'Service Owner',
    email: 'owner@pulsewatch.dev',
    passwordHash,
    role: 'engineer'
  });

  const service = await Service.create({
    name: 'Billing API',
    url: 'https://billing.example.com/health',
    severity: 'critical',
    owner: owner._id,
    createdBy: admin._id,
    isActive: true
  });

  return { admin, owner, service };
}

describe('Phase 3B - Automatic Incident Lifecycle', function autoIncidentSuite() {
  afterEach(function restoreMocks() {
    jest.restoreAllMocks();
  });

  test('Creates auto incident on 3rd consecutive failure, avoids duplicates, and resolves on recovery', async function testFullAutoLifecycle() {
    const { admin, owner, service } = await setupAutoIncidentFixture();
    const axiosMock = jest.spyOn(axios, 'get');

    // Manual incident on the same service should NOT be auto-resolved on recovery
    const manualIncident = await Incident.create({
      title: 'Manual investigation',
      service: service._id,
      severity: 'low',
      type: 'manual',
      status: 'open',
      assignedTo: owner._id,
      createdBy: admin._id
    });

    // Failures 1 and 2: no auto incident yet
    axiosMock.mockResolvedValue({ status: 500, data: Buffer.from('err') });
    await monitorJob.runMonitoringCycle();
    await monitorJob.runMonitoringCycle();

    let autoIncidents = await Incident.find({ service: service._id, type: 'auto' });
    expect(autoIncidents.length).toBe(0);

    // Failure 3: creates auto incident with owner & service severity
    await monitorJob.runMonitoringCycle();
    autoIncidents = await Incident.find({ service: service._id, type: 'auto' });
    expect(autoIncidents.length).toBe(1);

    const firstAuto = autoIncidents[0];
    expect(firstAuto.status).toBe('open');
    expect(firstAuto.type).toBe('auto');
    expect(firstAuto.severity).toBe('critical');
    expect(firstAuto.assignedTo.toString()).toBe(owner._id.toString());
    expect(firstAuto.createdBy).toBeNull();
    expect(firstAuto.resolvedAt).toBeNull();
    expect(firstAuto.timeline.length).toBe(1);
    expect(firstAuto.timeline[0].action).toBe('auto_created');
    expect(firstAuto.timeline[0].performedBy).toBeNull();

    // Failure 4 while open: no duplicate
    await monitorJob.runMonitoringCycle();
    autoIncidents = await Incident.find({ service: service._id, type: 'auto' });
    expect(autoIncidents.length).toBe(1);

    // Transition to investigating and fail again (Failure 5): still no duplicate
    firstAuto.status = 'investigating';
    await firstAuto.save();
    await monitorJob.runMonitoringCycle();
    autoIncidents = await Incident.find({ service: service._id, type: 'auto' });
    expect(autoIncidents.length).toBe(1);

    // Recovery: resolves auto incident, sets resolvedAt, appends auto_resolved, leaves manual open
    axiosMock.mockResolvedValue({ status: 200, data: Buffer.from('ok') });
    await monitorJob.runMonitoringCycle();

    const resolvedAuto = await Incident.findById(firstAuto._id);
    expect(resolvedAuto.status).toBe('resolved');
    expect(resolvedAuto.resolvedAt).toBeInstanceOf(Date);
    expect(resolvedAuto.timeline.length).toBe(2);
    expect(resolvedAuto.timeline[1].action).toBe('auto_resolved');
    expect(resolvedAuto.timeline[1].performedBy).toBeNull();

    const untouchedManual = await Incident.findById(manualIncident._id);
    expect(untouchedManual.status).toBe('open');
    expect(untouchedManual.resolvedAt).toBeNull();

    // New outage after recovery: 3 consecutive failures create a new auto incident
    axiosMock.mockResolvedValue({ status: 503, data: Buffer.from('down again') });
    await monitorJob.runMonitoringCycle();
    await monitorJob.runMonitoringCycle();
    await monitorJob.runMonitoringCycle();

    autoIncidents = await Incident.find({ service: service._id, type: 'auto' }).sort({ createdAt: 1 });
    expect(autoIncidents.length).toBe(2);
    expect(autoIncidents[1].status).toBe('open');
  });
});
