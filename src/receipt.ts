import { dateFrom } from "./date-input.js";
import { ASPECTS, ASPECT_TYPES, ASPECT_BODY_SET, aspectMotion } from "./aspects.js";
import { SIGNS } from "./signs.js";
import { parseReceiptJson } from "./receipt-json.js";
import { DELTA_T_MODEL, DELTA_T_TABLE, deltaTAt } from "./deltat.js";
import { julianToGregorian, parseCalendarDate } from "./civil-calendar.js";
import { outsideReferenceSpan } from "./reference-span.js";
import { compareVersions, isVersion } from "./semver.js";
import { natalConventionIds } from "./convention-ids.js";
import type { NatalConventionFields } from "./convention-ids.js";
import {
  DELTA_T_IERS_MODEL,
  LEAP_SECONDS_FROM,
  TIME_SCALE_NAMES,
  UT1_DATA,
  taiMinusUtcAt,
  taiMinusUtcAtTai,
  timeBasis,
  timeBasisBeforeContinuousUtc
} from "./time-scale.js";
import type { TimeScaleName } from "./time-scale.js";
import { UT1_FROM_MS, UT1_TO_MS } from "./time-scale-data.js";
import { EPHEMERIS } from "./types.js";
import type { AspectType, BirthInput, BodyName, Chart, ChartFlag, HouseSystem, ZodiacSign } from "./types.js";
import type { DeltaTSegment } from "./deltat.js";
import type { TransitionCause } from "./geo/timezone.js";

/**
 * The schema ids of the natal record, its receipt and its redacted diagnostic.
 * Zodiacs-owned vocabulary, not an industry interoperability standard. The
 * `draft-v1` in each is part of the id, kept byte for byte since 0.1.1-rc.3
 * because stored records carry it: within an id, the conventions set a
 * receipt names says which shape its fields have (docs/versioning.md).
 */
export const NATAL_ENVELOPE_SCHEMA = "zodiacs.natal-envelope.draft-v1";
export const NATAL_RECEIPT_SCHEMA = "zodiacs.calculation-receipt.draft-v1";
export const NATAL_DIAGNOSTIC_SCHEMA = "zodiacs.natal-diagnostic.draft-v1";
export const NATAL_ENVELOPE_LIMITS = /*#__PURE__*/ Object.freeze({ bytes: 65_536, depth: 12, nodes: 4096 });

export type NatalEnvelopeErrorCode =
  | "invalid_json"
  | "invalid_shape"
  | "invalid_value"
  | "inconsistent_result"
  | "invalid_context"
  | "size_limit"
  | "complexity_limit"
  | "unsupported_version"
  | "unsupported_feature";

const ERROR_CODES = /*#__PURE__*/ new Set<NatalEnvelopeErrorCode>([
  "invalid_json",
  "invalid_shape",
  "invalid_value",
  "inconsistent_result",
  "invalid_context",
  "size_limit",
  "complexity_limit",
  "unsupported_version",
  "unsupported_feature"
]);
const ERROR_BRAND = new WeakMap<object, NatalEnvelopeErrorCode>();

export class NatalEnvelopeError extends Error {
  readonly code: NatalEnvelopeErrorCode;
  constructor(code: NatalEnvelopeErrorCode) {
    const fixed = ERROR_CODES.has(code) ? code : "invalid_shape";
    super(`Natal envelope rejected: ${fixed}.`);
    this.code = fixed;
    this.name = "NatalEnvelopeError";
    ERROR_BRAND.set(this, fixed);
  }
}

export type NatalJsonValue = null | boolean | number | string | NatalJsonValue[] | NatalJsonObject;
export interface NatalJsonObject {
  [key: string]: NatalJsonValue;
}
export type NatalReference = "supplied-instant" | "utc-noon" | "local-noon";

/** A clock change a local resolution records. */
export interface NatalZoneTransition {
  at: string;
  offsetBeforeMinutes: number;
  offsetAfterMinutes: number;
  cause: TransitionCause;
}

/**
 * Captured assertions, checked arithmetically without consulting today's
 * Intl/tzdb. The fields after `policy` are optional from the time-basis
 * conventions set on, so a record in rc.14's shape is accepted, and absent
 * before it; each one given is checked. `resolveLocalToUtc` returns the whole
 * object as `localResolution` (docs/time.md).
 */
export interface NatalLocalResolution {
  /** The proleptic Gregorian date resolved. */
  date: string;
  time: string;
  timeZone: string;
  /** Offset at the resolved instant, minutes east of UTC; may be fractional. */
  offsetMinutes: number;
  /** Forward wall-clock shift; positive only for a reported gap. */
  gapShiftMinutes: number;
  /**
   * How a repeated or skipped wall time was read. `fold` is the pass taken:
   * "later" only where the caller chose it and `inputFlags` has `dst-fold`,
   * "earlier" otherwise. An engine from before the choice existed refuses a
   * record with "later" as `unsupported_feature`.
   */
  policy: { fold: "earlier" | "later"; gap: "shift-forward" };
  calendar?: "gregorian" | "julian";
  writtenDate?: string;
  tzdbVersion?: string | null;
  dataForm?: "main+backzone" | "main" | "host";
  clock?: "local-mean-time" | "legal";
  transition?: NatalZoneTransition | null;
  localMeanTime?: { longitude: number; zoneOffsetMinutes: number } | null;
}

/** Supplied facts are claims, including hashes. This codec authenticates none of them. */
export interface NatalProvenanceClaims {
  source?: { repository: string; commit: string };
  artifact?: {
    sha256: string;
    packageVersion: string;
    distributionRepository?: string;
    distributionCommit?: string;
  };
  runtime?: { name: string; version?: string; icuVersion?: string; tzdbVersion?: string };
  /** The receipt's own ephemeris: astronomy-engine, or with a DE440 chart its pack (jpl-de440 and the pack's SHA-256). */
  ephemeris?: { name: "astronomy-engine" | "jpl-de440"; version: string };
}

export interface NatalEnvelopeContext {
  /** Omission never infers noon, including when timeKnown is false. */
  reference?: NatalReference;
  /** Original validated ISO spelling when captured; no zone/offset meaning is inferred. */
  sourceInstant?: string | null;
  localResolution?: NatalLocalResolution | null;
  provenance?: NatalProvenanceClaims;
  /** Optional JSON data only. Never executed, rendered, fetched or used for replay. */
  extensions?: NatalJsonObject;
}

/** The conventions engine versions 0.1.1-rc.3 to rc.6 recorded. Their receipts stay readable. */
const CONVENTIONS_RC3 = /*#__PURE__*/ Object.freeze({
  calendar: "proleptic-gregorian",
  zodiac: "tropical",
  planetPositions: "apparent-geocentric-ecliptic-of-date",
  moonPosition: "astronomy-engine-ecliptic-geo-moon",
  moonNodes: "instantaneous-geocentric-moon-orbit-plane",
  angles: "gast-and-mean-obliquity",
  longitudeUnit: "degrees-[0,360)",
  speed: "degrees-per-day;central-difference-plus-minus-0.25-day",
  aspects: "major-aspects;sun-moon-eight-planets;no-nodes"
} as const);
/** The conventions engine version 0.1.1-rc.7 recorded. Its receipts stay readable. */
const CONVENTIONS_RC7 = /*#__PURE__*/ (() => Object.freeze({
  ...CONVENTIONS_RC3,
  angles: "gast-and-true-obliquity",
  speed: "degrees-per-day;central-difference-plus-minus-0.001-day;nodes-plus-minus-0.25-day",
  aspects: "major-aspects;sun-moon-eight-planets;no-nodes;applying-instantaneous-orb-rate"
} as const))();
/**
 * The conventions engine versions 0.1.1-rc.8 to rc.14 recorded: the planets
 * corrected for light time and aberration but not for gravitational
 * deflection, the Moon's series for neither, and the instant read as UT1.
 * Their receipts stay readable.
 */
const CONVENTIONS_RC8 = /*#__PURE__*/ (() => Object.freeze({
  ...CONVENTIONS_RC7,
  planetPositions: "aberrated-geocentric-ecliptic-of-date;no-deflection",
  moonPosition: "astronomy-engine-ecliptic-geo-moon;no-light-time;no-aberration",
  deltaT: "tt-minus-ut1;ut1-read-as-utc;value-in-result"
} as const))();
/**
 * The conventions engine version 0.1.1-rc.15 recorded: the rc.8 set, with the
 * time basis in the result (`result.timeScale`, docs/time.md) and local times
 * resolved on the shipped tzdb history before 1970, their flags from its
 * records. Its engine took astronomy-engine's nutation, the five largest terms
 * of IAU 2000B, which the set does not name. Its receipts stay readable.
 */
const CONVENTIONS_RC15 = /*#__PURE__*/ (() => Object.freeze({
  ...CONVENTIONS_RC8,
  deltaT: "tt-minus-ut1;value-in-result",
  timeScale: "tt-from-leap-seconds-and-ut1-from-iers-1972-to-table-end;delta-t-model-otherwise;in-result",
  localTime: "tzdb-shards-before-1970;host-intl-from-1970;flags-from-transition-record"
} as const))();
/**
 * The conventions engine versions 0.1.1-rc.16 to 1.0.0 recorded: the rc.15
 * set, naming the nutation, the engine's own IAU 2000B series (all 77
 * luni-solar terms and the planetary offsets, src/nutation.ts) with the two
 * largest complementary terms of the equation of the equinoxes, and the Moon
 * as astronomy-engine's geocentric series (GeoMoon) turned to the ecliptic of
 * date by it. Its receipts stay readable.
 */
const CONVENTIONS_RC16 = /*#__PURE__*/ (() => Object.freeze({
  ...CONVENTIONS_RC15,
  moonPosition: "astronomy-engine-geo-moon;no-light-time;no-aberration",
  nutation: "iau2000b;equation-of-equinoxes-with-two-complementary-terms"
} as const))();
/**
 * The conventions this engine records: the rc.16 set, with the receipt naming
 * the conventions it and its result use as ids of the Zodiacs conventions
 * registry, sorted, each once, in `receipt.conventionIds`
 * (natalConventionIds, ./conventions).
 */
const CONVENTIONS = /*#__PURE__*/ (() => Object.freeze({
  ...CONVENTIONS_RC16,
  conventionIds: "zodiacs-conventions-registry;receipt-and-result;sorted-unique;in-receipt"
} as const))();
/**
 * The conventions a chart computed from a DE440 pack records
 * (`@zodiacs/engine/de440` through `withEphemeris`, from 1.1.0-rc.3): the
 * current set, with the bodies placed by that entry's reduction instead of
 * astronomy-engine's. The planets and the Moon alike: light-time by
 * iteration, deflection of light by the Sun, relativistic annual aberration,
 * from the ICRF to the true ecliptic and equinox of date by the IAU 2006
 * precession (with frame bias) and IAU 2000B nutation (P03-adjusted), and TT
 * to TDB by the three-term form; Mars to Pluto are planetary-system
 * barycentres. The nodes are still the instantaneous orbit plane's, now of
 * the ephemeris's Moon. The angles and the houses are computed as in the
 * current set.
 */
const CONVENTIONS_DE440 = /*#__PURE__*/ (() => Object.freeze({
  ...CONVENTIONS,
  planetPositions:
    "apparent-geocentric-ecliptic-of-date;light-time;solar-deflection;relativistic-aberration;barycentres-mars-to-pluto",
  moonPosition: "ephemeris-geocentric-moon;light-time;solar-deflection;relativistic-aberration",
  positionFrame: "icrf-to-true-ecliptic-of-date;iau2006-precession-with-bias;iau2000b-nutation-p03;tdb-three-term"
} as const))();
/**
 * The time basis of the continuous-UTC rule (docs/time.md): as the earlier
 * sets' from 1972 to the end of the IERS table, then TT = UTC + 69.184 s with
 * UT1 from the ΔT model, and the ΔT model read as UT1 before 1972. The record
 * of a chart whose time basis is "continuous-utc" names it; every other record
 * is unchanged.
 */
const CONTINUOUS_UTC_TIME_SCALE =
  "tt-from-leap-seconds-and-ut1-from-iers-1972-to-table-end;tt-utc-plus-69.184s-and-ut1-from-delta-t-model-after;delta-t-model-before-1972;in-result";
/** The current set, for a chart whose time basis is "continuous-utc". */
const CONVENTIONS_CONTINUOUS_UTC = /*#__PURE__*/ (() => Object.freeze({
  ...CONVENTIONS,
  timeScale: CONTINUOUS_UTC_TIME_SCALE
} as const))();
/** The DE440 set, for a chart whose time basis is "continuous-utc". */
const CONVENTIONS_DE440_CONTINUOUS_UTC = /*#__PURE__*/ (() => Object.freeze({
  ...CONVENTIONS_DE440,
  timeScale: CONTINUOUS_UTC_TIME_SCALE
} as const))();
/**
 * The time basis from 3.1.0-rc.1 (docs/time.md): from 1972-01-01 to
 * 1973-01-01, TT from the leap seconds and UT1 from the ΔT model; from
 * 1973-01-02 to the end of the IERS table, TT from the leap seconds and UT1
 * from IERS; the continuous-UTC rule after it; and the ΔT model read as UT1
 * before 1972. The record of a chart whose time basis is "leap-utc-model-ut1"
 * names it; every other record is unchanged.
 */
const LEAP_UTC_MODEL_UT1_TIME_SCALE =
  "tt-from-leap-seconds-and-ut1-from-delta-t-model-1972-01-01-to-1973-01-01;tt-from-leap-seconds-and-ut1-from-iers-1973-01-02-to-table-end;" +
  "tt-utc-plus-69.184s-and-ut1-from-delta-t-model-after;delta-t-model-before-1972;in-result";
/** The current set, for a chart whose time basis is "leap-utc-model-ut1". */
const CONVENTIONS_LEAP_UTC_MODEL_UT1 = /*#__PURE__*/ (() => Object.freeze({
  ...CONVENTIONS,
  timeScale: LEAP_UTC_MODEL_UT1_TIME_SCALE
} as const))();
/** The DE440 set, for a chart whose time basis is "leap-utc-model-ut1". */
const CONVENTIONS_DE440_LEAP_UTC_MODEL_UT1 = /*#__PURE__*/ (() => Object.freeze({
  ...CONVENTIONS_DE440,
  timeScale: LEAP_UTC_MODEL_UT1_TIME_SCALE
} as const))();
/**
 * A conventions set: what a receipt's numbers mean, as named ids, one for each
 * part of the calculation (`zodiac`, `nutation`, `angles` and so on). A
 * receipt carries exactly one of NATAL_RECEIPT_CONVENTION_SETS.
 */
export type NatalConventionSet = Readonly<Record<string, string>>;

/**
 * Every conventions set a receipt may carry: index 0 is the set this release
 * writes for a chart from astronomy-engine; then the earlier sets, newest
 * first; then the set it writes for a chart from a DE440 pack (from
 * 1.1.0-rc.3); then the two it writes, one for each ephemeris, for a chart
 * whose time basis is "continuous-utc"; and last the two it writes, one for
 * each ephemeris, for a chart whose time basis is "leap-utc-model-ut1" (from
 * 3.1.0-rc.1), each pair placed there so that no earlier set's index moved.
 * The codec reads every set here. A minor release may add a set at the front,
 * so take a set by its content, not by an index other than 0.
 */
export const NATAL_RECEIPT_CONVENTION_SETS: readonly NatalConventionSet[] = /*#__PURE__*/ Object.freeze([
  CONVENTIONS,
  CONVENTIONS_RC16,
  CONVENTIONS_RC15,
  CONVENTIONS_RC8,
  CONVENTIONS_RC7,
  CONVENTIONS_RC3,
  CONVENTIONS_DE440,
  CONVENTIONS_CONTINUOUS_UTC,
  CONVENTIONS_DE440_CONTINUOUS_UTC,
  CONVENTIONS_LEAP_UTC_MODEL_UT1,
  CONVENTIONS_DE440_LEAP_UTC_MODEL_UT1
]);
// The released versions that wrote each earlier set, with any build metadata:
// exact lists, not ranges, so no other spelling passes them.
const RC3_TO_RC6 = /^0\.1\.1-rc\.[3-6](?:\+[A-Za-z0-9.-]+)?$/;
const RC7 = /^0\.1\.1-rc\.7(?:\+[A-Za-z0-9.-]+)?$/;
const RC8_TO_RC14 = /^0\.1\.1-rc\.(?:[89]|1[0-4])(?:\+[A-Za-z0-9.-]+)?$/;
const RC15 = /^0\.1\.1-rc\.15(?:\+[A-Za-z0-9.-]+)?$/;
/**
 * Whether an engine version comes before `release` in SemVer 2.0.0 precedence
 * (src/semver.ts): 0.1.1-rc.15.1, 0.1.1-beta and 0.1.1-rc come before
 * 0.1.1-rc.16, and build metadata changes nothing.
 */
const before = (version: string, release: string): boolean => compareVersions(version, release) < 0;
/**
 * 0.1.1-rc.16 released the set that names the nutation. A receipt names the
 * engine that computed its chart, which may be earlier or later than the one
 * that wrote the record, so the set from 1.1.0-rc.1, which describes the same
 * computation with the record's ids, is accepted from this release too.
 */
const NUTATION_RELEASE = "0.1.1-rc.16";
/** The feature an envelope of the set from 1.1.0-rc.1 requires. */
const IDS_FEATURE = "convention-ids";
/** The feature an envelope of the DE440 set also requires, so that an engine before 1.1.0-rc.3 refuses it. */
const DE440_FEATURE = "ephemeris-jpl-de440";
/**
 * The feature an envelope of a continuous-UTC set also requires, so that an
 * engine before the rule (1.1.0, 2.0.0-rc.2 and earlier) refuses it as
 * `unsupported_feature` and never reads its time basis by the old rule.
 */
const CONTINUOUS_UTC_FEATURE = "time-basis-continuous-utc";
/** The first engine version a continuous-UTC set is accepted from: 2.0.0-rc.3, the candidate that ships the rule. */
const CONTINUOUS_UTC_RELEASE = "2.0.0-rc.3";
/**
 * The feature an envelope of a set for the 1972 bridge also requires, so that
 * an engine before it (3.0.0 and earlier, which read 1972 from another IERS
 * table) refuses it as `unsupported_feature` and never reads its time basis by
 * the old rule.
 */
const LEAP_UTC_MODEL_UT1_FEATURE = "time-basis-leap-utc-model-ut1";
/** The first engine version a set for the 1972 bridge is accepted from: 3.1.0-rc.1, the candidate that ships it. */
const LEAP_UTC_MODEL_UT1_RELEASE = "3.1.0-rc.1";
/** The band, s, of the ΔT model's observed segment, which UT1 carries on the 1972 bridge. */
const OBSERVED_DELTA_T_SIGMA = 0.03;
/** The ephemeris a DE440 receipt names; its version is the pack's SHA-256. */
const DE440_EPHEMERIS = "jpl-de440";
/** The release that first wrote the DE440 set. */
const DE440_RELEASE = "1.1.0-rc.3";
const SHA256_HEX = /^[0-9a-f]{64}$/;
/** Engines before 0.1.1-rc.9 offered only three house systems. */
const RC9_RELEASE = "0.1.1-rc.9";
/** Engines before 0.1.1-rc.10 did not offer Equal houses from the midheaven. */
const RC10_RELEASE = "0.1.1-rc.10";
const COVERAGE = /*#__PURE__*/ Object.freeze({
  assessment: "finite-reference-cases-only",
  broadDateRange: "not-certified",
  angleExclusions: "exact-geographic-poles-and-ecliptic-horizon-coincidence",
  inputSyntax: "not-an-astronomical-accuracy-guarantee"
} as const);

/** What a receipt says its numbers were checked against, as named statements. */
export type NatalCoverage = Readonly<Record<string, string>>;

export interface NatalReceipt {
  schema: typeof NATAL_RECEIPT_SCHEMA;
  /** On the scale `timeScale` names; UTC before the time-basis set. */
  instant: string;
  timeScale?: TimeScaleName;
  sourceInstant: string | null;
  /** Caller declaration, not verification of a human birth time's precision. */
  timeKnown: boolean;
  reference: NatalReference;
  localResolution: NatalLocalResolution | null;
  coordinates: { latitude: number; longitude: number } | null;
  houses: {
    requested: HouseSystem;
    actual: HouseSystem | null;
    absenceReason: "unknown-time" | "missing-location" | null;
  };
  /** Only time-resolution assertions may be supplied to this draft's creator. */
  inputFlags: ChartFlag[];
  resultFlags: ChartFlag[];
  /** From the rc.8 conventions set on, the engine also names its ephemeris. */
  engine: {
    name: "@zodiacs/engine";
    version: string;
    /** astronomy-engine and its version, or `jpl-de440` and the SHA-256 of the pack. */
    ephemeris?: { name: "astronomy-engine" | "jpl-de440"; version: string };
  };
  provenance: (NatalProvenanceClaims & { status: "claimed" }) | null;
  conventions: NatalConventionSet;
  coverage: NatalCoverage;
  /**
   * From 1.1.0-rc.1's set on: the ids, in the Zodiacs conventions registry's
   * syntax, that this receipt and its result name, as natalConventionIds
   * (./conventions) gives them.
   */
  conventionIds?: string[];
}

/** A body as a natal record holds it. Its shape changes only with a new conventions set. */
export interface NatalBodyRecord {
  body: BodyName;
  lon: number;
  lat: number;
  speed: number;
  retrograde: boolean;
  sign: ZodiacSign;
  degree: number;
}

/** The four angles as a natal record holds them. */
export interface NatalAnglesRecord {
  asc: number;
  mc: number;
  dsc: number;
  ic: number;
}

/** The houses as a natal record holds them: the system computed and twelve cusps, first house first. */
export interface NatalHousesRecord {
  system: HouseSystem;
  cusps: number[];
}

/** An aspect as a natal record holds it. */
export interface NatalAspectRecord {
  a: BodyName;
  b: BodyName;
  type: AspectType;
  orb: number;
  applying: boolean;
}

/** ΔT as a natal record holds it, from the rc.8 conventions set on. */
export interface NatalDeltaTRecord {
  seconds: number;
  sigma: number | null;
  model: "zodiacs-deltat/1" | "iers-utc/1" | "pinned";
  table: string | null;
  tableDigest: string | null;
  segment: DeltaTSegment;
}

/** How the instant became UT1 and TT, as a natal record holds it, from the time-basis conventions set on. */
export interface NatalTimeScaleRecord {
  input: TimeScaleName;
  /** "continuous-utc" under the continuous-UTC sets only, "leap-utc-model-ut1" under the sets for the 1972 bridge only. */
  basis: "iers" | "leap-utc-model-ut1" | "continuous-utc" | "delta-t" | "pinned";
  /**
   * Source "model" on the "continuous-utc" basis, with seconds within ±86,400
   * and sigma from 0 to 3,600, and on the "leap-utc-model-ut1" basis, with
   * seconds strictly within ±1 and sigma 0.03; on no other basis.
   */
  ut1MinusUtc: { seconds: number; sigma: number; source: "observed" | "predicted" | "fallback" | "model" } | null;
  leapSeconds: { taiMinusUtc: number; listed: boolean } | null;
}

/**
 * The result a natal record holds: the chart's bodies, angles, houses and
 * aspects, and from later conventions sets its ΔT and time scale. These are
 * the record's own types, not the chart's: a chart may gain a field in a minor
 * release, and the record keeps the fields its conventions set names.
 */
export interface NatalRecordedResult {
  bodies: NatalBodyRecord[];
  angles: NatalAnglesRecord | null;
  houses: NatalHousesRecord | null;
  aspects: NatalAspectRecord[];
  /** From the rc.8 set on. */
  deltaT?: NatalDeltaTRecord;
  /** From the time-basis set on. */
  timeScale?: NatalTimeScaleRecord;
}

export interface NatalEnvelope {
  schema: typeof NATAL_ENVELOPE_SCHEMA;
  /**
   * `convention-ids` with the conventions set from 1.1.0-rc.1 on, so that an
   * earlier engine refuses the record as `unsupported_feature`, and none with
   * an earlier set; `convention-ids` then `ephemeris-jpl-de440` with the DE440
   * set; and last `time-basis-continuous-utc` with a continuous-UTC set, or
   * from 3.1.0-rc.1 `time-basis-leap-utc-model-ut1` with a set for the 1972
   * bridge. Unknown features fail closed.
   */
  requiredFeatures: string[];
  receipt: NatalReceipt;
  /** `deltaT` from the rc.8 set on, `timeScale` from the time-basis set on. */
  result: NatalRecordedResult;
  extensions?: NatalJsonObject;
}

export type NatalEnvelopeParseResult =
  | { ok: true; envelope: NatalEnvelope }
  | { ok: false; code: NatalEnvelopeErrorCode };

export interface NatalDiagnostic {
  schema: typeof NATAL_DIAGNOSTIC_SCHEMA;
  status: "redacted-not-anonymous";
  timeKnown: boolean;
  houses: NatalReceipt["houses"];
  inputFlags: ChartFlag[];
  resultFlags: ChartFlag[];
}

const BODIES = [
  "Sun",
  "Moon",
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
  "Pluto",
  "North Node",
  "South Node"
] as const;
const FLAGS_RC7 = ["dst-gap", "dst-fold", "lmt", "no-time", "polar-fallback"] as const;
const FLAGS = [...FLAGS_RC7, "outside-reference-span"] as const;
/**
 * The time-basis sets also take "delta-t-extrapolated", whose condition the record's ΔT and time scale show,
 * "calendar-unknown" (below), "polar-angles", the angles inside the polar circle (from 2.0.0), and
 * "host-zone-data-differs" (below).
 */
const FLAGS_TIME_BASIS = [
  ...FLAGS,
  "delta-t-extrapolated",
  "de440-unavailable",
  "outside-de440-span",
  "calendar-unknown",
  "polar-angles",
  "host-zone-data-differs"
] as const;
/** From 1.1.0-rc.10: the chart was to come from the shipped DE440 pack and came from astronomy-engine (src/types.ts, EphemerisFallback). */
const FALLBACK_FLAGS = ["de440-unavailable", "outside-de440-span"] as const;
const TIME_FLAGS = ["dst-gap", "dst-fold", "lmt"] as const;
/**
 * The time-basis sets also take "calendar-unknown" (from 2.0.0): a local date, given with no
 * country the table dates, that one of the Gregorian adoption table's changeovers skipped (src/geo/calendar.ts). The record
 * keeps no country, so the claim is refused only where its Gregorian date is outside every such day read in
 * either calendar: before 1582-10-05 (Italy's first skipped day, read as Gregorian) or after 1918-02-26 (Russia's
 * last, 1918-02-13, read as Julian). src/geo/calendar-unknown.test.ts writes and reads a record at each end.
 */
/**
 * And "host-zone-data-differs" (from 2.0.0-rc.3): a local time from 1970 on that the host's Intl read, where the
 * host's offset near it differed from the pinned tzdb release's (src/geo/timezone.ts). The host answers only from
 * 1970, so the claim is refused on an instant before 1970-01-01T00:00Z, and on a local record whose `dataForm`
 * names the shipped history. Engines up to 2.0.0-rc.2 do not know the flag and refuse such a record.
 */
const TIME_FLAGS_TIME_BASIS = [...TIME_FLAGS, "calendar-unknown", "host-zone-data-differs"] as const;
const HOST_ANSWERS_FROM = "1970-01-01T00:00:00.000Z";
const CALENDAR_UNKNOWN_DATES = { from: "1582-10-05", to: "1918-02-26" } as const;
/**
 * The same days as UTC instants, a day wider at each end, since a local date lies within a day of its UTC one:
 * from 1582-10-04T00:00Z up to, not including, 1918-02-28T00:00Z. A record with the flag is refused outside them,
 * whether or not it keeps a local record (whose own date validateLocalRecord checks against the days above).
 */
const CALENDAR_UNKNOWN_INSTANTS = { from: "1582-10-04", to: "1918-02-28" } as const;
const HOUSE_SYSTEMS = [
  "whole",
  "placidus",
  "porphyry",
  "equal",
  "equal-mc",
  "vehlow",
  "koch",
  "regiomontanus",
  "campanus",
  "topocentric",
  "alcabitius",
  "morinus",
  "meridian"
] as const;
/** The systems engine versions before 0.1.1-rc.9 offered. */
const HOUSE_SYSTEMS_BEFORE_RC9: readonly string[] = ["whole", "placidus", "porphyry"];
/** The systems engine versions before 0.1.1-rc.10 offered: all but Equal from the midheaven. */
const HOUSE_SYSTEMS_BEFORE_RC10: readonly string[] = HOUSE_SYSTEMS.filter(
  (system) => system !== "equal-mc"
);
/** The systems that fall back to whole sign inside the polar circle. */
const POLAR_UNDEFINED: readonly string[] = ["placidus", "koch"];
/** The systems whose cusps turn with the ascendant inside the polar circle. */
const TURNING_WITH_ASCENDANT: readonly string[] = ["regiomontanus", "campanus", "topocentric"];
const HOSTILE_KEYS = /*#__PURE__*/ new Set(["__proto__", "prototype", "constructor"]);
type RecordValue = Record<string, unknown>;

// The fields a natal record holds, for the writer and the reader alike. A chart
// may gain fields in a minor release; a record keeps these, and a new field
// reaches a record only with a new conventions set.
const BODY_RECORD = ["body", "lon", "lat", "speed", "retrograde", "sign", "degree"] as const;
const ANGLES_RECORD = ["asc", "mc", "dsc", "ic"] as const;
const HOUSES_RECORD = ["system", "cusps"] as const;
const ASPECT_RECORD = ["a", "b", "type", "orb", "applying"] as const;
const DELTA_T_RECORD = ["seconds", "sigma", "model", "table", "tableDigest", "segment"] as const;
const TIME_SCALE_RECORD = ["input", "basis", "ut1MinusUtc", "leapSeconds"] as const;
const UT1_RECORD = ["seconds", "sigma", "source"] as const;
const LEAP_SECONDS_RECORD = ["taiMinusUtc", "listed"] as const;

function fail(code: NatalEnvelopeErrorCode): never {
  throw new NatalEnvelopeError(code);
}
function guarded<T>(action: () => T): T {
  try {
    return action();
  } catch (error) {
    // Never expose parser, proxy, Date, or caller-generated exception text.
    return fail(errorCode(error));
  }
}
function errorCode(error: unknown): NatalEnvelopeErrorCode {
  return (
    (error !== null && typeof error === "object" ? ERROR_BRAND.get(error) : undefined) ??
    "invalid_shape"
  );
}

/** Inspect descriptors before reading values: accessors/toJSON are never called. */
function cloneData(value: unknown, allowDates = false): unknown {
  const seen = new Set<object>();
  let nodes = 0;
  let stringBytes = 0;
  const countString = (text: string) => {
    if (text.length > NATAL_ENVELOPE_LIMITS.bytes) fail("size_limit");
    stringBytes += new TextEncoder().encode(text).length;
    if (stringBytes > NATAL_ENVELOPE_LIMITS.bytes) fail("size_limit");
  };
  const visit = (item: unknown, depth: number): unknown => {
    if (++nodes > NATAL_ENVELOPE_LIMITS.nodes || depth > NATAL_ENVELOPE_LIMITS.depth)
      fail("complexity_limit");
    if (item === null || typeof item === "boolean") return item;
    if (typeof item === "string") {
      countString(item);
      return item;
    }
    if (typeof item === "number") {
      if (!Number.isFinite(item)) fail("invalid_value");
      return Object.is(item, -0) ? 0 : item;
    }
    if (typeof item !== "object") fail("invalid_shape");
    if (seen.has(item)) fail("invalid_shape");
    const prototype = Object.getPrototypeOf(item);
    const keys = Reflect.ownKeys(item);
    if (keys.length > NATAL_ENVELOPE_LIMITS.nodes) fail("complexity_limit");
    if (allowDates && prototype === Date.prototype) {
      if (keys.length !== 0) fail("invalid_shape");
      const ms = Date.prototype.getTime.call(item);
      if (!Number.isFinite(ms)) fail("invalid_value");
      return new Date(ms);
    }
    const array = Array.isArray(item);
    if (
      prototype !== (array ? Array.prototype : Object.prototype) &&
      !(prototype === null && !array)
    )
      fail("invalid_shape");
    seen.add(item);
    const out: RecordValue | unknown[] = array ? [] : {};
    const length = array ? (Object.getOwnPropertyDescriptor(item, "length")?.value as number) : 0;
    if (array && (length > NATAL_ENVELOPE_LIMITS.nodes || keys.length !== length + 1))
      fail("invalid_shape");
    if (keys.some((key) => typeof key !== "string" || HOSTILE_KEYS.has(key))) fail("invalid_shape");
    for (const key of (keys as string[]).sort()) {
      if (array && key === "length") continue;
      if (array && (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= length)) fail("invalid_shape");
      const descriptor = Object.getOwnPropertyDescriptor(item, key);
      if (!descriptor || !("value" in descriptor) || !descriptor.enumerable) fail("invalid_shape");
      countString(key);
      Object.defineProperty(out, key, {
        value: visit(descriptor.value, depth + 1),
        enumerable: true,
        writable: true,
        configurable: true
      });
    }
    seen.delete(item);
    return out;
  };
  return visit(value, 0);
}

function record(value: unknown): RecordValue {
  if (!value || typeof value !== "object" || Array.isArray(value) || value instanceof Date)
    fail("invalid_shape");
  return value as RecordValue;
}
function fields(
  value: RecordValue,
  required: readonly string[],
  optional: readonly string[] = []
): void {
  if (
    required.some((key) => !Object.hasOwn(value, key)) ||
    Object.keys(value).some((key) => !required.includes(key) && !optional.includes(key))
  )
    fail("invalid_shape");
}
function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) fail("invalid_shape");
  return value;
}
/** The named fields of a record, and no others; a missing one stays missing, for the reader to refuse. */
function kept(value: unknown, keys: readonly string[]): RecordValue {
  const from = record(value);
  const out: RecordValue = {};
  for (const key of keys) if (Object.hasOwn(from, key)) out[key] = from[key];
  return out;
}
/** A chart's time scale as a record holds it. */
function timeScaleKept(value: unknown): RecordValue {
  const timeScale = kept(value, TIME_SCALE_RECORD);
  if (timeScale.ut1MinusUtc !== null && timeScale.ut1MinusUtc !== undefined)
    timeScale.ut1MinusUtc = kept(timeScale.ut1MinusUtc, UT1_RECORD);
  if (timeScale.leapSeconds !== null && timeScale.leapSeconds !== undefined)
    timeScale.leapSeconds = kept(timeScale.leapSeconds, LEAP_SECONDS_RECORD);
  return timeScale;
}
function choice<T extends string>(value: unknown, choices: readonly T[]): T {
  if (typeof value !== "string" || !choices.includes(value as T)) fail("invalid_value");
  return value as T;
}
function number(value: unknown, min: number, max: number, exclusiveMax = false): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < min ||
    (exclusiveMax ? value >= max : value > max)
  )
    fail("invalid_value");
  return value;
}
function bool(value: unknown): boolean {
  if (typeof value !== "boolean") fail("invalid_shape");
  return value;
}
function text(value: unknown, maximum = 128): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > maximum ||
    value.trim() !== value ||
    /[\p{Cc}\p{Cf}]/u.test(value)
  )
    fail("invalid_value");
  return value;
}
/** A SemVer 2.0.0 version, which the version gates can order. */
function version(value: unknown): string {
  const parsed = text(value, 64);
  if (!isVersion(parsed)) fail("invalid_value");
  return parsed;
}
function canonicalInstant(value: unknown): string {
  if (typeof value !== "string" || value.length > 32) fail("invalid_value");
  try {
    if (dateFrom(value, "instant").toISOString() !== value) fail("invalid_value");
  } catch {
    fail("invalid_value");
  }
  return value;
}
function flagList(value: unknown, allowed: readonly ChartFlag[]): ChartFlag[] {
  if (!Array.isArray(value) || value.length > allowed.length) fail("invalid_value");
  const flags = value.map((flag) => choice(flag, allowed));
  if (
    new Set(flags).size !== flags.length ||
    (flags.includes("dst-gap") && flags.includes("dst-fold"))
  )
    fail("inconsistent_result");
  return flags;
}
function sameFlags(a: ChartFlag[], b: ChartFlag[]): boolean {
  return a.length === b.length && a.every((flag) => b.includes(flag));
}
function fixedFields(value: unknown, expected: Record<string, string>): void {
  const actual = record(value);
  fields(actual, Object.keys(expected));
  if (Object.keys(expected).some((key) => actual[key] !== expected[key]))
    fail("unsupported_feature");
}
/** The conventions set a receipt carries, matched exactly, keys and values; any other set is unsupported. */
function conventionSet(value: unknown): NatalConventionSet {
  const actual = record(value);
  const keys = Object.keys(actual);
  const match = NATAL_RECEIPT_CONVENTION_SETS.find(
    (set) =>
      keys.length === Object.keys(set).length &&
      Object.entries(set).every(([key, expected]) => Object.hasOwn(actual, key) && actual[key] === expected)
  );
  if (!match) fail("unsupported_feature");
  return match;
}
function longitude(value: unknown): number {
  return number(value, 0, 360, true);
}
function close(a: number, b: number): boolean {
  return Math.abs(a - b) <= 1e-8;
}
function wrap(value: number): number {
  return ((value % 360) + 360) % 360;
}
function angularClose(a: number, b: number): boolean {
  return Math.min(wrap(a - b), wrap(b - a)) <= 1e-8;
}

const DELTA_T_SEGMENTS = [
  "long-term",
  "reconstructed",
  "observed",
  "predicted",
  "extrapolated"
] as const;
const J2000_MS = Date.UTC(2000, 0, 1, 12);

/**
 * Mean obliquity of the ecliptic (IAU 2006), in degrees, at `t` Julian
 * centuries of TT from J2000: `meanObliquity` in src/houses.ts, term for term,
 * kept here so that this entry does not load the houses code
 * (src/polar-angles.test.ts holds the two to the same coefficients).
 */
const meanObliquity = (t: number): number =>
  (84381.406 - 46.836769 * t - 0.0001831 * t * t + 0.0020034 * t ** 3 - 0.000000576 * t ** 4 - 0.0000000434 * t ** 5) / 3600;

const IERS_SEGMENTS = ["observed", "predicted", "fallback"] as const;

/**
 * The ΔT a receipt records from the rc.8 set on. A pin carries no band or
 * table. The time-basis set also allows "iers-utc/1", derived from the leap
 * seconds and IERS UT1 − UTC. Under the rc.8 set a model value from this
 * engine's own table must be the model's value at the receipt's instant (the
 * time-basis set checks it with the whole basis); one from another release's
 * table is a claim.
 */
function validateDeltaT(value: unknown, instant: string, timeBasis: boolean): RecordValue {
  const deltaT = record(value);
  fields(deltaT, DELTA_T_RECORD);
  const seconds = number(deltaT.seconds, -1e10, 1e10);
  if (deltaT.model === "pinned") {
    if (
      deltaT.sigma !== null ||
      deltaT.table !== null ||
      deltaT.tableDigest !== null ||
      deltaT.segment !== "pinned"
    )
      fail("inconsistent_result");
    return deltaT;
  }
  const iers = timeBasis && deltaT.model === DELTA_T_IERS_MODEL;
  if (!iers && deltaT.model !== DELTA_T_MODEL) fail("unsupported_feature");
  number(deltaT.sigma, 0, 1e10);
  if (typeof deltaT.table !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(deltaT.table))
    fail("invalid_value");
  if (typeof deltaT.tableDigest !== "string" || !/^[a-f0-9]{16}$/.test(deltaT.tableDigest))
    fail("invalid_value");
  const segment = choice(deltaT.segment, iers ? IERS_SEGMENTS : DELTA_T_SEGMENTS);
  if (!timeBasis && deltaT.tableDigest === DELTA_T_TABLE.digest) {
    const expected = deltaTAt((Date.parse(instant) - J2000_MS) / 86_400_000);
    if (
      deltaT.table !== expected.table ||
      segment !== expected.segment ||
      Math.abs(seconds - expected.seconds) > 1e-9 ||
      Math.abs((deltaT.sigma as number) - (expected.sigma as number)) > 1e-9
    )
      fail("inconsistent_result");
  }
  return deltaT;
}

/** Numbers within 1e-9, records key by key, anything else identical. */
function same(actual: unknown, expected: unknown): boolean {
  if (typeof expected === "number") return typeof actual === "number" && Math.abs(actual - expected) <= 1e-9;
  if (!expected || typeof expected !== "object") return actual === expected;
  const keys = Object.keys(expected);
  return (
    !!actual &&
    typeof actual === "object" &&
    keys.length === Object.keys(actual).length &&
    keys.every((key) => same((actual as RecordValue)[key], (expected as RecordValue)[key]))
  );
}

/**
 * The time-basis set's `timeScale`: its shape, its agreement with the ΔT
 * beside it and, where that ΔT names one of this engine's tables, the basis
 * this engine gives at the instant: under a continuous-UTC set or a set for
 * the 1972 bridge by the current rule, and under any earlier set by the rule
 * the engines that wrote it followed (`timeBasisBeforeContinuousUtc`), so that
 * their records after the IERS table still verify. The "continuous-utc" basis
 * appears under a continuous-UTC set and nowhere else, and the
 * "leap-utc-model-ut1" basis under a set for the 1972 bridge and nowhere else:
 * there with UT1 − UTC from the ΔT model's observed segment (strictly within
 * ±1 s, band 0.03 s), a listed TAI − UTC of 10, 11 or 12 s, ΔT = 32.184 s +
 * (TAI − UTC) − (UT1 − UTC), and an instant whose UTC lies in
 * [1972-01-01, 1973-01-02).
 */
function validateTimeScale(
  value: unknown,
  deltaT: RecordValue,
  instant: string,
  scale: TimeScaleName,
  continuousUtc: boolean,
  leapUtcModelUt1: boolean
): void {
  const timeScale = record(value);
  fields(timeScale, TIME_SCALE_RECORD);
  const basis = choice(timeScale.basis, ["iers", "leap-utc-model-ut1", "continuous-utc", "delta-t", "pinned"] as const);
  const continuous = basis === "continuous-utc";
  const bridge = basis === "leap-utc-model-ut1";
  const { ut1MinusUtc, leapSeconds } = timeScale;
  if (ut1MinusUtc !== null) {
    const ut1 = record(ut1MinusUtc);
    fields(ut1, UT1_RECORD);
    // On the continuous-UTC basis, UT1 − UTC is TT − UTC less the ΔT model's TT − UT1: within a day (the model's
    // passes −3,600 s in 2957 and reaches −14,220 s at the end of EPHEMERIS_SPAN, 3998), with the model's band,
    // under 1,201 s there. On the 1972 bridge it is the same difference inside a second, with the observed band.
    number(ut1.seconds, continuous ? -86_400 : -1, continuous ? 86_400 : 1);
    number(ut1.sigma, 0, continuous ? 3600 : 1);
    if (choice(ut1.source, [...IERS_SEGMENTS, "model"] as const) === "model" ? !(continuous || bridge) : continuous || bridge)
      fail("inconsistent_result");
    if (bridge && (Math.abs(ut1.seconds as number) >= 1 || ut1.sigma !== OBSERVED_DELTA_T_SIGMA)) fail("inconsistent_result");
  }
  if (leapSeconds !== null) {
    const leap = record(leapSeconds);
    fields(leap, LEAP_SECONDS_RECORD);
    if (!Number.isInteger(number(leap.taiMinusUtc, 10, 100))) fail("invalid_value");
    bool(leap.listed);
  }
  const iers = deltaT.model === DELTA_T_IERS_MODEL;
  if (
    timeScale.input !== scale ||
    continuous !== continuousUtc ||
    bridge !== leapUtcModelUt1 ||
    (basis === "pinned") !== (deltaT.model === "pinned") ||
    (basis === "iers") !== iers ||
    ((iers || continuous || bridge) && (ut1MinusUtc === null || leapSeconds === null)) ||
    (!(iers || continuous || bridge) && leapSeconds !== null)
  )
    fail("inconsistent_result");
  if (leapSeconds !== null) {
    // The leap seconds are the list's at the record's own instant, whatever table its ΔT names: on UTC input at
    // the instant; on TT and UT1 input at its TAI, TT − 32.184 s and UT1 + ΔT − 32.184 s, where the old value
    // holds through a leap second. Within a microsecond of a change on UT1 input, whose TAI carries the rounding of
    // ΔT, either value is taken. No instant before the list begins (1972-01-01T00:00:00Z, TAI +10 s) carries one.
    const recorded = (leapSeconds as RecordValue).taiMinusUtc;
    const ms = Date.parse(instant);
    const firstTaiMs = LEAP_SECONDS_FROM + 10_000;
    const inList =
      scale === "utc"
        ? ms >= LEAP_SECONDS_FROM
        : scale === "tt"
          ? ms - 32_184 >= firstTaiMs
          : ms + (deltaT.seconds as number) * 1000 - 32_184 + 1e-3 >= firstTaiMs;
    if (!inList) fail("inconsistent_result");
    const listed =
      scale === "utc"
        ? [taiMinusUtcAt(ms)]
        : scale === "tt"
          ? [taiMinusUtcAtTai(ms - 32_184)]
          : [-1e-3, 1e-3].map((offset) => taiMinusUtcAtTai(ms + (deltaT.seconds as number) * 1000 - 32_184 + offset));
    if (!listed.includes(recorded as number)) fail("inconsistent_result");
  }
  if (bridge) {
    const ut1 = ut1MinusUtc as RecordValue;
    const leap = leapSeconds as RecordValue;
    const taiMinusUtc = leap.taiMinusUtc as number;
    const ms = Date.parse(instant);
    // The record's own UTC: the instant less TT − UTC on TT input, less UT1 − UTC on UT1 input.
    const utcMs = scale === "utc" ? ms : scale === "tt" ? ms - (taiMinusUtc * 1000 + 32_184) : ms - (ut1.seconds as number) * 1000;
    if (
      deltaT.model !== DELTA_T_MODEL ||
      deltaT.segment !== "observed" ||
      deltaT.sigma !== OBSERVED_DELTA_T_SIGMA ||
      leap.listed !== true ||
      ![10, 11, 12].includes(taiMinusUtc) ||
      Math.abs(32.184 + taiMinusUtc - (ut1.seconds as number) - (deltaT.seconds as number)) > 1e-9 ||
      !(utcMs >= LEAP_SECONDS_FROM && utcMs < UT1_FROM_MS)
    )
      fail("inconsistent_result");
  }
  if (deltaT.tableDigest === UT1_DATA.digest || deltaT.tableDigest === DELTA_T_TABLE.digest) {
    const expected = (continuousUtc || leapUtcModelUt1 ? timeBasis : timeBasisBeforeContinuousUtc)(Date.parse(instant), scale);
    if (
      !same(deltaT, kept(expected.deltaT, DELTA_T_RECORD)) ||
      !same(timeScale, timeScaleKept(expected.timeScale))
    )
      fail("inconsistent_result");
  }
}

function validateResult(
  value: unknown,
  instantaneousApplying: boolean,
  instant: string | null,
  scale: TimeScaleName | null,
  continuousUtc: boolean,
  leapUtcModelUt1: boolean
): NatalEnvelope["result"] {
  const result = record(value);
  fields(result, [
    "bodies",
    "angles",
    "houses",
    "aspects",
    ...(instant === null ? [] : ["deltaT"]),
    ...(scale === null ? [] : ["timeScale"])
  ]);
  if (instant !== null) {
    const deltaT = validateDeltaT(result.deltaT, instant, scale !== null);
    if (scale !== null) validateTimeScale(result.timeScale, deltaT, instant, scale, continuousUtc, leapUtcModelUt1);
  }
  if (!Array.isArray(result.bodies) || result.bodies.length !== 12) fail("invalid_shape");
  const names = new Set<string>();
  const longitudes = new Map<string, number>();
  const speeds = new Map<string, number>();
  for (const item of result.bodies) {
    const body = record(item);
    fields(body, BODY_RECORD);
    const name = choice(body.body, BODIES);
    if (names.has(name)) fail("invalid_value");
    names.add(name);
    const lon = longitude(body.lon);
    longitudes.set(name, lon);
    number(body.lat, -90, 90);
    const speed = number(body.speed, -Number.MAX_VALUE, Number.MAX_VALUE);
    speeds.set(name, speed);
    const degree = number(body.degree, 0, 30, true);
    if (
      bool(body.retrograde) !== speed < 0 ||
      body.sign !== SIGNS[Math.floor(lon / 30)]?.slug ||
      !close(degree, lon % 30)
    )
      fail("inconsistent_result");
  }
  if ((result.angles === null) !== (result.houses === null)) fail("inconsistent_result");
  if (result.angles !== null) {
    const angles = record(result.angles);
    fields(angles, ANGLES_RECORD);
    for (const angle of Object.values(angles)) longitude(angle);
    if (
      !angularClose(angles.dsc as number, (angles.asc as number) + 180) ||
      !angularClose(angles.ic as number, (angles.mc as number) + 180)
    )
      fail("inconsistent_result");
    const houses = record(result.houses);
    fields(houses, HOUSES_RECORD);
    const system = choice(houses.system, HOUSE_SYSTEMS);
    if (!Array.isArray(houses.cusps) || houses.cusps.length !== 12) fail("invalid_shape");
    const cusps = houses.cusps.map(longitude);
    if (new Set(cusps).size !== 12) fail("inconsistent_result");
    const asc = angles.asc as number;
    const mc = angles.mc as number;
    const opposite = cusps
      .slice(0, 6)
      .every((cusp, index) => angularClose(cusps[index + 6]!, cusp + 180));
    const thirtyFrom = (start: number) =>
      cusps.every((cusp, index) => angularClose(cusp, start + index * 30));
    let consistent: boolean;
    switch (system) {
      case "whole":
        consistent = thirtyFrom(Math.floor(asc / 30) * 30);
        break;
      case "equal":
        consistent = thirtyFrom(asc);
        break;
      // The 10th cusp is the midheaven, so the 1st is 90° past it.
      case "equal-mc":
        consistent = thirtyFrom(mc + 90);
        break;
      case "vehlow":
        consistent = thirtyFrom(asc - 15);
        break;
      // Neither angle is a Morinus cusp; the meridian system keeps the midheaven.
      case "morinus":
        consistent = opposite;
        break;
      case "meridian":
        consistent = opposite && angularClose(cusps[9]!, mc);
        break;
      default:
        // The quadrant systems start at the ascendant and put the midheaven on
        // the 10th cusp. Inside the polar circle, Regiomontanus, Campanus and
        // Topocentric cusps turn with the ascendant, and the 10th cusp is then
        // the lower meridian.
        consistent =
          opposite &&
          angularClose(cusps[0]!, asc) &&
          (angularClose(cusps[9]!, mc) ||
            (TURNING_WITH_ASCENDANT.includes(system) && angularClose(cusps[9]!, mc + 180)));
    }
    if (!consistent) fail("inconsistent_result");
    if (system === "porphyry") {
      // Porphyry is fixed by the angles: each quadrant in three equal parts,
      // with the ascendant less than 180° past the midheaven.
      const upper = wrap((angles.asc as number) - (angles.mc as number));
      const lower = 180 - upper;
      if (
        upper >= 180 ||
        !angularClose(cusps[10]!, (angles.mc as number) + upper / 3) ||
        !angularClose(cusps[11]!, (angles.mc as number) + (2 * upper) / 3) ||
        !angularClose(cusps[1]!, (angles.asc as number) + lower / 3) ||
        !angularClose(cusps[2]!, (angles.asc as number) + (2 * lower) / 3)
      )
        fail("inconsistent_result");
    }
  }
  if (!Array.isArray(result.aspects) || result.aspects.length > 45) fail("invalid_shape");
  const pairs = new Set<string>();
  for (const item of result.aspects) {
    const aspect = record(item);
    fields(aspect, ASPECT_RECORD);
    const a = choice(
      aspect.a,
      BODIES.filter((body) => ASPECT_BODY_SET.has(body))
    );
    const b = choice(
      aspect.b,
      BODIES.filter((body) => ASPECT_BODY_SET.has(body))
    );
    const key = [a, b].sort().join("/");
    if (a === b || pairs.has(key)) fail("inconsistent_result");
    pairs.add(key);
    const type = choice(aspect.type, ASPECT_TYPES);
    const definition = ASPECTS.find((aspect) => aspect.type === type)!;
    const luminary = a === "Sun" || a === "Moon" || b === "Sun" || b === "Moon";
    const orb = number(aspect.orb, 0, luminary ? definition.luminaryOrb : definition.orb);
    const distance = Math.abs(longitudes.get(a)! - longitudes.get(b)!);
    if (!close(orb, Math.abs(Math.min(distance, 360 - distance) - definition.angle)))
      fail("inconsistent_result");
    const applying = bool(aspect.applying);
    // Receipts from before the instantaneous rule are not judged by it.
    if (
      instantaneousApplying &&
      applying !==
        (aspectMotion(
          { lon: longitudes.get(a)!, speed: speeds.get(a)! },
          { lon: longitudes.get(b)!, speed: speeds.get(b)! },
          definition.angle
        ) ===
          "applying")
    )
      fail("inconsistent_result");
  }
  return result as unknown as NatalEnvelope["result"];
}

const LOCAL_FIELDS = ["date", "time", "timeZone", "offsetMinutes", "gapShiftMinutes", "policy"];
const LOCAL_TIME_BASIS_FIELDS = [
  "calendar",
  "writtenDate",
  "tzdbVersion",
  "dataForm",
  "clock",
  "transition",
  "localMeanTime"
];

/** Minutes of UTC offset: within a day, in whole seconds. */
function offsetMinutes(value: unknown): number {
  const minutes = number(value, -1440, 1440);
  if (Math.abs(minutes * 60_000 - Math.round(minutes * 60_000)) > 1e-6) fail("invalid_context");
  return minutes;
}

function validateLocal(value: unknown, receipt: NatalReceipt, timeBasis: boolean): void {
  if (value === null) {
    if (receipt.reference === "local-noon") fail("invalid_context");
    return;
  }
  const local = record(value);
  // The time-basis fields are optional, as the types say: a record in rc.14's
  // shape, the six fields before them, stays acceptable. Older sets have none.
  fields(local, LOCAL_FIELDS, timeBasis ? LOCAL_TIME_BASIS_FIELDS : []);
  const date = text(local.date, 10),
    time = text(local.time, 5);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))
    fail("invalid_context");
  let wall: number;
  try {
    wall = dateFrom(`${date}T${time}:00Z`, "wall").getTime();
  } catch {
    fail("invalid_context");
  }
  const zone = text(local.timeZone, 128);
  if (!/^[A-Za-z][A-Za-z0-9._+-]*(?:\/[A-Za-z0-9._+-]+){0,3}$/.test(zone)) fail("invalid_context");
  const offset = number(local.offsetMinutes, -1440, 1440);
  const shift = number(local.gapShiftMinutes, 0, 2880);
  const offsetMs = offset * 60_000,
    shiftMs = shift * 60_000;
  // Permit normal floating representation of historical seconds, not sub-ms claims.
  if (
    Math.abs(offsetMs - Math.round(offsetMs)) > 1e-6 ||
    Math.abs(shiftMs - Math.round(shiftMs)) > 1e-6
  )
    fail("invalid_context");
  if (
    wall + Math.round(shiftMs) - Math.round(offsetMs) !==
    dateFrom(receipt.instant, "instant").getTime()
  )
    fail("invalid_context");
  const policy = record(local.policy);
  fields(policy, ["fold", "gap"]);
  if ((policy.fold !== "earlier" && policy.fold !== "later") || policy.gap !== "shift-forward")
    fail("unsupported_feature");
  const later = policy.fold === "later";
  // The sets before the time-basis set were written before the choice existed.
  if (later && !timeBasis) fail("unsupported_feature");
  // Only a wall time the clock showed twice has a later pass.
  if (later && !receipt.inputFlags.includes("dst-fold")) fail("invalid_context");
  if (receipt.inputFlags.includes("dst-gap") !== shift > 0) fail("invalid_context");
  if (receipt.reference === "local-noon" && time !== "12:00") fail("invalid_context");
  // Before the time-basis set, lmt meant an offset with seconds.
  if (!timeBasis) {
    if (receipt.inputFlags.includes("lmt") !== Math.abs(offset % 1) > 1e-9) fail("invalid_context");
    return;
  }
  validateLocalRecord(local, receipt, date, offset, shift, later);
}

/**
 * The time-basis set's local record: the calendar as written, the tzdb that
 * answered, the clock, the transition behind the offset and the birthplace's
 * mean time. Each field is optional, so a record in rc.14's shape passes;
 * each one present is checked against the offsets and flags arithmetically,
 * and against the other fields present. A date without `calendar` was written
 * in the Gregorian calendar, as before rc.15.
 */
function validateLocalRecord(
  local: RecordValue,
  receipt: NatalReceipt,
  date: string,
  offset: number,
  shift: number,
  later: boolean
): void {
  const has = (key: string): boolean => Object.hasOwn(local, key);
  const calendar = has("calendar") ? choice(local.calendar, ["gregorian", "julian"] as const) : "gregorian";
  const written = has("writtenDate") ? text(local.writtenDate, 10) : null;
  const version = has("tzdbVersion") ? local.tzdbVersion : undefined;
  if (version !== undefined && version !== null && (typeof version !== "string" || !/^\d{4}[a-z]$/.test(version)))
    fail("invalid_value");
  const form = has("dataForm") ? choice(local.dataForm, ["main+backzone", "main", "host"] as const) : undefined;
  const flags = receipt.inputFlags;
  // Without a clock, the lmt flag is the record's only claim of one.
  const lmt = has("clock")
    ? choice(local.clock, ["local-mean-time", "legal"] as const) === "local-mean-time"
    : flags.includes("lmt");
  const gap = flags.includes("dst-gap");
  const fold = flags.includes("dst-fold");
  if (
    // A local time resolves to UTC.
    receipt.timeScale !== "utc" ||
    (written !== null &&
      (!parseCalendarDate(written, calendar) ||
        (calendar === "gregorian" ? written : julianToGregorian(written)) !== date)) ||
    (form !== undefined && form !== "host" && version === null) ||
    flags.includes("lmt") !== lmt ||
    (flags.includes("calendar-unknown") && !(date >= CALENDAR_UNKNOWN_DATES.from && date <= CALENDAR_UNKNOWN_DATES.to)) ||
    (flags.includes("host-zone-data-differs") && form !== undefined && form !== "host") ||
    (local.transition === null && (gap || fold))
  )
    fail("invalid_context");
  let before: number | null = null;
  if (has("transition") && local.transition !== null) {
    const transition = record(local.transition);
    fields(transition, ["at", "offsetBeforeMinutes", "offsetAfterMinutes", "cause"]);
    const at = Date.parse(canonicalInstant(transition.at));
    const instant = Date.parse(receipt.instant);
    before = offsetMinutes(transition.offsetBeforeMinutes);
    const after = offsetMinutes(transition.offsetAfterMinutes);
    const near = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-9;
    if (
      // A change of half a day or more moves the date: a move across the date line.
      (choice(transition.cause, ["dst", "legal-change", "date-line"] as const) === "date-line") !==
        Math.abs(after - before) >= 720 ||
      !(gap
        ? after > before && near(after - before, shift) && near(offset, after) && at <= instant
        : fold
          ? after < before &&
            // The first pass is before the clock went back, on the offset it
            // left; the second is after it, within the repeated span, on the
            // offset it took.
            (later
              ? near(offset, after) && at <= instant && instant - at < (before - after) * 60_000
              : near(offset, before) && at > instant)
          : near(offset, after) && at <= instant)
    )
      fail("invalid_context");
  }
  if (has("localMeanTime") && local.localMeanTime !== null) {
    const mean = record(local.localMeanTime);
    fields(mean, ["longitude", "zoneOffsetMinutes"]);
    const seconds = Math.round(number(mean.longitude, -180, 180) * 240);
    offsetMinutes(mean.zoneOffsetMinutes);
    // The birthplace's mean time read the wall time: at the instant, or just
    // before a gap out of it, which only a recorded transition can show.
    const read = lmt ? offset : gap ? before : null;
    if (read === null ? !(gap && !has("transition")) : (Math.round(read * 60) - seconds) % 86_400 !== 0)
      fail("invalid_context");
  }
}

function repository(value: unknown): void {
  const input = text(value, 256);
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return fail("invalid_value");
  }
  if (
    url.protocol !== "https:" ||
    !url.hostname ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    fail("invalid_value");
}
function commit(value: unknown): void {
  if (typeof value !== "string" || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value))
    fail("invalid_value");
}
function validateProvenance(value: unknown, engineVersion: string, de440Version: string | null): void {
  if (value === null) return;
  const facts = record(value);
  fields(facts, ["status"], ["source", "artifact", "runtime", "ephemeris"]);
  if (facts.status !== "claimed" || Object.keys(facts).length === 1) fail("invalid_shape");
  if (facts.source !== undefined) {
    const source = record(facts.source);
    fields(source, ["repository", "commit"]);
    repository(source.repository);
    commit(source.commit);
  }
  if (facts.artifact !== undefined) {
    const artifact = record(facts.artifact);
    fields(
      artifact,
      ["sha256", "packageVersion"],
      ["distributionRepository", "distributionCommit"]
    );
    if (typeof artifact.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(artifact.sha256))
      fail("invalid_value");
    if (version(artifact.packageVersion) !== engineVersion) fail("invalid_context");
    if (
      (artifact.distributionRepository === undefined) !==
      (artifact.distributionCommit === undefined)
    )
      fail("invalid_context");
    if (artifact.distributionRepository !== undefined) {
      repository(artifact.distributionRepository);
      commit(artifact.distributionCommit);
    }
  }
  if (facts.runtime !== undefined) {
    const runtime = record(facts.runtime);
    fields(runtime, ["name"], ["version", "icuVersion", "tzdbVersion"]);
    for (const item of Object.values(runtime)) text(item, 64);
  }
  if (facts.ephemeris !== undefined) {
    const ephemeris = record(facts.ephemeris);
    fields(ephemeris, ["name", "version"]);
    // A claim about the ephemeris must be the receipt's own: a DE440 receipt's claim names its pack.
    if (de440Version !== null) {
      if (ephemeris.name !== DE440_EPHEMERIS || ephemeris.version !== de440Version) fail("invalid_context");
    } else {
      if (ephemeris.name !== "astronomy-engine") fail("unsupported_feature");
      version(ephemeris.version);
    }
  }
}

function validateEnvelope(input: unknown): NatalEnvelope {
  const envelope = record(input);
  if (envelope.schema !== NATAL_ENVELOPE_SCHEMA) fail("unsupported_version");
  fields(envelope, ["schema", "requiredFeatures", "receipt", "result"], ["extensions"]);
  const features = list(envelope.requiredFeatures);
  if (
    features.some(
      (feature) =>
        feature !== IDS_FEATURE && feature !== DE440_FEATURE && feature !== CONTINUOUS_UTC_FEATURE && feature !== LEAP_UTC_MODEL_UT1_FEATURE
    )
  )
    fail("unsupported_feature");
  const receipt = record(envelope.receipt);
  if (receipt.schema !== NATAL_RECEIPT_SCHEMA) fail("unsupported_version");
  fields(receipt, [
    "schema",
    "instant",
    "sourceInstant",
    "timeKnown",
    "reference",
    "localResolution",
    "coordinates",
    "houses",
    "inputFlags",
    "resultFlags",
    "engine",
    "provenance",
    "conventions",
    "coverage"
  ], ["timeScale", "conventionIds"]);
  canonicalInstant(receipt.instant);
  if (receipt.sourceInstant !== null) {
    if (typeof receipt.sourceInstant !== "string" || receipt.sourceInstant.length > 40)
      fail("invalid_context");
    try {
      if (dateFrom(receipt.sourceInstant, "source").toISOString() !== receipt.instant)
        fail("invalid_context");
    } catch {
      fail("invalid_context");
    }
  }
  const timeKnown = bool(receipt.timeKnown);
  const reference = choice(receipt.reference, ["supplied-instant", "utc-noon", "local-noon"]);
  if (reference !== "supplied-instant" && timeKnown) fail("invalid_context");
  if (reference === "utc-noon" && !(receipt.instant as string).endsWith("T12:00:00.000Z"))
    fail("invalid_context");
  if (receipt.coordinates !== null) {
    const coords = record(receipt.coordinates);
    fields(coords, ["latitude", "longitude"]);
    number(coords.latitude, -90, 90);
    number(coords.longitude, -180, 180);
    if (timeKnown && Math.abs(coords.latitude as number) === 90) fail("unsupported_feature");
  }
  const conventions = conventionSet(receipt.conventions);
  const continuousUtc = conventions === CONVENTIONS_CONTINUOUS_UTC || conventions === CONVENTIONS_DE440_CONTINUOUS_UTC;
  const leapUtcModelUt1 = conventions === CONVENTIONS_LEAP_UTC_MODEL_UT1 || conventions === CONVENTIONS_DE440_LEAP_UTC_MODEL_UT1;
  const de440 =
    conventions === CONVENTIONS_DE440 || conventions === CONVENTIONS_DE440_CONTINUOUS_UTC || conventions === CONVENTIONS_DE440_LEAP_UTC_MODEL_UT1;
  // The sets from 1.1.0-rc.1 on carry convention ids.
  const withIds = conventions === CONVENTIONS || de440 || continuousUtc || leapUtcModelUt1;
  // The rc.8 set on records ΔT; the time-basis sets (rc.15 on) also the instant's scale and basis.
  const timeBasis = withIds || conventions === CONVENTIONS_RC16 || conventions === CONVENTIONS_RC15;
  const current = timeBasis || conventions === CONVENTIONS_RC8;
  if (timeBasis !== Object.hasOwn(receipt, "timeScale")) fail("invalid_shape");
  if (withIds !== Object.hasOwn(receipt, "conventionIds")) fail("invalid_shape");
  const expectedFeatures = [
    ...(withIds ? [IDS_FEATURE] : []),
    ...(de440 ? [DE440_FEATURE] : []),
    ...(continuousUtc ? [CONTINUOUS_UTC_FEATURE] : []),
    ...(leapUtcModelUt1 ? [LEAP_UTC_MODEL_UT1_FEATURE] : [])
  ];
  if (features.length !== expectedFeatures.length || features.some((feature, index) => feature !== expectedFeatures[index]))
    fail("inconsistent_result");
  const scale = timeBasis ? choice(receipt.timeScale, TIME_SCALE_NAMES) : null;
  const result = validateResult(
    envelope.result,
    conventions !== CONVENTIONS_RC3,
    current ? (receipt.instant as string) : null,
    scale,
    continuousUtc,
    leapUtcModelUt1
  );
  const house = record(receipt.houses);
  fields(house, ["requested", "actual", "absenceReason"]);
  const requested = choice(house.requested, HOUSE_SYSTEMS);
  const reason = !timeKnown
    ? "unknown-time"
    : receipt.coordinates === null
      ? "missing-location"
      : null;
  if (
    house.absenceReason !== reason ||
    (result.houses === null) !== (reason !== null) ||
    house.actual !== (result.houses?.system ?? null)
  )
    fail("inconsistent_result");
  // Each system is computed as asked, except Placidus and Koch, which fall
  // back to whole sign inside the polar circle. rc.3 to rc.6 never offered
  // Porphyry.
  const actual = result.houses?.system;
  if (
    (actual !== undefined &&
      actual !== requested &&
      !(POLAR_UNDEFINED.includes(requested) && actual === "whole")) ||
    (conventions === CONVENTIONS_RC3 && requested === "porphyry")
  )
    fail("inconsistent_result");
  // Cusps turn with the ascendant only where the ascendant can have been
  // taken from the other side of the horizon: inside the polar circle, and
  // the obliquity never reaches 25°.
  if (
    result.houses &&
    result.angles &&
    TURNING_WITH_ASCENDANT.includes(result.houses.system) &&
    !angularClose(result.houses.cusps[9]!, result.angles.mc) &&
    Math.abs((receipt.coordinates as { latitude: number }).latitude) < 65
  )
    fail("inconsistent_result");
  const inputFlags = flagList(receipt.inputFlags, timeBasis ? TIME_FLAGS_TIME_BASIS : TIME_FLAGS);
  const instant = receipt.instant as string;
  if (inputFlags.includes("calendar-unknown") && !(instant >= CALENDAR_UNKNOWN_INSTANTS.from && instant < CALENDAR_UNKNOWN_INSTANTS.to))
    fail("inconsistent_result");
  if (inputFlags.includes("host-zone-data-differs") && Date.parse(instant) < Date.parse(HOST_ANSWERS_FROM)) fail("inconsistent_result");
  const resultFlags = flagList(receipt.resultFlags, timeBasis ? FLAGS_TIME_BASIS : current ? FLAGS : FLAGS_RC7);
  const expected = [...inputFlags];
  if (!timeKnown) expected.push("no-time");
  if (POLAR_UNDEFINED.includes(requested) && result.houses?.system === "whole")
    expected.push("polar-fallback");
  if (current && outsideReferenceSpan(new Date(receipt.instant as string)))
    expected.push("outside-reference-span");
  const engine = record(receipt.engine);
  // Receipts in the current set must say which ephemeris computed them.
  fields(engine, current ? ["name", "version", "ephemeris"] : ["name", "version"]);
  if (engine.name !== "@zodiacs/engine") fail("unsupported_feature");
  const engineVersion = version(engine.version);
  // "delta-t-extrapolated" belongs where the record's own ΔT and time scale show
  // an extrapolated ΔT under its result: on UTC or UT1 input, or on TT input
  // with houses (src/ephemeris.ts). An engine from 1.1.0-rc.10 sets it there, so
  // its records must carry it; earlier records lack it (1.1.0-rc.9, a draft
  // candidate, among them), so it is allowed there.
  // It is refused anywhere else.
  if (
    timeBasis &&
    (scale !== "tt" || result.houses) &&
    (result.timeScale?.basis === "delta-t" || result.timeScale?.basis === "continuous-utc") &&
    result.deltaT?.segment === "extrapolated" &&
    (resultFlags.includes("delta-t-extrapolated") || compareVersions(engineVersion, "1.1.0-rc.9") > 0)
  )
    expected.push("delta-t-extrapolated");
  // "polar-angles" is the record's claim that its angles are inside the polar
  // circle. The record carries no obliquity, so the claim is allowed with angles
  // where |latitude| >= 90 - e0 - 0.003 degrees, e0 the mean obliquity (the
  // whole IAU 2006 polynomial) at the record's TT, its instant plus its ΔT on
  // UTC or UT1 input (UT1 - UTC, under a second, left out), as src/api.ts
  // allows it on a supplied chart, and refused anywhere else. Records from
  // 1.1.0 and earlier lack it.
  if (
    resultFlags.includes("polar-angles") &&
    result.angles &&
    Math.abs((receipt.coordinates as { latitude: number }).latitude) >=
      90 -
        meanObliquity(
          (Date.parse(receipt.instant as string) + (scale === "tt" ? 0 : (result.deltaT?.seconds ?? 0) * 1000) - J2000_MS) /
            3_155_760_000_000
        ) -
        0.003
  )
    expected.push("polar-angles");
  // A fallback flag is the record's own claim about what computed it: allowed
  // where the record names astronomy-engine, refused on a DE440 record.
  if (!de440) for (const reason of FALLBACK_FLAGS) if (resultFlags.includes(reason)) expected.push(reason);
  if (!sameFlags(expected, resultFlags)) fail("inconsistent_result");
  if (current) {
    const ephemeris = record(engine.ephemeris);
    fields(ephemeris, ["name", "version"]);
    if (de440) {
      if (ephemeris.name !== DE440_EPHEMERIS) fail("unsupported_feature");
      if (typeof ephemeris.version !== "string" || !SHA256_HEX.test(ephemeris.version)) fail("invalid_value");
    } else {
      if (ephemeris.name !== "astronomy-engine") fail("unsupported_feature");
      version(ephemeris.version);
    }
  }
  validateProvenance(receipt.provenance, engineVersion, de440 ? (record(engine.ephemeris).version as string) : null);
  validateLocal(receipt.localResolution, receipt as unknown as NatalReceipt, timeBasis);
  if (
    (conventions === CONVENTIONS_RC3 && !RC3_TO_RC6.test(engineVersion)) ||
    (conventions === CONVENTIONS_RC7 && !RC7.test(engineVersion)) ||
    (conventions === CONVENTIONS_RC8 && !RC8_TO_RC14.test(engineVersion)) ||
    (conventions === CONVENTIONS_RC15 && !RC15.test(engineVersion)) ||
    ((conventions === CONVENTIONS || conventions === CONVENTIONS_RC16) &&
      before(engineVersion, NUTATION_RELEASE)) ||
    (de440 && before(engineVersion, DE440_RELEASE)) ||
    (continuousUtc && before(engineVersion, CONTINUOUS_UTC_RELEASE)) ||
    (leapUtcModelUt1 && before(engineVersion, LEAP_UTC_MODEL_UT1_RELEASE)) ||
    (!HOUSE_SYSTEMS_BEFORE_RC9.includes(requested) && before(engineVersion, RC9_RELEASE)) ||
    (!HOUSE_SYSTEMS_BEFORE_RC10.includes(requested) && before(engineVersion, RC10_RELEASE))
  )
    fail("inconsistent_result");
  fixedFields(receipt.coverage, COVERAGE);
  if (withIds) {
    const ids = list(receipt.conventionIds);
    if (ids.some((id) => typeof id !== "string")) fail("invalid_value");
    const named = natalConventionIds({ receipt: receipt as unknown as NatalReceipt, result });
    if (ids.length !== named.length || ids.some((id, index) => id !== named[index]))
      fail("inconsistent_result");
  }
  if (envelope.extensions !== undefined) record(envelope.extensions);
  return envelope as unknown as NatalEnvelope;
}

function encoded(envelope: NatalEnvelope): string {
  // Only descriptor-inspected, semantically validated clones reach JSON.stringify.
  const json = JSON.stringify(envelope);
  if (new TextEncoder().encode(json).length > NATAL_ENVELOPE_LIMITS.bytes) fail("size_limit");
  return json;
}
function checked(input: unknown): NatalEnvelope {
  const envelope = validateEnvelope(cloneData(input));
  encoded(envelope);
  return envelope;
}

/**
 * Capture a fresh full Chart, not a legacy summary. Checks declared consistency,
 * not ephemeris accuracy, historical timezone truth, origin, or authenticity.
 * Optional properties must be omitted rather than set to undefined.
 *
 * The record keeps the fields its conventions set names and leaves out any
 * other field of the chart's result, so a field a later release adds to a
 * chart does not change the records it writes. The chart's `input` is read
 * strictly: an input field the receipt cannot describe is refused, because it
 * may have changed the numbers.
 */
export function createNatalEnvelope(
  chart: Chart,
  context: NatalEnvelopeContext = {}
): NatalEnvelope {
  return guarded(() => {
    const source = record(cloneData(chart, true));
    const required = [
      "input",
      "bodies",
      "angles",
      "houses",
      "aspects",
      "flags",
      "deltaT",
      "timeScale",
      "engineVersion"
    ];
    if (required.some((key) => !Object.hasOwn(source, key))) fail("invalid_shape");
    const input = record(source.input);
    fields(
      input,
      ["utc", "houseSystem", "timeKnown"],
      ["latitude", "longitude", "flags", "deltaT", "timeScale"]
    );
    if (!(input.utc instanceof Date)) fail("invalid_value");
    // A chart from a DE440 pack names it (src/ephemeris.ts, withEphemeris);
    // any other ephemeris it names is not one this codec can describe.
    const ephemerisNamed = source.ephemeris === undefined ? null : record(source.ephemeris);
    // From 1.1.0-rc.10 a chart from astronomy-engine names it too.
    let de440 = false;
    if (ephemerisNamed !== null) {
      fields(ephemerisNamed, ["name", "version"]);
      if (ephemerisNamed.name === EPHEMERIS.name) {
        if (ephemerisNamed.version !== EPHEMERIS.version) fail("unsupported_feature");
      } else {
        if (ephemerisNamed.name !== DE440_EPHEMERIS) fail("unsupported_feature");
        if (typeof ephemerisNamed.version !== "string" || !SHA256_HEX.test(ephemerisNamed.version)) fail("invalid_value");
        de440 = true;
      }
    }
    const supplied = record(cloneData(context));
    fields(
      supplied,
      [],
      ["reference", "sourceInstant", "localResolution", "provenance", "extensions"]
    );
    if (supplied.provenance !== undefined)
      fields(record(supplied.provenance), [], ["source", "artifact", "runtime", "ephemeris"]);
    if ((input.latitude === undefined) !== (input.longitude === undefined)) fail("invalid_value");
    const houses = source.houses === null ? null : record(source.houses);
    // A chart on the continuous-UTC rule, or on the 1972 bridge, is written under its own set, which earlier engines refuse.
    const continuousUtc = record(source.timeScale).basis === "continuous-utc";
    const leapUtcModelUt1 = record(source.timeScale).basis === "leap-utc-model-ut1";
    const receipt = {
      schema: NATAL_RECEIPT_SCHEMA,
      instant: Date.prototype.toISOString.call(input.utc),
      timeScale: input.timeScale ?? "utc",
      sourceInstant: supplied.sourceInstant === undefined ? null : supplied.sourceInstant,
      timeKnown: input.timeKnown,
      reference: supplied.reference === undefined ? "supplied-instant" : supplied.reference,
      localResolution: supplied.localResolution ?? null,
      coordinates:
        input.latitude === undefined
          ? null
          : { latitude: input.latitude, longitude: input.longitude },
      houses: {
        requested: input.houseSystem,
        actual: houses?.system ?? null,
        absenceReason: !input.timeKnown
          ? "unknown-time"
          : input.latitude === undefined
            ? "missing-location"
            : null
      },
      inputFlags: input.flags ?? [],
      resultFlags: source.flags,
      engine: {
        name: "@zodiacs/engine",
        version: source.engineVersion,
        ephemeris: de440 ? { name: DE440_EPHEMERIS, version: ephemerisNamed!.version as string } : { ...EPHEMERIS }
      },
      provenance:
        supplied.provenance === undefined
          ? null
          : { ...record(supplied.provenance), status: "claimed" },
      conventions: {
        ...(continuousUtc
          ? de440
            ? CONVENTIONS_DE440_CONTINUOUS_UTC
            : CONVENTIONS_CONTINUOUS_UTC
          : leapUtcModelUt1
            ? de440
              ? CONVENTIONS_DE440_LEAP_UTC_MODEL_UT1
              : CONVENTIONS_LEAP_UTC_MODEL_UT1
            : de440
              ? CONVENTIONS_DE440
              : CONVENTIONS)
      },
      coverage: { ...COVERAGE }
    };
    // The fields the record's conventions set names, and only those.
    const result = {
      bodies: list(source.bodies).map((body) => kept(body, BODY_RECORD)),
      angles: source.angles === null ? null : kept(source.angles, ANGLES_RECORD),
      houses: houses === null ? null : kept(houses, HOUSES_RECORD),
      aspects: list(source.aspects).map((aspect) => kept(aspect, ASPECT_RECORD)),
      deltaT: kept(source.deltaT, DELTA_T_RECORD),
      timeScale: timeScaleKept(source.timeScale)
    };
    // A malformed field leaves the ids empty, and the reader refuses that field first.
    let conventionIds: string[] = [];
    try {
      conventionIds = natalConventionIds({ receipt, result } as unknown as NatalConventionFields);
    } catch {}
    const envelope = {
      schema: NATAL_ENVELOPE_SCHEMA,
      requiredFeatures: [
        IDS_FEATURE,
        ...(de440 ? [DE440_FEATURE] : []),
        ...(continuousUtc ? [CONTINUOUS_UTC_FEATURE] : []),
        ...(leapUtcModelUt1 ? [LEAP_UTC_MODEL_UT1_FEATURE] : [])
      ],
      receipt: { ...receipt, conventionIds },
      result,
      ...(supplied.extensions === undefined ? {} : { extensions: supplied.extensions })
    };
    return checked(envelope);
  });
}

/** Bounded JSON entry point. Unknown versions/features never become calculation input. */
export function parseNatalEnvelope(json: string): NatalEnvelopeParseResult {
  try {
    if (typeof json !== "string") fail("invalid_shape");
    if (
      json.length > NATAL_ENVELOPE_LIMITS.bytes ||
      new TextEncoder().encode(json).length > NATAL_ENVELOPE_LIMITS.bytes
    )
      fail("size_limit");
    const parsed = parseReceiptJson(json, {
      depth: NATAL_ENVELOPE_LIMITS.depth,
      nodes: NATAL_ENVELOPE_LIMITS.nodes
    });
    if (!parsed.ok) return parsed;
    return { ok: true, envelope: guarded(() => checked(parsed.value)) };
  } catch (error) {
    return { ok: false, code: errorCode(error) };
  }
}

export function serializeNatalEnvelope(envelope: NatalEnvelope): string {
  return guarded(() => encoded(checked(envelope)));
}

/**
 * Replay the recorded request/instant, never a fallback house system or today's tzdb.
 *
 * A UTC instant after the IERS table that an engine before the continuous-UTC
 * rule recorded (1.1.0, 2.0.0-rc.2 and earlier: basis "delta-t", UT1 − UTC
 * "fallback") was read as UT1 by that engine, so it replays as that UT1
 * instant: the bodies, angles, houses, aspects, ΔT and flags come back, the
 * speeds within six hours of the table's end within 4e-6 degrees a day
 * (docs/time.md, "Receipts"), and the replayed chart's time scale says it
 * was read as UT1. A record under a set before rc.15's (0.1.1-rc.14 and
 * earlier, no time scale in its result) read every instant as UT1; after the
 * table it replays as UT1 for the same reason, so that this rule does not move
 * it. Inside the table such a record replays on UTC, as before.
 */
export function natalReplayInput(envelope: NatalEnvelope): BirthInput {
  return guarded(() => {
    const { receipt, result } = checked(envelope);
    const onUtc = receipt.timeScale === undefined || receipt.timeScale === "utc";
    const readAsUt1 =
      onUtc &&
      ((result.timeScale?.basis === "delta-t" && result.timeScale.ut1MinusUtc?.source === "fallback") ||
        (result.timeScale === undefined && result.deltaT?.model !== "pinned" && Date.parse(receipt.instant) > UT1_TO_MS));
    // A pinned ΔT and a scale other than UTC were part of the request, so the replay asks again.
    return {
      utc: receipt.instant,
      ...(readAsUt1
        ? { timeScale: "ut1" as const }
        : receipt.timeScale === undefined || receipt.timeScale === "utc"
          ? {}
          : { timeScale: receipt.timeScale }),
      houseSystem: receipt.houses.requested,
      timeKnown: receipt.timeKnown,
      flags: [...receipt.inputFlags],
      ...(receipt.coordinates === null ? {} : { ...receipt.coordinates }),
      ...(result.deltaT?.model === "pinned" ? { deltaT: result.deltaT.seconds } : {})
    };
  });
}

/** A fresh fixed allowlist: no claimed identifiers, versions, hashes, or input/result values. */
export function redactNatalEnvelope(envelope: NatalEnvelope): NatalDiagnostic {
  return guarded(() => {
    const { receipt } = checked(envelope);
    return {
      schema: NATAL_DIAGNOSTIC_SCHEMA,
      status: "redacted-not-anonymous",
      timeKnown: receipt.timeKnown,
      houses: { ...receipt.houses },
      inputFlags: [...receipt.inputFlags],
      resultFlags: [...receipt.resultFlags]
    };
  });
}
