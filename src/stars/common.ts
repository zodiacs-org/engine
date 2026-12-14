/**
 * What every result of `@zodiacs/engine/stars` shares: the instant it was
 * computed for, its flags, and its receipt.
 */
import { dateFrom } from "../date-input.js";
import { EPHEMERIS_SPAN, outsideReferenceSpan } from "../reference-span.js";
import { TIME_SCALE_NAMES, timeBasis } from "../time-scale.js";
import type { TimeScaleName } from "../time-scale.js";
import { ENGINE_VERSION } from "../types.js";
import type { Chart, DateInput, EphemerisFallback } from "../types.js";
import { FIXED_STARS_CATALOGUE } from "./catalogue.js";
import type { ChosenSource } from "./source.js";

/**
 * `"outside-reference-span"`: the instant is outside 1800 to 2200
 * (`REFERENCE_SPAN`), where the engine's positions have not been compared
 * with an independent ephemeris. `"de440-unavailable"` and
 * `"outside-de440-span"`: the Earth and the Sun a star's place was reduced
 * with, or a chart's bodies, are astronomy-engine's as a fallback from the
 * shipped DE440 pack (the root entry's `EphemerisFallback`).
 */
export type StarFlag = "outside-reference-span" | EphemerisFallback;

const FLAG_ORDER: readonly StarFlag[] = ["outside-reference-span", "de440-unavailable", "outside-de440-span"];

/** The instant a result was computed for, as its receipt records it. */
export interface StarsInstant {
  /** The instant on UTC, ISO 8601 to the millisecond. */
  readonly utc: string;
  /** The scale the instant was given on. */
  readonly timeScale: TimeScaleName;
  /** Julian date on TT. */
  readonly jdTt: number;
  /** ΔT (TT − UT1) the engine's time basis gave, or the caller pinned, seconds. */
  readonly deltaT: number;
  /** Whether ΔT was pinned by the caller (a chart's `deltaT`). */
  readonly deltaTPinned: boolean;
}

/** An instant read: TT days past J2000.0, the UTC milliseconds, and its record. */
export interface ReadInstant {
  readonly ttDays: number;
  readonly utcMs: number;
  readonly record: StarsInstant;
}

const J2000_JD = 2451545.0;

function read(ms: number, scale: TimeScaleName, pin: number | undefined, label: string): ReadInstant {
  const basis = timeBasis(ms, scale, pin);
  const { from, to } = EPHEMERIS_SPAN.daysFromJ2000;
  if (!(basis.ttDays >= from && basis.ttDays <= to)) {
    throw new RangeError(`${label}: the instant is outside EPHEMERIS_SPAN (${EPHEMERIS_SPAN.fromTT} to ${EPHEMERIS_SPAN.toTT} TT)`);
  }
  return {
    ttDays: basis.ttDays,
    utcMs: basis.utcMs,
    record: Object.freeze({
      utc: new Date(Math.round(basis.utcMs)).toISOString(),
      timeScale: scale,
      jdTt: J2000_JD + basis.ttDays,
      deltaT: basis.deltaT.seconds,
      deltaTPinned: pin !== undefined
    })
  };
}

/** A date on a scale: `timeScale` "utc" (the default), "ut1" or "tt". */
export function instantOf(date: DateInput, timeScale: unknown, label: string): ReadInstant {
  const scale = timeScale ?? "utc";
  if (!TIME_SCALE_NAMES.includes(scale as TimeScaleName)) throw new RangeError(`${label} options.timeScale must be "utc", "ut1" or "tt".`);
  return read(dateFrom(date, `${label} date`).getTime(), scale as TimeScaleName, undefined, label);
}

/**
 * The instant of a chart from the root's `natalChart`, on the time basis
 * the chart itself was computed on: its `input.utc` on its `input.timeScale`,
 * with its `input.deltaT` where the caller pinned one.
 */
export function chartInstantOf(chart: unknown, label: string): ReadInstant {
  const input = (chart as { input?: unknown } | null)?.input as Partial<Chart["input"]> | undefined;
  if (!input || typeof input !== "object" || !(input.utc instanceof Date) || !Number.isFinite(input.utc.getTime())) {
    throw new RangeError(`${label} must be a chart from natalChart: its input.utc is not a valid Date`);
  }
  const scale = input.timeScale ?? "utc";
  if (!TIME_SCALE_NAMES.includes(scale)) throw new RangeError(`${label}: the chart's input.timeScale is not "ut1" or "tt"`);
  const pin = input.deltaT;
  if (pin !== undefined && !Number.isFinite(pin)) throw new RangeError(`${label}: the chart's input.deltaT is not a finite number of seconds`);
  return read(input.utc.getTime(), scale, pin, label);
}

/**
 * What a result read from a caller's chart or transits records about them:
 * where the points came from, the ephemeris they name (a chart's name and
 * version; the name alone for the rows of `transits()`, which carry no
 * version; null where they name none) and their flags as they give them.
 */
export interface StarsPointsRecord {
  readonly from: "natalChart" | "transits";
  readonly ephemeris: { readonly name: string; readonly version: string | null } | null;
  readonly flags: readonly string[];
}

/** A result's flags: the instant's, the stars' source's fallback, and any fallback flag of the points it read, in FLAG_ORDER. */
export function flagsOf(instant: ReadInstant, chosen: ChosenSource, points: StarsPointsRecord | null = null): readonly StarFlag[] {
  const found = new Set<StarFlag>();
  if (outsideReferenceSpan(new Date(Math.round(instant.utcMs)))) found.add("outside-reference-span");
  if (chosen.fallback !== null) found.add(chosen.fallback);
  for (const flag of points?.flags ?? []) {
    if (flag === "de440-unavailable" || flag === "outside-de440-span") found.add(flag);
  }
  return Object.freeze(FLAG_ORDER.filter((flag) => found.has(flag)));
}

/** The schema id of a receipt of this entry. */
export const STARS_RECEIPT_SCHEMA = "zodiacs.stars-receipt.v1";

/** What a result of this entry was computed from and how: enough to repeat it. */
export interface StarsReceipt<Request> {
  readonly schema: typeof STARS_RECEIPT_SCHEMA;
  /** The request as read, every default filled in, as JSON. */
  readonly request: Request;
  readonly instant: StarsInstant;
  /** The catalogue, by its digest (`FIXED_STARS_CATALOGUE.digest`) and its number of entries. */
  readonly catalogue: { readonly digest: string; readonly entries: number };
  /** Convention ids; docs/stars.md defines each. */
  readonly conventions: readonly string[];
  readonly engine: {
    readonly name: "@zodiacs/engine";
    readonly version: string;
    /** The source of the Earth and the Sun the stars' places were reduced with. */
    readonly ephemeris: { readonly name: string; readonly version: string };
  };
  /** For a result read from a chart or from transits, what they were: `StarsPointsRecord`; null otherwise. */
  readonly points: StarsPointsRecord | null;
}

/** The conventions every place of this entry follows; docs/stars.md, *Receipts*, defines each. */
export const PLACE_CONVENTIONS: readonly string[] = /*#__PURE__*/ Object.freeze([
  "stars:catalogue-j2000-icrs",
  "stars:space-motion-linear-tt-as-tdb",
  "stars:annual-parallax",
  "stars:deflection-sun-eraldsun",
  "stars:aberration-eraab",
  "frame:bias-iers2010-first-order",
  "precession:iau2006",
  "nutation:iau2000b"
]);

/** A receipt. */
export function receiptOf<Request>(
  request: Request,
  instant: ReadInstant,
  chosen: ChosenSource,
  conventions: readonly string[],
  points: StarsPointsRecord | null
): StarsReceipt<Request> {
  return Object.freeze({
    schema: STARS_RECEIPT_SCHEMA,
    request,
    instant: instant.record,
    catalogue: Object.freeze({ digest: FIXED_STARS_CATALOGUE.digest, entries: FIXED_STARS_CATALOGUE.entries }),
    conventions: Object.freeze([...conventions, `ephemeris:${chosen.ephemeris.name}@${chosen.ephemeris.version}`]),
    engine: Object.freeze({
      name: "@zodiacs/engine" as const,
      version: ENGINE_VERSION,
      ephemeris: Object.freeze({ name: chosen.ephemeris.name, version: chosen.ephemeris.version })
    }),
    points
  });
}
