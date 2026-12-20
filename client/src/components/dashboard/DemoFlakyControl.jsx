import { useEffect, useState } from 'react';
import { FlaskConical } from 'lucide-react';
import * as demoApi from '../../api/demoApi';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { getErrorMessage } from '../../utils/formatters';
import { StatusBadge } from '../common/StatusBadge';

// Renders a development-only admin toggle for /api/demo/flaky to simulate outages.
// Automatically hidden in production builds and for non-admin users.
export function DemoFlakyControl() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();

  const [isDown, setIsDown] = useState(null);
  const [isToggling, setIsToggling] = useState(false);

  useEffect(function loadDemoState() {
    if (!import.meta.env.DEV || !isAdmin) {
      return undefined;
    }

    let isMounted = true;
    demoApi
      .getDemoStatus()
      .then((data) => {
        if (isMounted) {
          setIsDown(Boolean(data.simulatedDowntime));
        }
      })
      .catch(() => {
        if (isMounted) {
          setIsDown(null);
        }
      });

    return function cleanup() {
      isMounted = false;
    };
  }, [isAdmin]);

  if (!import.meta.env.DEV || !isAdmin || isDown === null) {
    return null;
  }

  // Calls POST /api/demo/flaky/toggle so the scheduler observes real 503 or 200 responses.
  // Never fabricates monitoring data; waits for the next cron cycle to update services.
  async function handleToggle() {
    setIsToggling(true);
    try {
      const result = await demoApi.toggleDemoDowntime();
      setIsDown(Boolean(result.simulatedDowntime));
      showToast(
        result.simulatedDowntime
          ? 'Demo endpoint set to simulated 503 outage'
          : 'Demo endpoint restored to 200 healthy',
        'success'
      );
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to toggle demo endpoint'), 'error');
    } finally {
      setIsToggling(false);
    }
  }

  return (
    <div
      className="card"
      style={{
        marginBottom: '20px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px',
        borderColor: 'rgba(20, 184, 166, 0.35)'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <FlaskConical size={18} color="var(--accent)" />
        <div>
          <div style={{ fontWeight: 600, fontSize: '13px' }}>
            Development Demo Control (<span className="mono">/api/demo/flaky</span>)
          </div>
          <div className="text-muted" style={{ fontSize: '12px' }}>
            Toggle simulated HTTP 503 downtime to test 1-minute scheduler checks and auto-incidents.
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <StatusBadge value={isDown ? 'down' : 'up'} />
        <button
          type="button"
          className={`btn btn-sm ${isDown ? 'btn-primary' : 'btn-danger'}`}
          onClick={handleToggle}
          disabled={isToggling}
        >
          {isToggling
            ? 'Updating...'
            : isDown
            ? 'Restore Demo Endpoint'
            : 'Simulate Downtime'}
        </button>
      </div>
    </div>
  );
}
