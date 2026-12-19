const asyncHandler = require('../utils/asyncHandler');
const authService = require('../services/authService');

// Handles POST /api/auth/register by creating a new engineer user account.
// Returns the newly created user profile and JWT with HTTP 201.
const register = asyncHandler(async function registerHandler(req, res) {
  const result = await authService.registerUser(req.body);

  res.status(201).json({
    success: true,
    data: result
  });
});

// Handles POST /api/auth/login by verifying credentials and issuing a JWT.
// Returns the authenticated user profile and token with HTTP 200.
const login = asyncHandler(async function loginHandler(req, res) {
  const result = await authService.loginUser(req.body);

  res.status(200).json({
    success: true,
    data: result
  });
});

// Handles GET /api/auth/me by returning the currently authenticated user.
// Allows the frontend to restore session state from a stored JWT.
const getMe = asyncHandler(async function getMeHandler(req, res) {
  res.status(200).json({
    success: true,
    data: {
      user: authService.formatUser(req.user)
    }
  });
});

module.exports = { register, login, getMe };
