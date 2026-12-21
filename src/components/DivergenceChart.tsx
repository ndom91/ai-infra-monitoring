import "chartjs-adapter-date-fns";
import type { CSSProperties } from "react";
import { Line } from "react-chartjs-2";
import { formatTick, formatValue, seriesStyle } from "~/lib/format";
import type { DivergenceLine } from "~/server/overview";
import { GRID, TICK, timeAxis } from "./chartAxis";
import { LINE_WIDTH } from "./chartTheme";
// Registers the chart.js components shared with TimeChart.
import "./TimeChart";

// The same width for both value axes, so the two plots line up by date.
const AXIS_WIDTH = 64;
const PLOT_HEIGHT = 96;
const DATE_ROW = 24;

// Two series, one plot above the other: the same dates across, each with its
// own unit and scale. On one plot with two axes, where the lines cross would
// depend only on how the axes were scaled.
export function DivergenceChart({
  lines,
  ariaLabel,
}: {
  lines: DivergenceLine[];
  ariaLabel: string;
}) {
  const pair = lines.slice(0, 2);
  if (pair.length < 2) return null;
  const dates = pair.flatMap((l) => l.points.map((p) => Date.parse(p.periodEnd)));
  const from = Math.min(...dates);
  const to = Math.max(...dates);
  return (
    <>
      {pair.map((line, i) => (
        <MiniPlot
          key={line.label}
          line={line}
          // The subject line is violet, its comparison sand.
          color={seriesStyle(i).color}
          from={from}
          to={to}
          showDates={i === pair.length - 1}
          ariaLabel={`${ariaLabel}: ${line.label}`}
        />
      ))}
      <p className="pair-note">Same dates, separate scales: compare direction, not height.</p>
    </>
  );
}

function MiniPlot({
  line,
  color,
  from,
  to,
  showDates,
  ariaLabel,
}: {
  line: DivergenceLine;
  color: string;
  from: number;
  to: number;
  showDates: boolean;
  ariaLabel: string;
}) {
  const x = timeAxis("month");
  return (
    <div className="pair-plot">
      <p className="pair-label">
        <span
          className="chart-legend-swatch line"
          style={{ "--swatch": color } as CSSProperties}
          aria-hidden="true"
        />
        {line.label}
      </p>
      <div className="chart" style={{ height: PLOT_HEIGHT + (showDates ? DATE_ROW : 0) }}>
        <Line
          role="img"
          aria-label={ariaLabel}
          data={{
            datasets: [
              {
                label: line.label,
                data: line.points.map((p) => ({ x: Date.parse(p.periodEnd), y: p.value })),
                borderColor: color,
                backgroundColor: color,
                borderWidth: LINE_WIDTH,
                pointRadius: line.points.length < 40 ? 3 : 0,
                tension: 0,
                // The first and last dots sit on the plot edge; draw them whole.
                clip: 8,
              },
            ],
          }}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            layout: { padding: { right: 4 } },
            interaction: { mode: "nearest", axis: "x", intersect: false },
            plugins: {
              // The label above the plot names the line.
              legend: { display: false },
              tooltip: {
                callbacks: { label: (ctx) => ` ${formatValue(ctx.parsed.y ?? 0, line.unit)}` },
              },
            },
            scales: {
              x: { ...x, min: from, max: to, ticks: { ...x.ticks, display: showDates } },
              y: {
                afterFit: (axis) => {
                  axis.width = AXIS_WIDTH;
                },
                ticks: {
                  color: TICK,
                  maxTicksLimit: 4,
                  // Long units ("index (H1 2025 = 100)") would crowd the axis; the label names them.
                  callback: (v) =>
                    line.unit.length > 10
                      ? `${+Number(v).toFixed(2)}`
                      : formatTick(Number(v), line.unit),
                },
                grid: { color: GRID },
              },
            },
          }}
        />
      </div>
    </div>
  );
}
