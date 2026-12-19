const mongoose = require('mongoose');
const Service = require('../models/Service');
const User = require('../models/User');
const Incident = require('../models/Incident');
const AppError = require('../utils/AppError');

const ALLOWED_SERVICE_FIELDS = ['name', 'url', 'severity', 'owner'];
const VALID_SEVERITIES = ['low', 'medium', 'high', 'critical'];

// Checks that all keys in the request body are in the allowed field list.
// Rejects unknown or protected monitoring fields with HTTP 400.
function rejectDisallowedFields(payload) {
  const keys = Object.keys(payload || {});
  for (let i = 0; i < keys.length; i += 1) {
    if (!ALLOWED_SERVICE_FIELDS.includes(keys[i])) {
      throw new AppError(`Field '${keys[i]}' is not allowed`, 400, 'INVALID_FIELD');
    }
  }
}

// Validates that a URL uses http/https and contains no embedded credentials.
// Prevents malformed URLs or secret-bearing URLs from being stored for monitoring.
function validateServiceUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new AppError('Service URL is required', 400, 'INVALID_URL');
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl.trim());
  } catch (err) {
    throw new AppError('Please provide a valid URL', 400, 'INVALID_URL');
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new AppError('Service URL must use http or https protocol', 400, 'INVALID_URL');
  }

  if (parsedUrl.username || parsedUrl.password) {
    throw new AppError('Service URL must not contain credentials', 400, 'INVALID_URL');
  }

  return rawUrl.trim();
}

// Verifies that the provided owner ID is a valid ObjectId and belongs to an existing user.
// Prevents creating or updating a service with a non-existent owner.
async function verifyOwnerExists(ownerId) {
  if (!mongoose.Types.ObjectId.isValid(ownerId)) {
    throw new AppError('Invalid owner user ID', 400, 'INVALID_ID');
  }

  const user = await User.findById(ownerId);
  if (!user) {
    throw new AppError('Owner user not found', 404, 'USER_NOT_FOUND');
  }

  return user;
}

// Creates a new monitored service after validating fields, URL, owner, and uniqueness.
// Sets createdBy from the authenticated admin and leaves monitoring status at defaults.
async function createService(payload, currentUser) {
  rejectDisallowedFields(payload);

  if (!payload.name || typeof payload.name !== 'string' || payload.name.trim().length < 2) {
    throw new AppError('Service name must be at least 2 characters', 400, 'VALIDATION_ERROR');
  }

  const cleanUrl = validateServiceUrl(payload.url);
  const severity = payload.severity || 'medium';
  if (!VALID_SEVERITIES.includes(severity)) {
    throw new AppError('Severity must be low, medium, high, or critical', 400, 'VALIDATION_ERROR');
  }

  if (!payload.owner) {
    throw new AppError('Service owner is required', 400, 'VALIDATION_ERROR');
  }
  await verifyOwnerExists(payload.owner);

  const existing = await Service.findOne({ url: cleanUrl });
  if (existing) {
    throw new AppError('A service with this URL already exists', 409, 'DUPLICATE_SERVICE_URL');
  }

  const service = await Service.create({
    name: payload.name.trim(),
    url: cleanUrl,
    severity,
    owner: payload.owner,
    createdBy: currentUser._id
  });

  return service.populate('owner', 'name role');
}

// Returns all services sorted by newest first with owner name and role populated.
// Allows engineers and admins to view all monitored services.
async function listServices() {
  return Service.find()
    .populate('owner', 'name role')
    .sort({ createdAt: -1 });
}

// Finds a single service by ID and populates its owner details.
// Throws 400 for invalid ObjectIds and 404 when the service does not exist.
async function getServiceById(serviceId) {
  if (!mongoose.Types.ObjectId.isValid(serviceId)) {
    throw new AppError('Invalid service ID', 400, 'INVALID_ID');
  }

  const service = await Service.findById(serviceId).populate('owner', 'name role');
  if (!service) {
    throw new AppError('Service not found', 404, 'SERVICE_NOT_FOUND');
  }

  return service;
}

// Updates allowed service fields (name, url, severity, owner) for an existing service.
// Rejects monitoring fields, invalid URLs, missing owners, and duplicate URLs.
async function updateService(serviceId, payload) {
  rejectDisallowedFields(payload);

  if (!mongoose.Types.ObjectId.isValid(serviceId)) {
    throw new AppError('Invalid service ID', 400, 'INVALID_ID');
  }

  const service = await Service.findById(serviceId);
  if (!service) {
    throw new AppError('Service not found', 404, 'SERVICE_NOT_FOUND');
  }

  if (payload.name !== undefined) {
    if (typeof payload.name !== 'string' || payload.name.trim().length < 2) {
      throw new AppError('Service name must be at least 2 characters', 400, 'VALIDATION_ERROR');
    }
    service.name = payload.name.trim();
  }

  if (payload.url !== undefined) {
    const cleanUrl = validateServiceUrl(payload.url);
    const duplicate = await Service.findOne({ url: cleanUrl, _id: { $ne: service._id } });
    if (duplicate) {
      throw new AppError('A service with this URL already exists', 409, 'DUPLICATE_SERVICE_URL');
    }
    service.url = cleanUrl;
  }

  if (payload.severity !== undefined) {
    if (!VALID_SEVERITIES.includes(payload.severity)) {
      throw new AppError('Severity must be low, medium, high, or critical', 400, 'VALIDATION_ERROR');
    }
    service.severity = payload.severity;
  }

  if (payload.owner !== undefined) {
    await verifyOwnerExists(payload.owner);
    service.owner = payload.owner;
  }

  await service.save();
  return service.populate('owner', 'name role');
}

// Deletes a service only if it has no linked incidents.
// Preserves historical incident records by blocking deletion with HTTP 409.
async function deleteService(serviceId) {
  if (!mongoose.Types.ObjectId.isValid(serviceId)) {
    throw new AppError('Invalid service ID', 400, 'INVALID_ID');
  }

  const service = await Service.findById(serviceId);
  if (!service) {
    throw new AppError('Service not found', 404, 'SERVICE_NOT_FOUND');
  }

  const hasIncidents = await Incident.exists({ service: service._id });
  if (hasIncidents) {
    throw new AppError(
      'Cannot delete service because it has linked incidents',
      409,
      'SERVICE_HAS_INCIDENTS'
    );
  }

  await service.deleteOne();
  return service;
}

// Toggles a service's isActive flag to pause or resume monitoring.
// Keeps all service configuration and history intact while paused.
async function toggleService(serviceId) {
  if (!mongoose.Types.ObjectId.isValid(serviceId)) {
    throw new AppError('Invalid service ID', 400, 'INVALID_ID');
  }

  const service = await Service.findById(serviceId);
  if (!service) {
    throw new AppError('Service not found', 404, 'SERVICE_NOT_FOUND');
  }

  service.isActive = !service.isActive;
  await service.save();
  return service.populate('owner', 'name role');
}

module.exports = {
  createService,
  listServices,
  getServiceById,
  updateService,
  deleteService,
  toggleService
};
