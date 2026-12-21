import { describe, expect, it } from "vitest";
import { prospectusRows } from "./prospectus";

const s = (id: string) => ({ id });

describe("prospectusRows", () => {
  it("lines up a company's figures by metric and column, in table order", () => {
    const rows = prospectusRows(
      [
        s("prospectus.ANT.rpo_9m"),
        s("prospectus.ANT.revenue_9m"),
        s("prospectus.ANT.revenue_fy"),
        s("prospectus.OTHER.capex_fy"),
      ],
      "ANT",
    );
    expect(rows.map((r) => [r.key, r.cells.fy?.id, r.cells["9m"]?.id])).toEqual([
      ["revenue", "prospectus.ANT.revenue_fy", "prospectus.ANT.revenue_9m"],
      ["rpo", undefined, "prospectus.ANT.rpo_9m"],
    ]);
  });

  it("is empty for a company without a prospectus", () => {
    expect(prospectusRows([s("prospectus.ANT.rpo_9m")], "CRWV")).toEqual([]);
  });
});
