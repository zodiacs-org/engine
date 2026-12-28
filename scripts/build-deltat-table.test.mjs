import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DELTA_T_TABLE } from "../src/deltat.ts";
import { unpackCarried } from "./carried-archive.mjs";
import {
  FROM,
  USNO,
  USNO_TO,
  buildTable,
  centiseconds,
  committedTable,
  differences,
  mjdOfYear,
  parseUsno,
  readSources,
  yearOfMjd
} from "./build-deltat-table.mjs";

/*
 * The ΔT model's table (src/deltat.ts) against its committed sources: USNO's
 * historic_deltat.data to 1973.0, and finals2000A.all with the leap-second
 * list after. A regression of the table to its sources, not accuracy
 * evidence: the model's agreement with IERS and USNO is src/deltat.test.ts's.
 */
describe("scripts/build-deltat-table.mjs", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const sources = readSources(root);
  const built = buildTable(sources);
  const text = readFileSync(new URL("../src/deltat.ts", import.meta.url), "utf8");

  it("rebuilds DELTA_T_TABLE knot for knot and digest for digest", () => {
    expect(differences(built, committedTable(text))).toEqual([]);
    expect(built.knots).toEqual([...DELTA_T_TABLE.knots]);
    expect(built.digest).toBe(DELTA_T_TABLE.digest);
    expect(built.digest).toBe("8b631e8e2776bd7d");
    expect(createHash("sha256").update(JSON.stringify([FROM, built.observedTo, built.predictedTo, ...built.knots])).digest("hex").slice(0, 16)).toBe(built.digest);
    expect([built.version, built.from, built.observedTo, built.predictedTo]).toEqual(["2026-09-24", 1941, 61_307, 61_680]);
  });

  it("takes the 33 whole years from 1941.0 to 1973.0 from USNO and the rest from finals2000A.all", () => {
    expect(built.knots).toHaveLength(91);
    expect(built.sources.filter((source) => source === "usno")).toHaveLength(33);
    expect(built.sources.slice(0, 33).every((source) => source === "usno")).toBe(true);
    expect(built.sources.slice(33, 86).every((source) => source === "finals")).toBe(true);
    expect(built.sources.slice(86)).toEqual(["observed", "predicted", "predicted", "predicted", "predicted"]);
    expect(USNO_TO - FROM + 1).toBe(33);
    // 1973.0 on the model's years is 1972-12-31T18:00Z, before finals2000A.all's first row, 1973-01-02.
    expect(mjdOfYear(1973)).toBe(41_682.75);
    expect(mjdOfYear(1973)).toBeLessThan(41_684);
    expect(mjdOfYear(1974)).toBeGreaterThan(41_684);
    // The USNO rows themselves, rounded to 0.01 s: 1962.0 is 33.992 s, 1973.0 is 43.373 s.
    const usno = parseUsno(sources.usnoText);
    expect(usno.get(1962)).toBe(33.992);
    expect(usno.get(1973)).toBe(43.373);
    built.absolute.slice(0, 33).forEach((value, index) => expect(value).toBe(Math.round(usno.get(FROM + index) * 100)));
  });

  /*
   * 3.0.0's table is read from its carried archive at test time, so that its
   * values, three of which came from IERS EOP 20 C04, are not written here.
   */
  describe("against the table 3.0.0 carried", () => {
    let archive;
    let then;
    beforeAll(async () => {
      archive = unpackCarried("3.0.0");
      ({ DELTA_T_TABLE: then } = await archive.load("deltat.js"));
    }, 120_000);
    afterAll(() => archive?.remove());

    it("moves the knots of 1962.0, 1966.0 and 1968.0 by 0.01 s each, and no other", () => {
      expect(then.digest).toBe("6371988c510a1c6c");
      expect([then.from, then.observedTo, then.predictedTo, then.knots.length]).toEqual([built.from, built.observedTo, built.predictedTo, built.knots.length]);
      // Its knots are differences; added up, they are the absolute values in 0.01 s.
      let total = 0;
      const before = then.knots.map((step) => (total += step));
      const moved = built.absolute.flatMap((value, index) => (value === before[index] ? [] : [[FROM + index, Math.abs(value - before[index])]]));
      expect(moved).toEqual([[1962, 1], [1966, 1], [1968, 1]]);
      // The digest 3.0.0 carried is its own knots', by the same rule.
      expect(createHash("sha256").update(JSON.stringify([then.from, then.observedTo, then.predictedTo, ...then.knots])).digest("hex").slice(0, 16)).toBe(then.digest);
    });
  });

  it("checks the committed USNO file by its size and SHA-256, and the years by the model's rule", () => {
    expect(USNO).toMatchObject({ file: "historic_deltat.data", bytes: 30_345, sha256: "9f43514119060601a00624a5d9287a91b0b1f5e12bec5209bbabda90b392b70b" });
    expect(Buffer.byteLength(sources.usnoText, "latin1")).toBe(30_345);
    expect(yearOfMjd(mjdOfYear(2027))).toBe(2027);
    expect(() => centiseconds(1.005)).toThrow(/half of 0.01 s/);
    expect(centiseconds(33.992)).toBe(3399);
    expect(centiseconds(36.546)).toBe(3655);
  });

  it("reports a table that differs from its sources", () => {
    const committed = committedTable(text);
    const edited = { ...committed, knots: committed.knots.map((knot, index) => (index === 21 ? knot + 1 : knot)) };
    expect(differences(built, edited)).toEqual([`knot 21 (1962.0) is ${committed.knots[21] + 1}, rebuilt ${committed.knots[21]}`]);
    expect(differences(built, { ...committed, digest: "0000000000000000" })).toEqual(['digest is "0000000000000000", rebuilt "8b631e8e2776bd7d"']);
  });
});
