import axios from 'axios';

const TOKEN_KEY = 'pulsewatch_token';
const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

let onUnauthorizedCallback = null;

// Registers a handler to run when any API request returns HTTP 401.
// Allows AuthContext to clear session state and redirect to login cleanly.
export function setUnauthorizedHandler(callback) {
  onUnauthorizedCallback = callback;
}

// Reads the stored JWT from localStorage.
// Used by the Axios request interceptor and AuthContext session restoration.
export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

// Saves or removes the JWT in localStorage.
// Keeps authentication state persisted across browser refreshes.
export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

const apiClient = axios.create({
  baseURL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json'
  }
});

apiClient.interceptors.request.use(function attachAuthHeader(config) {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  function handleSuccess(response) {
    return response;
  },
  function handleResponseError(error) {
    if (error?.response?.status === 401) {
      const requestUrl = error?.config?.url || '';
      const isAuthEndpoint =
        requestUrl.includes('/auth/login') || requestUrl.includes('/auth/register');

      if (!isAuthEndpoint) {
        setStoredToken(null);
        if (typeof onUnauthorizedCallback === 'function') {
          onUnauthorizedCallback();
        }
      }
    }
    return Promise.reject(error);
  }
);

export default apiClient;
