import { describe, expect, it } from "vitest";
import { prospectusFinancials, secFinancials } from "./financials";

const ENDS = [
  "2024-12-31",
  "2025-03-31",
  "2025-06-30",
  "2025-09-30",
  "2025-12-31",
  "2026-03-31",
  "2026-06-30",
  "2026-09-30",
];
const quarters = (values: number[]) =>
  values.map((value, i) => ({ periodEnd: ENDS[i] as string, value }));
const SOURCE = { label: "SEC", url: "https://example.test" };

function build(data: Record<string, { periodEnd: string; value: number }[]>) {
  return secFinancials((concept) => data[concept], SOURCE);
}

describe("secFinancials", () => {
  const revenue = quarters([1, 1, 1, 1, 2, 2, 2, 2]);
  const ocf = quarters([1, 1, 1, 1, 1, 1, 1, 1]);
  const capex = quarters([1, 1, 1, 1, 3, 3, 3, 3]);

  it("sums four quarters per column and compares them", () => {
    const f = build({ revenue, ocf, capex });
    expect(f?.columns).toEqual(["12 months to 30 Sep 2025", "12 months to 30 Sep 2026"]);
    const rows = Object.fromEntries((f?.rows ?? []).map((r) => [r.key, r]));
    expect(rows.revenue?.cells).toEqual([{ value: 4 }, { value: 8 }]);
    expect(rows.revenue?.change?.pct).toBe(1);
    expect(rows.fcf?.cells).toEqual([{ value: 0 }, { value: -8 }]);
    // No percentage of a zero or negative base.
    expect(rows.fcf?.change).toMatchObject({ delta: -8, pct: null });
  });

  it("leaves a cell empty and says since when, never carrying an old figure forward", () => {
    const f = build({
      revenue,
      ocf,
      capex: capex.slice(0, 6),
      debt: [{ periodEnd: "2026-03-31", value: 9 }],
      rpo: [],
    });
    const rows = Object.fromEntries((f?.rows ?? []).map((r) => [r.key, r]));
    expect(rows.debt).toMatchObject({ cells: [null, null], gap: "none since 31 Mar 2026" });
    expect(rows.capex).toMatchObject({ cells: [{ value: 4 }, null], change: null });
    expect(rows.capex?.gap).toBe("none since 31 Mar 2026");
    expect(rows.rpo?.gap).toBe("no recent figure");
    // No such series at all: no row.
    expect(rows.cash).toBeUndefined();
  });

  it("tells a missing middle quarter from data that stopped", () => {
    const holed = revenue.filter((p) => p.periodEnd !== "2026-03-31");
    const row = build({ revenue: holed, ocf })?.rows.find((r) => r.key === "revenue");
    expect(row).toMatchObject({ cells: [{ value: 4 }, null], gap: "a quarter is missing" });
  });

  it("shows one column without a year-earlier period, and nothing without four quarters", () => {
    expect(build({ revenue: revenue.slice(4), ocf: ocf.slice(4) })?.columns).toHaveLength(1);
    expect(build({ revenue: revenue.slice(5) })).toBeNull();
  });
});

describe("prospectusFinancials", () => {
  const s = (id: string, periodEnd: string, value: number) => ({
    id: `prospectus.ANT.${id}`,
    source: "Prospectus",
    sourceUrl: "https://example.test",
    latest: { periodEnd, value, quote: "quote" },
  });
  const series = [
    s("rpo_9m", "2026-09-30", 3),
    s("revenue_fy", "2025-12-31", 1),
    s("revenue_9m", "2026-09-30", 2),
  ];

  it("lines figures up under the prospectus's own columns", () => {
    const f = prospectusFinancials(series, "ANT");
    expect(f?.columns).toEqual(["FY 2025", "9 months to 30 Sep 2026"]);
    expect(f?.rows.map((r) => [r.key, r.cells.map((c) => c?.value)])).toEqual([
      ["revenue", [1, 2]],
      ["rpo", [undefined, 3]],
    ]);
    expect(f?.rows[0]?.change).toBeUndefined();
  });

  it("is null for a company without a prospectus", () => {
    expect(prospectusFinancials(series, "CRWV")).toBeNull();
  });
});
