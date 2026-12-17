/*
 * Natal records and the 1972 bridge (docs/time.md, "Receipts"): from
 * 3.1.0-rc.1 a chart from 1972-01-01 to 1973-01-01 takes TT from the leap
 * seconds and UT1 from the ΔT model, basis "leap-utc-model-ut1". Its record is
 * written under one of two sets appended at the end of
 * NATAL_RECEIPT_CONVENTION_SETS, which require the feature
 * "time-basis-leap-utc-model-ut1", so that 3.0.0, which read 1972 from another
 * IERS table, refuses it as unsupported_feature.
 *
 * The records 3.0.0 wrote are read here from its carried archive, run at test
 * time (scripts/carried-archive.mjs), so that the 1972 values it derived are
 * not committed. Synthetic instants and public places only.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { unpackCarried } from "../scripts/carried-archive.mjs";
import { natalChart } from "./api.js";
import { calc, events, searchLunations, searchStations } from "./calc.js";
import { natalConventionIds } from "./conventions.js";
import { useDe440 } from "./de440-pack.js";
import { DELTA_T_TABLE } from "./deltat.js";
import { setDefaultEphemeris } from "./ephemeris.js";
import {
  NATAL_RECEIPT_CONVENTION_SETS,
  createNatalEnvelope,
  natalReplayInput,
  parseNatalEnvelope,
  serializeNatalEnvelope
} from "./receipt.js";
import type { NatalEnvelope } from "./receipt.js";
import { UT1_DATA } from "./time-scale.js";
import type { BirthInput, Chart } from "./types.js";

const PLACE = { latitude: 60.17, longitude: 24.94, houseSystem: "placidus" as const };
const BIRTH_1972 = { utc: "1972-05-17T08:30:00Z", ...PLACE };
const FEATURE = "time-basis-leap-utc-model-ut1";
const TIME_SCALE =
  "tt-from-leap-seconds-and-ut1-from-delta-t-model-1972-01-01-to-1973-01-01;tt-from-leap-seconds-and-ut1-from-iers-1973-01-02-to-table-end;" +
  "tt-utc-plus-69.184s-and-ut1-from-delta-t-model-after;delta-t-model-before-1972;in-result";
const OLD_TIME_SCALE = "tt-from-leap-seconds-and-ut1-from-iers-1972-to-table-end;delta-t-model-otherwise;in-result";
const CALC_ID = `time:${TIME_SCALE.slice(0, -";in-result".length)}`;
const LEGACY_CALC_ID = "time:tt-from-leap-seconds-and-ut1-from-iers-1972-to-table-end;delta-t-model-otherwise";

const parsed = (json: string): NatalEnvelope => {
  const result = parseNatalEnvelope(json);
  if (!result.ok) throw new Error(result.code);
  return result.envelope;
};
const written = (chart: Chart) => serializeNatalEnvelope(createNatalEnvelope(chart));
/** The ids the edited fields name, so that only the rule under test can refuse the record. */
const withOwnIds = (envelope: any) => {
  envelope.receipt.conventionIds = natalConventionIds(envelope);
  return JSON.stringify(envelope);
};
const code = (json: string) => {
  const result = parseNatalEnvelope(json);
  return result.ok ? "ok" : result.code;
};

afterAll(() => setDefaultEphemeris("astronomy-engine"));

describe("the conventions sets of the 1972 bridge", () => {
  it("are appended last, after the nine earlier sets, whose indices do not move", () => {
    expect(NATAL_RECEIPT_CONVENTION_SETS).toHaveLength(11);
    const [current, , , , , , de440, continuous, de440Continuous, bridge, de440Bridge] = NATAL_RECEIPT_CONVENTION_SETS;
    expect(current!.timeScale).toBe(OLD_TIME_SCALE);
    expect(de440!.timeScale).toBe(OLD_TIME_SCALE);
    expect(continuous!.timeScale).toMatch(/^tt-from-leap-seconds-and-ut1-from-iers-1972-to-table-end;tt-utc-plus-69\.184s/);
    expect(de440Continuous!.timeScale).toBe(continuous!.timeScale);
    expect(bridge).toEqual({ ...current, timeScale: TIME_SCALE });
    expect(de440Bridge).toEqual({ ...de440, timeScale: TIME_SCALE });
    expect(Object.isFrozen(bridge)).toBe(true);
    expect(Object.isFrozen(de440Bridge)).toBe(true);
  });
});

describe.each([false, true])("a record of a 1972 chart (DE440 pack: %s)", (de440) => {
  beforeAll(() => {
    if (de440) useDe440();
    else setDefaultEphemeris("astronomy-engine");
  });
  afterAll(() => setDefaultEphemeris("astronomy-engine"));

  it.each(["utc", "ut1", "tt"] as const)("on %s is written under the bridge's set, requires its feature, and replays to itself", (timeScale) => {
    const birth: BirthInput = { ...BIRTH_1972, ...(timeScale === "utc" ? {} : { timeScale }) };
    const chart = natalChart(birth);
    expect(chart.timeScale.basis).toBe("leap-utc-model-ut1");
    const json = written(chart);
    const envelope = parsed(json);
    expect(serializeNatalEnvelope(envelope)).toBe(json);
    expect(envelope.receipt.conventions).toEqual(NATAL_RECEIPT_CONVENTION_SETS[de440 ? 10 : 9]);
    expect(envelope.requiredFeatures).toEqual(["convention-ids", ...(de440 ? ["ephemeris-jpl-de440"] : []), FEATURE]);
    expect(envelope.receipt.conventionIds).toContain("time-basis:leap-utc-model-ut1");
    expect(envelope.receipt.conventionIds).toContain("ut1-source:model");
    expect(envelope.receipt.conventionIds).toContain("deltat-model:zodiacs-deltat/1");
    expect(envelope.result.timeScale).toMatchObject({ basis: "leap-utc-model-ut1", ut1MinusUtc: { sigma: 0.03, source: "model" }, leapSeconds: { taiMinusUtc: 10, listed: true } });
    expect(envelope.result.deltaT).toMatchObject({ model: "zodiacs-deltat/1", segment: "observed", sigma: 0.03, tableDigest: DELTA_T_TABLE.digest });
    // Its replay is the same request and the same chart, to the bit.
    const replay = natalChart(natalReplayInput(envelope));
    expect(replay.bodies).toEqual(chart.bodies);
    expect(replay.angles).toEqual(chart.angles);
    expect(replay.timeScale).toEqual(chart.timeScale);
    expect(replay.deltaT).toEqual(chart.deltaT);
  });

  it("keeps the earlier sets for a chart before 1972, from 1973-01-02 and pinned in 1972, with no new feature", () => {
    for (const birth of [
      { utc: "1971-12-31T23:59:59Z", ...PLACE },
      { utc: "1973-01-02T00:00:00Z", ...PLACE },
      { utc: "1973-01-05T06:56:44Z", ...PLACE },
      { ...BIRTH_1972, deltaT: 42.5 }
    ]) {
      const envelope = parsed(written(natalChart(birth)));
      expect(envelope.receipt.conventions, birth.utc).toEqual(NATAL_RECEIPT_CONVENTION_SETS[de440 ? 6 : 0]);
      expect(envelope.requiredFeatures, birth.utc).toEqual(["convention-ids", ...(de440 ? ["ephemeris-jpl-de440"] : [])]);
    }
    const pinned = parsed(written(natalChart({ ...BIRTH_1972, deltaT: 42.5 })));
    expect(pinned.result.timeScale).toEqual({ input: "utc", basis: "pinned", ut1MinusUtc: { seconds: 0, sigma: 0.9, source: "fallback" }, leapSeconds: null });
  });
});

describe("the bridge's record, as the codec checks it", () => {
  const json = () => written(natalChart(BIRTH_1972));
  /** The record with its ΔT naming another release's table, so that only the checks of the record's own shape apply. */
  const foreign = (edit: (envelope: any) => void = () => {}) => {
    const envelope = JSON.parse(json());
    envelope.result.deltaT.tableDigest = "0123456789abcdef";
    edit(envelope);
    return withOwnIds(envelope);
  };

  it("is accepted from another table with the same shape, as a claim, and verified against this engine's from its own", () => {
    expect(code(foreign())).toBe("ok");
    const edited = JSON.parse(json());
    edited.result.deltaT.seconds += 1e-6;
    edited.result.timeScale.ut1MinusUtc.seconds -= 1e-6;
    expect(code(withOwnIds(edited))).toBe("inconsistent_result");
  });

  it.each([
    ["without its feature", (e: any) => (e.requiredFeatures = ["convention-ids"])],
    ["under the current set", (e: any) => (e.receipt.conventions = { ...NATAL_RECEIPT_CONVENTION_SETS[0] })],
    ["naming 3.0.0", (e: any) => (e.receipt.engine.version = "3.0.0")],
    ["naming 3.1.0-rc.0", (e: any) => (e.receipt.engine.version = "3.1.0-rc.0")],
    ["with UT1 − UTC from IERS", (e: any) => (e.result.timeScale.ut1MinusUtc.source = "observed")],
    ["with another band", (e: any) => (e.result.timeScale.ut1MinusUtc.sigma = 0.02)],
    ["with no leap seconds", (e: any) => (e.result.timeScale.leapSeconds = null)],
    ["with leap seconds not listed", (e: any) => (e.result.timeScale.leapSeconds.listed = false)],
    ["with TAI − UTC 13 s", (e: any) => (e.result.timeScale.leapSeconds.taiMinusUtc = 13)],
    ["with a ΔT from IERS", (e: any) => (e.result.deltaT.model = "iers-utc/1")],
    ["with a predicted ΔT", (e: any) => (e.result.deltaT.segment = "predicted")],
    ["with ΔT and UT1 − UTC that do not add up", (e: any) => (e.result.deltaT.seconds += 0.001)],
    ["at an instant of 1971", (e: any) => (e.receipt.instant = "1971-12-31T23:59:59.000Z")],
    ["at an instant of 1973-01-02", (e: any) => (e.receipt.instant = "1973-01-02T00:00:00.000Z")]
  ])("is refused %s", (_, edit) => {
    expect(code(foreign(edit))).toBe("inconsistent_result");
  });

  it("is refused with UT1 − UTC of a second or more, or a model UT1 − UTC on the IERS basis", () => {
    expect(code(foreign((e) => {
      e.result.timeScale.ut1MinusUtc.seconds = 1;
      e.result.deltaT.seconds = 32.184 + 10 - 1;
    }))).toBe("inconsistent_result");
    const iers = JSON.parse(written(natalChart({ utc: "1990-06-15T12:30:00Z", ...PLACE })));
    iers.result.timeScale.ut1MinusUtc.source = "model";
    expect(code(withOwnIds(iers))).toBe("inconsistent_result");
  });

  /** A record this engine writes of `birth`, its ΔT naming another table, after `edit`. */
  const foreignOf = (birth: BirthInput, edit: (envelope: any) => void = () => {}) => {
    const envelope = JSON.parse(written(natalChart(birth)));
    envelope.result.deltaT.tableDigest = "0123456789abcdef";
    edit(envelope);
    return withOwnIds(envelope);
  };
  it("is refused with a TAI − UTC the leap-second list does not give at its instant, whatever table its ΔT names", () => {
    // May 1972 on UTC: 10 s. With 11 s and ΔT a second more, 32.184 s + (TAI − UTC) − (UT1 − UTC) is still ΔT.
    const tampered = (envelope: any) => {
      envelope.result.timeScale.leapSeconds.taiMinusUtc += 1;
      envelope.result.deltaT.seconds += 1;
    };
    expect(code(foreignOf(BIRTH_1972))).toBe("ok");
    expect(code(foreignOf(BIRTH_1972, tampered))).toBe("inconsistent_result");
    // The same on the IERS basis and on the continuous-UTC rule.
    for (const utc of ["1990-06-15T12:30:00Z", "2030-06-15T12:00:00Z"]) {
      expect(code(foreignOf({ utc, ...PLACE })), utc).toBe("ok");
      expect(code(foreignOf({ utc, ...PLACE }, tampered)), utc).toBe("inconsistent_result");
    }
    // Before 1972-01-01 the leap-second list does not apply: a foreign delta-t or iers receipt claiming a listed
    // offset there is refused.
    expect(code(foreignOf({ utc: "1971-06-15T12:00:00Z", ...PLACE }))).toBe("ok");
    expect(code(foreignOf({ utc: "1971-06-15T12:00:00Z", ...PLACE }, (e) => {
      e.result.timeScale.leapSeconds = { taiMinusUtc: 10, listed: true };
    }))).toBe("inconsistent_result");
    expect(code(foreignOf({ utc: "1973-06-15T12:00:00Z", ...PLACE }, (e) => {
      e.receipt.instant = "1971-06-15T12:00:00.000Z";
      e.result.timeScale.leapSeconds = { taiMinusUtc: 10, listed: true };
    }))).toBe("inconsistent_result");
  });

  it("accepts the list's TAI − UTC on either side of 1972-07-01 and inside both leap seconds of 1972, on TT and UT1 input", () => {
    const J2000 = Date.UTC(2000, 0, 1, 12);
    expect(parsed(foreignOf({ utc: "1972-05-17T08:30:00Z", ...PLACE })).result.timeScale!.leapSeconds!.taiMinusUtc).toBe(10);
    expect(parsed(foreignOf({ utc: "1972-07-01T00:00:00Z", ...PLACE })).result.timeScale!.leapSeconds!.taiMinusUtc).toBe(11);
    expect(code(foreignOf({ utc: "1972-07-01T00:00:00Z", ...PLACE }, (e) => {
      e.result.timeScale.leapSeconds.taiMinusUtc = 10;
      e.result.deltaT.seconds -= 1;
    }))).toBe("inconsistent_result");
    for (const [at, old] of [[Date.UTC(1972, 6, 1), 10], [Date.UTC(1973, 0, 1), 11]] as const) {
      // 23:59:60.5 on UTC, given on TT, and the same instant on UT1: the old TAI − UTC holds.
      const tt = new Date(at + old * 1000 + 500 + 32_184).toISOString();
      const chart = natalChart({ utc: tt, timeScale: "tt", ...PLACE });
      expect(chart.timeScale).toMatchObject({ basis: "leap-utc-model-ut1", leapSeconds: { taiMinusUtc: old } });
      const ut1 = new Date(Math.round(J2000 + (Date.parse(tt) - J2000 - chart.deltaT.seconds * 1000))).toISOString();
      for (const birth of [{ utc: tt, timeScale: "tt" as const, ...PLACE }, { utc: ut1, timeScale: "ut1" as const, ...PLACE }]) {
        const envelope = parsed(foreignOf(birth));
        expect(envelope.result.timeScale!.leapSeconds!.taiMinusUtc, `${birth.timeScale} ${birth.utc}`).toBe(old);
        // The new value, a second early, is refused there, with ΔT = 32.184 s + (TAI − UTC) − (UT1 − UTC) kept: on TT
        // input with ΔT a second more, on UT1 input with UT1 − UTC a second more. (On UT1 input the record's TAI is
        // UT1 + ΔT − 32.184 s, so a ΔT a second more moves TAI past the leap second, where the new value holds: that
        // record is consistent with the list, and only its table, recomputed where its digest is this engine's,
        // refutes its ΔT.)
        expect(code(foreignOf(birth, (e) => {
          e.result.timeScale.leapSeconds.taiMinusUtc += 1;
          if (birth.timeScale === "tt") e.result.deltaT.seconds += 1;
          else e.result.timeScale.ut1MinusUtc.seconds += 1;
        })), `${birth.timeScale} ${birth.utc}`).toBe("inconsistent_result");
      }
    }
  });

  it("is refused by an unknown feature first, as an earlier engine refuses this one", () => {
    const unknown = JSON.parse(json());
    unknown.requiredFeatures.push("time-basis-something-else");
    expect(code(JSON.stringify(unknown))).toBe("unsupported_feature");
  });
});

describe("calc receipts in 1972", () => {
  const timeIds = (result: any): string[] => result.receipt.conventions.filter((id: string) => id.startsWith("time:tt-"));

  it("name the bridge's time-basis id where an instant is on the bridge, the natal set's less its in-result", () => {
    expect(CALC_ID).toBe(`time:${NATAL_RECEIPT_CONVENTION_SETS[9]!.timeScale!.replace(/;in-result$/, "")}`);
    for (const time of ["1972-05-17T08:30:00Z", { jd: 2441454.854, scale: "ut1" }, { jd: 2441454.854, scale: "tt" }]) {
      const result = calc({ body: "Mars", time } as never) as any;
      expect(result.status).toBe("ok");
      expect(result.receipt.instants[0].timeScale.basis).toBe("leap-utc-model-ut1");
      expect(timeIds(result)).toEqual([CALC_ID]);
    }
  });

  it("keep the legacy id from 1973-01-02, before 1972 and under a pin", () => {
    for (const time of ["1973-01-02T00:00:00Z", "1971-12-31T23:59:59Z", { iso: "1972-05-17T08:30:00Z", deltaT: 42.5 }]) {
      const result = calc({ body: "Mars", time } as never) as any;
      expect(result.receipt.instants[0].timeScale.basis).not.toBe("leap-utc-model-ut1");
      expect(timeIds(result)).toEqual([LEGACY_CALC_ID]);
    }
  });

  it("name the bridge's id for a search whose window holds 1972 though neither end is on the bridge", () => {
    // The Sun at 180° on 1972-09-22, inside a window from 1971 (the ΔT model) to 1973-01-03 (IERS).
    const result = events({ kind: "longitude-crossing", body: "Sun", longitude: 180, from: "1971-12-31", to: "1973-01-03" }) as any;
    expect(result.status).toBe("ok");
    expect(result.receipt.instants.map((instant: any) => instant.timeScale.basis)).toEqual(["delta-t", "iers"]);
    expect(result.events).toHaveLength(1);
    expect(result.events[0].at.slice(0, 10)).toBe("1972-09-22");
    // The event's UT1 is the bridge's, with the model's band.
    expect(result.events[0].band.ut1).toBe(0.03);
    expect(timeIds(result)).toEqual([CALC_ID]);
    for (const search of [
      searchStations({ body: "Mercury", from: "1971-12-01", to: "1973-01-31" }),
      searchLunations({ phaseDegrees: 0, from: "1971-12-01", to: "1973-01-31" })
    ] as any[]) {
      expect(search.status).toBe("ok");
      expect(search.receipt.instants.map((instant: any) => instant.timeScale.basis)).toEqual(["delta-t", "iers"]);
      expect(search.events.length).toBeGreaterThan(0);
      expect(timeIds(search)).toEqual([CALC_ID]);
    }
    // A window that does not reach 1972 keeps the legacy id.
    for (const [from, to] of [["1971-01-01", "1971-12-01"], ["1973-02-01", "1974-01-01"]] as const) {
      expect(timeIds(events({ kind: "longitude-crossing", body: "Sun", longitude: 180, from, to }) as any)).toEqual([LEGACY_CALC_ID]);
      expect(timeIds(searchLunations({ phaseDegrees: 0, from, to }) as any)).toEqual([LEGACY_CALC_ID]);
    }
  });

  it("name the bridge's id once for a search whose ends straddle 1972-01-01 or 1973-01-02", () => {
    for (const [from, to] of [["1971-12-01", "1972-02-01"], ["1972-12-01", "1973-02-01"]] as const) {
      const result = events({ kind: "longitude-crossing", body: "Sun", longitude: 280, from, to }) as any;
      expect(result.status).toBe("ok");
      const bases = new Set(result.receipt.instants.map((instant: any) => instant.timeScale.basis));
      expect(bases.has("leap-utc-model-ut1")).toBe(true);
      expect(timeIds(result)).toEqual([CALC_ID]);
    }
  });
});

/*
 * Across the release: what 3.0.0, from its carried archive, makes of a record
 * of the bridge, and what this engine makes of the records 3.0.0 wrote.
 */
describe("records across 3.0.0 and 3.1.0-rc.1", () => {
  let archive: ReturnType<typeof unpackCarried> | undefined;
  let then: {
    natalChart: (birth: BirthInput) => Chart;
    createNatalEnvelope: typeof createNatalEnvelope;
    serializeNatalEnvelope: typeof serializeNatalEnvelope;
    parseNatalEnvelope: typeof parseNatalEnvelope;
  };
  beforeAll(async () => {
    archive = unpackCarried("3.0.0");
    const root = (await archive.load("index.js")) as { natalChart: (birth: BirthInput) => Chart };
    const receipt = (await archive.load("receipt.js")) as typeof then;
    then = { ...receipt, natalChart: root.natalChart };
  }, 120_000);
  afterAll(() => archive?.remove());

  it("3.0.0 refuses a 1972 record of 3.1.0-rc.1 as unsupported_feature, with its feature and without", () => {
    const json = written(natalChart(BIRTH_1972));
    expect(then.parseNatalEnvelope(json)).toEqual({ ok: false, code: "unsupported_feature" });
    // Stripped of its feature, the set alone is one 3.0.0 does not know.
    const withoutFeature = JSON.parse(json);
    withoutFeature.requiredFeatures = ["convention-ids"];
    expect(then.parseNatalEnvelope(JSON.stringify(withoutFeature))).toEqual({ ok: false, code: "unsupported_feature" });
    // The receipt alone, outside its envelope, is no envelope 3.0.0 knows, nor this engine.
    const receiptAlone = JSON.stringify(JSON.parse(json).receipt);
    expect(then.parseNatalEnvelope(receiptAlone)).toEqual({ ok: false, code: "unsupported_version" });
    expect(parseNatalEnvelope(receiptAlone)).toEqual({ ok: false, code: "unsupported_version" });
    // A record of 3.1.0-rc.1 from 1973-01-02 is one 3.0.0 reads: the same set, its ΔT a claim of another table.
    expect(then.parseNatalEnvelope(written(natalChart({ utc: "1973-01-05T06:56:44Z", ...PLACE })))).toMatchObject({ ok: true });
  });

  it.each([
    ["1972, on UTC", BIRTH_1972],
    ["1973-01-05, on UTC", { utc: "1973-01-05T06:56:44Z", ...PLACE }],
    ["1972, pinned", { ...BIRTH_1972, deltaT: 42.5 }],
    ["1972, on TT", { ...BIRTH_1972, timeScale: "tt" as const }]
  ])("3.1.0-rc.1 reads 3.0.0's record of %s byte for byte, and its replay reports the clock, not corruption", (_, birth) => {
    const json = then.serializeNatalEnvelope(then.createNatalEnvelope(then.natalChart(birth as BirthInput)));
    const envelope = parsed(json);
    expect(serializeNatalEnvelope(envelope)).toBe(json);
    expect(envelope.receipt.engine.version).toBe("3.0.0");
    expect(envelope.receipt.conventions).toEqual(NATAL_RECEIPT_CONVENTION_SETS[0]);
    const replay = natalChart(natalReplayInput(envelope));
    const stored = envelope.result;
    const pinned = "deltaT" in birth;
    const bridged = !pinned && birth.utc.startsWith("1972");
    // The positions come from TT, which the leap seconds give as before: to 1e-9 degrees where TT is reckoned in
    // another order. The true nodes come from astronomy-engine's Moon state, whose velocity is a difference over
    // ±1e-5 days, so TT split another way into UT1 and ΔT moves them in its last bits, by under 1e-6 degrees. A
    // pin's TT is UT1 + ΔT, and its UT1 − UTC is now 0 within 0.9 s in 1972: each body moves by its motion in that.
    replay.bodies.forEach((body, index) => {
      const allowed = pinned ? (Math.abs(body.speed) * 0.9) / 86_400 + 1e-6 : body.body.endsWith("Node") ? 1e-6 : 1e-9;
      expect(Math.abs(body.lon - stored.bodies[index]!.lon), body.body).toBeLessThan(allowed);
    });
    if (pinned) {
      // A pin in 1972 now reads UT1 − UTC as 0 within 0.9 s, as 3.0.0 read it past its table: what changed is the clock.
      expect(stored.timeScale).toMatchObject({ basis: "pinned", ut1MinusUtc: { source: "observed" } });
      expect(replay.timeScale).toMatchObject({ basis: "pinned", ut1MinusUtc: { source: "fallback" } });
      expect(replay.deltaT).toEqual(stored.deltaT);
    } else if (bridged) {
      expect(stored.timeScale).toMatchObject({ basis: "iers", leapSeconds: replay.timeScale.leapSeconds });
      expect(stored.deltaT).toMatchObject({ model: "iers-utc/1", tableDigest: "064d98b4a531053a" });
      expect(replay.timeScale).toMatchObject({ basis: "leap-utc-model-ut1", ut1MinusUtc: { source: "model", sigma: 0.03 } });
      expect(replay.deltaT).toMatchObject({ model: "zodiacs-deltat/1", tableDigest: DELTA_T_TABLE.digest });
      // Its own record is under the bridge's set, which 3.0.0 refuses.
      expect(parsed(written(replay)).requiredFeatures).toContain(FEATURE);
    } else {
      // From 1973-01-02 the same UT1 and TT to the bit; only the UT1 table's digest is new.
      expect(replay.angles).toEqual(stored.angles);
      expect({ ...replay.deltaT, tableDigest: "064d98b4a531053a" }).toEqual(stored.deltaT);
      expect(replay.deltaT.tableDigest).toBe(UT1_DATA.digest);
      expect(replay.timeScale).toEqual(stored.timeScale);
    }
  });
});
