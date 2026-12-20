const mongoose = require('mongoose');
const Incident = require('../models/Incident');
const Service = require('../models/Service');
const User = require('../models/User');
const AppError = require('../utils/AppError');

const ALLOWED_TRANSITIONS = {
  open: ['investigating', 'resolved'],
  investigating: ['resolved'],
  resolved: []
};

// Creates a manual incident linked to an existing service and records its initial timeline entry.
// Only admins may explicitly set assignedTo; engineers default to the service owner.
async function createManualIncident(payload, currentUser) {
  const service = await Service.findById(payload.service);
  if (!service) {
    throw new AppError('Referenced service not found', 404, 'SERVICE_NOT_FOUND');
  }

  let assignedUserId = service.owner;

  if (payload.assignedTo) {
    if (currentUser.role !== 'admin') {
      throw new AppError('Only admins can assign incidents during creation', 403, 'FORBIDDEN');
    }

    const assignee = await User.findById(payload.assignedTo);
    if (!assignee) {
      throw new AppError('Assigned user not found', 404, 'USER_NOT_FOUND');
    }
    assignedUserId = assignee._id;
  }

  const incident = await Incident.create({
    title: payload.title,
    description: payload.description || '',
    service: service._id,
    severity: payload.severity,
    status: 'open',
    type: 'manual',
    assignedTo: assignedUserId,
    createdBy: currentUser._id,
    resolvedAt: null,
    timeline: [
      {
        action: 'created',
        message: 'Manual incident created',
        performedBy: currentUser._id
      }
    ]
  });

  return incident.populate([
    { path: 'service', select: 'name url status' },
    { path: 'assignedTo', select: 'name role' },
    { path: 'createdBy', select: 'name role' },
    { path: 'timeline.performedBy', select: 'name role' }
  ]);
}

// Lists incidents with optional status, severity, and service filters plus pagination.
// Returns matching incidents along with total, page, limit, and totalPages metadata.
async function listIncidents(query) {
  const filter = {};
  if (query.status) {
    filter.status = query.status;
  }
  if (query.severity) {
    filter.severity = query.severity;
  }
  if (query.service) {
    filter.service = query.service;
  }

  const page = query.page || 1;
  const limit = query.limit || 10;
  const skip = (page - 1) * limit;

  const [incidents, total] = await Promise.all([
    Incident.find(filter)
      .populate('service', 'name url status')
      .populate('assignedTo', 'name role')
      .populate('createdBy', 'name role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Incident.countDocuments(filter)
  ]);

  const totalPages = Math.ceil(total / limit);

  return {
    incidents,
    pagination: {
      total,
      page,
      limit,
      totalPages
    }
  };
}

// Fetches a single incident by ID with populated service, assignee, creator, and timeline users.
// Throws 400 for invalid ObjectIds and 404 when the incident does not exist.
async function getIncidentById(incidentId) {
  if (!mongoose.Types.ObjectId.isValid(incidentId)) {
    throw new AppError('Invalid incident ID', 400, 'INVALID_ID');
  }

  const incident = await Incident.findById(incidentId)
    .populate('service', 'name url status')
    .populate('assignedTo', 'name role')
    .populate('createdBy', 'name role')
    .populate('timeline.performedBy', 'name role');

  if (!incident) {
    throw new AppError('Incident not found', 404, 'INCIDENT_NOT_FOUND');
  }

  return incident;
}

// Updates an incident's status after checking permissions and valid state transitions.
// Sets resolvedAt when resolved and appends a status_changed entry to the timeline.
async function updateIncidentStatus(incidentId, payload, currentUser) {
  if (!mongoose.Types.ObjectId.isValid(incidentId)) {
    throw new AppError('Invalid incident ID', 400, 'INVALID_ID');
  }

  const incident = await Incident.findById(incidentId);
  if (!incident) {
    throw new AppError('Incident not found', 404, 'INCIDENT_NOT_FOUND');
  }

  const isAssignee = incident.assignedTo.toString() === currentUser._id.toString();
  if (currentUser.role !== 'admin' && !isAssignee) {
    throw new AppError(
      'Engineers can only update the status of incidents assigned to them',
      403,
      'FORBIDDEN'
    );
  }

  const allowedNext = ALLOWED_TRANSITIONS[incident.status] || [];
  if (!allowedNext.includes(payload.status)) {
    throw new AppError(
      `Invalid status transition from ${incident.status} to ${payload.status}`,
      400,
      'INVALID_STATUS_TRANSITION'
    );
  }

  const previousStatus = incident.status;
  incident.status = payload.status;

  if (payload.status === 'resolved') {
    incident.resolvedAt = new Date();
  }

  const entryMessage =
    payload.message || `Status changed from ${previousStatus} to ${payload.status}`;

  incident.timeline.push({
    action: 'status_changed',
    message: entryMessage,
    performedBy: currentUser._id
  });

  await incident.save();

  return incident.populate([
    { path: 'service', select: 'name url status' },
    { path: 'assignedTo', select: 'name role' },
    { path: 'createdBy', select: 'name role' },
    { path: 'timeline.performedBy', select: 'name role' }
  ]);
}

// Reassigns an incident to a different existing user and records the change in timeline.
// Called by admin-only routes so workload ownership remains controlled.
async function assignIncident(incidentId, payload, currentUser) {
  if (!mongoose.Types.ObjectId.isValid(incidentId)) {
    throw new AppError('Invalid incident ID', 400, 'INVALID_ID');
  }

  const incident = await Incident.findById(incidentId);
  if (!incident) {
    throw new AppError('Incident not found', 404, 'INCIDENT_NOT_FOUND');
  }

  const assignee = await User.findById(payload.assignedTo);
  if (!assignee) {
    throw new AppError('Assigned user not found', 404, 'USER_NOT_FOUND');
  }

  incident.assignedTo = assignee._id;
  incident.timeline.push({
    action: 'assigned',
    message: `Incident assigned to ${assignee.name}`,
    performedBy: currentUser._id
  });

  await incident.save();

  return incident.populate([
    { path: 'service', select: 'name url status' },
    { path: 'assignedTo', select: 'name role' },
    { path: 'createdBy', select: 'name role' },
    { path: 'timeline.performedBy', select: 'name role' }
  ]);
}

// Appends a user comment to an existing incident's timeline.
// Allows admins and engineers to document investigation notes on any incident.
async function addIncidentComment(incidentId, payload, currentUser) {
  if (!mongoose.Types.ObjectId.isValid(incidentId)) {
    throw new AppError('Invalid incident ID', 400, 'INVALID_ID');
  }

  const incident = await Incident.findById(incidentId);
  if (!incident) {
    throw new AppError('Incident not found', 404, 'INCIDENT_NOT_FOUND');
  }

  incident.timeline.push({
    action: 'comment',
    message: payload.message,
    performedBy: currentUser._id
  });

  await incident.save();

  return incident.populate([
    { path: 'service', select: 'name url status' },
    { path: 'assignedTo', select: 'name role' },
    { path: 'createdBy', select: 'name role' },
    { path: 'timeline.performedBy', select: 'name role' }
  ]);
}

// Creates an automatic incident if consecutiveFailures >= 3
// and no unresolved auto incident already exists for the service.
// Assigns to the service owner, uses the service severity,
// sets type to 'auto' and createdBy to null.
// Adds a system-generated timeline entry.
async function openIncidentIfNeeded(service, result) {
  if (service.consecutiveFailures < 3) {
    return null;
  }

  const existingAutoIncident = await Incident.findOne({
    service: service._id,
    type: 'auto',
    status: { $in: ['open', 'investigating'] }
  });

  if (existingAutoIncident) {
    return existingAutoIncident;
  }

  const incident = await Incident.create({
    title: `Auto incident: ${service.name} has been down for ${service.consecutiveFailures} checks`,
    description: 'Automatically created incident when consecutive failures reached 3.',
    service: service._id,
    severity: service.severity,
    status: 'open',
    type: 'auto',
    assignedTo: service.owner,
    createdBy: null,
    resolvedAt: null,
    timeline: [
      {
        action: 'auto_created',
        message: 'Automatic incident created due to consecutive failures reaching 3.',
        performedBy: null
      }
    ]
  });

  return incident.populate([
    { path: 'service', select: 'name url status' },
    { path: 'assignedTo', select: 'name role' },
    { path: 'timeline.performedBy', select: 'name role' }
  ]);
}

// Automatically resolves unresolved auto incidents when the service recovers
// (result.isUp is true). Sets resolvedAt and appends a timeline entry.
// Never resolves manually created incidents (type !== 'auto').
async function resolveIfRecovered(service, result) {
  if (!result.isUp) {
    return null;
  }

  const autoIncident = await Incident.findOne({
    service: service._id,
    type: 'auto',
    status: { $in: ['open', 'investigating'] }
  });

  if (!autoIncident) {
    return null;
  }

  autoIncident.status = 'resolved';
  autoIncident.resolvedAt = new Date();

  autoIncident.timeline.push({
    action: 'auto_resolved',
    message: 'Automatic incident resolved because service came back online.',
    performedBy: null
  });

  await autoIncident.save();

  return autoIncident.populate([
    { path: 'service', select: 'name url status' },
    { path: 'assignedTo', select: 'name role' },
    { path: 'timeline.performedBy', select: 'name role' }
  ]);
}

module.exports = {
  createManualIncident,
  listIncidents,
  getIncidentById,
  updateIncidentStatus,
  assignIncident,
  addIncidentComment,
  openIncidentIfNeeded,
  resolveIfRecovered
};