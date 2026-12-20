import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext, useParams } from 'react-router-dom';
import { ArrowLeft, MessageSquare } from 'lucide-react';
import * as incidentsApi from '../api/incidentsApi';
import * as usersApi from '../api/usersApi';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { formatDateTime, formatDuration, getErrorMessage } from '../utils/formatters';
import { StatusBadge } from '../components/common/StatusBadge';
import { ErrorState, LoadingSkeleton } from '../components/common/StateViews';

const ALLOWED_NEXT_STATUSES = {
  open: ['investigating', 'resolved'],
  investigating: ['resolved'],
  resolved: []
};

const ACTION_LABELS = {
  created: 'Created',
  assigned: 'Reassigned',
  status_changed: 'Status Changed',
  comment: 'Comment',
  auto_created: 'Auto Detected',
  auto_resolved: 'Auto Resolved'
};

// Renders a single incident's metadata, status transitions, reassignment, comments, and timeline.
// Enforces backend permission rules so only admins or assigned engineers see status controls.
export function IncidentDetailsPage() {
  const { id } = useParams();
  const { user, isAdmin } = useAuth();
  const { showToast } = useToast();
  const { refreshKey, markRefreshed } = useOutletContext() || {};

  const [incident, setIncident] = useState(null);
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const [nextStatus, setNextStatus] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const [selectedAssignee, setSelectedAssignee] = useState('');
  const [isAssigning, setIsAssigning] = useState(false);

  const [commentText, setCommentText] = useState('');
  const [isCommenting, setIsCommenting] = useState(false);

  // Fetches incident details and user list for admin reassignment dropdowns.
  // Initializes form controls from the latest incident state.
  const loadIncident = useCallback(async function fetchIncident() {
    try {
      setErrorMessage('');
      const [incData, userList] = await Promise.all([
        incidentsApi.getIncident(id),
        usersApi.listUsers()
      ]);
      setIncident(incData);
      setUsers(userList);

      const allowed = ALLOWED_NEXT_STATUSES[incData.status] || [];
      setNextStatus(allowed[0] || '');
      setSelectedAssignee(incData.assignedTo?._id || '');

      if (typeof markRefreshed === 'function') {
        markRefreshed();
      }
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to load incident details.'));
    } finally {
      setIsLoading(false);
    }
  }, [id, markRefreshed]);

  useEffect(function initIncident() {
    loadIncident();
  }, [loadIncident, refreshKey]);

  // Transitions the incident to a valid next status and updates the timeline.
  // Clears the optional note input after a successful update.
  async function handleStatusSubmit(event) {
    event.preventDefault();
    if (!nextStatus) {
      return;
    }

    setIsUpdatingStatus(true);
    try {
      const payload = { status: nextStatus };
      if (statusNote.trim()) {
        payload.message = statusNote.trim();
      }
      const updated = await incidentsApi.updateIncidentStatus(id, payload);
      setIncident(updated);
      setStatusNote('');
      const allowed = ALLOWED_NEXT_STATUSES[updated.status] || [];
      setNextStatus(allowed[0] || '');
      showToast(`Incident marked as ${updated.status}`, 'success');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update incident status'), 'error');
    } finally {
      setIsUpdatingStatus(false);
    }
  }

  // Reassigns the incident to a different engineer or admin (admin-only action).
  // Refreshes the incident timeline with the new assignment entry.
  async function handleAssignSubmit(event) {
    event.preventDefault();
    if (!selectedAssignee) {
      return;
    }

    setIsAssigning(true);
    try {
      const updated = await incidentsApi.assignIncident(id, selectedAssignee);
      setIncident(updated);
      showToast('Incident reassigned', 'success');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to reassign incident'), 'error');
    } finally {
      setIsAssigning(false);
    }
  }

  // Appends an investigation comment to the incident timeline.
  // Prevents empty comments and disables the submit button while sending.
  async function handleCommentSubmit(event) {
    event.preventDefault();
    if (!commentText.trim()) {
      return;
    }

    setIsCommenting(true);
    try {
      const updated = await incidentsApi.addIncidentComment(id, commentText.trim());
      setIncident(updated);
      setCommentText('');
      showToast('Comment added to timeline', 'success');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to add comment'), 'error');
    } finally {
      setIsCommenting(false);
    }
  }

  if (isLoading) {
    return <LoadingSkeleton rows={6} height={38} />;
  }

  if (errorMessage || !incident) {
    return (
      <div className="card">
        <ErrorState message={errorMessage || 'Incident not found'} onRetry={loadIncident} />
      </div>
    );
  }

  const allowedTransitions = ALLOWED_NEXT_STATUSES[incident.status] || [];
  const isAssignee = incident.assignedTo?._id === user?.id;
  const canUpdateStatus = (isAdmin || isAssignee) && allowedTransitions.length > 0;

  return (
    <div>
      <div style={{ marginBottom: '14px' }}>
        <Link to="/incidents" className="btn btn-ghost btn-sm">
          <ArrowLeft size={14} />
          <span>Back to Incidents</span>
        </Link>
      </div>

      <div className="card" style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '8px' }}>
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>{incident.title}</h2>
          <StatusBadge value={incident.status} />
          <StatusBadge value={incident.severity} showDot={false} />
          <StatusBadge value={incident.type} showDot={false} />
        </div>

        {incident.description && (
          <p style={{ margin: '0 0 16px', color: 'var(--text-secondary)' }}>
            {incident.description}
          </p>
        )}

        <div className="kpi-grid" style={{ marginBottom: 0 }}>
          <div>
            <div className="text-muted" style={{ fontSize: '12px' }}>Related Service</div>
            <div style={{ fontWeight: 500, marginTop: '2px' }}>
              {incident.service ? (
                <Link to={`/services/${incident.service._id}`} style={{ color: 'var(--accent)' }}>
                  {incident.service.name}
                </Link>
              ) : (
                'Deleted Service'
              )}
            </div>
          </div>

          <div>
            <div className="text-muted" style={{ fontSize: '12px' }}>Assigned To</div>
            <div style={{ fontWeight: 500, marginTop: '2px' }}>
              {incident.assignedTo?.name || 'Unassigned'}
            </div>
          </div>

          <div>
            <div className="text-muted" style={{ fontSize: '12px' }}>Created By / At</div>
            <div style={{ fontWeight: 500, marginTop: '2px' }}>
              {incident.createdBy?.name || 'System'} · {formatDateTime(incident.createdAt)}
            </div>
          </div>

          <div>
            <div className="text-muted" style={{ fontSize: '12px' }}>Resolved / Duration</div>
            <div style={{ fontWeight: 500, marginTop: '2px' }}>
              {incident.resolvedAt
                ? `${formatDateTime(incident.resolvedAt)} (${formatDuration(incident.createdAt, incident.resolvedAt)})`
                : 'Unresolved'}
            </div>
          </div>
        </div>
      </div>

      <div className="two-col-grid">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Incident Timeline</h3>
          </div>

          <div className="timeline" style={{ marginBottom: '20px' }}>
            {(incident.timeline || []).map((entry, idx) => (
              <div key={entry._id || idx} className="timeline-item">
                <div className="timeline-dot" />
                <div className="timeline-meta">
                  <strong style={{ color: 'var(--text-primary)' }}>
                    {ACTION_LABELS[entry.action] || entry.action}
                  </strong>{' '}
                  by {entry.performedBy?.name || 'System'} · {formatDateTime(entry.timestamp)}
                </div>
                <div className="timeline-msg">{entry.message}</div>
              </div>
            ))}
          </div>

          <form onSubmit={handleCommentSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="comment-input">
                Add Investigation Comment
              </label>
              <textarea
                id="comment-input"
                className="textarea"
                rows={2}
                placeholder="Share findings, logs checked, or mitigation steps..."
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                required
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={isCommenting || !commentText.trim()}
            >
              <MessageSquare size={14} />
              <span>{isCommenting ? 'Posting...' : 'Post Comment'}</span>
            </button>
          </form>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Status Transition</h3>
            </div>

            {canUpdateStatus ? (
              <form onSubmit={handleStatusSubmit}>
                <div className="form-group">
                  <label className="form-label" htmlFor="next-status">
                    New Status
                  </label>
                  <select
                    id="next-status"
                    className="select"
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value)}
                  >
                    {allowedTransitions.map((st) => (
                      <option key={st} value={st}>
                        {st.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="status-note">
                    Note (optional)
                  </label>
                  <input
                    id="status-note"
                    type="text"
                    className="input"
                    placeholder="Reason for status change..."
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={isUpdatingStatus}
                >
                  {isUpdatingStatus ? 'Updating...' : 'Update Status'}
                </button>
              </form>
            ) : (
              <p className="text-muted" style={{ margin: 0, fontSize: '13px' }}>
                {incident.status === 'resolved'
                  ? 'This incident is resolved. No further status transitions are allowed.'
                  : 'Only admins or the assigned engineer can update this incident status.'}
              </p>
            )}
          </div>

          {isAdmin && (
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Assign Engineer</h3>
              </div>
              <form onSubmit={handleAssignSubmit}>
                <div className="form-group">
                  <label className="form-label" htmlFor="reassign-user">
                    Assigned User
                  </label>
                  <select
                    id="reassign-user"
                    className="select"
                    value={selectedAssignee}
                    onChange={(e) => setSelectedAssignee(e.target.value)}
                  >
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.role})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  className="btn btn-sm"
                  disabled={isAssigning || !selectedAssignee}
                >
                  {isAssigning ? 'Reassigning...' : 'Save Assignment'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
