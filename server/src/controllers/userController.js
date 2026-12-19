const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');

// Handles GET /api/users to return minimal user records for dropdowns.
// Exposes only id, name, and role so emails and password hashes stay private.
const listUsers = asyncHandler(async function listUsersHandler(req, res) {
  const users = await User.find()
    .select('_id name role')
    .sort({ name: 1 });

  const formattedUsers = users.map(function formatMinimalUser(user) {
    return {
      id: user._id.toString(),
      name: user.name,
      role: user.role
    };
  });

  res.status(200).json({
    success: true,
    data: { users: formattedUsers }
  });
});

module.exports = { listUsers };
