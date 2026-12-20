import apiClient from './client';

// Fetches minimal user records (id, name, role) from GET /api/users.
// Used to populate owner and incident assignment dropdowns.
export async function listUsers() {
  const response = await apiClient.get('/users');
  return response.data.data.users;
}
