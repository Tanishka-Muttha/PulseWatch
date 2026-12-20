import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { Plus, RotateCcw } from 'lucide-react';
import * as incidentsApi from '../api/incidentsApi';
import * as servicesApi from '../api/servicesApi';
import * as usersApi from '../api/usersApi';
import { useToast } from '../hooks/useToast';
import { formatDateTime, getErrorMessage } from '../utils/formatters';
import { StatusBadge } from '../components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/common/StateViews';
import { CreateIncidentModal } from '../components/incidents/CreateIncidentModal';

// Renders the filterable, backend-paginated incidents table and manual creation modal.
// Allows admins and engineers to inspect, filter, and open incident detail views.
export function IncidentsPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { refreshKey, markRefreshed } = useOutletContext() || {};

  const [incidents, setIncidents] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 0 });
  const [services, setServices] = useState([]);
  const [users, setUsers] = useState([]);

  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [serviceFilter, setServiceFilter] = useState('');
  const [page, setPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  useEffect(function loadDropdownOptions() {
    Promise.all([servicesApi.listServices(), usersApi.listUsers()])
      .then(([svcList, userList]) => {
        setServices(svcList);
        setUsers(userList);
      })
      .catch(() => {
        // Handled when incidents load or modal opens
      });
  }, []);

  // Fetches filtered and paginated incidents from GET /api/incidents.
  // Keeps page state synchronized with backend pagination metadata.
  const loadIncidents = useCallback(async function fetchIncidents() {
    try {
      setErrorMessage('');
      setIsLoading(true);
      const data = await incidentsApi.listIncidents({
        status: statusFilter,
        severity: severityFilter,
        service: serviceFilter,
        page,
        limit: 10
      });
      setIncidents(data.incidents || []);
      setPagination(data.pagination || { total: 0, page: 1, limit: 10, totalPages: 0 });

      if (typeof markRefreshed === 'function') {
        markRefreshed();
      }
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to load incidents.'));
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, severityFilter, serviceFilter, page, markRefreshed]);

  useEffect(function initIncidents() {
    loadIncidents();
  }, [loadIncidents, refreshKey]);

  // Creates a manual incident and resets to page 1 so the new record is visible.
  // Displays a toast confirmation once the backend returns the created incident.
  async function handleCreateIncident(payload) {
    await incidentsApi.createIncident(payload);
    showToast('Manual incident created', 'success');
    if (page !== 1) {
      setPage(1);
    } else {
      await loadIncidents();
    }
  }

  function handleClearFilters() {
    setStatusFilter('');
    setSeverityFilter('');
    setServiceFilter('');
    setPage(1);
  }

  const hasFilters = Boolean(statusFilter || severityFilter || serviceFilter);

  return (
    <div>
      <div className="page-header-row">
        <div>
          <h2 className="page-title">Incidents</h2>
          <p className="page-subtitle">
            Track automated outage detections and manual incident investigations.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setIsCreateOpen(true)}
          disabled={services.length === 0}
        >
          <Plus size={15} />
          <span>Create Incident</span>
        </button>
      </div>

      <div className="filters-bar">
        <select
          className="select"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by status"
        >
          <option value="">All Statuses</option>
          <option value="open">OPEN</option>
          <option value="investigating">INVESTIGATING</option>
          <option value="resolved">RESOLVED</option>
        </select>

        <select
          className="select"
          value={severityFilter}
          onChange={(e) => {
            setSeverityFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by severity"
        >
          <option value="">All Severities</option>
          <option value="low">LOW</option>
          <option value="medium">MEDIUM</option>
          <option value="high">HIGH</option>
          <option value="critical">CRITICAL</option>
        </select>

        <select
          className="select"
          value={serviceFilter}
          onChange={(e) => {
            setServiceFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by service"
        >
          <option value="">All Services</option>
          {services.map((svc) => (
            <option key={svc._id} value={svc._id}>
              {svc.name}
            </option>
          ))}
        </select>

        {hasFilters && (
          <button type="button" className="btn btn-sm" onClick={handleClearFilters}>
            <RotateCcw size={13} />
            <span>Clear Filters</span>
          </button>
        )}
      </div>

      <div className="card">
        {isLoading ? (
          <LoadingSkeleton rows={5} height={36} />
        ) : errorMessage ? (
          <ErrorState message={errorMessage} onRetry={loadIncidents} />
        ) : incidents.length === 0 ? (
          <EmptyState
            title="No incidents found"
            description={
              hasFilters
                ? 'No incidents match the selected filters.'
                : 'No manual or automated incidents have been recorded yet.'
            }
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Service</th>
                    <th>Severity</th>
                    <th>Status</th>
                    <th>Type</th>
                    <th>Assigned To</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {incidents.map((inc) => (
                    <tr
                      key={inc._id}
                      className="row-clickable"
                      onClick={() => navigate(`/incidents/${inc._id}`)}
                    >
                      <td className="cell-truncate" style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{inc.title}</td>
                      <td className="cell-nowrap">{inc.service?.name || 'Deleted Service'}</td>
                      <td className="cell-nowrap">
                        <StatusBadge value={inc.severity} showDot={false} />
                      </td>
                      <td className="cell-nowrap">
                        <StatusBadge value={inc.status} />
                      </td>
                      <td className="cell-nowrap">
                        <StatusBadge value={inc.type} showDot={false} />
                      </td>
                      <td className="text-muted cell-nowrap">{inc.assignedTo?.name || 'Unassigned'}</td>
                      <td className="text-muted cell-nowrap">{formatDateTime(inc.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pagination-bar">
              <span>
                Page {pagination.page} of {Math.max(1, pagination.totalPages)} ({pagination.total} total)
              </span>
              <div className="pagination-buttons">
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <CreateIncidentModal
        isOpen={isCreateOpen}
        services={services}
        users={users}
        onClose={() => setIsCreateOpen(false)}
        onSubmit={handleCreateIncident}
      />
    </div>
  );
}
