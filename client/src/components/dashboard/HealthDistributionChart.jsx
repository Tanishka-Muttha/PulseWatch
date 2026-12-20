import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { EmptyState } from '../common/StateViews';

// Renders a Recharts donut chart showing UP, DOWN, UNKNOWN, and PAUSED service counts.
// Gives operators an immediate visual breakdown of fleet health.
export function HealthDistributionChart({ summary }) {
  const pausedCount = summary?.paused ?? 0;
  const upCount = summary?.up ?? 0;
  const downCount = summary?.down ?? 0;
  const unknownCount = summary?.unknown ?? 0;
  const total = summary?.total ?? 0;

  const segments = [
    { name: 'UP', value: upCount, color: '#22C55E' },
    { name: 'DOWN', value: downCount, color: '#EF4444' },
    { name: 'UNKNOWN', value: unknownCount, color: '#F59E0B' },
    { name: 'PAUSED', value: pausedCount, color: '#94A3B8' }
  ];

  const nonZeroSegments = segments.filter((item) => item.value > 0);

  return (
    <div className="card">
      <div className="card-header">
        <h3 className="card-title">Service Health Distribution</h3>
      </div>

      {total === 0 ? (
        <EmptyState
          title="No services registered"
          description="Add a service to see live health distribution."
        />
      ) : (
        <>
          <div style={{ position: 'relative', width: '100%', height: 200 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={nonZeroSegments}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={56}
                  outerRadius={80}
                  paddingAngle={2}
                  isAnimationActive={false}
                >
                  {nonZeroSegments.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} stroke="#121820" strokeWidth={2} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F141B',
                    border: '1px solid #1F2933',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#E5E7EB'
                  }}
                />
              </PieChart>
            </ResponsiveContainer>

            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none'
              }}
            >
              <span className="mono" style={{ fontSize: '22px', fontWeight: 600, lineHeight: 1.1 }}>
                {total}
              </span>
              <span className="text-muted" style={{ fontSize: '11px' }}>
                Services
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '8px',
              marginTop: '8px'
            }}
          >
            {segments.map((seg) => (
              <div
                key={seg.name}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '6px 8px',
                  backgroundColor: 'var(--bg-primary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '12px'
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      backgroundColor: seg.color
                    }}
                  />
                  <span>{seg.name}</span>
                </span>
                <span className="mono">{seg.value}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
