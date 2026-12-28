// docs/evidence/3.1.0-rc.1-20261207/c04/: the comparison of the 1972 bridge
// with IERS EOP 20 C04, which the repository no longer carries. Its results
// must hold aggregates only: no row, no per-day value, and no date or sign of
// a difference, since a day's signed difference and this engine's own value
// that day give back C04's. This holds the committed output and its
// generator to that; it does not rerun the comparison, which needs a copy of
// C04 kept outside the repository.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const DIR = new URL("../docs/evidence/3.1.0-rc.1-20261207/c04/", import.meta.url);
const results = JSON.parse(readFileSync(new URL("results.json", DIR), "utf8"));
const generator = readFileSync(new URL("compare-c04.mjs", DIR), "utf8");

/** Every [path, value] pair of a JSON value's leaves. */
const leaves = (value, path = "") =>
  value !== null && typeof value === "object"
    ? Object.entries(value).flatMap(([key, entry]) => leaves(entry, path ? `${path}.${key}` : key))
    : [[path, value]];

describe("the C04 comparison of 3.1.0-rc.1's evidence", () => {
  it("holds the aggregates only, under fixed keys", () => {
    expect(Object.keys(results)).toEqual(["what", "source", "build", "reference", "span", "place", "ut1MinusUtcAgainstC04", "ttAgainstLeapSeconds", "ttAgainst3_0_0", "moonAgainst3_0_0", "mcAgainst3_0_0", "ascAgainst3_0_0"]);
    expect(Object.keys(results.ut1MinusUtcAgainstC04)).toEqual(["maxAbsSeconds", "rmsSeconds", "meanSeconds", "daysWithinBand", "daysWithinTwiceBand", "band"]);
    for (const key of ["ttAgainstLeapSeconds", "ttAgainst3_0_0"]) expect(Object.keys(results[key])).toEqual(["maxAbsSeconds"]);
    for (const key of ["moonAgainst3_0_0", "mcAgainst3_0_0", "ascAgainst3_0_0"]) expect(Object.keys(results[key])).toEqual(["maxAbsArcsec"]);
    expect(results.span).toMatchObject({ from: "1972-01-01", to: "1973-01-01", days: 367, bases: ["leap-utc-model-ut1"] });
  });

  it("pairs no date with a difference, and gives no difference a sign but the mean over all days", () => {
    const dated = leaves(results).filter(([, value]) => typeof value === "string" && /\b\d{4}-\d{2}-\d{2}\b/u.test(value));
    expect(dated.map(([path]) => path)).toEqual(["span.from", "span.to"]);
    for (const [path, value] of leaves(results)) {
      if (typeof value !== "number" || path === "ut1MinusUtcAgainstC04.meanSeconds") continue;
      expect(value, path).toBeGreaterThanOrEqual(0);
    }
    expect(Object.keys(results).join()).not.toMatch(/date|signed|day\b/iu);
  });

  it("rounds every C04-derived aggregate coarsely so no 7-decimal daily observation can be recovered", () => {
    const isCoarse = (value, decimals) => {
      const scaled = value * 10 ** decimals;
      return Math.abs(scaled - Math.round(scaled)) < 1e-9;
    };
    const { maxAbsSeconds, rmsSeconds, meanSeconds } = results.ut1MinusUtcAgainstC04;
    for (const [label, value] of [["maxAbsSeconds", maxAbsSeconds], ["rmsSeconds", rmsSeconds], ["meanSeconds", meanSeconds]]) {
      expect(isCoarse(value, 4), `${label} (${value}) must have at most 4 decimal places`).toBe(true);
    }
    expect(isCoarse(results.mcAgainst3_0_0.maxAbsArcsec, 3), "mc max must have at most 3 decimal places").toBe(true);
    expect(isCoarse(results.ascAgainst3_0_0.maxAbsArcsec, 3), "asc max must have at most 3 decimal places").toBe(true);
    expect(isCoarse(results.ttAgainst3_0_0.maxAbsSeconds, 8), "tt max vs 3.0.0 must have at most 8 decimal places").toBe(true);
    expect(isCoarse(results.moonAgainst3_0_0.maxAbsArcsec, 8), "moon max vs 3.0.0 must have at most 8 decimal places").toBe(true);
    expect(generator).toContain("ceilDec(");
  });

  it("comes from a generator that keeps no date or sign and refuses any file but the two pinned ones", () => {
    expect(generator).not.toMatch(/maxSigned|maxDate|minSigned/u);
    expect(generator).toContain("e85f6211d216b8dc1988fddef6da9c079c522e1e4830fda3ac9a4639fe317d55");
    expect(generator).toContain("e16cfbba34574b8bad3cf81e2e56a84c2b4bbfd3c822cf9ebdd860bf97d711dc");
    expect(generator).toMatch(/neither of the pinned files/u);
    expect(results.source.sha256).toMatch(/^(e85f6211d216b8dc|e16cfbba34574b8b)/u);
  });
});
