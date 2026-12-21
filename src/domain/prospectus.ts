// Headline figures from an IPO prospectus, entered by hand in
// data/manual/prospectus.yaml. They stand in for a company's fundamentals
// until its first 10-K or 10-Q. Ids are prospectus.TICKER.metric_COLUMN.

// The prospectus's own columns: the last full year and the year to date.
export const PROSPECTUS_COLUMNS = ["fy", "9m"] as const;
export type ProspectusColumn = (typeof PROSPECTUS_COLUMNS)[number];

// Table order. Balances are the figure on the last day of a column.
const METRICS = [
  { key: "revenue", label: "Revenue" },
  { key: "ocf", label: "Operating cash flow" },
  { key: "capex", label: "Capital spending" },
  { key: "fcf", label: "Free cash flow" },
  { key: "cash", label: "Cash", balance: true },
  { key: "convertible_notes", label: "Convertible notes, face value", balance: true },
  { key: "rpo", label: "Order book (RPO)", balance: true },
  { key: "committed_spend", label: "Committed compute and lease spending", balance: true },
];

export type ProspectusRow<T> = {
  key: string;
  label: string;
  balance: boolean;
  cells: Record<ProspectusColumn, T | undefined>;
};

// One row per metric with at least one figure; empty without a prospectus.
export function prospectusRows<T extends { id: string }>(
  series: T[],
  ticker: string,
): ProspectusRow<T>[] {
  const byId = new Map(series.map((s) => [s.id, s]));
  const cell = (key: string, column: ProspectusColumn) =>
    byId.get(`prospectus.${ticker}.${key}_${column}`);
  return METRICS.map(({ key, label, balance = false }) => ({
    key,
    label,
    balance,
    cells: { fy: cell(key, "fy"), "9m": cell(key, "9m") },
  })).filter((row) => PROSPECTUS_COLUMNS.some((c) => row.cells[c] !== undefined));
}
