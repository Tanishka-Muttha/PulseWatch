// Extracts a readable error message from an Axios error or fallback string.
// Keeps API error notifications consistent across all forms and pages.
export function getErrorMessage(error, fallback = 'Something went wrong') {
  if (error?.response?.data?.error?.details?.length) {
    return error.response.data.error.details.join(', ');
  }
  if (error?.response?.data?.error?.message) {
    return error.response.data.error.message;
  }
  if (error?.message) {
    return error.message;
  }
  return fallback;
}

// Formats an ISO date string into a concise local timestamp.
// Returns 'Never' when the timestamp is null or invalid.
export function formatDateTime(value) {
  if (!value) {
    return 'Never';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'N/A';
  }
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

// Formats a timestamp into short HH:MM format for chart axes.
// Keeps Recharts X-axis labels compact and readable.
export function formatChartTime(value, range) {
  if (!value) {
    return '';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  if (range === '7d') {
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// Computes human-readable resolution duration between two timestamps.
// Returns 'N/A' when either timestamp is missing.
export function formatDuration(start, end) {
  if (!start || !end) {
    return 'N/A';
  }
  const diffMs = new Date(end).getTime() - new Date(start).getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) {
    return 'N/A';
  }
  const totalMinutes = Math.round(diffMs / 60000);
  if (totalMinutes < 60) {
    return `${totalMinutes}m`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${hours}h ${mins}m`;
}

// Returns up to two uppercase initials from a user's display name.
// Used in the sidebar and header user profile badges.
export function getInitials(name) {
  if (!name || typeof name !== 'string') {
    return 'U';
  }
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
