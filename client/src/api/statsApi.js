import apiClient from './client';

// Fetches aggregated dashboard analytics from GET /api/stats.
// Powers the Overview page KPIs, health distribution, and recent incidents.
export async function getStats() {
  const response = await apiClient.get('/stats');
  return response.data.data;
}
