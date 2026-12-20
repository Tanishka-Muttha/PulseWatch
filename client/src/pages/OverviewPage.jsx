import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  CheckCircle2,
  Clock,
  RefreshCw,
  Server
} from 'lucide-react';
import * as statsApi from '../api/statsApi';
import * as servicesApi from '../api/servicesApi';
import { formatDateTime, getErrorMessage } from '../utils/formatters';
import { StatusBadge } from '../components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/common/StateViews';
import { ResponseTimeChart } from '../components/dashboard/ResponseTimeChart';
import { HealthDistributionChart } from '../components/dashboard/HealthDistributionChart';
import { DemoFlakyControl } from '../components/dashboard/DemoFlakyControl';

const POLL_INTERVAL_MS = 30000;

// Renders the main operations overview with KPIs, charts, service health, and recent incidents.
// Polls backend APIs every 30 seconds and cleans up timers on unmount.
export function OverviewPage() {
  const navigate = useNavigate();
  const { refreshKey, markRefreshed } = useOutletContext() || {};

  const [stats, setStats] = useState(null);
  const [services, setServices] = useState([]);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [range, setRange] = useState('24h');
  const [checks, setChecks] = useState([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isChartLoading, setIsChartLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Loads dashboard stats and service list in parallel without blocking UI transitions.
  // Preserves the currently selected chart service or defaults to the first service.
  const loadOverviewData = useCallback(async function fetchOverview() {
    try {
      setErrorMessage('');
      const [statsData, servicesList] = await Promise.all([
        statsApi.getStats(),
        servicesApi.listServices()
      ]);

      setStats(statsData);
      setServices(servicesList);
      setSelectedServiceId((prev) => {
        if (prev && servicesList.some((s) => s._id === prev)) {
          return prev;
        }
        const firstActive = servicesList.find((s) => s.isActive);
        return firstActive?._id || servicesList[0]?._id || '';
      });

      if (typeof markRefreshed === 'function') {
        markRefreshed();
      }
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to load dashboard overview.'));
    } finally {
      setIsLoading(false);
    }
  }, [markRefreshed]);

  useEffect(function initAndPollOverview() {
    loadOverviewData();

    const intervalId = setInterval(function pollOverview() {
      loadOverviewData();
    }, POLL_INTERVAL_MS);

    return function cleanup() {
      clearInterval(intervalId);
    };
  }, [loadOverviewData, refreshKey]);

  useEffect(function loadSelectedServiceChart() {
    if (!selectedServiceId) {
      setChecks([]);
      return undefined;
    }

    let isMounted = true;
    setIsChartLoading(true);

    servicesApi
      .getServiceChecks(selectedServiceId, range)
      .then((data) => {
        if (isMounted) {
          setChecks(data.checks || []);
        }
      })
      .catch(() => {
        if (isMounted) {
          setChecks([]);
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsChartLoading(false);
        }
      });

    return function cleanup() {
      isMounted = false;
    };
  }, [selectedServiceId, range, refreshKey]);

  if (isLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div className="kpi-grid">
          <LoadingSkeleton rows={2} height={36} />
          <LoadingSkeleton rows={2} height={36} />
          <LoadingSkeleton rows={2} height={36} />
          <LoadingSkeleton rows={2} height={36} />
        </div>
        <LoadingSkeleton rows={6} height={40} />
      </div>
    );
  }

  if (errorMessage && !stats) {
    return (
      <div className="card">
        <ErrorState message={errorMessage} onRetry={loadOverviewData} />
      </div>
    );
  }

  const activeIncidentsCount =
    (stats?.incidents?.open ?? 0) + (stats?.incidents?.investigating ?? 0);

  const serviceLastCheckedMap = {};
  services.forEach((svc) => {
    serviceLastCheckedMap[svc._id] = svc.lastCheckedAt;
  });

  const overallUptime = stats?.uptime?.overallPercentage;
  const avgResponse = stats?.uptime?.averageResponseTimeMs;
  const mttr = stats?.incidents?.mttrMinutes;

  return (
    <div>
      <div className="page-header-row">
        <div>
          <h2 className="page-title">Overview</h2>
          <p className="page-subtitle">
            Real-time service health, 24-hour uptime metrics, and active incident posture.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span className="live-indicator" title="Automatically polls every 30 seconds">
            <span className="live-dot" />
            <span>Auto-sync 30s</span>
          </span>
          <button type="button" className="btn btn-sm" onClick={loadOverviewData}>
            <RefreshCw size={14} />
            <span>Sync Now</span>
          </button>
        </div>
      </div>

      <DemoFlakyControl />

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top">
            <span>Total Services</span>
            <Server size={16} color="var(--accent)" />
          </div>
          <div className="kpi-value">{stats?.services?.total ?? 0}</div>
          <div className="kpi-sub">
            {stats?.services?.active ?? 0} active, {stats?.services?.paused ?? 0} paused
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Overall Uptime (24h)</span>
            <CheckCircle2
              size={16}
              color={
                overallUptime === null || overallUptime === undefined
                  ? 'var(--text-secondary)'
                  : overallUptime >= 99
                  ? 'var(--success)'
                  : overallUptime >= 95
                  ? 'var(--warning)'
                  : 'var(--danger)'
              }
            />
          </div>
          <div className="kpi-value">
            {overallUptime !== null && overallUptime !== undefined ? `${overallUptime}%` : 'N/A'}
          </div>
          <div className="kpi-sub">
            {stats?.services?.up ?? 0} up, {stats?.services?.down ?? 0} down
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Avg Response Time (24h)</span>
            <Activity size={16} color="var(--accent)" />
          </div>
          <div className="kpi-value">
            {avgResponse !== null && avgResponse !== undefined ? `${avgResponse} ms` : 'N/A'}
          </div>
          <div className="kpi-sub">Across all active checks in last 24h</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Active Incidents</span>
            <AlertOctagon
              size={16}
              color={activeIncidentsCount > 0 ? 'var(--danger)' : 'var(--success)'}
            />
          </div>
          <div
            className="kpi-value"
            style={{ color: activeIncidentsCount > 0 ? 'var(--danger)' : 'var(--text-primary)' }}
          >
            {activeIncidentsCount}
          </div>
          <div className="kpi-sub">
            {stats?.incidents?.open ?? 0} open, {stats?.incidents?.investigating ?? 0} investigating
          </div>
        </div>
      </div>

      <div className="two-col-grid">
        <ResponseTimeChart
          checks={checks}
          range={range}
          onRangeChange={setRange}
          services={services}
          selectedServiceId={selectedServiceId}
          onServiceChange={setSelectedServiceId}
          isLoading={isChartLoading}
        />

        <HealthDistributionChart summary={stats?.services} />
      </div>

      <div className="kpi-grid-3">
        <div className="kpi-card">
          <div className="kpi-top">
            <span>Mean Time To Resolve (MTTR)</span>
            <Clock size={15} color="var(--accent)" />
          </div>
          <div className="kpi-value">
            {mttr !== null && mttr !== undefined ? `${mttr} min` : 'N/A'}
          </div>
          <div className="kpi-sub">Average across resolved incidents</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Resolved Incidents</span>
            <CheckCircle2 size={15} color="var(--success)" />
          </div>
          <div className="kpi-value">{stats?.incidents?.resolved ?? 0}</div>
          <div className="kpi-sub">Total closed incidents</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Investigating Incidents</span>
            <AlertOctagon size={15} color="var(--warning)" />
          </div>
          <div className="kpi-value">{stats?.incidents?.investigating ?? 0}</div>
          <div className="kpi-sub">Currently being triaged</div>
        </div>
      </div>

      <div className="two-col-equal">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Service Health</h3>
            <Link to="/services" className="btn btn-ghost btn-sm">
              View All
            </Link>
          </div>

          {!stats?.uptime?.perService?.length ? (
            <EmptyState
              title="No services yet"
              description="Services added by an admin will appear here with live uptime."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Service</th>
                    <th>Status</th>
                    <th>24h Uptime</th>
                    <th>Last Checked</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {stats.uptime.perService.map((svc) => (
                    <tr key={svc.serviceId}>
                      <td className="cell-nowrap" style={{ fontWeight: 500 }}>{svc.name}</td>
                      <td className="cell-nowrap">
                        <StatusBadge value={svc.isActive ? svc.status : 'paused'} />
                      </td>
                      <td className="mono cell-nowrap">
                        {svc.uptimePercentage !== null && svc.uptimePercentage !== undefined
                          ? `${svc.uptimePercentage}%`
                          : 'N/A'}
                      </td>
                      <td className="text-muted cell-nowrap">
                        {formatDateTime(serviceLastCheckedMap[svc.serviceId])}
                      </td>
                      <td className="cell-nowrap">
                        <Link
                          to={`/services/${svc.serviceId}`}
                          className="btn btn-ghost btn-sm"
                        >
                          Details
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Recent Incidents</h3>
            <Link to="/incidents" className="btn btn-ghost btn-sm">
              View All
            </Link>
          </div>

          {!stats?.recentIncidents?.length ? (
            <EmptyState
              title="No incidents recorded"
              description="Manual and automated incidents will appear here."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Severity</th>
                    <th>Status</th>
                    <th>Assigned</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.recentIncidents.map((inc) => (
                    <tr
                      key={inc._id}
                      className="row-clickable"
                      onClick={() => navigate(`/incidents/${inc._id}`)}
                    >
                      <td className="cell-truncate" style={{ fontWeight: 500 }}>{inc.title}</td>
                      <td className="cell-nowrap">
                        <StatusBadge value={inc.severity} showDot={false} />
                      </td>
                      <td className="cell-nowrap">
                        <StatusBadge value={inc.status} />
                      </td>
                      <td className="text-muted cell-nowrap">{inc.assignedTo?.name || 'Unassigned'}</td>
                      <td className="text-muted cell-nowrap">{formatDateTime(inc.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
