// The time basis: from an instant on UTC, UT1 or TT to the UT1 that turns the
// Earth (sidereal time, the angles) and the TT that moves the planets.
//
// - From 1972-01-01 to the end of the IERS table (2027-10-02), UTC is the
//   leap-second scale: TT = UTC + (TAI − UTC) + 32.184 s exactly, with TAI −
//   UTC from the IERS leap-second list (updated 2026-07-06, expiring
//   2027-06-28; the last value is carried after it, as the table's own
//   predictions assume). From 1973-01-02, "iers": UT1 = TAI + (UT1 − TAI)
//   from IERS finals2000A.all of 2026-09-24, observed then predicted.
// - Before it, from 1972-01-01, "leap-utc-model-ut1": TT from the leap
//   seconds as above, and UT1 from that TT through the ΔT model, UT1 = TT −
//   ΔT(UT1), solved by fixed-point steps, as after the table. On UT1 input the
//   table answers from the UT1 of its first day's 0h UTC (UT1_FINALS_FIRST_UT1_MS,
//   1973-01-02T00:00:00.808Z), and the bridge before it.
// - After the table, "continuous-utc": no leap second follows the list's last
//   (IERS Bulletin C 72 and tzdb 2026f, docs/time.md), so UTC keeps TAI − UTC
//   at 37 s and TT = UTC + 69.184 s exactly. What is not known is UT1: it
//   comes from that TT through the ΔT model, UT1 = TT − ΔT(UT1), solved by
//   fixed-point steps. On TT or UT1 input the TT and the UT1 are the model's
//   as before, and the UTC beside them is TT − 69.184 s.
// - Before 1972 UTC as now is not defined: civil time is read as UT1, and
//   TT = UT1 + ΔT from the model (src/deltat.ts).
// - A caller's ΔT (TT − UT1) replaces the rest: UT1 comes from the instant as
//   above, and TT = UT1 + ΔT.
import { DELTA_T_MODEL, deltaTAt } from "./deltat.js";
import type { DeltaT } from "./deltat.js";
import {
  LEAP_SECOND_LIST,
  LEAP_SECONDS_EXPIRE_MS,
  TIME_SCALE_DATA,
  UT1_DATA,
  UT1_FINALS_FIRST_UT1_MS,
  UT1_FROM_MS,
  UT1_OBSERVED_TO_MS,
  UT1_TO_MS
} from "./time-scale-data.js";

export { LEAP_SECOND_LIST, TIME_SCALE_DATA, UT1_DATA };

/** The scale an input instant is on. UTC unless a caller says otherwise. */
export type TimeScaleName = "utc" | "ut1" | "tt";
export const TIME_SCALE_NAMES: readonly TimeScaleName[] = /*#__PURE__*/ Object.freeze(["utc", "ut1", "tt"]);

/**
 * The ΔT model name for a value derived from leap seconds and IERS UT1 − UTC:
 * a chart's from 1973-01-02 to the end of the IERS UT1 table. DELTA_T_MODEL
 * names the model used at every other instant.
 */
export const DELTA_T_IERS_MODEL = "iers-utc/1";

/**
 * UT1 − UTC as used: IERS observed or predicted inside the table; in 1972,
 * before it, and after it, "model", TT − UTC ((TAI − UTC) + 32.184 s) less the
 * ΔT model's TT − UT1, with the model's band. "fallback", 0 within 0.9 s, is
 * what engines before the continuous-UTC rule recorded after the table; a pin
 * still reads it outside the table, 1972 included.
 */
export interface Ut1MinusUtc {
  seconds: number;
  sigma: number;
  source: "observed" | "predicted" | "fallback" | "model";
}

/** TAI − UTC, s; `listed` is false after the list expires and its last value is carried. */
export interface LeapSeconds {
  taiMinusUtc: number;
  listed: boolean;
}

/**
 * How an instant became UT1 and TT: "iers" (leap seconds, IERS UT1 − UTC, from
 * 1973-01-02), "leap-utc-model-ut1" (from 1972-01-01 to the IERS table, from
 * 3.1.0-rc.1: TT from the leap seconds, UT1 from the ΔT model),
 * "continuous-utc" (after the IERS table: TT = UTC + 69.184 s, UT1 from the ΔT
 * model), "delta-t" (before 1972: read as UT1, the ΔT model) or "pinned".
 * Engines before the continuous-UTC rule recorded "delta-t" after the table
 * too, and engines through 3.0.0 recorded "iers" in 1972.
 */
export interface TimeScale {
  input: TimeScaleName;
  basis: "iers" | "leap-utc-model-ut1" | "continuous-utc" | "delta-t" | "pinned";
  /** Null before 1972. */
  ut1MinusUtc: Ut1MinusUtc | null;
  /** Null where TT did not come from the leap seconds. */
  leapSeconds: LeapSeconds | null;
}

/** An instant's UT1 and TT, days since 2000-01-01T12:00 on each scale, with its record. */
export interface TimeBasis {
  /**
   * The UTC instant, ms; where the civil instant is read as UT1, that instant.
   * An instant inside a leap second (23:59:60 on UTC) has no JavaScript
   * timestamp: it gets the one JavaScript gives that reading, the next day's
   * 00:00:00, with the TAI − UTC and UT1 − UTC in force during the leap second.
   */
  utcMs: number;
  ut1Days: number;
  ttDays: number;
  deltaT: DeltaT;
  timeScale: TimeScale;
}

/**
 * The dates of the IERS data `timeBasis` reads, as `TIME_SCALE_DATA` gives
 * them for this build (from 3.1.0-rc.2): the leap-second list and the UT1 −
 * UTC table. Each is a date, YYYY-MM-DD, that stands for its 0h UTC, as
 * `Date.parse` reads it. A refresh of the tables changes the values, not this
 * shape. Past these dates the engine still computes, and each result says
 * which rule gave it (`TimeScale`).
 */
export interface TimeScaleData {
  readonly leapSeconds: {
    /** The list's last update. */
    readonly updated: string;
    /** The list's expiry: at or after it (and after `ut1.to` on continuous-UTC) the last TAI − UTC is carried and `leapSeconds.listed` is false. */
    readonly expires: string;
  };
  readonly ut1: {
    /** The date of the finals2000A.all file the table was built from, as a chart's `deltaT.table` names it. */
    readonly version: string;
    /** The table's digest, as a chart's `deltaT.tableDigest` names it. */
    readonly digest: string;
    /** The table's first day: on UTC input the basis is "iers" from it, and "leap-utc-model-ut1" from 1972-01-01 to it. */
    readonly from: string;
    /** The last observed day: after it `ut1MinusUtc.source` is "predicted". */
    readonly observedTo: string;
    /** The table's last day: after it the basis is "continuous-utc", with UT1 from the ΔT model. */
    readonly to: string;
  };
  /** The earlier of `leapSeconds.expires` and `ut1.to`: on UTC input, `leapSeconds.listed` turns false at the earlier of `leapSeconds.expires` (0h UTC) and the instant after `ut1.to` (0h UTC), where the basis turns "continuous-utc". */
  readonly expires: string;
}

const DAY = 86_400_000;
const J2000_MS = Date.UTC(2000, 0, 1, 12);
const MJD_UNIX = 40_587;
/** 1972-01-01T00:00:00Z, the first day of the leap-second list. */
export const LEAP_SECONDS_FROM = Date.UTC(1972, 0, 1);
/**
 * The band, s, of the UT1 − UTC that engines before the continuous-UTC rule
 * took as 0 after the table, from the leap-second rule's |UT1 − UTC| < 0.9 s.
 * A pinned chart after the table still reads UT1 − UTC so.
 */
export const UT1_FALLBACK_BAND = 0.9;
/** The generator's 90 characters: "#" to "~" without backslash and backquote. */
const ALPHABET = "#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_abcdefghijklmnopqrstuvwxyz{|}~";

/** UT1 − TAI, ms, at each knot of the 3-day grid; decoded on first use. */
let knots: Float64Array | undefined;

/** The table's knots, UT1 − TAI in ms, every UT1_DATA.step days from its first day and on its last. */
export function decodeUt1Knots(): Float64Array {
  knots ??= decode();
  return knots;
}

function decode(): Float64Array {
  const { packed, radix, first, slope } = UT1_DATA;
  const count = Math.ceil((UT1_DATA.to - UT1_DATA.from) / UT1_DATA.step) + 1;
  const values = new Float64Array(count);
  values[0] = first;
  let step = slope;
  const limit = (radix - 1) / 2;
  for (let index = 1; index < count; index += 1) {
    values[index] = values[index - 1]! + step;
    // Second differences come in pairs, one character each.
    const pair = index - 1;
    if (index + 1 < count) {
      const code = ALPHABET.indexOf(packed[pair >> 1]!);
      step += (pair & 1 ? code % radix : Math.floor(code / radix)) - limit;
    }
  }
  return values;
}

/** TAI − UTC, whole seconds, at a UTC instant from 1972 on. */
export function taiMinusUtcAt(utcMs: number): number {
  const mjd = Math.floor(utcMs / DAY) + MJD_UNIX;
  const changes = LEAP_SECOND_LIST.changes;
  let value = changes[0]![1];
  for (const [from, dtai] of changes) if (mjd >= from) value = dtai;
  return value;
}

/**
 * TAI − UTC in force at a TAI instant, ms. A change takes effect at 00:00:00
 * UTC under its new value; through a leap second, 23:59:60 on UTC, the old
 * value still holds.
 */
export function taiMinusUtcAtTai(taiMs: number): number {
  const changes = LEAP_SECOND_LIST.changes;
  let value = changes[0]![1];
  for (const [from, dtai] of changes) if (taiMs >= (from - MJD_UNIX) * DAY + dtai * 1000) value = dtai;
  return value;
}

/**
 * UT1 − TAI in seconds at a UTC instant inside the table, linear between
 * knots: the 3-day grid's, which runs on the days of the finals2000A rows from
 * the first and ends on the table's last day. Its first interval is carried
 * back for the fraction of a millisecond a UT1 instant at the table's first
 * knot can reach before it.
 */
function ut1MinusTai(utcMs: number): number {
  knots ??= decode();
  // Days from the table's first day, the grid's reference.
  const days = (utcMs - UT1_FROM_MS) / DAY;
  const last = knots.length - 1;
  const k = Math.max(0, Math.min(last - 1, Math.floor(days / UT1_DATA.step)));
  const start = k * UT1_DATA.step;
  const end = k + 1 === last ? UT1_DATA.to - UT1_DATA.from : start + UT1_DATA.step;
  const fraction = (days - start) / (end - start);
  return (knots[k]! + fraction * (knots[k + 1]! - knots[k]!)) / 1000;
}

/** The IERS formal error of UT1 − UTC near an instant, seconds, plus the table's own bound. */
function ut1Sigma(utcMs: number): number {
  if (utcMs <= UT1_OBSERVED_TO_MS) {
    const year = new Date(utcMs).getUTCFullYear() - UT1_DATA.firstYear;
    const errors = UT1_DATA.observedErrors;
    return errors[Math.max(0, Math.min(errors.length - 1, year))]! / 1e6 + UT1_DATA.bound;
  }
  const days = (utcMs - UT1_OBSERVED_TO_MS) / DAY - 1;
  const errors = UT1_DATA.predictedErrors;
  const k = Math.max(0, Math.min(errors.length - 2, Math.floor(days / 10)));
  const span = k + 1 === errors.length - 1 ? UT1_DATA.to - UT1_DATA.observedTo - 1 - 10 * k : 10;
  const fraction = Math.max(0, Math.min(1, (days - 10 * k) / span));
  return (errors[k]! + fraction * (errors[k + 1]! - errors[k]!)) / 1e6 + UT1_DATA.bound;
}

const fallback = (): Ut1MinusUtc => ({ seconds: 0, sigma: UT1_FALLBACK_BAND, source: "fallback" });

/**
 * UT1 − UTC from the table at a UTC instant, with the TAI − UTC in force: the
 * table's value, band and source, carried linearly past its first or last day
 * for the fraction of a second a UT1 or TT instant inside it can reach there.
 */
function tableUt1MinusUtc(utcMs: number, taiMinusUtc: number): Ut1MinusUtc & { source: "observed" | "predicted" } {
  return {
    seconds: ut1MinusTai(utcMs) + taiMinusUtc,
    sigma: ut1Sigma(utcMs),
    source: utcMs <= UT1_OBSERVED_TO_MS ? "observed" : "predicted"
  };
}

/**
 * UT1 − UTC at a UTC instant as the table reads it: from the table, or 0
 * within ±0.9 s outside it, 1972 included (the table begins on 1973-01-02).
 * A pin reads it so; unpinned, `timeBasis` takes the ΔT model's in 1972 and
 * after the table.
 */
export function ut1MinusUtcAt(utcMs: number): Ut1MinusUtc {
  if (utcMs < UT1_FROM_MS || utcMs > UT1_TO_MS) return fallback();
  return tableUt1MinusUtc(utcMs, taiMinusUtcAt(utcMs));
}

const modelDeltaT = (ut1Ms: number): DeltaT => deltaTAt((ut1Ms - J2000_MS) / DAY);

/** TT − TAI, ms. */
const TT_MINUS_TAI_MS = 32_184;

/**
 * UT1 − UTC in 1972, before the IERS table: TT − UTC, (TAI − UTC) + 32.184 s,
 * less the ΔT model's TT − UT1, with the model's band. From ΔT rather than
 * from UT1 − UTC in milliseconds, so that 32.184 s + TAI − UTC − (UT1 − UTC)
 * is ΔT to the rounding of seconds; inside a leap second too, where TAI − UTC
 * is the old value and TT − UTC runs on with it.
 */
const bridgeUt1 = (taiMinusUtc: number, deltaT: DeltaT): Ut1MinusUtc => ({
  seconds: (taiMinusUtc * 1000 + TT_MINUS_TAI_MS) / 1000 - deltaT.seconds,
  sigma: deltaT.sigma!,
  source: "model"
});

/**
 * UT1 and TT for an instant on `scale`, with the record a chart carries. A
 * pin is a caller's ΔT (TT − UT1) in seconds.
 */
export function timeBasis(ms: number, scale: TimeScaleName = "utc", pin?: number): TimeBasis {
  return basisOf(ms, scale, pin, true);
}

/**
 * The time basis as engines before the continuous-UTC rule gave it (1.1.0,
 * 2.0.0-rc.1, 2.0.0-rc.2): after the IERS table, civil time read as UT1 with
 * UT1 − UTC taken as 0 within ±0.9 s, and TT = UT1 + ΔT from the model. The
 * receipt codec checks and replays the records those engines wrote with it.
 * Everywhere else it is `timeBasis`, to the bit. Not exported from any entry.
 */
export function timeBasisBeforeContinuousUtc(ms: number, scale: TimeScaleName = "utc", pin?: number): TimeBasis {
  return basisOf(ms, scale, pin, false);
}

function basisOf(ms: number, scale: TimeScaleName, pin: number | undefined, continuous: boolean): TimeBasis {
  const record = (
    utcMs: number,
    ut1Ms: number,
    deltaT: DeltaT,
    basis: TimeScale["basis"],
    ut1MinusUtc: Ut1MinusUtc | null,
    leapSeconds: LeapSeconds | null
  ): TimeBasis => {
    const ut1Days = (ut1Ms - J2000_MS) / DAY;
    return {
      utcMs,
      ut1Days,
      ttDays: ut1Days + deltaT.seconds / 86_400,
      deltaT,
      timeScale: { input: scale, basis, ut1MinusUtc, leapSeconds }
    };
  };
  if (pin !== undefined) {
    const deltaT: DeltaT = { seconds: pin, sigma: null, model: "pinned", table: null, tableDigest: null, segment: "pinned" };
    if (scale === "tt") return record(ms - pin * 1000, ms - pin * 1000, deltaT, "pinned", null, null);
    const ut1MinusUtc = scale === "utc" && ms >= LEAP_SECONDS_FROM ? ut1MinusUtcAt(ms) : null;
    return record(ms, ms + (ut1MinusUtc?.seconds ?? 0) * 1000, deltaT, "pinned", ut1MinusUtc, null);
  }
  const utc = scale === "tt" ? ms - modelDeltaT(ms).seconds * 1000 : ms;
  if (continuous && utc > UT1_TO_MS) {
    // After the table UTC runs on with the last TAI − UTC: TT = UTC + 69.184 s.
    const taiMinusUtc = taiMinusUtcAt(utc);
    const ttMinusUtcMs = taiMinusUtc * 1000 + TT_MINUS_TAI_MS;
    const leapSeconds: LeapSeconds = { taiMinusUtc, listed: false };
    if (scale === "utc") {
      // UT1 = TT − ΔT(UT1), by the TT branch's four fixed-point steps; TT is
      // taken from the instant itself, so it carries no rounding of the solve.
      const ttMs = ms + ttMinusUtcMs;
      let ut1Ms = ttMs;
      for (let round = 0; round < 4; round += 1) ut1Ms = ttMs - modelDeltaT(ut1Ms).seconds * 1000;
      const deltaT = modelDeltaT(ut1Ms);
      return {
        utcMs: ms,
        ut1Days: (ut1Ms - J2000_MS) / DAY,
        ttDays: (ttMs - J2000_MS) / DAY,
        deltaT,
        timeScale: {
          input: scale,
          basis: "continuous-utc",
          // From ΔT rather than from UT1 − UTC in milliseconds, so that 32.184 s + TAI − UTC − (UT1 − UTC)
          // is ΔT to the rounding of seconds; the milliseconds since 1970 round to 8 µs at the far end.
          ut1MinusUtc: { seconds: ttMinusUtcMs / 1000 - deltaT.seconds, sigma: deltaT.sigma!, source: "model" },
          leapSeconds
        }
      };
    }
    // TT or UT1 input: the TT and the UT1 of the ΔT model, as before; the UTC is TT − 69.184 s.
    let ut1Ms = ms;
    if (scale === "tt") for (let round = 0; round < 4; round += 1) ut1Ms = ms - modelDeltaT(ut1Ms).seconds * 1000;
    const deltaT = modelDeltaT(ut1Ms);
    const utcMs = (scale === "tt" ? ms : ut1Ms + deltaT.seconds * 1000) - ttMinusUtcMs;
    return record(utcMs, ut1Ms, deltaT, "continuous-utc", { seconds: ttMinusUtcMs / 1000 - deltaT.seconds, sigma: deltaT.sigma!, source: "model" }, leapSeconds);
  }
  if (utc < LEAP_SECONDS_FROM || utc > UT1_TO_MS) {
    // Civil time read as UT1; for TT input, TT = UT1 + ΔT(UT1) by fixed-point steps.
    let ut1Ms = ms;
    if (scale === "tt") for (let round = 0; round < 4; round += 1) ut1Ms = ms - modelDeltaT(ut1Ms).seconds * 1000;
    return record(ut1Ms, ut1Ms, modelDeltaT(ut1Ms), "delta-t", utc > UT1_TO_MS && scale !== "ut1" ? fallback() : null, null);
  }
  // TAI = UTC + (TAI − UTC), TT = TAI + 32.184 s, and UT1 = TAI + (UT1 − TAI),
  // which runs on through leap seconds. From TT or UT1 the TAI − UTC is the one
  // in force at that TAI, the old one through a leap second.
  if (scale === "ut1" && ms < UT1_FINALS_FIRST_UT1_MS) {
    // Before the table's first UT1, the bridge: TT = UT1 + ΔT(UT1), and the UTC beside it from the leap seconds.
    const deltaT = modelDeltaT(ms);
    const taiMs = ms + deltaT.seconds * 1000 - TT_MINUS_TAI_MS;
    const taiMinusUtc = taiMinusUtcAtTai(taiMs);
    return record(taiMs - taiMinusUtc * 1000, ms, deltaT, "leap-utc-model-ut1", bridgeUt1(taiMinusUtc, deltaT), { taiMinusUtc, listed: true });
  }
  let taiMs: number;
  let taiMinusUtc: number;
  let utcMs = ms;
  if (scale === "utc") {
    taiMinusUtc = taiMinusUtcAt(ms);
    taiMs = ms + taiMinusUtc * 1000;
  } else {
    taiMs = scale === "tt" ? ms - TT_MINUS_TAI_MS : ms - ut1MinusTai(ms) * 1000;
    taiMinusUtc = taiMinusUtcAtTai(taiMs);
    utcMs = taiMs - taiMinusUtc * 1000;
  }
  if (utcMs < UT1_FROM_MS) {
    // 1972, before the table: TT from the leap seconds, exactly, and UT1 = TT − ΔT(UT1) by the
    // continuous-UTC rule's four fixed-point steps. TT is taken from the instant itself, so it
    // carries no rounding of the solve. Only UTC and TT input come here; UT1 input left above.
    const ttMs = scale === "tt" ? ms : ms + (taiMinusUtc * 1000 + TT_MINUS_TAI_MS);
    let ut1Ms = ttMs;
    for (let round = 0; round < 4; round += 1) ut1Ms = ttMs - modelDeltaT(ut1Ms).seconds * 1000;
    const deltaT = modelDeltaT(ut1Ms);
    return {
      utcMs,
      ut1Days: (ut1Ms - J2000_MS) / DAY,
      ttDays: (ttMs - J2000_MS) / DAY,
      deltaT,
      timeScale: { input: scale, basis: "leap-utc-model-ut1", ut1MinusUtc: bridgeUt1(taiMinusUtc, deltaT), leapSeconds: { taiMinusUtc, listed: true } }
    };
  }
  // The table answers throughout: a UT1 or TT instant on its last day can have
  // its UTC up to 0.148 s past it, where its last interval is carried on.
  const ut1 = tableUt1MinusUtc(utcMs, taiMinusUtc);
  const ut1Ms = scale === "ut1" ? ms : utcMs + ut1.seconds * 1000;
  return record(
    utcMs,
    ut1Ms,
    {
      seconds: (taiMs + TT_MINUS_TAI_MS - ut1Ms) / 1000,
      sigma: ut1.sigma,
      model: DELTA_T_IERS_MODEL,
      table: UT1_DATA.version,
      tableDigest: UT1_DATA.digest,
      segment: ut1.source
    },
    "iers",
    scale === "ut1" ? { ...ut1, seconds: (ut1Ms - utcMs) / 1000 } : ut1,
    { taiMinusUtc, listed: utcMs < LEAP_SECONDS_EXPIRE_MS }
  );
}

/** The ΔT model's spline gives way to its knots at 1941.0, 1940-12-31T18:00 UT1 (src/deltat.ts), where its value steps. */
const MODEL_KNOTS_FROM = (1941 - 2000) * 365.25;

/**
 * Which piece of the time basis a record lies in: within one piece TT − (the
 * input instant) is continuous, and between two it can step. It steps at a
 * leap second on UTC input, where the basis changes (1972-01-01 on UTC input,
 * and on UT1 input 1973-01-02 and the table's last day), where UT1 − UTC moves
 * between the table and its fallback under a pin, and where the ΔT model hands
 * over from its spline to its knots. On UTC input the 1972 bridge, the IERS
 * basis and the continuous-UTC rule after it are one piece for each TAI − UTC,
 * since TT − UTC is (TAI − UTC) + 32.184 s on all three. On UT1 input the ΔT
 * model before 1972 and the bridge are one piece, since both give TT = UT1 +
 * ΔT(UT1) from the same model. On TT input it never steps.
 */
function pieceOf({ timeScale, deltaT, utcMs, ut1Days }: TimeBasis): string {
  const { input, basis, ut1MinusUtc } = timeScale;
  if (input === "tt") return "";
  if (input === "utc" && (basis === "iers" || basis === "leap-utc-model-ut1" || basis === "continuous-utc")) return `tai-utc ${taiMinusUtcAt(utcMs)}`;
  const model = deltaT.model === DELTA_T_MODEL ? (ut1Days < MODEL_KNOTS_FROM ? "spline" : "knots") : deltaT.model;
  if (input === "ut1") return `${basis === "delta-t" || basis === "leap-utc-model-ut1" ? "model" : basis} ${model}`;
  const reading = ut1MinusUtc === null ? "as-ut1" : ut1MinusUtc.source === "fallback" ? "fallback" : taiMinusUtcAt(utcMs);
  return `${basis} ${model} ${reading}`;
}

/**
 * The time that separates two samples taken `days` apart on an input's scale,
 * in days: `days` itself where both lie in one piece of the time basis, and
 * the TT between them where a step of the basis lies between them (a leap
 * second, a change of basis), which `days` would miscount.
 */
export function elapsedDays(before: TimeBasis, after: TimeBasis, days: number): number {
  return pieceOf(before) === pieceOf(after) ? days : after.ttDays - before.ttDays;
}
