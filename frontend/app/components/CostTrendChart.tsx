interface CostTrendChartProps {
  compact?: boolean;
  points: { date: string; total_cost: number | string }[];
  currency: string;
}

export function CostTrendChart({ compact = false, points, currency }: CostTrendChartProps) {
  if (points.length === 0) {
    return (
      <div className="chart-empty-state">
        Daily cost history will appear after AgentGuard has processed task events.
      </div>
    );
  }
  const width = 720;
  const height = compact ? 140 : 228;
  const left = compact ? 0 : 44;
  const top = 14;
  const plotWidth = width - left - 12;
  const plotHeight = height - 34;
  const values = points.map((point) => Number(point.total_cost));
  const dataMin = Math.min(...values);
  const dataMax = Math.max(...values);
  const padding = Math.max((dataMax - dataMin) * 0.15, dataMax * 0.05, 0.0001);
  const min = Math.max(0, dataMin - padding);
  const max = dataMax + padding;
  const coordinates = values.map((value, index) => {
    const x = left + (values.length === 1 ? 0.5 : index / (values.length - 1)) * plotWidth;
    const y = top + ((max - value) / (max - min)) * plotHeight;
    return `${x},${y}`;
  });
  const first = coordinates[0].split(",");
  const last = coordinates[coordinates.length - 1].split(",");
  const path = coordinates.join(" ");
  const fill = `${left},${height - 20} ${path} ${width - 12},${height - 20}`;

  return (
    <div className={`cost-chart${compact ? " cost-chart-compact" : ""}`}>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Daily total workflow spend">
        {[0, 1, 2, 3].map((step) => {
          const y = top + (step / 3) * plotHeight;
          const label = new Intl.NumberFormat("en-US", {
            style: "currency",
            currency,
            maximumFractionDigits: 2,
          }).format(max - step * (max - min) / 3);
          return <g key={step}><line x1={left} x2={width - 12} y1={y} y2={y} className="chart-rule" />{!compact && <text x="0" y={y + 4} className="chart-axis-label">{label}</text>}</g>;
        })}
        <polygon points={fill} className="cost-chart-fill" />
        <polyline points={path} className="cost-chart-line" />
        <circle cx={last[0]} cy={last[1]} r="4.5" className="cost-chart-point" />
        {!compact && <text x={first[0]} y={height - 3} className="chart-day-label">{points[0].date}</text>}
        {!compact && <text x={width - 38} y={height - 3} className="chart-day-label">{points[points.length - 1].date}</text>}
      </svg>
    </div>
  );
}
