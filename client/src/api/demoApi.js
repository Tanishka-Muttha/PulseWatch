import apiClient from './client';

// Checks the current simulated state of GET /api/demo/flaky in development.
// Returns whether simulated downtime is active or unavailable in production.
export async function getDemoStatus() {
  const response = await apiClient.get('/demo/flaky', {
    validateStatus: (status) => status === 200 || status === 503
  });
  if (response.status === 503) {
    return { simulatedDowntime: true, status: 'down' };
  }
  return response.data.data;
}

// Toggles simulated downtime on GET /api/demo/flaky via POST /api/demo/flaky/toggle (admin only).
// Used in non-production environments to demonstrate automated monitoring and incidents.
export async function toggleDemoDowntime() {
  const response = await apiClient.post('/demo/flaky/toggle');
  return response.data.data;
}
