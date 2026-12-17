import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import * as generator from "./build-time-scales.mjs";
import { LAST_LEAP_SECOND_MJD, build, parseFinalsRows, parseLeapSeconds, readSources, render } from "./build-time-scales.mjs";

/*
 * The generator's inputs are committed (scripts/time-scale-sources/), so its
 * check runs here, from the checkout alone: IERS replaces finals2000A.all
 * every day, and the file of 2026-09-24 cannot be fetched again.
 */
describe("scripts/build-time-scales.mjs", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const sources = readSources(root);
  const inputs = () => ({ leapText: sources.leapText, finals: parseFinalsRows(sources.finalsText) });

  it("rebuilds src/time-scale-data.ts byte for byte from its committed sources", () => {
    const committed = readFileSync(new URL("../src/time-scale-data.ts", import.meta.url), "utf8");
    expect(render(build(inputs()))).toBe(committed);
  });

  it("begins the table with finals2000A.all on 1973-01-02, its grid on that day, with the table's bound over every row", () => {
    const { table, stats, knots } = build(inputs());
    expect([table.from, table.observedTo, table.to]).toEqual([41_684, 61_307, 61_680]);
    expect(stats.rows).toBe(19_997);
    expect(stats.worst).toBeLessThanOrEqual(table.bound);
    expect(table.bound).toBe(0.00079);
    // Every third day from the first row, and the last row: 6,667 knots.
    expect(knots[0]).toBe(table.from);
    expect(knots.slice(0, -1).every((mjd, index) => mjd === table.from + index * table.step)).toBe(true);
    expect(knots.at(-1)).toBe(table.to);
    expect(knots).toHaveLength(6667);
    // 1972 is the leap-second list's and the ΔT model's (src/time-scale.ts): the table begins 367 days after the list.
    expect(table.from - (parseLeapSeconds(sources.leapText).rows[0][0] / 86400 + 15020)).toBe(367);
  });

  it("reads no series but finals2000A.all and the leap-second list", () => {
    const { table } = build(inputs());
    expect(Object.keys(table)).not.toContain("earlySource");
    expect(Object.keys(table)).not.toContain("head");
    expect(Object.keys(generator).sort()).toEqual(
      ["FINALS", "LAST_LEAP_SECOND_MJD", "LEAP_SECONDS", "SOURCES", "build", "finalsRowsText", "parseFinals", "parseFinalsRows", "parseLeapSeconds", "readSources", "render"].sort()
    );
    const text = render(build(inputs()));
    expect(text).not.toMatch(/\bC04\b|eopc04/i);
    expect(existsSync(new URL("./time-scale-sources/eopc04-1972.txt", import.meta.url))).toBe(false);
  });

  it("refuses a table that does not begin after the leap-second list, and a list whose own hash fails", () => {
    const { finals, leapText } = inputs();
    // Rows from 1971-12-31 on, made up: the first falls before the list's first day.
    const early = [[41_316, "I", 0, 0], ...finals];
    expect(() => build({ leapText, finals: early })).toThrow(/does not begin after the leap-second list/);
    expect(() => parseLeapSeconds(leapText.replace(/^(3692217600\s+)37/m, "$138"))).toThrow(/does not match its #h/);
  });

  it("stops on a leap second after 2017-01-01, which would break the continuous-UTC rule", () => {
    const { finals, leapText } = inputs();
    expect(LAST_LEAP_SECOND_MJD).toBe(57_754);
    // The committed list's last change is 2017-01-01 (NTP 3692217600), to 37 s.
    const last = parseLeapSeconds(leapText).rows.at(-1);
    expect(last).toEqual([3_692_217_600, 37]);
    // The same list with a 38 s change on 2028-01-01 (NTP 3912019200) and its #h line recomputed, so only the new guard can refuse it.
    const lines = leapText.split("\n");
    const at = lines.findIndex((line) => line.startsWith("3692217600"));
    lines.splice(at + 1, 0, "3912019200\t38\t# 1 Jan 2028");
    const { updated, expires, rows } = parseLeapSecondsLoose(lines.join("\n"));
    const sha1 = createHash("sha1").update([updated, expires, ...rows.flat()].join("")).digest("hex");
    const words = sha1.match(/.{8}/g).join(" ");
    const forged = lines.map((line) => (line.startsWith("#h") ? `#h\t${words}` : line)).join("\n");
    expect(parseLeapSeconds(forged).rows.at(-1)).toEqual([3_912_019_200, 38]);
    expect(() => build({ leapText: forged, finals })).toThrow(/after 2017-01-01/);
    // The committed list passes it.
    expect(() => build({ leapText, finals })).not.toThrow();
  });

  it("sets TIME_SCALE_DATA.expires to the earlier of leapSeconds.expires and ut1.to in both orderings", () => {
    const { finals, leapText } = inputs();
    // Committed sources: leap-second list expires 2027-06-28, earlier than UT1 table end 2027-10-02.
    expect(render(build({ leapText, finals }))).toContain('  expires: "2027-06-28"\n');
    // Synthetic list expiring 2027-12-28 (NTP 4038940800), later than UT1 table end 2027-10-02.
    const laterNtp = (Date.UTC(2027, 11, 28) / 1000) + 2_208_988_800;
    const lines = leapText.split("\n").map((line) => (line.startsWith("#@") ? `#@\t${laterNtp}` : line));
    const { updated, expires, rows } = parseLeapSecondsLoose(lines.join("\n"));
    const sha1 = createHash("sha1").update([updated, expires, ...rows.flat()].join("")).digest("hex");
    const words = sha1.match(/.{8}/g).join(" ");
    const laterList = lines.map((line) => (line.startsWith("#h") ? `#h\t${words}` : line)).join("\n");
    const rendered = render(build({ leapText: laterList, finals }));
    expect(rendered).toContain('leapSeconds: /*#__PURE__*/ Object.freeze({ updated: "2026-07-06", expires: "2027-12-28" })');
    expect(rendered).toContain('  expires: "2027-10-02"\n');
  });
});

/** The list's numbers without its hash check, to forge a list in a test. */
function parseLeapSecondsLoose(text) {
  const rows = [];
  let updated = null;
  let expires = null;
  for (const line of text.split("\n")) {
    if (line.startsWith("#$")) updated = Number(line.slice(2).trim());
    else if (line.startsWith("#@")) expires = Number(line.slice(2).trim());
    else if (line.trim() && !line.startsWith("#")) {
      const [ntp, dtai] = line.trim().split(/\s+/);
      rows.push([Number(ntp), Number(dtai)]);
    }
  }
  return { rows, updated, expires };
}
