const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { getEnvConfig } = require('../config/env');

const SALT_ROUNDS = 10;

// Signs a JWT containing the user's id and role using the configured secret.
// Gives clients a stateless token for authenticating subsequent API requests.
function signToken(user) {
  const { jwtSecret, jwtExpiresIn } = getEnvConfig();

  if (!jwtSecret) {
    throw new AppError('JWT secret is not configured', 500, 'CONFIG_ERROR');
  }

  return jwt.sign(
    { id: user._id.toString(), role: user.role },
    jwtSecret,
    { expiresIn: jwtExpiresIn }
  );
}

// Formats a User document into a safe public object without passwordHash.
// Prevents internal database fields from leaking in API responses.
function formatUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt
  };
}

// Registers a new user account with a hashed password and forced engineer role.
// Prevents duplicate email accounts and blocks users from self-assigning admin role.
async function registerUser({ name, email, password }) {
  const normalizedEmail = email.toLowerCase().trim();
  const existingUser = await User.findOne({ email: normalizedEmail });

  if (existingUser) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_IN_USE');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role: 'engineer'
  });

  const token = signToken(user);

  return {
    token,
    user: formatUser(user)
  };
}

// Authenticates an existing user by email and password and issues a JWT.
// Uses a generic invalid-credentials message so attackers cannot probe emails.
async function loginUser({ email, password }) {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const token = signToken(user);

  return {
    token,
    user: formatUser(user)
  };
}

module.exports = {
  signToken,
  formatUser,
  registerUser,
  loginUser
};
