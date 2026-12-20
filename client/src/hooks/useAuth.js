import { useContext } from 'react';
import { AuthContext } from '../context/AuthContext';

// Returns authentication state and actions from AuthContext.
// Throws an explicit error if used outside AuthProvider.
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return context;
}
