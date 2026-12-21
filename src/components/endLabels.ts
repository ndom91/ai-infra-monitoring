import type { Chart, Plugin } from "chart.js";
import { READING } from "./chartTheme";

// Names lines at their right-hand ends, so telling them apart never rests on
// colour alone. Two lines are easy to match to the legend, and past eight the
// names would not fit beside the plot.
const MIN_LINES = 3;
const MAX_LINES = 8;
// Names wider than this share of the chart stay in the legend only.
const MAX_SHARE = 0.22;

const ROW = 13;
const KEY = 8; // the colour key before each name
const GAP = 5;

// Moves label centres apart until neighbours are `row` px from each other,
// keeping them inside min..max. Returned in the order given.
export function spreadLabels(ys: number[], row: number, min: number, max: number): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  let floor = min;
  for (const l of order) {
    l.y = Math.max(l.y, floor);
    floor = l.y + row;
  }
  let ceiling = max;
  for (const l of order.toReversed()) {
    l.y = Math.min(l.y, ceiling);
    ceiling = l.y - row;
  }
  const out = [...ys];
  for (const l of order) out[l.i] = l.y;
  return out;
}

const font = (chart: Chart) => `${chart.options.font?.size ?? 11}px ${chart.options.font?.family}`;

// Space to keep free right of the plot; 0 when the names do not fit.
export function endLabelWidth(chart: Chart): number {
  const { datasets } = chart.data;
  if (datasets.length < MIN_LINES || datasets.length > MAX_LINES) return 0;
  chart.ctx.save();
  chart.ctx.font = font(chart);
  const text = Math.max(...datasets.map((d) => chart.ctx.measureText(d.label ?? "").width));
  chart.ctx.restore();
  const width = Math.ceil(GAP + KEY + GAP + text);
  return width <= chart.width * MAX_SHARE ? width : 0;
}

export const endLabels: Plugin<"line"> = {
  id: "endLabels",
  afterDatasetsDraw(chart) {
    if (endLabelWidth(chart) === 0) return;
    const { ctx, chartArea } = chart;
    const ends = chart.data.datasets.flatMap((d, i) => {
      if (!chart.isDatasetVisible(i)) return [];
      const last = chart.getDatasetMeta(i).data.findLast((p) => !(p as { skip?: boolean }).skip);
      return last ? [{ label: d.label ?? "", color: String(d.borderColor), y: last.y }] : [];
    });
    const ys = spreadLabels(
      ends.map((e) => e.y),
      ROW,
      chartArea.top,
      chartArea.bottom,
    );
    ctx.save();
    ctx.font = font(chart);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ends.forEach((e, i) => {
      const x = chartArea.right + GAP;
      const y = ys[i] ?? e.y;
      ctx.fillStyle = e.color;
      ctx.fillRect(x, y - 1, KEY, 2);
      ctx.fillStyle = READING;
      ctx.fillText(e.label, x + KEY + GAP, y);
    });
    ctx.restore();
  },
};
