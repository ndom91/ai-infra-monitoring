import { describe, expect, it } from "vitest";
import { spreadLabels } from "./endLabels";

describe("spreadLabels", () => {
  it("leaves labels that already sit apart where they are", () => {
    expect(spreadLabels([80, 10, 45], 13, 0, 100)).toEqual([80, 10, 45]);
  });

  it("separates crowded labels, keeps their order and stays in bounds", () => {
    const out = spreadLabels([98, 97, 99], 13, 0, 100);
    expect(out).toEqual([87, 74, 100]);
  });
});
