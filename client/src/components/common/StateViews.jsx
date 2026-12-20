import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react';

// Renders a placeholder skeleton block while API data is loading.
// Prevents layout shift and communicates active loading state cleanly.
export function LoadingSkeleton({ rows = 4, height = 20 }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="skeleton" style={{ height: `${height}px`, width: '100%' }} />
      ))}
    </div>
  );
}

// Renders a clean empty state with an optional action button.
// Explains why a list or chart has no data without showing fake placeholders.
export function EmptyState({ title, description, action }) {
  return (
    <div className="empty-state">
      <Inbox size={28} />
      <h4>{title}</h4>
      {description && <p style={{ margin: 0, maxWidth: '380px' }}>{description}</p>}
      {action}
    </div>
  );
}

// Renders an error state with a retry callback button.
// Allows users to recover from transient API failures without reloading the page.
export function ErrorState({ title = 'Unable to load data', message, onRetry }) {
  return (
    <div className="error-state">
      <AlertTriangle size={28} color="var(--danger)" />
      <h4>{title}</h4>
      {message && <p style={{ margin: 0, maxWidth: '420px' }}>{message}</p>}
      {onRetry && (
        <button type="button" className="btn btn-sm" onClick={onRetry}>
          <RefreshCw size={14} />
          Retry
        </button>
      )}
    </div>
  );
}
