import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { Pause, Pencil, Play, Plus, Search, Trash2 } from 'lucide-react';
import * as servicesApi from '../api/servicesApi';
import * as usersApi from '../api/usersApi';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { formatDateTime, getErrorMessage } from '../utils/formatters';
import { StatusBadge } from '../components/common/StatusBadge';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/common/StateViews';
import { ServiceFormModal } from '../components/services/ServiceFormModal';

// Renders the monitored services directory with search, filters, and admin CRUD actions.
// Engineers have read-only access to inspect services and check history.
export function ServicesPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();
  const { refreshKey, markRefreshed } = useOutletContext() || {};

  const [services, setServices] = useState([]);
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingService, setEditingService] = useState(null);
  const [deletingService, setDeletingService] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState('');
  const [isDemoToggling, setIsDemoToggling] = useState(false);

const demoEnabled = import.meta.env.DEV ||
  import.meta.env.VITE_ENABLE_DEMO_MODE === 'true';
  // Loads all services and user dropdown options for admin forms.
  // Updates the header refresh timestamp once data is loaded.
  const loadServicesData = useCallback(async function fetchServices() {
    try {
      setErrorMessage('');
      const [servicesList, usersList] = await Promise.all([
        servicesApi.listServices(),
        usersApi.listUsers()
      ]);
      setServices(servicesList);
      setUsers(usersList);

      if (typeof markRefreshed === 'function') {
        markRefreshed();
      }
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to load services.'));
    } finally {
      setIsLoading(false);
    }
  }, [markRefreshed]);

  useEffect(function initServices() {
    loadServicesData();
  }, [loadServicesData, refreshKey]);

  // Saves a newly created or edited service and refreshes the table.
  // Lets ServiceFormModal display any validation error returned by the backend.
  async function handleSaveService(payload) {
    if (editingService) {
      await servicesApi.updateService(editingService._id, payload);
      showToast('Service updated successfully', 'success');
    } else {
      await servicesApi.createService(payload);
      showToast('Service added successfully', 'success');
    }
    await loadServicesData();
  }

  // Toggles a service's isActive flag to pause or resume background pings.
  // Disables the row button while the request is in flight.
  async function handleToggleService(service) {
    setTogglingId(service._id);
    try {
      const updated = await servicesApi.toggleService(service._id);
      setServices((prev) => prev.map((s) => (s._id === updated._id ? updated : s)));
      showToast(
        updated.isActive ? `Resumed monitoring for ${updated.name}` : `Paused monitoring for ${updated.name}`,
        'success'
      );
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to toggle service'), 'error');
    } finally {
      setTogglingId('');
    }
  }

  // Deletes the selected service after confirmation unless linked incidents block it.
  // Shows backend 409 conflict messages in a toast when deletion is blocked.
  async function handleConfirmDelete() {
    if (!deletingService) {
      return;
    }
    setIsDeleting(true);
    try {
      await servicesApi.deleteService(deletingService._id);
      showToast(`Deleted ${deletingService.name}`, 'success');
      setDeletingService(null);
      await loadServicesData();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to delete service'), 'error');
      setDeletingService(null);
    } finally {
      setIsDeleting(false);
    }
  }
    // Switches the demo endpoint between healthy and down.
  // Shows the result and prevents repeated clicks.
  async function handleDemoOutage() {
    setIsDemoToggling(true);

    try {
      const result = await servicesApi.toggleDemoOutage();

      showToast(
        result.simulatedDowntime
          ? 'Simulated outage started (HTTP 503)'
          : 'Demo service restored (HTTP 200)',
        'success'
      );
    } catch (err) {
      showToast(
        getErrorMessage(err, 'Demo toggle failed'),
        'error'
      );
    } finally {
      setIsDemoToggling(false);
    }
  }

  const filteredServices = services.filter((svc) => {
    const query = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !query ||
      svc.name.toLowerCase().includes(query) ||
      svc.url.toLowerCase().includes(query);

    const matchesStatus =
      !statusFilter ||
      (statusFilter === 'paused' ? !svc.isActive : svc.isActive && svc.status === statusFilter);

    const matchesSeverity = !severityFilter || svc.severity === severityFilter;

    return matchesSearch && matchesStatus && matchesSeverity;
  });

  return (
    <div>
      <div className="page-header-row">
        <div>
          <h2 className="page-title">Services</h2>
          <p className="page-subtitle">
            {isAdmin
              ? 'Manage monitored HTTP/HTTPS endpoints, owners, and check status.'
              : 'View monitored endpoints, health status, and uptime history.'}
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setEditingService(null);
              setIsFormOpen(true);
            }}
          >
            <Plus size={15} />
            <span>Add Service</span>
          </button>
        )}
      </div>

            {isAdmin && demoEnabled && (
        <div className="card" style={{ marginBottom: '16px' }}>
          <div className="page-header-row">
            <div>
              <h3>Incident Simulation</h3>
              <p className="text-muted">
                Simulate an outage on the demo endpoint
                to test automatic incident detection and recovery.
              </p>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              disabled={isDemoToggling}
              onClick={handleDemoOutage}
            >
              {isDemoToggling
                ? 'Please wait...'
                : 'Toggle Demo Outage'}
            </button>
          </div>
        </div>
      )}

      <div className="filters-bar">
        <div className="search-input-wrap">
          <Search size={15} />
          <input
            type="text"
            className="input"
            placeholder="Search by service name or URL..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <select
          className="select"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="">All Statuses</option>
          <option value="up">UP</option>
          <option value="down">DOWN</option>
          <option value="unknown">UNKNOWN</option>
          <option value="paused">PAUSED</option>
        </select>

        <select
          className="select"
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          aria-label="Filter by severity"
        >
          <option value="">All Severities</option>
          <option value="low">LOW</option>
          <option value="medium">MEDIUM</option>
          <option value="high">HIGH</option>
          <option value="critical">CRITICAL</option>
        </select>
      </div>

      <div className="card">
        {isLoading ? (
          <LoadingSkeleton rows={5} height={36} />
        ) : errorMessage ? (
          <ErrorState message={errorMessage} onRetry={loadServicesData} />
        ) : filteredServices.length === 0 ? (
          <EmptyState
            title="No matching services"
            description={
              services.length === 0
                ? 'No services have been added yet.'
                : 'Try adjusting your search or filter criteria.'
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>URL</th>
                  <th>Status</th>
                  <th>Severity</th>
                  <th>Owner</th>
                  <th>Last Checked</th>
                  <th>Failures</th>
                  {isAdmin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filteredServices.map((svc) => (
                  <tr key={svc._id}>
                    <td className="cell-nowrap" style={{ fontWeight: 500 }}>
                      <Link to={`/services/${svc._id}`} style={{ color: 'var(--accent)' }}>
                        {svc.name}
                      </Link>
                    </td>
                    <td className="mono text-muted cell-truncate" style={{ fontSize: '12.5px' }}>
                      {svc.url}
                    </td>
                    <td className="cell-nowrap">
                      <StatusBadge value={svc.isActive ? svc.status : 'paused'} />
                    </td>
                    <td className="cell-nowrap">
                      <StatusBadge value={svc.severity} showDot={false} />
                    </td>
                    <td className="cell-nowrap">{svc.owner?.name || 'Unknown'}</td>
                    <td className="text-muted cell-nowrap">{formatDateTime(svc.lastCheckedAt)}</td>
                    <td className="mono cell-nowrap">{svc.consecutiveFailures}</td>
                    {isAdmin && (
                      <td>
                        <div className="table-actions">
                          <button
                            type="button"
                            className="btn btn-sm"
                            title="Edit service"
                            onClick={() => {
                              setEditingService(svc);
                              setIsFormOpen(true);
                            }}
                          >
                            <Pencil size={13} />
                          </button>

                          <button
                            type="button"
                            className="btn btn-sm"
                            title={svc.isActive ? 'Pause monitoring' : 'Resume monitoring'}
                            disabled={togglingId === svc._id}
                            onClick={() => handleToggleService(svc)}
                          >
                            {svc.isActive ? <Pause size={13} /> : <Play size={13} />}
                          </button>

                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            title="Delete service"
                            onClick={() => setDeletingService(svc)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ServiceFormModal
        isOpen={isFormOpen}
        initialService={editingService}
        users={users}
        onClose={() => setIsFormOpen(false)}
        onSubmit={handleSaveService}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingService)}
        title="Delete Service"
        message={`Are you sure you want to delete "${deletingService?.name}"? Services with linked incidents cannot be deleted.`}
        confirmLabel="Delete"
        isSubmitting={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingService(null)}
      />
    </div>
  );
}
