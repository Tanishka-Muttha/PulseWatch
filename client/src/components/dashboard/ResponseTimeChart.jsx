import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { formatChartTime } from '../../utils/formatters';
import { EmptyState, LoadingSkeleton } from '../common/StateViews';

const RANGES = ['1h', '6h', '24h', '7d'];

// Renders a Recharts area chart of service response times over the selected range.
// Supports an optional service selector dropdown when used on the Overview dashboard.
export function ResponseTimeChart({
  title = 'Response Time (ms)',
  checks = [],
  range,
  onRangeChange,
  services,
  selectedServiceId,
  onServiceChange,
  isLoading
}) {
  const chartData = checks.map((item) => ({
    timeLabel: formatChartTime(item.checkedAt, range),
    responseTime: item.responseTime ?? 0,
    statusCode: item.statusCode,
    isUp: item.isUp
  }));

  return (
    <div className="card">
      <div className="card-header" style={{ flexWrap: 'wrap' }}>
        <h3 className="card-title">{title}</h3>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {Array.isArray(services) && services.length > 0 && (
            <select
              className="select"
              style={{ width: 'auto', minWidth: '160px', padding: '5px 8px', fontSize: '12px' }}
              value={selectedServiceId || ''}
              onChange={(e) => onServiceChange(e.target.value)}
              aria-label="Select service for response time chart"
            >
              {services.map((svc) => (
                <option key={svc._id} value={svc._id}>
                  {svc.name}
                </option>
              ))}
            </select>
          )}

          <div className="range-tabs" role="tablist" aria-label="Time range">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                role="tab"
                aria-selected={range === r}
                className={`range-tab ${range === r ? 'active' : ''}`}
                onClick={() => onRangeChange(r)}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={6} height={32} />
      ) : chartData.length === 0 ? (
        <EmptyState
          title="No check data in this range"
          description="Checks appear automatically once the monitoring scheduler pings this service."
        />
      ) : (
        <div style={{ width: '100%', height: 250 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#1F2933" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="timeLabel"
                stroke="#A3B3C6"
                fontSize={11}
                tickLine={false}
                minTickGap={32}
                interval="preserveStartEnd"
                axisLine={{ stroke: '#1F2933' }}
              />
              <YAxis
                stroke="#A3B3C6"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                unit="ms"
                width={56}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0F141B',
                  border: '1px solid #1F2933',
                  borderRadius: '6px',
                  fontSize: '12px',
                  color: '#E5E7EB'
                }}
                formatter={(value, _name, item) => {
                  const statusText = item?.payload?.isUp ? 'UP' : 'DOWN';
                  const codeText = item?.payload?.statusCode ? `HTTP ${item.payload.statusCode}` : 'No HTTP code';
                  return [`${value} ms (${statusText} · ${codeText})`, 'Response Time'];
                }}
              />
              <Area
                type="monotone"
                dataKey="responseTime"
                stroke="#14B8A6"
                strokeWidth={2}
                fill="#14B8A6"
                fillOpacity={0.14}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
