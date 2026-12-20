import { Link } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';

// Renders a friendly 404 screen for unknown frontend routes.
// Guides users back to the Overview dashboard cleanly.
export function NotFoundPage() {
  return (
    <div className="auth-page">
      <div className="auth-card" style={{ textAlign: 'center' }}>
        <AlertCircle size={32} color="var(--warning)" style={{ marginBottom: '10px' }} />
        <h1 className="auth-title">Page not found</h1>
        <p className="auth-subtitle">
          The page you requested does not exist or may have moved.
        </p>
        <Link to="/" className="btn btn-primary">
          Return to Overview
        </Link>
      </div>
    </div>
  );
}
