export type Point = { periodEnd: string; value: number };

const DAY_MS = 86_400_000;

// Latest point on or before `date`. Points must be sorted ascending.
export function valueAtOrBefore(points: Point[], date: string) {
  let found: Point | undefined;
  for (const p of points) {
    if (p.periodEnd > date) break;
    found = p;
  }
  return found;
}

export type Change = {
  from: Point;
  to: Point;
  delta: number;
  pct: number | null;
};

// Compares the latest point to the one ~`days` earlier. The comparison point
// must fall within `toleranceDays` of the target, otherwise there is no
// honest comparison (e.g. a gap in the series) and we return null.
export function changeOver(
  points: Point[],
  days: number,
  toleranceDays = Math.max(7, days * 0.2),
): Change | null {
  const to = points.at(-1);
  if (!to) return null;
  const target = new Date(Date.parse(to.periodEnd) - days * DAY_MS).toISOString().slice(0, 10);
  const from = valueAtOrBefore(points, target);
  if (!from) return null;
  const gap = (Date.parse(target) - Date.parse(from.periodEnd)) / DAY_MS;
  if (gap > toleranceDays) return null;
  return {
    from,
    to,
    delta: to.value - from.value,
    pct: from.value === 0 ? null : (to.value - from.value) / Math.abs(from.value),
  };
}

// Change from the previous observation, for quarterly/semiannual series where
// "prior reporting period" is the meaningful comparison.
export function changeFromPrior(points: Point[]): Change | null {
  const to = points.at(-1);
  const from = points.at(-2);
  if (!to || !from) return null;
  return {
    from,
    to,
    delta: to.value - from.value,
    pct: from.value === 0 ? null : (to.value - from.value) / Math.abs(from.value),
  };
}

// Average of step series, whose values hold until their next change, from the
// first date at least `min` of them are known up to `until`. It moves only on
// dates a series changed: one that merely becomes known is no change.
export function averageSteps(steps: Point[][], until: string, min = 3): Point[] {
  const start = steps
    .flatMap((s) => s[0]?.periodEnd ?? [])
    .sort()
    .at(min - 1);
  if (start === undefined || start > until) return [];
  const changes = steps.flatMap((s) => s.slice(1).map((p) => p.periodEnd));
  const dates = new Set([start, ...changes.filter((d) => d > start && d < until), until]);
  return [...dates].sort().map((date) => {
    const values = steps.flatMap((s) => valueAtOrBefore(s, date)?.value ?? []);
    return { periodEnd: date, value: values.reduce((a, b) => a + b, 0) / values.length };
  });
}

// Fiscal quarters differ (Oracle ends Aug/Nov/Feb/May), so each quarter end
// is snapped to the nearest calendar quarter end, if within 45 days.
export function snapToCalendarQuarter(date: string): string | undefined {
  const d = new Date(`${date}T00:00:00Z`);
  const y = d.getUTCFullYear();
  const candidates = [-1, 0, 1].flatMap((dy) =>
    [2, 5, 8, 11].map((m) => new Date(Date.UTC(y + dy, m + 1, 0))),
  );
  let best: Date | undefined;
  for (const c of candidates) {
    if (!best || Math.abs(c.getTime() - d.getTime()) < Math.abs(best.getTime() - d.getTime())) {
      best = c;
    }
  }
  if (!best || Math.abs(best.getTime() - d.getTime()) > 45 * 86_400_000) return undefined;
  return best.toISOString().slice(0, 10);
}

// Half-yearly reports compare H1 with H1 and H2 with H2. A change is kept
// only when its two points fall in the same calendar month a year apart, so
// a missing report never turns into an 18-month or 6-month comparison.
export function matchedYearChange(change: Change | null): Change | null {
  if (!change) return null;
  const [fy, fm] = change.from.periodEnd.split("-").map(Number);
  const [ty, tm] = change.to.periodEnd.split("-").map(Number);
  return fy === (ty ?? 0) - 1 && fm === tm ? change : null;
}
