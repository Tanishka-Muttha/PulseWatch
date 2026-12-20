import { createContext, useCallback, useEffect, useState } from 'react';
import * as authApi from '../api/authApi';
import {
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler
} from '../api/client';

export const AuthContext = createContext(null);

// Provides authentication state, session restoration, login, register, and logout.
// Keeps user permissions and JWT lifecycle centralized across the React app.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Clears stored token and user state on logout or unauthorized response.
  // Ensures protected routes immediately redirect to the login page.
  const logout = useCallback(function handleLogout() {
    setStoredToken(null);
    setUser(null);
  }, []);

  useEffect(function registerUnauthorizedAndRestore() {
    setUnauthorizedHandler(logout);

    // Restores the logged-in user session from /api/auth/me if a token exists.
    // Avoids flashing the login screen on reload for valid sessions.
    async function restoreSession() {
      const token = getStoredToken();
      if (!token) {
        setIsLoading(false);
        return;
      }

      try {
        const currentUser = await authApi.getMe();
        setUser(currentUser);
      } catch (err) {
        setStoredToken(null);
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    }

    restoreSession();

    return function cleanup() {
      setUnauthorizedHandler(null);
    };
  }, [logout]);

  // Authenticates a user with email and password and saves the returned JWT.
  // Updates AuthContext user state so the app navigates to the dashboard.
  async function login(credentials) {
    const data = await authApi.login(credentials);
    setStoredToken(data.token);
    setUser(data.user);
    return data.user;
  }

  // Registers a new engineer account and saves the returned JWT.
  // Updates AuthContext user state immediately upon successful signup.
  async function register(payload) {
    const data = await authApi.register(payload);
    setStoredToken(data.token);
    setUser(data.user);
    return data.user;
  }

  const value = {
    user,
    isAuthenticated: Boolean(user),
    isAdmin: user?.role === 'admin',
    isLoading,
    login,
    register,
    logout
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
