import apiClient from './client';

// Fetches paginated and filtered incidents from GET /api/incidents.
// Returns both the incidents array and pagination metadata.
export async function listIncidents(params = {}) {
  const cleanParams = {};
  Object.keys(params).forEach((key) => {
    if (params[key] !== '' && params[key] !== undefined && params[key] !== null) {
      cleanParams[key] = params[key];
    }
  });
  const response = await apiClient.get('/incidents', { params: cleanParams });
  return response.data.data;
}

// Fetches a single incident and its timeline from GET /api/incidents/:id.
// Used by the Incident Details page.
export async function getIncident(id) {
  const response = await apiClient.get(`/incidents/${id}`);
  return response.data.data.incident;
}

// Creates a manual incident via POST /api/incidents.
// Returns the newly created incident document.
export async function createIncident(payload) {
  const response = await apiClient.post('/incidents', payload);
  return response.data.data.incident;
}

// Transitions an incident's status via PATCH /api/incidents/:id/status.
// Returns the updated incident with the new timeline entry.
export async function updateIncidentStatus(id, payload) {
  const response = await apiClient.patch(`/incidents/${id}/status`, payload);
  return response.data.data.incident;
}

// Reassigns an incident to another user via PATCH /api/incidents/:id/assign (admin only).
// Returns the updated incident with the assignment timeline entry.
export async function assignIncident(id, assignedTo) {
  const response = await apiClient.patch(`/incidents/${id}/assign`, { assignedTo });
  return response.data.data.incident;
}

// Appends a comment to an incident's timeline via POST /api/incidents/:id/comments.
// Returns the updated incident document.
export async function addIncidentComment(id, message) {
  const response = await apiClient.post(`/incidents/${id}/comments`, { message });
  return response.data.data.incident;
}
