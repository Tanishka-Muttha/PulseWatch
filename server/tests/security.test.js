const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const User = require('../src/models/User');
const Service = require('../src/models/Service');
const Incident = require('../src/models/Incident');
const authService = require('../src/services/authService');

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

describe('Security & Authorization', function securitySuite() {
  afterEach(async function cleanup() {
    await User.deleteMany({});
    await Service.deleteMany({});
    await Incident.deleteMany({});
  });

  // 1. Protected APIs reject missing JWT
  test('Protected GET /api/services returns 401 without JWT', async function testMissingJwt() {
    const res = await request(app).get('/api/services');
    expect(res.status).toBe(401);
  });

  // 2. Invalid JWT is rejected
  test('Protected GET /api/services returns 401 for invalid token', async function testInvalidJwt() {
    const res = await request(app).get('/api/services').set('Authorization', 'Bearer not-a-jwt');
    expect(res.status).toBe(401);
  });

  // 3. Expired JWT is rejected
  test('Protected GET /api/services returns 401 for expired JWT', async function testExpiredJwt() {
    const payload = { _id: 'expired-id', name: 'Test', email: 'test@test.com', role: 'engineer' };
    const secret = process.env.JWT_SECRET || 'test-secret';
    const expiredToken = jwt.sign(payload, secret, { expiresIn: '0s' });
    const res = await request(app).get('/api/services').set('Authorization', `Bearer ${expiredToken}`);
    expect(res.status).toBe(401);
  });

  // 4. Registration cannot grant admin privileges
  test('POST /api/auth/register creates engineer role by default', async function testRegistrationRole() {
    const res = await request(app).post('/api/auth/register').send({
      name: 'New User',
      email: 'newuser@pulsewatch.dev',
      password: 'password123'
    });
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('engineer');
  });

  // 5. Engineer cannot create a service
  test('Engineer POST /api/services is forbidden', async function testEngineerCannotCreateService() {
    const { adminToken, engineerToken, engineer } = await createTestUsers();

    const res = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({
        name: 'Test Service',
        url: 'https://test.example.com/health',
        severity: 'high',
        owner: engineer._id.toString()
      });
    expect(res.status).toBe(403);
  });

  // 6. Engineer cannot edit a service
  test('Engineer PATCH /api/services/:id is forbidden', async function testEngineerCannotEditService() {
    const { adminToken, engineerToken, engineer } = await createTestUsers();

    const createRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Original Service',
        url: 'https://original.example.com/health',
        severity: 'high',
        owner: engineer._id.toString()
      });
    const serviceId = createRes.body.data.service._id;

    const res = await request(app)
      .patch(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({ name: 'Hacked' });
    expect(res.status).toBe(403);
  });

  // 7. Engineer cannot delete a service
  test('Engineer DELETE /api/services/:id is forbidden', async function testEngineerCannotDeleteService() {
    const { adminToken, engineerToken, engineer } = await createTestUsers();

    const createRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'ToDelete',
        url: 'https://todelete.example.com/health',
        severity: 'high',
        owner: engineer._id.toString()
      });
    const serviceId = createRes.body.data.service._id;

    const res = await request(app)
      .delete(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${engineerToken}`);
    expect(res.status).toBe(403);
  });

  // 8. Engineer cannot pause/resume monitoring
  test('Engineer PATCH /api/services/:id/toggle is forbidden', async function testEngineerCannotToggleService() {
    const { adminToken, engineerToken, engineer } = await createTestUsers();

    const createRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'ToggleTest',
        url: 'https://togglestest.example.com/health',
        severity: 'high',
        owner: engineer._id.toString()
      });
    const serviceId = createRes.body.data.service._id;

    const res = await request(app)
      .patch(`/api/services/${serviceId}/toggle`)
      .set('Authorization', `Bearer ${engineerToken}`);
    expect(res.status).toBe(403);
  });

  // 9. Engineer cannot reassign incidents
  test('Engineer POST /api/incidents with assignedTo is forbidden', async function testEngineerCannotReassignIncident() {
    const { adminToken, engineerToken, engineer, admin } = await createTestUsers();

    const serviceRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Incident Service',
        url: 'https://incidentservice.example.com/health',
        severity: 'high',
        owner: engineer._id.toString()
      });
    const serviceId = serviceRes.body.data.service._id;

    await Incident.create({
      title: 'Test incident',
      service: serviceId,
      severity: 'high',
      assignedTo: engineer._id,
      createdBy: admin._id
    });

    const res = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({
        title: 'Reassign attempt',
        service: serviceId,
        severity: 'medium',
        assignedTo: admin._id.toString()
      });
    expect(res.status).toBe(403);
  });

  // 10. Engineer cannot change another engineer's assigned incident status
  test('Engineer PATCH /api/incidents/:id/status on another engineer incident is forbidden', async function testEngineerCannotChangeAssignedIncident() {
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

    const svc = await Service.create({
      name: 'Checkout API',
      url: 'https://checkout.example.com/health',
      severity: 'critical',
      owner: ownerEngineer._id,
      createdBy: admin._id
    });

    await Incident.create({
      title: 'Database timeout',
      service: svc._id,
      severity: 'critical',
      assignedTo: ownerEngineer._id,
      createdBy: admin._id
    });

    const incident = await Incident.findOne({ service: svc._id });

    // Create engineer token for another engineer
    const engineer = await User.create({
      name: 'Other Engineer',
      email: 'other@pulsewatch.dev',
      passwordHash,
      role: 'engineer'
    });
    const engineerToken = authService.signToken(engineer);

    const res = await request(app)
      .patch(`/api/incidents/${incident._id}/status`)
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({ status: 'investigating' });
    expect(res.status).toBe(403);
  });

  // 11. Admin can perform authorized operations
  test('Admin can create, update, and delete services', async function testAdminCanManageServices() {
    const { adminToken, engineer } = await createTestUsers();

    // Create
    const createRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Admin Service',
        url: 'https://admin.service.example.com/health',
        severity: 'medium',
        owner: engineer._id.toString()
      });
    expect(createRes.status).toBe(201);

    const serviceId = createRes.body.data.service._id;

    // Update
    const updateRes = await request(app)
      .patch(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Updated Service' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.service.name).toBe('Updated Service');

    // Delete (should succeed if no incidents)
    const deleteRes = await request(app)
      .delete(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteRes.status).toBe(200);
  });

  // 12. Password hashes are never exposed in user API responses
  test('GET /api/users omits passwordHash', async function testPasswordNotExposed() {
    const { adminToken } = await createTestUsers();

    const res = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.users[0].passwordHash).toBeUndefined();
    expect(res.body.data.users[0].email).toBeUndefined();
    expect(res.body.data.users[0].name).toBeDefined();
    expect(res.body.data.users[0].role).toBeDefined();
  });

  // 13. Unknown or unauthorized payload fields cannot modify protected properties
  test('PATCH /api/services/:id rejects protected fields status, createdBy, isActive, consecutiveFailures', async function testProtectedFieldsRejected() {
    const { adminToken, engineer } = await createTestUsers();

    const createRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'ProtectedTest',
        url: 'https://protected.example.com/health',
        severity: 'medium',
        owner: engineer._id.toString()
      });
    const serviceId = createRes.body.data.service._id;

    const res = await request(app)
      .patch(`/api/services/${serviceId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Updated',
        status: 'up',
        createdBy: engineer._id.toString(),
        isActive: false,
        consecutiveFailures: 99
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  // 14. Unauthenticated users cannot access dashboard analytics
  test('GET /api/stats without JWT returns 401', async function testUnauthorizedDashboard() {
    const res = await request(app).get('/api/stats');
    expect(res.status).toBe(401);
  });
});
