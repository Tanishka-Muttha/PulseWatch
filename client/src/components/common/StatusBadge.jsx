const VARIANT_MAP = {
  up: 'success',
  active: 'success',
  resolved: 'success',
  down: 'danger',
  critical: 'danger',
  open: 'danger',
  high: 'warning',
  investigating: 'warning',
  paused: 'muted',
  unknown: 'muted',
  medium: 'accent',
  low: 'muted',
  auto: 'accent',
  manual: 'muted'
};

// Renders a consistent status or severity pill badge with an optional indicator dot.
// Keeps color semantics uniform across tables, cards, and detail pages.
export function StatusBadge({ value, showDot = true }) {
  const normalized = String(value || 'unknown').toLowerCase();
  const variant = VARIANT_MAP[normalized] || 'muted';

  return (
    <span className={`badge badge-${variant}`}>
      {showDot && <span className="badge-dot" />}
      <span>{normalized}</span>
    </span>
  );
}
