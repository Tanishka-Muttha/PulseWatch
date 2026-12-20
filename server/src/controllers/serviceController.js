const asyncHandler = require('../utils/asyncHandler');
const serviceService = require('../services/serviceService');
const statsService = require('../services/statsService');

// Handles POST /api/services to create a new monitored service.
// Returns the created service document with HTTP 201.
const createService = asyncHandler(async function createServiceHandler(req, res) {
  const service = await serviceService.createService(req.body, req.user);

  res.status(201).json({
    success: true,
    data: { service }
  });
});

// Handles GET /api/services to return all monitored services.
// Returns the list of services with HTTP 200.
const listServices = asyncHandler(async function listServicesHandler(req, res) {
  const services = await serviceService.listServices();

  res.status(200).json({
    success: true,
    data: { services }
  });
});

// Handles GET /api/services/:id to return a single service by ID.
// Returns the matching service with HTTP 200.
const getServiceById = asyncHandler(async function getServiceByIdHandler(req, res) {
  const service = await serviceService.getServiceById(req.params.id);

  res.status(200).json({
    success: true,
    data: { service }
  });
});

// Handles PATCH /api/services/:id to update allowed service fields.
// Returns the updated service with HTTP 200.
const updateService = asyncHandler(async function updateServiceHandler(req, res) {
  const service = await serviceService.updateService(req.params.id, req.body);

  res.status(200).json({
    success: true,
    data: { service }
  });
});

// Handles DELETE /api/services/:id to remove a service with no linked incidents.
// Returns a confirmation message with HTTP 200.
const deleteService = asyncHandler(async function deleteServiceHandler(req, res) {
  await serviceService.deleteService(req.params.id);

  res.status(200).json({
    success: true,
    data: { message: 'Service deleted successfully' }
  });
});

// Handles PATCH /api/services/:id/toggle to pause or resume monitoring.
// Returns the updated service with its new isActive state.
const toggleService = asyncHandler(async function toggleServiceHandler(req, res) {
  const service = await serviceService.toggleService(req.params.id);

  res.status(200).json({
    success: true,
    data: { service }
  });
});

// Handles GET /api/services/:id/checks to return check history and uptime for a range.
// Supports 1h, 6h, 24h (default), and 7d ranges with time bucketing for charts.
const getServiceChecks = asyncHandler(async function getServiceChecksHandler(req, res) {
  const result = await statsService.getServiceChecks(req.params.id, req.query.range);

  res.status(200).json({
    success: true,
    data: result
  });
});

module.exports = {
  createService,
  listServices,
  getServiceById,
  updateService,
  deleteService,
  toggleService,
  getServiceChecks
};
