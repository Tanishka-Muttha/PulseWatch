import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import * as servicesApi from '../api/servicesApi';
import * as incidentsApi from '../api/incidentsApi';
import { formatDateTime, getErrorMessage } from '../utils/formatters';
import { StatusBadge } from '../components/common/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/common/StateViews';
import { ResponseTimeChart } from '../components/dashboard/ResponseTimeChart';

// Renders detailed health, uptime strip, response-time chart, check logs, and related incidents.
// Fetches real check history from GET /api/services/:id/checks for the selected range.
export function ServiceDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { refreshKey, markRefreshed } = useOutletContext() || {};

  const [service, setService] = useState(null);
  const [checksData, setChecksData] = useState(null);
  const [relatedIncidents, setRelatedIncidents] = useState([]);
  const [range, setRange] = useState('24h');

  const [isLoading, setIsLoading] = useState(true);
  const [isChecksLoading, setIsChecksLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Loads service metadata and related incidents for the requested service ID.
  // Sets an error state cleanly if the service is missing or the ID is invalid.
  const loadServiceDetails = useCallback(async function fetchDetails() {
    try {
      setErrorMessage('');
      const [svcData, incidentsData] = await Promise.all([
        servicesApi.getService(id),
        incidentsApi.listIncidents({ service: id, limit: 20 })
      ]);
      setService(svcData);
      setRelatedIncidents(incidentsData.incidents || []);

      if (typeof markRefreshed === 'function') {
        markRefreshed();
      }
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Failed to load service details.'));
    } finally {
      setIsLoading(false);
    }
  }, [id, markRefreshed]);

  useEffect(function initDetails() {
    loadServiceDetails();
  }, [loadServiceDetails, refreshKey]);

  useEffect(function loadRangeChecks() {
    let isMounted = true;
    setIsChecksLoading(true);

    servicesApi
      .getServiceChecks(id, range)
      .then((data) => {
        if (isMounted) {
          setChecksData(data);
        }
      })
      .catch(() => {
        if (isMounted) {
          setChecksData(null);
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsChecksLoading(false);
        }
      });

    return function cleanup() {
      isMounted = false;
    };
  }, [id, range, refreshKey]);

  if (isLoading) {
    return <LoadingSkeleton rows={6} height={36} />;
  }

  if (errorMessage || !service) {
    return (
      <div className="card">
        <ErrorState message={errorMessage || 'Service not found'} onRetry={loadServiceDetails} />
      </div>
    );
  }

  const checks = checksData?.checks || [];
  const stripSegments = checks.slice(-40);
  const recentLogs = checksData?.recentChecks || [];

  return (
    <div>
      <div style={{ marginBottom: '14px' }}>
        <Link to="/services" className="btn btn-ghost btn-sm">
          <ArrowLeft size={14} />
          <span>Back to Services</span>
        </Link>
      </div>

      <div className="card" style={{ marginBottom: '20px' }}>
        <div className="page-header-row" style={{ marginBottom: '12px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 600 }}>{service.name}</h2>
              <StatusBadge value={service.status} />
              <StatusBadge value={service.isActive ? 'active' : 'paused'} />
              <StatusBadge value={service.severity} showDot={false} />
            </div>
            <div className="mono text-muted" style={{ marginTop: '6px', fontSize: '13px' }}>
              {service.url}
            </div>
          </div>
        </div>

        <div className="kpi-grid" style={{ marginBottom: 0 }}>
          <div>
            <div className="text-muted" style={{ fontSize: '12px' }}>Owner</div>
            <div style={{ fontWeight: 500, marginTop: '2px' }}>{service.owner?.name || 'Unknown'}</div>
          </div>
          <div>
            <div className="text-muted" style={{ fontSize: '12px' }}>Last Checked</div>
            <div style={{ fontWeight: 500, marginTop: '2px' }}>{formatDateTime(service.lastCheckedAt)}</div>
          </div>
          <div>
            <div className="text-muted" style={{ fontSize: '12px' }}>Uptime ({range})</div>
            <div className="mono" style={{ fontWeight: 600, marginTop: '2px' }}>
              {checksData?.uptimePercentage !== null && checksData?.uptimePercentage !== undefined
                ? `${checksData.uptimePercentage}%`
                : 'N/A'}
            </div>
          </div>
          <div>
            <div className="text-muted" style={{ fontSize: '12px' }}>Avg Response ({range}) /  Consecutive Failures</div>
            <div className="mono" style={{ fontWeight: 600, marginTop: '2px' }}>
              {checksData?.averageResponseTimeMs !== null && checksData?.averageResponseTimeMs !== undefined
                ? `${checksData.averageResponseTimeMs} ms`
                : 'N/A'}{' '}
              / {service.consecutiveFailures}
            </div>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: '20px' }}>
        <div className="card-header">
          <h3 className="card-title">Uptime History Strip ({range})</h3>
          <span className="text-muted" style={{ fontSize: '12px' }}>
            {checksData?.totalChecks ?? 0} total check(s)
          </span>
        </div>

        {stripSegments.length === 0 ? (
          <div className="text-muted" style={{ fontSize: '13px' }}>
            No check segments recorded in this time window.
          </div>
        ) : (
          <div className="uptime-strip" aria-label="Uptime history segments">
            {stripSegments.map((item, idx) => (
              <div
                key={`${item.checkedAt}-${idx}`}
                className={`uptime-segment ${item.isUp ? 'up' : 'down'}`}
                title={`${formatDateTime(item.checkedAt)} — ${item.isUp ? 'UP' : 'DOWN'} (${item.responseTime ?? 0} ms)`}
              />
            ))}
          </div>
        )}
      </div>

      <div style={{ marginBottom: '20px' }}>
        <ResponseTimeChart
          title="Response Time History"
          checks={checks}
          range={range}
          onRangeChange={setRange}
          isLoading={isChecksLoading}
        />
      </div>

      <div className="two-col-equal">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Recent Checks ({range})</h3>
          </div>

          {recentLogs.length === 0 ? (
            <EmptyState title="No checks in this range" description="Wait for the scheduler to ping this URL." />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Result</th>
                    <th>HTTP Code</th>
                    <th>Response Time</th>
                  </tr>
                </thead>
                <tbody>
                  {recentLogs.map((chk, idx) => (
                    <tr key={`${chk.checkedAt}-${idx}`}>
                      <td className="text-muted">{formatDateTime(chk.checkedAt)}</td>
                      <td>
                        <StatusBadge value={chk.isUp ? 'up' : 'down'} />
                      </td>
                      <td className="mono">{chk.statusCode ?? 'N/A'}</td>
                      <td className="mono">
                        {chk.responseTime !== null && chk.responseTime !== undefined
                          ? `${chk.responseTime} ms`
                          : 'N/A'}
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
            <h3 className="card-title">Related Incidents</h3>
          </div>

          {relatedIncidents.length === 0 ? (
            <EmptyState title="No incidents" description="No manual or auto incidents for this service." />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {relatedIncidents.map((inc) => (
                    <tr
                      key={inc._id}
                      className="row-clickable"
                      onClick={() => navigate(`/incidents/${inc._id}`)}
                    >
                      <td style={{ fontWeight: 500 }}>{inc.title}</td>
                      <td>
                        <StatusBadge value={inc.type} showDot={false} />
                      </td>
                      <td>
                        <StatusBadge value={inc.status} />
                      </td>
                      <td className="text-muted">{formatDateTime(inc.createdAt)}</td>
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
