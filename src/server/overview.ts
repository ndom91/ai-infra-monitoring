import { createServerFn } from "@tanstack/react-start";
import { SEC_COMPANIES } from "~/domain/companies";
import { type Freshness, worstFreshness } from "~/domain/freshness";
import {
  buildingsStory,
  capexStory,
  constructionStory,
  creditStory,
  type HomeFreshness,
  neocloudStory,
  rentalStory,
  resaleStory,
} from "~/domain/narrative";
import { rangeStart } from "~/domain/ranges";
import type { Cadence } from "~/domain/types";
import { averageSteps, type Point, snapToCalendarQuarter } from "~/metrics/changes";
import { ttm } from "~/metrics/fundamentals";
import { getDb } from "~/storage/db";
import { recentAlerts } from "~/storage/queries";
import { withCurrentWording } from "./alert-text";
import { cacheResponse } from "./cache";
import { loadSection } from "./data";
import { RISK_READ_ALERT_LIMIT, riskReadFromAlerts, stepReads } from "./overview-signals";
import type { ObsPoint, SeriesView } from "./views";

// `kind` is left out for reported values to keep the payload small.
type ChartPoint = Point & { kind?: string };

export type DivergenceLine = {
  label: string;
  unit: string;
  points: ChartPoint[];
  // Expected spacing, so the chart can show a missing period.
  cadence?: Cadence;
  // Holds each value until the next one: list prices, accounting assumptions.
  stepped?: boolean;
  // Worst state of the series behind the line.
  freshness?: Freshness;
};

export type Divergence = {
  id: string;
  title: string;
  pattern: string;
  lines: DivergenceLine[];
  // Why there is no chart yet, when lines are missing.
  awaiting?: string;
  note?: string;
};

const HYPERSCALERS = SEC_COMPANIES.filter((c) => c.group === "hyperscaler").map((c) => c.ticker);

// Sums several quarterly series on calendar quarters where every series has
// a value, so a missing filing never shows up as a drop.
function sumAligned(seriesList: Point[][]): Point[] {
  if (seriesList.length === 0 || seriesList.some((s) => s.length === 0)) return [];
  const maps = seriesList.map((s) => {
    const m = new Map<string, number>();
    for (const p of s) {
      const q = snapToCalendarQuarter(p.periodEnd);
      if (q) m.set(q, p.value);
    }
    return m;
  });
  const dates = [...(maps[0]?.keys() ?? [])].filter((d) => maps.every((m) => m.has(d)));
  return dates.sort().map((d) => ({
    periodEnd: d,
    value: maps.reduce((acc, m) => acc + (m.get(d) ?? 0), 0),
  }));
}

// Trims every line to dates on/after the latest first date, so both plots of
// a pair start together.
function commonStart(lines: DivergenceLine[]): DivergenceLine[] {
  const start =
    lines
      .map((l) => l.points[0]?.periodEnd ?? "")
      .sort()
      .at(-1) ?? "";
  return lines.map((l) => ({ ...l, points: l.points.filter((p) => p.periodEnd >= start) }));
}

function divergence(
  base: Omit<Divergence, "lines" | "awaiting">,
  lines: DivergenceLine[],
  awaiting: string,
): Divergence {
  const usable = lines.filter((l) => l.points.length >= 2);
  if (usable.length < 2) return { ...base, lines: [], awaiting };
  return { ...base, lines: commonStart(usable) };
}

const pts = (obs: ObsPoint[] | undefined): ChartPoint[] =>
  (obs ?? []).map(({ periodEnd, value, kind }) =>
    kind === "reported" ? { periodEnd, value } : { periodEnd, value, kind },
  );

const calculated = (points: Point[]): ChartPoint[] =>
  points.map((p) => ({ ...p, kind: "calculated" }));

// Exactly the series this page reads, so an uncached render touches a few
// thousand rows instead of every series of every indicator.
const CREDIT_IDS = ["fred.BAMLH0A0HYM2", "fred.BAMLH0A3HYC"];
// The credit story reads only the last three years of these.
const CREDIT_WINDOW = "3y";
const STORY_IDS = [
  ...HYPERSCALERS.flatMap((t) => [`sec.${t}.capex`, `sec.${t}.ocf`]),
  ...["capex", "ocf", "debt", "rpo"].map((c) => `sec.CRWV.${c}`),
  ...HYPERSCALERS.map((t) => `depreciation.${t}.server_useful_life`),
  "aws.h100.us-east-1.ondemand",
  "azure.h100.eastus2.ondemand",
  "gpu_resale.amcompute.basket_index",
  "cbre.na_primary.under_construction_mw",
  "cbre.na_primary.preleased_pct",
  "cbre.na_primary.vacancy",
];

export const getOverviewData = createServerFn({ method: "GET" }).handler(async () => {
  cacheResponse();
  const now = new Date();
  const [rest, alerts] = await Promise.all([
    loadSection(
      { indicators: [], range: "max", fullHistory: true, seriesIds: [...CREDIT_IDS, ...STORY_IDS] },
      now,
    ),
    recentAlerts(getDb(), RISK_READ_ALERT_LIMIT),
  ]);
  const { raw } = rest;
  const creditFrom = rangeStart(CREDIT_WINDOW, now) ?? "";
  const get = (id: string) =>
    pts(raw.get(id)).filter((p) => !CREDIT_IDS.includes(id) || p.periodEnd >= creditFrom);

  // What each homepage figure admits to: the worst state of the series behind it.
  const freshOf = (...ids: string[]) =>
    worstFreshness(
      ids.flatMap((id) => {
        const s = rest.series.find((x) => x.id === id);
        return s ? [s.freshness] : [];
      }),
    );
  const capexIds = HYPERSCALERS.map((t) => `sec.${t}.capex`);
  const fcfIds = [...capexIds, ...HYPERSCALERS.map((t) => `sec.${t}.ocf`)];

  // --- Divergence watch ---
  const hyperCapexTtm = sumAligned(HYPERSCALERS.map((t) => ttm(get(`sec.${t}.capex`))));
  const hyperFcfTtm = sumAligned(
    HYPERSCALERS.map((t) => {
      const ocf = new Map(ttm(get(`sec.${t}.ocf`)).map((p) => [p.periodEnd, p.value]));
      return ttm(get(`sec.${t}.capex`)).flatMap((p) => {
        const o = ocf.get(p.periodEnd);
        return o === undefined ? [] : [{ periodEnd: p.periodEnd, value: o - p.value }];
      });
    }),
  );
  const firstOf = (pred: (s: SeriesView) => boolean) => rest.series.find(pred);
  // AWS is the only rental series with real monthly history (24 months).
  const rental = firstOf((s) => s.id === "aws.h100.us-east-1.ondemand");
  const resale = firstOf((s) => s.id === "gpu_resale.amcompute.basket_index");
  const construction = firstOf(
    (s) => s.indicator === "construction" && s.unit === "MW" && s.points.length > 1,
  );
  const preleased = firstOf(
    (s) =>
      s.indicator === "construction" &&
      s.unit === "%" &&
      s.source === construction?.source &&
      s.points.length > 1,
  );
  const crwvRpo = get("sec.CRWV.rpo");
  // The story charts below reuse these arrays, so each point is sent once.
  const hy = get("fred.BAMLH0A0HYM2");
  const awsH100 = get("aws.h100.us-east-1.ondemand");
  const resaleIdx = get("gpu_resale.amcompute.basket_index");
  // Other neoclouds have too few debt points to sum without gaps.
  const crwvDebt = get("sec.CRWV.debt");
  const lifeSteps = rest.series.filter((s) =>
    HYPERSCALERS.some((t) => s.id === `depreciation.${t}.server_useful_life`),
  );

  const divergences: Divergence[] = [
    divergence(
      {
        id: "rental_vs_capex",
        title: "GPU rental prices vs hyperscaler capex",
        pattern: "Rental prices falling while capex keeps rising.",
        note: "Each AWS price change is on the date we have for it. Company fiscal quarters are matched to the nearest calendar quarter.",
      },
      [
        {
          label: "Hyperscaler capex, last 12 months (total)",
          unit: "USD",
          points: calculated(hyperCapexTtm),
          cadence: "quarterly",
          freshness: freshOf(...capexIds),
        },
        ...(rental
          ? [
              {
                label: rental.label,
                unit: rental.unit,
                freshness: rental.freshness,
                points: awsH100,
                stepped: true,
              },
            ]
          : []),
      ],
      "No GPU rental prices we're allowed to use yet. The Coverage page explains why.",
    ),
    divergence(
      {
        id: "spreads_vs_backlog",
        title: "Borrowing costs vs CoreWeave's order book",
        pattern: "Borrowing costs rising while the order book keeps growing.",
        note: "Order book at each CoreWeave quarter end; borrowing cost on every weekday.",
      },
      [
        {
          label: "CoreWeave order book (RPO)",
          unit: "USD",
          points: crwvRpo,
          cadence: "quarterly",
          freshness: freshOf("sec.CRWV.rpo"),
        },
        {
          label: "Junk-bond borrowing cost",
          unit: "%",
          freshness: freshOf("fred.BAMLH0A0HYM2"),
          points: hy,
          cadence: "weekdays",
        },
      ],
      "Needs CoreWeave's order book and junk-bond borrowing costs for the same quarters.",
    ),
    divergence(
      {
        id: "collateral_vs_debt",
        title: "Used-GPU prices vs CoreWeave's debt",
        pattern: "Used-GPU prices falling while CoreWeave's debt stays high.",
        note: "Debt at each CoreWeave quarter end; resale index monthly.",
      },
      [
        {
          label: "CoreWeave long-term debt",
          unit: "USD",
          points: crwvDebt,
          cadence: "quarterly",
          freshness: freshOf("sec.CRWV.debt"),
        },
        ...(resale
          ? [
              {
                label: resale.label,
                unit: resale.unit,
                freshness: resale.freshness,
                points: resaleIdx,
                cadence: "monthly" as const,
              },
            ]
          : []),
      ],
      "No used-GPU price index we're allowed to use yet. The Coverage page explains why.",
    ),
    divergence(
      {
        id: "construction_vs_preleasing",
        title: "New building vs space already rented",
        pattern: "Building speeding up while less of it is rented in advance.",
        note: construction ? `Source: ${construction.source}.` : undefined,
      },
      [
        ...(construction
          ? [
              {
                label: construction.label,
                unit: "MW",
                points: pts(raw.get(construction.id)),
                cadence: "semiannual" as const,
                freshness: construction.freshness,
              },
            ]
          : []),
        ...(preleased
          ? [
              {
                label: preleased.label,
                unit: "%",
                points: pts(raw.get(preleased.id)),
                cadence: "semiannual" as const,
                freshness: preleased.freshness,
              },
            ]
          : []),
      ],
      "Needs construction and pre-rented figures from the same publisher.",
    ),
    divergence(
      {
        id: "lives_vs_cash",
        title: "Assumed server lifespan vs spare cash",
        pattern:
          "Servers assumed to last longer (which flatters profits) while spare cash shrinks.",
        note: "Average assumed server life across hyperscalers that disclosed a change, stepping on the date each change took effect.",
      },
      [
        {
          label: "Hyperscaler free cash flow, last 12 months (total)",
          unit: "USD",
          points: calculated(hyperFcfTtm),
          cadence: "quarterly",
          freshness: freshOf(...fcfIds),
        },
        {
          label: "Average assumed server life",
          unit: "years",
          points: calculated(
            averageSteps(
              lifeSteps.map((s) => pts(raw.get(s.id))),
              hyperFcfTtm.at(-1)?.periodEnd ?? "",
            ),
          ),
          stepped: true,
        },
      ],
      "Needs server-life disclosures from at least 3 hyperscalers.",
    ),
  ];

  // --- Story ---
  const ccc = get("fred.BAMLH0A3HYC");
  const crwvCapexTtm = ttm(get("sec.CRWV.capex"));
  const crwvOcfTtm = ttm(get("sec.CRWV.ocf"));
  const azureH100 = get("azure.h100.eastus2.ondemand");
  const vacancy = get("cbre.na_primary.vacancy");
  const constructionMw = get("cbre.na_primary.under_construction_mw");
  const preleasedPct = get("cbre.na_primary.preleased_pct");
  const story = {
    credit: { story: creditStory(hy, ccc), hy, ccc },
    capex: {
      story: capexStory(hyperCapexTtm, hyperFcfTtm),
      capexTtm: hyperCapexTtm,
      fcfTtm: hyperFcfTtm,
    },
    neocloud: {
      story: neocloudStory("CoreWeave", crwvCapexTtm, crwvOcfTtm, get("sec.CRWV.debt")),
      capexTtm: crwvCapexTtm,
      ocfTtm: crwvOcfTtm,
    },
    rental: { story: rentalStory(awsH100, azureH100), aws: awsH100, azure: azureH100 },
    resale: {
      story: resaleStory(resaleIdx, freshOf("gpu_resale.amcompute.basket_index")),
      index: resaleIdx,
    },
    buildings: {
      story: buildingsStory(vacancy),
      constructionStory: constructionStory(constructionMw, preleasedPct),
      vacancy,
      construction: constructionMw,
      preleased: preleasedPct,
    },
  };

  const freshness: HomeFreshness = {
    ccc: freshOf("fred.BAMLH0A3HYC"),
    hy: freshOf("fred.BAMLH0A0HYM2"),
    capex: freshOf(...capexIds),
    fcf: freshOf(...fcfIds),
    crwv: freshOf("sec.CRWV.capex", "sec.CRWV.ocf"),
    aws: freshOf("aws.h100.us-east-1.ondemand"),
    resale: freshOf("gpu_resale.amcompute.basket_index"),
    vacancy: freshOf("cbre.na_primary.vacancy"),
    construction: freshOf("cbre.na_primary.under_construction_mw"),
    preleased: freshOf("cbre.na_primary.preleased_pct"),
  };

  const alertHistory = withCurrentWording(alerts);
  return {
    freshness,
    story,
    riskRead: riskReadFromAlerts(alertHistory),
    // Same alerts as the overall read, so the two always agree.
    steps: stepReads(alertHistory),
    divergences,
  };
});
