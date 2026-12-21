import type { CSSProperties } from "react";
import { seriesStyle } from "~/lib/format";
import type { DivergenceLine } from "~/server/overview";
import { TimeChart } from "./TimeChart";

const PLOT_HEIGHT = 96;
const DATE_ROW = 24;
// Longer units ("index (H1 2025 = 100)") would crowd the axis; the label names them.
const MAX_TICK_UNIT = 10;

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
  const plots = lines.slice(0, 2);
  if (plots.length < 2) return null;
  const dates = plots.flatMap((l) => l.points.map((p) => Date.parse(p.periodEnd)));
  const from = Math.min(...dates);
  const to = Math.max(...dates);
  return (
    <>
      {plots.map((line, i) => {
        const showDates = i === plots.length - 1;
        // The subject line is violet, its comparison sand.
        const { color } = seriesStyle(i);
        return (
          <div key={line.label} className="pair-plot">
            <p className="pair-label">
              <span
                className="chart-legend-swatch line"
                style={{ "--swatch": color } as CSSProperties}
                aria-hidden="true"
              />
              {line.label}
            </p>
            <TimeChart
              ariaLabel={`${ariaLabel}: ${line.label}`}
              unit={line.unit}
              bareTicks={line.unit.length > MAX_TICK_UNIT}
              height={PLOT_HEIGHT + (showDates ? DATE_ROW : 0)}
              minUnit="month"
              stepped={line.stepped}
              lines={[{ label: line.label, points: line.points, color, cadence: line.cadence }]}
              pair={{ from, to, showDates }}
            />
          </div>
        );
      })}
      <p className="pair-note">Same dates, separate scales: compare direction, not height.</p>
    </>
  );
}
