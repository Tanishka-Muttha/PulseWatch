const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const User = require('../src/models/User');
const Incident = require('../src/models/Incident');
const authService = require('../src/services/authService');

// Creates an admin user, an engineer user, and their JWT tokens for service tests.
// Keeps test setup repeatable without relying on public admin registration.
async function createTestUsers() {
  const passwordHash = await bcrypt.hash('password123', 10);

  const admin = await User.create({
    name: 'Admin User',
    email: 'admin@pulsewatch.dev',
    passwordHash,
    role: 'admin'
  });

  const engineer = await User.create({
    name: 'Engineer User',
    email: 'engineer@pulsewatch.dev',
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

describe('Services and Users API', function servicesSuite() {
  test('Admin can create, list, get, update, toggle, and delete a service', async function testServiceCrud() {
    const { adminToken, engineer, engineerToken } = await createTestUsers();

    const createRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Auth API',
        url: 'https://api.example.com/health',
        severity: 'high',
        owner: engineer._id.toString()
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.service.name).toBe('Auth API');
    expect(createRes.body.data.service.status).toBe('unknown');
    expect(createRes.body.data.service.isActive).toBe(true);

    const serviceId = createRes.body.data.service._id;

    const listRes = await request(app)
      .get('/api/services')
      .set('Authorization', `Bearer ${engineerToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.services.length).toBe(1);

    const getRes = await request(app)
      .get(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${engineerToken}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.service.name).toBe('Auth API');

    const updateRes = await request(app)
      .patch(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Auth API v2', severity: 'critical' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.service.name).toBe('Auth API v2');
    expect(updateRes.body.data.service.severity).toBe('critical');

    const toggleRes = await request(app)
      .patch(`/api/services/${serviceId}/toggle`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(toggleRes.status).toBe(200);
    expect(toggleRes.body.data.service.isActive).toBe(false);

    const deleteRes = await request(app)
      .delete(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteRes.status).toBe(200);
  });

  test('Engineer is blocked from creating, updating, toggling, or deleting services', async function testEngineerForbidden() {
    const { adminToken, engineer, engineerToken } = await createTestUsers();

    const engineerCreate = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({
        name: 'Payments',
        url: 'https://pay.example.com',
        owner: engineer._id.toString()
      });
    expect(engineerCreate.status).toBe(403);

    const adminCreate = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Payments',
        url: 'https://pay.example.com',
        severity: 'medium',
        owner: engineer._id.toString()
      });
    const serviceId = adminCreate.body.data.service._id;

    const engPatch = await request(app)
      .patch(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({ name: 'Hacked' });
    expect(engPatch.status).toBe(403);

    const engToggle = await request(app)
      .patch(`/api/services/${serviceId}/toggle`)
      .set('Authorization', `Bearer ${engineerToken}`);
    expect(engToggle.status).toBe(403);

    const engDelete = await request(app)
      .delete(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${engineerToken}`);
    expect(engDelete.status).toBe(403);
  });

  test('Rejects duplicate URLs (409), invalid URLs (400), and monitoring fields (400)', async function testServiceSafeguards() {
    const { adminToken, engineer } = await createTestUsers();

    const credentialUrlRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Bad Creds',
        url: 'https://user:pass@example.com/health',
        owner: engineer._id.toString()
      });
    expect(credentialUrlRes.status).toBe(400);

    const ftpUrlRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'FTP Service',
        url: 'ftp://example.com',
        owner: engineer._id.toString()
      });
    expect(ftpUrlRes.status).toBe(400);

    const monitoringFieldRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Spoofed',
        url: 'https://spoof.example.com',
        severity: 'medium',
        owner: engineer._id.toString(),
        status: 'up'
      });
    expect(monitoringFieldRes.status).toBe(400);

    await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Core API',
        url: 'https://core.example.com',
        severity: 'medium',
        owner: engineer._id.toString()
      });

    const duplicateRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Core API Duplicate',
        url: 'https://core.example.com',
        severity: 'medium',
        owner: engineer._id.toString()
      });
    expect(duplicateRes.status).toBe(409);
  });

  test('Validates empty PATCH, missing/invalid severity, invalid ObjectIds, credentials URL, and monitoring fields', async function testServiceValidationCases() {
    const { adminToken, engineer } = await createTestUsers();

    const missingSeverityRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'No Severity API',
        url: 'https://nosev.example.com',
        owner: engineer._id.toString()
      });
    expect(missingSeverityRes.status).toBe(400);

    const invalidSeverityRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Bad Severity API',
        url: 'https://badsev.example.com',
        severity: 'urgent',
        owner: engineer._id.toString()
      });
    expect(invalidSeverityRes.status).toBe(400);

    const invalidOwnerRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Bad Owner API',
        url: 'https://badowner.example.com',
        severity: 'low',
        owner: 'not-an-object-id'
      });
    expect(invalidOwnerRes.status).toBe(400);

    const invalidIdGetRes = await request(app)
      .get('/api/services/not-a-valid-id')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invalidIdGetRes.status).toBe(400);

    const credsUrlRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Creds API',
        url: 'https://admin:secret@example.com',
        severity: 'high',
        owner: engineer._id.toString()
      });
    expect(credsUrlRes.status).toBe(400);

    const createdRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Valid API',
        url: 'https://valid.example.com',
        severity: 'medium',
        owner: engineer._id.toString()
      });
    expect(createdRes.status).toBe(201);
    const serviceId = createdRes.body.data.service._id;

    const emptyPatchRes = await request(app)
      .patch(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(emptyPatchRes.status).toBe(400);

    const patchMonitoringRes = await request(app)
      .patch(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ consecutiveFailures: 5, isActive: false });
    expect(patchMonitoringRes.status).toBe(400);
  });

  test('DELETE /api/services/:id returns 409 when service has linked incidents', async function testDeleteWithIncidents() {
    const { admin, adminToken, engineer } = await createTestUsers();

    const createRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Orders API',
        url: 'https://orders.example.com',
        severity: 'high',
        owner: engineer._id.toString()
      });
    const serviceId = createRes.body.data.service._id;

    await Incident.create({
      title: 'Orders down',
      service: serviceId,
      severity: 'high',
      assignedTo: engineer._id,
      createdBy: admin._id
    });

    const deleteRes = await request(app)
      .delete(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteRes.status).toBe(409);
    expect(deleteRes.body.error.code).toBe('SERVICE_HAS_INCIDENTS');
  });

  test('GET /api/users returns only id, name, and role', async function testListUsers() {
    const { engineerToken } = await createTestUsers();

    const res = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${engineerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.users.length).toBe(2);
    expect(res.body.data.users[0].name).toBeDefined();
    expect(res.body.data.users[0].role).toBeDefined();
    expect(res.body.data.users[0].email).toBeUndefined();
    expect(res.body.data.users[0].passwordHash).toBeUndefined();
  });
});
