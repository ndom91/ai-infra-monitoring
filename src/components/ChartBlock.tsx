import type { ReactNode } from "react";
import type { Explainer } from "~/domain/explainers";
import type { Cadence } from "~/domain/types";
import type { SeriesView } from "~/server/data";
import { InfoTip } from "./InfoTip";
import { SeriesStats } from "./SeriesStats";
import { TimeChart } from "./TimeChart";

const LOW_FREQUENCY = new Set(["quarterly", "semiannual", "annual", "irregular"]);

type Props = {
  title: string;
  subtitle?: string;
  series: SeriesView[];
  stepped?: boolean;
  rebase?: boolean;
  // Shown instead of a chart when no series has data yet.
  emptyReason?: string;
  labelOf?: (s: SeriesView) => string;
  info?: Explainer;
  // Leave out the series table, when the page shows it elsewhere.
  stats?: boolean;
  // Bare numbers on the y-axis, for long units such as an index base.
  bareTicks?: boolean;
  height?: number;
  // Plot only the first this-many series, so pass them largest first. The
  // table still lists every one.
  maxLines?: number;
  // Closes the card, below the table. Single-chart rows only: paired charts
  // are subgrids with rows for just a head and a body.
  footer?: ReactNode;
};

export function ChartBlock({
  title,
  subtitle,
  series,
  stepped,
  rebase,
  emptyReason,
  labelOf = (s) => s.label,
  info,
  stats = true,
  bareTicks,
  height,
  maxLines,
  footer,
}: Props) {
  const withData = series.filter((s) => s.points.length > 0);
  const plotted = withData.slice(0, maxLines);
  const units = new Set(series.map((s) => s.unit));
  return (
    // Two children, a head and a body, so charts in a row can share a head row.
    <div className="block">
      <div className="block-head">
        <h3>{title}</h3>
        {info && <InfoTip label={title} info={info} />}
        {subtitle && <span className="muted">{subtitle}</span>}
      </div>
      <div className="block-body">
        {withData.length > 0 ? (
          <TimeChart
            unit={series[0]?.unit ?? ""}
            stepped={stepped}
            rebase={rebase || units.size > 1}
            minUnit={series.every((s) => LOW_FREQUENCY.has(s.cadence)) ? "month" : "day"}
            lines={plotted.map((s) => ({
              label: labelOf(s),
              points: s.points,
              // A stepped line holds its value on purpose, so it has no gaps.
              cadence: stepped ? undefined : (s.cadence as Cadence),
            }))}
            bareTicks={bareTicks}
            height={height}
            ariaLabel={title}
          />
        ) : (
          <div className="no-data">
            {series.some((s) => s.latest) ? (
              <>
                <b>No observations in the selected range</b>
                <span>Try a longer range.</span>
              </>
            ) : (
              <>
                <b>No data collected yet</b>
                {emptyReason && <span>{emptyReason}</span>}
              </>
            )}
          </div>
        )}
        {plotted.length < withData.length ? (
          <p className="chart-gap-note">
            The chart shows the {plotted.length} largest. All {withData.length} are in the table.
          </p>
        ) : null}
        {stats && series.length > 0 && <SeriesStats series={series} />}
      </div>
      {footer}
    </div>
  );
}
