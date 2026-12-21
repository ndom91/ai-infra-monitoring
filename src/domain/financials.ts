// One company's headline figures, side by side for two periods. Most companies
// get trailing 12 months from the quarterly SEC series. A company that has not
// filed a 10-K or 10-Q yet gets the figures of its IPO prospectus instead.

import { formatDate, formatPeriod } from "~/lib/format";
import type { Change } from "~/metrics/changes";
import { fcfAfterCapex, isYearGap, type QuarterPoint, ttm } from "~/metrics/fundamentals";

// Backs one hand-entered figure.
export type FigureSource = {
  quote?: string | null;
  note?: string | null;
  method?: string;
  url: string;
};

export type FinancialCell = { value: number; source?: FigureSource };

export type FinancialRow = {
  key: string;
  label: string;
  // "at period end", "calculated"
  tags: string[];
  // How the row is measured, where every cell is measured the same way.
  method?: string;
  // One per column; null where there is no figure for that period.
  cells: (FinancialCell | null)[];
  // Set where the columns cover equal lengths of time.
  change?: Change | null;
  // Why the latest cell is empty.
  gap?: string;
};

export type Financials = {
  caption: string;
  columns: string[];
  rows: FinancialRow[];
  source: { label: string; url: string };
  // Last day of the latest column.
  end: string;
};

const AT_END = "at period end";

// ---- From quarterly SEC series ----

const SUMMED =
  "The last four quarters added together. Some quarters are themselves worked out from year-to-date totals.";

const FLOWS = {
  revenue: { key: "revenue", label: "Revenue", method: `Revenue. ${SUMMED}` },
  ocf: { key: "ocf", label: "Operating cash flow", method: `Cash from operations. ${SUMMED}` },
  capex: {
    key: "capex",
    label: "Capital spending",
    method: `Cash paid for property and equipment, without assets taken on under finance leases. ${SUMMED}`,
  },
  fcf: {
    key: "fcf",
    label: "Free cash flow",
    method: "Operating cash flow minus capital spending, over the last four quarters.",
  },
};

const BALANCES = [
  {
    key: "cash",
    label: "Cash",
    method: "Cash and cash equivalents. Leaves out short-term investments and restricted cash.",
  },
  {
    key: "debt",
    label: "Long-term debt",
    method: "Long-term debt including the part due within a year. Leaves out leases.",
  },
  {
    key: "rpo",
    label: "Order book (RPO)",
    method: "Remaining performance obligations: contracted revenue not yet recognized.",
  },
  {
    key: "purchase_obligations",
    label: "Purchase commitments",
    method:
      "Unconditional purchase obligations disclosed in the filing notes. A jump can mean the company changed what it counts.",
    // Most companies tag it once a year or never, so a gap says nothing.
    hideGap: true,
  },
];

// History needed for both columns: eight quarters, plus the time a late or
// missing filing can add.
export const FINANCIALS_LOOKBACK_DAYS = 1100;

const valueAt = (points: QuarterPoint[], date: string | undefined) =>
  points.find((p) => p.periodEnd === date)?.value;

function changeBetween(from: QuarterPoint | null, to: QuarterPoint | null): Change | null {
  if (!from || !to) return null;
  const delta = to.value - from.value;
  // A percentage of a zero or negative base misleads; the amount does not.
  const pct = from.value > 0 && to.value >= 0 ? delta / from.value : null;
  return { from, to, delta, pct };
}

// Why a figure is missing at `end`, from the filed points behind it.
function gapNote(filed: QuarterPoint[], end: string): string {
  const last = filed.at(-1);
  if (!last) return "no recent figure";
  // The newest quarter is there, so an older one the sum needs is not.
  if (last.periodEnd >= end) return "a quarter is missing";
  return `none since ${formatDate(last.periodEnd)}`;
}

// `get` returns a concept's points, ascending, or undefined where the company
// has no such series. Null until there is a full year of revenue or cash flow.
export function secFinancials(
  get: (concept: string) => QuarterPoint[] | undefined,
  source: Financials["source"],
): Financials | null {
  const filed = (key: string) => get(key) ?? [];
  const revenue = ttm(filed("revenue"));
  const ocf = ttm(filed("ocf"));
  const capex = ttm(filed("capex"));

  const ends = [...revenue, ...ocf].map((p) => p.periodEnd).sort();
  const end = ends.at(-1);
  if (!end) return null;
  const yearEarlier = ends.findLast((d) => isYearGap(d, end));

  const row = (
    { key, label, method }: { key: string; label: string; method: string },
    points: QuarterPoint[],
    // The filed points behind `points`, where those are sums.
    behind: QuarterPoint[],
    tags: string[] = [],
  ): FinancialRow => {
    const at = (date: string | undefined) => {
      const value = valueAt(points, date);
      return date === undefined || value === undefined ? null : { periodEnd: date, value };
    };
    const now = at(end);
    const before = at(yearEarlier);
    const cell = (p: QuarterPoint | null) => (p ? { value: p.value } : null);
    return {
      key,
      label,
      tags,
      method,
      cells: yearEarlier ? [cell(before), cell(now)] : [cell(now)],
      change: yearEarlier ? changeBetween(before, now) : undefined,
      gap: now ? undefined : gapNote(behind, end),
    };
  };

  return {
    caption: "12-month figures add up four quarters · calculated",
    columns: [yearEarlier, end].flatMap((d) => (d ? [`12 months to ${formatDate(d)}`] : [])),
    rows: [
      row(FLOWS.revenue, revenue, filed("revenue")),
      row(FLOWS.ocf, ocf, filed("ocf")),
      row(FLOWS.capex, capex, filed("capex")),
      // Blame whichever input is missing; cash flow is there more often.
      row(
        FLOWS.fcf,
        fcfAfterCapex(ocf, capex),
        filed(valueAt(ocf, end) === undefined ? "ocf" : "capex"),
      ),
      ...BALANCES.flatMap((m) => {
        const points = get(m.key);
        if (!points || (m.hideGap && valueAt(points, end) === undefined)) return [];
        return [row(m, points, points, [AT_END])];
      }),
    ],
    source,
    end,
  };
}

// ---- From an IPO prospectus (data/manual/prospectus.yaml) ----

// Ids are prospectus.TICKER.metric_COLUMN, after the prospectus's own columns:
// the last full year and the year to date.
const PROSPECTUS_COLUMNS = ["fy", "9m"] as const;

const PROSPECTUS_ROWS = [
  { key: "revenue", label: "Revenue" },
  { key: "ocf", label: "Operating cash flow" },
  { key: "capex", label: "Capital spending" },
  { key: "fcf", label: "Free cash flow" },
  { key: "cash", label: "Cash", balance: true },
  { key: "convertible_notes", label: "Convertible notes, face value", balance: true },
  { key: "rpo", label: "Order book (RPO)", balance: true },
  { key: "committed_spend", label: "Committed compute and lease spending", balance: true },
];

type ManualSeries = {
  id: string;
  source: string;
  sourceUrl: string;
  methodology?: string;
  latest: {
    periodEnd: string;
    value: number;
    kind?: string;
    quote?: string | null;
    note?: string | null;
    sourceUrl?: string | null;
  } | null;
};

export function prospectusFinancials(series: ManualSeries[], ticker: string): Financials | null {
  const byId = new Map(series.map((s) => [s.id, s]));
  const find = (key: string, column: string) => byId.get(`prospectus.${ticker}.${key}_${column}`);
  const cell = (s: ManualSeries | undefined): FinancialCell | null => {
    if (!s?.latest) return null;
    const { value, quote, note, sourceUrl } = s.latest;
    return {
      value,
      source: { quote, note, method: s.methodology, url: sourceUrl ?? s.sourceUrl },
    };
  };

  const [fy, ytd] = PROSPECTUS_COLUMNS.map((column) => find("revenue", column));
  if (!fy?.latest || !ytd?.latest) return null;
  const rows = PROSPECTUS_ROWS.map(({ key, label, balance }): FinancialRow => {
    const found = PROSPECTUS_COLUMNS.map((column) => find(key, column));
    const tags = balance ? [AT_END] : [];
    if (found.some((s) => s?.latest?.kind === "calculated")) tags.push("calculated");
    return { key, label, tags, cells: found.map(cell) };
  });
  return {
    caption:
      "Entered by hand from the IPO prospectus · the columns cover different lengths of time",
    columns: [
      formatPeriod(fy.latest.periodEnd, "annual"),
      `9 months to ${formatDate(ytd.latest.periodEnd)}`,
    ],
    rows: rows.filter((r) => r.cells.some((c) => c !== null)),
    source: { label: ytd.source, url: ytd.latest.sourceUrl ?? ytd.sourceUrl },
    end: ytd.latest.periodEnd,
  };
}
