import apiClient from './client';

// Sends login credentials to /api/auth/login and returns token + user.
// Used by LoginPage to authenticate an existing user.
export async function login(credentials) {
  const response = await apiClient.post('/auth/login', credentials);
  return response.data.data;
}

// Sends registration details to /api/auth/register and returns token + user.
// Backend always assigns the engineer role regardless of client input.
export async function register(payload) {
  const response = await apiClient.post('/auth/register', payload);
  return response.data.data;
}

// Fetches the currently authenticated user profile from /api/auth/me.
// Restores user state on page reload when a JWT is present.
export async function getMe() {
  const response = await apiClient.get('/auth/me');
  return response.data.data.user;
}
