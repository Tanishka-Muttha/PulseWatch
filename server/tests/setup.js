const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongoServer;

// Starts an in-memory MongoDB instance and connects Mongoose before tests run.
// Isolates tests from any external database and sets a test-only JWT secret.
async function connectTestDB() {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test-only-jwt-secret-key-for-jest';
  process.env.JWT_EXPIRES_IN = '1h';

  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri, {
  serverSelectionTimeoutMS: 5000,
  connectTimeoutMS: 5000,
  bufferCommands: false,
  runtimeAdapters: { os: require('os') }
});
}

// Clears all documents from every collection between test cases.
// Keeps each test independent without restarting the in-memory database.
async function clearTestDB() {
  if (mongoose.connection.readyState !== 1) {
  return;
}
  const collections = mongoose.connection.collections;
  const names = Object.keys(collections);

  for (let i = 0; i < names.length; i += 1) {
    await collections[names[i]].deleteMany({});
  }
}

// Disconnects Mongoose and stops the in-memory MongoDB instance after tests finish.
// Frees memory and prevents Jest from hanging on open database handles.
async function disconnectTestDB() {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
}

beforeAll(async function setupSuite() {
  await connectTestDB();
});

afterEach(async function cleanupSuite() {
  await clearTestDB();
});

afterAll(async function teardownSuite() {
  await disconnectTestDB();
});
