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
  const left = 0;
  const top = 14;
  const plotWidth = width - left - 12;
  const plotHeight = height - 28;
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
  const last = coordinates[coordinates.length - 1].split(",");
  const path = coordinates.join(" ");
  const fill = `${left},${height - top} ${path} ${width - 12},${height - top}`;
  const formatter = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  });

  return (
    <div className={`cost-chart${compact ? " cost-chart-compact" : ""}`}>
      <div className="cost-chart-body">
        {!compact && (
          <div className="cost-chart-axis" aria-hidden="true">
            {[0, 1, 2, 3].map((step) => (
              <span key={step}>{formatter.format(max - step * (max - min) / 3)}</span>
            ))}
          </div>
        )}
        <div className="cost-chart-plot">
          <div className="cost-chart-graphic">
            <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label="Daily total workflow spend">
              {[0, 1, 2, 3].map((step) => {
                const y = top + (step / 3) * plotHeight;
                return <line key={step} x1={left} x2={width - 12} y1={y} y2={y} className="chart-rule" />;
              })}
              <polygon points={fill} className="cost-chart-fill" />
              <polyline points={path} className="cost-chart-line" vectorEffect="non-scaling-stroke" />
            </svg>
            <span className="cost-chart-endpoint" aria-hidden="true" style={{ left: `${Number(last[0]) / width * 100}%`, top: `${Number(last[1]) / height * 100}%` }} />
          </div>
          {!compact && (
            <div className="cost-chart-dates" aria-hidden="true">
              <span>{points[0].date}</span>
              {points.length > 1 && <span>{points[points.length - 1].date}</span>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
