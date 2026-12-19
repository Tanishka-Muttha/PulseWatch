const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { getEnvConfig } = require('../config/env');

// Verifies the Bearer JWT from the Authorization header and loads the user.
// Protects private routes by attaching req.user or rejecting unauthenticated requests.
const protect = asyncHandler(async function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization || '';

  if (!authHeader.startsWith('Bearer ')) {
    return next(new AppError('Authentication token is required', 401, 'UNAUTHORIZED'));
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return next(new AppError('Authentication token is required', 401, 'UNAUTHORIZED'));
  }

  const { jwtSecret } = getEnvConfig();
  if (!jwtSecret) {
    return next(new AppError('JWT secret is not configured', 500, 'CONFIG_ERROR'));
  }

  const decoded = jwt.verify(token, jwtSecret);
  const user = await User.findById(decoded.id);

  if (!user) {
    return next(new AppError('User belonging to this token no longer exists', 401, 'UNAUTHORIZED'));
  }

  req.user = user;
  return next();
});

// Checks that the authenticated user has the admin role.
// Restricts privileged endpoints so engineers cannot perform admin-only actions.
function requireAdmin(req, res, next) {
  if (!req.user) {
    return next(new AppError('Authentication is required', 401, 'UNAUTHORIZED'));
  }

  if (req.user.role !== 'admin') {
    return next(new AppError('Admin role is required for this action', 403, 'FORBIDDEN'));
  }

  return next();
}

module.exports = { protect, requireAdmin };
