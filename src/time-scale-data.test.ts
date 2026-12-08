// TIME_SCALE_DATA (from 3.1.0-rc.2): the dates of the IERS data timeBasis
// reads, which scripts/build-time-scales.mjs writes as literals beside the
// tables themselves. Its values are checked here against the tables and the
// bounds the time basis compares instants with, and against what timeBasis
// does on each side of each date; the generator's own test rebuilds the file
// byte for byte. Nothing here compares a date with today's: the dates move
// with a refresh of the tables, not with the calendar.
import { describe, expect, it } from "vitest";

import * as core from "./core.js";
import * as root from "./index.js";
import { LEAP_SECONDS_EXPIRE_MS, UT1_FROM_MS, UT1_OBSERVED_TO_MS, UT1_TO_MS } from "./time-scale-data.js";
import { LEAP_SECOND_LIST, TIME_SCALE_DATA, UT1_DATA } from "./time-scale.js";
import type { TimeScaleData } from "./time-scale.js";
import * as time from "./time.js";

const DAY = 86_400_000;
const isoOfMjd = (mjd: number) => new Date((mjd - 40_587) * DAY).toISOString().slice(0, 10);
const data: TimeScaleData = TIME_SCALE_DATA;
const dates = [data.leapSeconds.updated, data.leapSeconds.expires, data.ut1.version, data.ut1.from, data.ut1.observedTo, data.ut1.to, data.expires];

describe("TIME_SCALE_DATA", () => {
  it("gives the bounds the time basis compares instants with, as dates", () => {
    expect(Date.parse(data.leapSeconds.expires)).toBe(LEAP_SECONDS_EXPIRE_MS);
    expect(Date.parse(data.ut1.from)).toBe(UT1_FROM_MS);
    expect(Date.parse(data.ut1.observedTo)).toBe(UT1_OBSERVED_TO_MS);
    expect(Date.parse(data.ut1.to)).toBe(UT1_TO_MS);
  });

  it("names the tables the engine carries: the list's dates, the UT1 table's file date, digest and days", () => {
    expect(data.leapSeconds).toEqual({ updated: LEAP_SECOND_LIST.updated, expires: LEAP_SECOND_LIST.expires });
    expect(data.ut1).toEqual({
      version: UT1_DATA.version,
      digest: UT1_DATA.digest,
      from: isoOfMjd(UT1_DATA.from),
      observedTo: isoOfMjd(UT1_DATA.observedTo),
      to: isoOfMjd(UT1_DATA.to)
    });
  });

  it("expires on the earlier of the list's expiry and the table's last day", () => {
    const earlier = Math.min(Date.parse(data.leapSeconds.expires), Date.parse(data.ut1.to));
    expect(Date.parse(data.expires)).toBe(earlier);
    expect([data.leapSeconds.expires, data.ut1.to]).toContain(data.expires);
  });

  it("writes every date as YYYY-MM-DD, which Date reads as 0h UTC and writes back the same", () => {
    for (const date of dates) {
      expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Date.parse(date) % DAY).toBe(0);
      expect(new Date(Date.parse(date)).toISOString().slice(0, 10)).toBe(date);
    }
  });

  it("is frozen throughout, with exactly its documented fields", () => {
    expect([Object.isFrozen(data), Object.isFrozen(data.leapSeconds), Object.isFrozen(data.ut1)]).toEqual([true, true, true]);
    expect(Object.keys(data)).toEqual(["leapSeconds", "ut1", "expires"]);
    expect(Object.keys(data.leapSeconds)).toEqual(["updated", "expires"]);
    expect(Object.keys(data.ut1)).toEqual(["version", "digest", "from", "observedTo", "to"]);
  });

  it("marks where timeBasis changes what it reads, on UTC input", () => {
    const expiry = Date.parse(data.leapSeconds.expires);
    const to = Date.parse(data.ut1.to);
    const listedEnd = Math.min(expiry, to + 1);
    expect(time.timeBasis(listedEnd - 1).timeScale.leapSeconds?.listed).toBe(true);
    expect(time.timeBasis(listedEnd).timeScale.leapSeconds?.listed).toBe(false);
    expect(time.timeBasis(expiry).timeScale.leapSeconds?.listed).toBe(false);
    const from = Date.parse(data.ut1.from);
    expect(time.timeBasis(from - 1).timeScale.basis).toBe("leap-utc-model-ut1");
    expect(time.timeBasis(from).timeScale.basis).toBe("iers");
    const observedTo = Date.parse(data.ut1.observedTo);
    expect(time.timeBasis(observedTo).timeScale.ut1MinusUtc?.source).toBe("observed");
    expect(time.timeBasis(observedTo + 1).timeScale.ut1MinusUtc?.source).toBe("predicted");
    expect(time.timeBasis(observedTo + DAY).timeScale.ut1MinusUtc?.source).toBe("predicted");
    expect(time.timeBasis(to).timeScale.basis).toBe("iers");
    expect(time.timeBasis(to + 1).timeScale.basis).toBe("continuous-utc");
    expect(time.timeBasis(to + 1).timeScale.leapSeconds?.listed).toBe(false);
    // Inside the table a chart's ΔT names the table by its file date and digest.
    const { deltaT } = time.timeBasis(from);
    expect([deltaT.table, deltaT.tableDigest]).toEqual([data.ut1.version, data.ut1.digest]);
  });

  it("is one object in the time entry, the root and the core entry", () => {
    expect(time.TIME_SCALE_DATA).toBe(TIME_SCALE_DATA);
    expect(root.TIME_SCALE_DATA).toBe(TIME_SCALE_DATA);
    expect(core.TIME_SCALE_DATA).toBe(TIME_SCALE_DATA);
  });
});
