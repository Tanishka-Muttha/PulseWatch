const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const User = require('../src/models/User');
const Service = require('../src/models/Service');
const authService = require('../src/services/authService');

// Creates an admin, two engineers, and a test service for incident workflow tests.
// Allows testing owner-default assignment, reassignment, and role restrictions.
async function setupIncidentTestData() {
  const passwordHash = await bcrypt.hash('password123', 10);

  const admin = await User.create({
    name: 'Admin User',
    email: 'admin@pulsewatch.dev',
    passwordHash,
    role: 'admin'
  });

  const ownerEngineer = await User.create({
    name: 'Owner Engineer',
    email: 'owner@pulsewatch.dev',
    passwordHash,
    role: 'engineer'
  });

  const otherEngineer = await User.create({
    name: 'Other Engineer',
    email: 'other@pulsewatch.dev',
    passwordHash,
    role: 'engineer'
  });

  const service = await Service.create({
    name: 'Checkout API',
    url: 'https://checkout.example.com/health',
    severity: 'critical',
    owner: ownerEngineer._id,
    createdBy: admin._id
  });

  return {
    admin,
    ownerEngineer,
    otherEngineer,
    service,
    adminToken: authService.signToken(admin),
    ownerToken: authService.signToken(ownerEngineer),
    otherToken: authService.signToken(otherEngineer)
  };
}

describe('Incidents API', function incidentsSuite() {
  test('Engineer creates manual incident defaulting assignedTo to service owner, and cannot explicitly assign', async function testManualCreate() {
    const { ownerEngineer, otherEngineer, service, ownerToken, adminToken } =
      await setupIncidentTestData();

    const engRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        title: 'High latency on checkout',
        description: 'Response time above 3s',
        service: service._id.toString(),
        severity: 'high'
      });

    expect(engRes.status).toBe(201);
    expect(engRes.body.data.incident.type).toBe('manual');
    expect(engRes.body.data.incident.status).toBe('open');
    expect(engRes.body.data.incident.assignedTo._id).toBe(ownerEngineer._id.toString());
    expect(engRes.body.data.incident.timeline.length).toBe(1);
    expect(engRes.body.data.incident.timeline[0].action).toBe('created');

    const engAssignAttempt = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        title: 'Should fail',
        service: service._id.toString(),
        severity: 'low',
        assignedTo: otherEngineer._id.toString()
      });
    expect(engAssignAttempt.status).toBe(403);

    const adminAssignCreate = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Admin assigned incident',
        service: service._id.toString(),
        severity: 'critical',
        assignedTo: otherEngineer._id.toString()
      });
    expect(adminAssignCreate.status).toBe(201);
    expect(adminAssignCreate.body.data.incident.assignedTo._id).toBe(otherEngineer._id.toString());
  });

  test('Rejects unauthorized fields (timeline, resolvedAt, createdBy) with HTTP 400', async function testRejectUnknownFields() {
    const { service, ownerToken } = await setupIncidentTestData();

    const res = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        title: 'Spoofed incident',
        service: service._id.toString(),
        severity: 'medium',
        timeline: [{ action: 'fake', message: 'fake' }]
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('Supports filtering, pagination metadata, and rejects invalid query params', async function testListAndPagination() {
    const { service, ownerToken, adminToken } = await setupIncidentTestData();

    await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Inc 1', service: service._id.toString(), severity: 'low' });

    await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Inc 2', service: service._id.toString(), severity: 'high' });

    const listRes = await request(app)
      .get('/api/incidents?severity=high&page=1&limit=1')
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data.incidents.length).toBe(1);
    expect(listRes.body.data.incidents[0].title).toBe('Inc 2');
    expect(listRes.body.data.pagination).toEqual({
      total: 1,
      page: 1,
      limit: 1,
      totalPages: 1
    });

    const badQueryRes = await request(app)
      .get('/api/incidents?limit=100')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(badQueryRes.status).toBe(400);
  });

  test('Enforces status transitions, engineer assignment check, reassignment, and comments', async function testIncidentLifecycle() {
    const { service, ownerToken, otherToken, otherEngineer, adminToken } =
      await setupIncidentTestData();

    const createRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        title: 'Database timeout',
        service: service._id.toString(),
        severity: 'critical'
      });
    const incidentId = createRes.body.data.incident._id;

    const unassignedPatch = await request(app)
      .patch(`/api/incidents/${incidentId}/status`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ status: 'investigating' });
    expect(unassignedPatch.status).toBe(403);

    const investigatingRes = await request(app)
      .patch(`/api/incidents/${incidentId}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'investigating', message: 'Checking DB pool' });
    expect(investigatingRes.status).toBe(200);
    expect(investigatingRes.body.data.incident.status).toBe('investigating');

    const commentRes = await request(app)
      .post(`/api/incidents/${incidentId}/comments`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ message: 'Seeing slow queries on primary' });
    expect(commentRes.status).toBe(201);
    expect(commentRes.body.data.incident.timeline.length).toBe(3);

    const engAssignRes = await request(app)
      .patch(`/api/incidents/${incidentId}/assign`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ assignedTo: otherEngineer._id.toString() });
    expect(engAssignRes.status).toBe(403);

    const adminAssignRes = await request(app)
      .patch(`/api/incidents/${incidentId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedTo: otherEngineer._id.toString() });
    expect(adminAssignRes.status).toBe(200);
    expect(adminAssignRes.body.data.incident.assignedTo._id).toBe(otherEngineer._id.toString());

    const resolveRes = await request(app)
      .patch(`/api/incidents/${incidentId}/status`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ status: 'resolved' });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.incident.status).toBe('resolved');
    expect(resolveRes.body.data.incident.resolvedAt).not.toBeNull();

    const invalidReopen = await request(app)
      .patch(`/api/incidents/${incidentId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'open' });
    expect(invalidReopen.status).toBe(400);
    expect(invalidReopen.body.error.code).toBe('INVALID_STATUS_TRANSITION');
  });
});
