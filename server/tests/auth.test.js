const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const User = require('../src/models/User');
const { requireAdmin } = require('../src/middleware/authMiddleware');
const authService = require('../src/services/authService');

describe('Authentication API', function authSuite() {
  test('POST /api/auth/register creates an engineer user and returns a JWT', async function testRegister() {
    const response = await request(app).post('/api/auth/register').send({
      name: 'Alice Engineer',
      email: 'alice@pulsewatch.dev',
      password: 'password123'
    });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data.token).toBeTruthy();
    expect(response.body.data.user.email).toBe('alice@pulsewatch.dev');
    expect(response.body.data.user.role).toBe('engineer');
    expect(response.body.data.user.passwordHash).toBeUndefined();
  });

  test('POST /api/auth/register ignores role=admin and forces engineer role', async function testPreventAdminRegister() {
    const response = await request(app).post('/api/auth/register').send({
      name: 'Sneaky User',
      email: 'sneaky@pulsewatch.dev',
      password: 'password123',
      role: 'admin'
    });

    expect(response.status).toBe(201);
    expect(response.body.data.user.role).toBe('engineer');

    const savedUser = await User.findOne({ email: 'sneaky@pulsewatch.dev' });
    expect(savedUser.role).toBe('engineer');
  });

  test('POST /api/auth/register rejects duplicate email with 409', async function testDuplicateEmail() {
    await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@pulsewatch.dev',
      password: 'password123'
    });

    const response = await request(app).post('/api/auth/register').send({
      name: 'Alice Two',
      email: 'alice@pulsewatch.dev',
      password: 'password123'
    });

    expect(response.status).toBe(409);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('EMAIL_IN_USE');
  });

  test('POST /api/auth/register returns 400 validation error for short password', async function testValidationError() {
    const response = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: '123'
    });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(response.body.error.details)).toBe(true);
  });

  test('POST /api/auth/login returns JWT for valid credentials', async function testLoginSuccess() {
    await request(app).post('/api/auth/register').send({
      name: 'Bob Engineer',
      email: 'bob@pulsewatch.dev',
      password: 'password123'
    });

    const response = await request(app).post('/api/auth/login').send({
      email: 'bob@pulsewatch.dev',
      password: 'password123'
    });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.token).toBeTruthy();
    expect(response.body.data.user.email).toBe('bob@pulsewatch.dev');
  });

  test('POST /api/auth/login rejects wrong password with 401', async function testLoginWrongPassword() {
    await request(app).post('/api/auth/register').send({
      name: 'Bob Engineer',
      email: 'bob@pulsewatch.dev',
      password: 'password123'
    });

    const response = await request(app).post('/api/auth/login').send({
      email: 'bob@pulsewatch.dev',
      password: 'wrongpassword'
    });

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  test('GET /api/auth/me returns current user when valid Bearer token is provided', async function testGetMeSuccess() {
    const registerRes = await request(app).post('/api/auth/register').send({
      name: 'Carol Engineer',
      email: 'carol@pulsewatch.dev',
      password: 'password123'
    });

    const token = registerRes.body.data.token;
    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.user.email).toBe('carol@pulsewatch.dev');
  });

  test('GET /api/auth/me returns 401 when token is missing', async function testGetMeUnauthorized() {
    const response = await request(app).get('/api/auth/me');

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  test('requireAdmin blocks engineer role with 403 and allows admin role', async function testRequireAdminMiddleware() {
    const passwordHash = await bcrypt.hash('password123', 10);
    const adminUser = await User.create({
      name: 'Admin User',
      email: 'admin@pulsewatch.dev',
      passwordHash,
      role: 'admin'
    });
    const engineerUser = await User.create({
      name: 'Eng User',
      email: 'eng@pulsewatch.dev',
      passwordHash,
      role: 'engineer'
    });

    let capturedError = null;
    requireAdmin({ user: engineerUser }, {}, function nextFn(err) {
      capturedError = err || null;
    });
    expect(capturedError).not.toBeNull();
    expect(capturedError.statusCode).toBe(403);
    expect(capturedError.code).toBe('FORBIDDEN');

    let adminError = 'not-called';
    requireAdmin({ user: adminUser }, {}, function nextFn(err) {
      adminError = err || null;
    });
    expect(adminError).toBeNull();

    const adminToken = authService.signToken(adminUser);
    expect(typeof adminToken).toBe('string');
  });
});
