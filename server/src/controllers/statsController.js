const asyncHandler = require('../utils/asyncHandler');
const statsService = require('../services/statsService');

// Handles GET /api/stats to return dashboard KPIs, uptime, MTTR, and recent incidents.
// Allows authenticated admins and engineers to load the main operations overview.
const getDashboardStats = asyncHandler(async function getDashboardStatsHandler(req, res) {
  const stats = await statsService.getDashboardStats();

  res.status(200).json({
    success: true,
    data: stats
  });
});

module.exports = { getDashboardStats };
