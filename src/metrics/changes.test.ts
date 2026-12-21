import { describe, expect, it } from "vitest";
import {
  averageSteps,
  changeFromPrior,
  changeOver,
  snapToCalendarQuarter,
  valueAtOrBefore,
} from "./changes";

const daily = [
  { periodEnd: "2026-01-01", value: 3 },
  { periodEnd: "2026-04-01", value: 4 },
  { periodEnd: "2026-06-30", value: 3.5 },
  { periodEnd: "2026-07-01", value: 5 },
];

describe("changes", () => {
  it("finds the latest point on or before a date", () => {
    expect(valueAtOrBefore(daily, "2026-05-01")?.value).toBe(4);
    expect(valueAtOrBefore(daily, "2025-12-31")).toBeUndefined();
  });

  it("computes change over a window", () => {
    const c = changeOver(daily, 91);
    expect(c?.from.periodEnd).toBe("2026-04-01");
    expect(c?.delta).toBe(1);
    expect(c?.pct).toBeCloseTo(0.25);
  });

  it("refuses comparisons across gaps", () => {
    const gappy = [
      { periodEnd: "2025-01-01", value: 1 },
      { periodEnd: "2026-07-01", value: 2 },
    ];
    expect(changeOver(gappy, 91)).toBeNull();
  });

  it("compares with the prior reporting period", () => {
    expect(changeFromPrior(daily)?.delta).toBe(1.5);
    expect(changeFromPrior(daily.slice(0, 1))).toBeNull();
  });
});

describe("averageSteps", () => {
  const at = (periodEnd: string, value: number) => ({ periodEnd, value });

  it("moves only on dates a series changed, and holds to the end date", () => {
    const steps = [
      [at("2020-01-01", 3), at("2022-01-01", 6)],
      [at("2021-01-01", 3)],
      // Becomes known later at a different level; that alone is no change.
      [at("2021-06-01", 4), at("2023-01-01", 5)],
    ];
    expect(averageSteps(steps, "2024-06-30", 2)).toEqual([
      at("2021-01-01", 3),
      at("2022-01-01", 13 / 3),
      at("2023-01-01", 14 / 3),
      at("2024-06-30", 14 / 3),
    ]);
  });

  it("returns nothing until enough series are known", () => {
    expect(averageSteps([[at("2020-01-01", 3)]], "2024-06-30", 2)).toEqual([]);
  });
});

describe("snapToCalendarQuarter", () => {
  it("snaps fiscal quarter ends to the nearest calendar quarter end", () => {
    expect(snapToCalendarQuarter("2026-08-31")).toBe("2026-09-30");
    expect(snapToCalendarQuarter("2026-05-31")).toBe("2026-06-30");
    expect(snapToCalendarQuarter("2026-02-28")).toBe("2026-03-31");
    expect(snapToCalendarQuarter("2026-12-31")).toBe("2026-12-31");
    expect(snapToCalendarQuarter("2027-01-15")).toBe("2026-12-31");
  });
});
