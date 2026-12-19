const asyncHandler = require('../utils/asyncHandler');
const incidentService = require('../services/incidentService');

// Handles POST /api/incidents to create a manual incident.
// Returns the newly created incident with HTTP 201.
const createIncident = asyncHandler(async function createIncidentHandler(req, res) {
  const incident = await incidentService.createManualIncident(req.body, req.user);

  res.status(201).json({
    success: true,
    data: { incident }
  });
});

// Handles GET /api/incidents to list incidents with filters and pagination.
// Returns incidents and pagination metadata with HTTP 200.
const listIncidents = asyncHandler(async function listIncidentsHandler(req, res) {
  const result = await incidentService.listIncidents(req.query);

  res.status(200).json({
    success: true,
    data: result
  });
});

// Handles GET /api/incidents/:id to fetch a single incident and its timeline.
// Returns the incident details with HTTP 200.
const getIncidentById = asyncHandler(async function getIncidentByIdHandler(req, res) {
  const incident = await incidentService.getIncidentById(req.params.id);

  res.status(200).json({
    success: true,
    data: { incident }
  });
});

// Handles PATCH /api/incidents/:id/status to transition an incident's status.
// Returns the updated incident with HTTP 200.
const updateIncidentStatus = asyncHandler(async function updateIncidentStatusHandler(req, res) {
  const incident = await incidentService.updateIncidentStatus(req.params.id, req.body, req.user);

  res.status(200).json({
    success: true,
    data: { incident }
  });
});

// Handles PATCH /api/incidents/:id/assign to reassign an incident to another user.
// Returns the updated incident with HTTP 200.
const assignIncident = asyncHandler(async function assignIncidentHandler(req, res) {
  const incident = await incidentService.assignIncident(req.params.id, req.body, req.user);

  res.status(200).json({
    success: true,
    data: { incident }
  });
});

// Handles POST /api/incidents/:id/comments to add a timeline comment.
// Returns the updated incident with HTTP 201.
const addIncidentComment = asyncHandler(async function addIncidentCommentHandler(req, res) {
  const incident = await incidentService.addIncidentComment(req.params.id, req.body, req.user);

  res.status(201).json({
    success: true,
    data: { incident }
  });
});

module.exports = {
  createIncident,
  listIncidents,
  getIncidentById,
  updateIncidentStatus,
  assignIncident,
  addIncidentComment
};
