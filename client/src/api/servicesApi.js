import apiClient from './client';

// Fetches all monitored services from GET /api/services.
// Used by the Services page, Overview table, and dropdown selectors.
export async function listServices() {
  const response = await apiClient.get('/services');
  return response.data.data.services;
}

// Fetches a single service by ID from GET /api/services/:id.
// Used by the Service Details page.
export async function getService(id) {
  const response = await apiClient.get(`/services/${id}`);
  return response.data.data.service;
}

// Creates a new service via POST /api/services (admin only).
// Returns the newly created service document.
export async function createService(payload) {
  const response = await apiClient.post('/services', payload);
  return response.data.data.service;
}

// Updates allowed fields on an existing service via PATCH /api/services/:id (admin only).
// Returns the updated service document.
export async function updateService(id, payload) {
  const response = await apiClient.patch(`/services/${id}`, payload);
  return response.data.data.service;
}

// Deletes a service via DELETE /api/services/:id (admin only).
// Fails with 409 if the service has linked incidents.
export async function deleteService(id) {
  const response = await apiClient.delete(`/services/${id}`);
  return response.data.data;
}

// Pauses or resumes monitoring for a service via PATCH /api/services/:id/toggle (admin only).
// Returns the updated service with its new isActive flag.
export async function toggleService(id) {
  const response = await apiClient.patch(`/services/${id}/toggle`);
  return response.data.data.service;
}

// Fetches check history and uptime metrics for a service within a time range.
// Supports 1h, 6h, 24h (default), and 7d ranges.
export async function getServiceChecks(id, range = '24h') {
  const response = await apiClient.get(`/services/${id}/checks`, {
    params: { range }
  });
  return response.data.data;
}

// Toggles simulated downtime on the demo endpoint.
// Allows admins to test automatic incident management.
export async function toggleDemoOutage() {
  const response = await apiClient.post('/demo/flaky/toggle');
  return response.data.data;
}
