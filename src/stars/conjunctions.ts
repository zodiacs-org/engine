/**
 * Fixed-star contacts with a chart's points: conjunctions in ecliptic
 * longitude, and parallels and contra-parallels in declination, within an
 * orb that the star's magnitude class sets.
 */
import { readOptions } from "../read-options.js";
import type { Angles, BodyPosition, Chart } from "../types.js";
import { catalogueIndex, fixedStars, starsOf } from "./catalogue.js";
import type { FixedStar } from "./catalogue.js";
import { chartInstantOf, flagsOf, instantOf, PLACE_CONVENTIONS, receiptOf } from "./common.js";
import type { ReadInstant, StarFlag, StarsInstant, StarsPointsRecord, StarsReceipt } from "./common.js";
import { chartRecord, pickPoints, pointsOf, POINT_ORDER, transitsRecord } from "./chart.js";
import type { ChartPoint, FixedStarPointName } from "./chart.js";
import { starDirection } from "./place.js";
import { chosenAt } from "./source.js";

/** A contact's kind: longitude for a conjunction, declination for the parallels. */
export type FixedStarContactKind = "conjunction" | "parallel" | "contra-parallel";

const KIND_ORDER: readonly FixedStarContactKind[] = ["conjunction", "parallel", "contra-parallel"];

/** A magnitude class: stars of V magnitude at most `maxMagnitude` (and above the previous class's) take `orb` degrees. */
export interface MagnitudeOrb {
  readonly maxMagnitude: number;
  readonly orb: number;
}

/**
 * The orbs used when the caller gives none: 1° for stars of magnitude 1.5 or
 * brighter, 0.75° to magnitude 2.5, 0.5° to magnitude 3.5. A convention of
 * this engine, not a measurement; stars fainter than 3.5 are left out unless
 * a class reaches them. Frozen.
 */
export const DEFAULT_FIXED_STAR_ORBS: readonly MagnitudeOrb[] = /*#__PURE__*/ Object.freeze([
  /*#__PURE__*/ Object.freeze({ maxMagnitude: 1.5, orb: 1 }),
  /*#__PURE__*/ Object.freeze({ maxMagnitude: 2.5, orb: 0.75 }),
  /*#__PURE__*/ Object.freeze({ maxMagnitude: 3.5, orb: 0.5 })
]);

/** What `natalFixedStarConjunctions` and `transitFixedStarConjunctions` look for. */
export interface FixedStarContactOptions {
  /** The kinds of contact; `["conjunction", "parallel"]` by default. */
  readonly kinds?: readonly FixedStarContactKind[];
  /** Orbs in ecliptic longitude by magnitude class, ascending; DEFAULT_FIXED_STAR_ORBS by default. Inclusive. */
  readonly orbs?: readonly MagnitudeOrb[];
  /** Orbs in declination by magnitude class, for the parallels; `orbs` by default. Inclusive. */
  readonly declinationOrbs?: readonly MagnitudeOrb[];
  /** The Galactic Center's orb, degrees, which has no magnitude; null (the default) leaves it out. */
  readonly galacticCenterOrb?: number | null;
  /**
   * The stars to compare, names or entries; every star a magnitude class
   * reaches by default. A star given here that no class reaches is a
   * RangeError, never left out silently.
   */
  readonly stars?: readonly (FixedStar | string)[];
  /** The points to compare, by name (`FixedStarPointName`); every point the chart gives by default. */
  readonly points?: readonly FixedStarPointName[];
  /**
   * Whether the angles (ASC, MC, DSC, IC) are points: by default yes for a
   * natal chart that has them, and never for transits, which have none.
   */
  readonly angles?: boolean;
}

/** A contact between a star and a point. */
export interface FixedStarContact {
  readonly kind: FixedStarContactKind;
  readonly point: FixedStarPointName;
  readonly star: FixedStar;
  /** The point's ecliptic longitude (a conjunction) or declination (the parallels), degrees. */
  readonly pointValue: number;
  /** The star's apparent ecliptic longitude or declination at the same instant, degrees. */
  readonly starValue: number;
  /**
   * Degrees: for a conjunction the star's longitude less the point's, in
   * (−180, 180]; for a parallel the star's declination less the point's; for
   * a contra-parallel the star's declination plus the point's.
   */
  readonly separation: number;
  /** The orb the contact was found within, degrees. */
  readonly orb: number;
}

/** The request a contacts receipt records, every default filled in. */
export interface FixedStarContactsRequest {
  readonly function: "natalFixedStarConjunctions" | "transitFixedStarConjunctions";
  readonly kinds: readonly FixedStarContactKind[];
  readonly orbs: readonly MagnitudeOrb[];
  readonly declinationOrbs: readonly MagnitudeOrb[];
  readonly galacticCenterOrb: number | null;
  /** The stars compared, by name, in catalogue order. */
  readonly stars: readonly string[];
  /** The points compared, in POINT_ORDER. */
  readonly points: readonly FixedStarPointName[];
  readonly angles: boolean;
}

/** Contacts, labelled with the source of the Earth and the Sun the stars' places were reduced with, and a receipt. */
export interface FixedStarContactsResult {
  readonly mode: "natal" | "transit";
  readonly instant: StarsInstant;
  /** In POINT_ORDER, then by kind (conjunction, parallel, contra-parallel), then by |separation|, then in catalogue order. */
  readonly contacts: readonly FixedStarContact[];
  /** The source of the Earth and the Sun the stars' places were reduced with. */
  readonly ephemeris: { readonly name: string; readonly version: string };
  /** The instant's flag, the stars' fallback, and any fallback of the points read (`StarFlag`). */
  readonly flags: readonly StarFlag[];
  readonly receipt: StarsReceipt<FixedStarContactsRequest>;
}

function orbsOf(value: unknown, label: string): readonly MagnitudeOrb[] {
  if (!Array.isArray(value) || value.length === 0) throw new RangeError(`${label} must be a non-empty array of { maxMagnitude, orb }`);
  let previous = -Infinity;
  return Object.freeze(
    Array.from(value as unknown[], (entry, index) => {
      const { maxMagnitude, orb } = readOptions(entry, ["maxMagnitude", "orb"], `${label}[${index}]`);
      if (typeof maxMagnitude !== "number" || Number.isNaN(maxMagnitude) || !(maxMagnitude > previous)) {
        throw new RangeError(`${label}[${index}].maxMagnitude must be a number above the previous class's`);
      }
      if (typeof orb !== "number" || !Number.isFinite(orb) || orb < 0 || orb > 30) throw new RangeError(`${label}[${index}].orb must be degrees in [0, 30]`);
      previous = maxMagnitude;
      return Object.freeze({ maxMagnitude, orb });
    })
  );
}

/** The orb a class gives a star, or null where no class reaches it. */
function classOrb(star: FixedStar, orbs: readonly MagnitudeOrb[], galacticCenterOrb: number | null): number | null {
  if (star.magnitude === null) return galacticCenterOrb;
  return orbs.find((entry) => star.magnitude! <= entry.maxMagnitude)?.orb ?? null;
}

const wrap = (degrees: number): number => {
  const r = (((degrees + 180) % 360) + 360) % 360 - 180;
  return r === -180 ? 180 : r;
};

interface ReadContacts {
  readonly kinds: readonly FixedStarContactKind[];
  readonly orbs: readonly MagnitudeOrb[];
  readonly declinationOrbs: readonly MagnitudeOrb[];
  readonly galacticCenterOrb: number | null;
  readonly stars: readonly FixedStar[];
  readonly points: readonly FixedStarPointName[] | undefined;
  readonly angles: boolean | undefined;
}

function readContactOptions(options: unknown, label: string): ReadContacts {
  const read = readOptions(options, ["kinds", "orbs", "declinationOrbs", "galacticCenterOrb", "stars", "points", "angles"], `${label} options`);
  const kindsIn = read.kinds ?? ["conjunction", "parallel"];
  if (!Array.isArray(kindsIn) || kindsIn.length === 0 || !kindsIn.every((kind) => KIND_ORDER.includes(kind as FixedStarContactKind))) {
    throw new RangeError(`${label} options.kinds must be a non-empty array of "conjunction", "parallel" and "contra-parallel"`);
  }
  const kinds = Object.freeze(KIND_ORDER.filter((kind) => (kindsIn as unknown[]).includes(kind)));
  const orbs = read.orbs === undefined ? DEFAULT_FIXED_STAR_ORBS : orbsOf(read.orbs, `${label} options.orbs`);
  const declinationOrbs = read.declinationOrbs === undefined ? orbs : orbsOf(read.declinationOrbs, `${label} options.declinationOrbs`);
  const galacticCenterOrb = read.galacticCenterOrb ?? null;
  if (galacticCenterOrb !== null && (typeof galacticCenterOrb !== "number" || !Number.isFinite(galacticCenterOrb) || galacticCenterOrb < 0 || galacticCenterOrb > 30)) {
    throw new RangeError(`${label} options.galacticCenterOrb must be null or degrees in [0, 30]`);
  }
  if (read.angles !== undefined && typeof read.angles !== "boolean") throw new RangeError(`${label} options.angles must be a boolean`);
  const reaches = (star: FixedStar) =>
    (kinds.includes("conjunction") && classOrb(star, orbs, galacticCenterOrb) !== null) ||
    (kinds.some((kind) => kind !== "conjunction") && classOrb(star, declinationOrbs, galacticCenterOrb) !== null);
  let stars: readonly FixedStar[];
  if (read.stars === undefined) {
    stars = fixedStars().filter(reaches);
  } else {
    stars = starsOf(read.stars, `${label} options.stars`);
    const left = stars.find((star) => !reaches(star));
    if (left !== undefined) {
      throw new RangeError(
        `${label} options.stars: no orb reaches ${left.name}` +
          (left.magnitude === null ? " (give galacticCenterOrb)" : ` (magnitude ${left.magnitude}; give a class that reaches it)`)
      );
    }
  }
  return {
    kinds,
    orbs,
    declinationOrbs,
    galacticCenterOrb: galacticCenterOrb as number | null,
    stars,
    points: read.points as readonly FixedStarPointName[] | undefined,
    angles: read.angles as boolean | undefined
  };
}

function contactsAt(
  mode: "natal" | "transit",
  fn: FixedStarContactsRequest["function"],
  instant: ReadInstant,
  available: readonly ChartPoint[],
  options: ReadContacts,
  angles: boolean,
  record: StarsPointsRecord,
  label: string
): FixedStarContactsResult {
  const points = pickPoints(available, options.points, `${label} options.points`);
  const chosen = chosenAt(instant.ttDays);
  const states = chosen.statesAt(instant.ttDays);
  const contacts: Array<FixedStarContact & { readonly index: number }> = [];
  for (const star of options.stars) {
    const place = starDirection(star, instant.ttDays, states, "apparent");
    const index = catalogueIndex(star);
    const lonOrb = classOrb(star, options.orbs, options.galacticCenterOrb);
    const decOrb = classOrb(star, options.declinationOrbs, options.galacticCenterOrb);
    for (const point of points) {
      for (const kind of options.kinds) {
        const orb = kind === "conjunction" ? lonOrb : decOrb;
        if (orb === null) continue;
        const separation =
          kind === "conjunction" ? wrap(place.lon - point.lon) : kind === "parallel" ? place.dec - point.dec : place.dec + point.dec;
        if (Math.abs(separation) <= orb) {
          contacts.push({
            kind,
            point: point.name,
            star,
            pointValue: kind === "conjunction" ? point.lon : point.dec,
            starValue: kind === "conjunction" ? place.lon : place.dec,
            separation,
            orb,
            index
          });
        }
      }
    }
  }
  contacts.sort(
    (a, b) =>
      POINT_ORDER.indexOf(a.point) - POINT_ORDER.indexOf(b.point) ||
      KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
      Math.abs(a.separation) - Math.abs(b.separation) ||
      a.index - b.index
  );
  const request: FixedStarContactsRequest = Object.freeze({
    function: fn,
    kinds: options.kinds,
    orbs: options.orbs,
    declinationOrbs: options.declinationOrbs,
    galacticCenterOrb: options.galacticCenterOrb,
    stars: Object.freeze(options.stars.map((star) => star.name)),
    points: Object.freeze(points.map((point) => point.name)),
    angles
  });
  return Object.freeze({
    mode,
    instant: instant.record,
    contacts: Object.freeze(contacts.map(({ index: _index, ...contact }) => Object.freeze(contact))),
    ephemeris: Object.freeze({ name: chosen.ephemeris.name, version: chosen.ephemeris.version }),
    flags: flagsOf(instant, chosen, record),
    receipt: receiptOf(
      request,
      instant,
      chosen,
      [
        ...PLACE_CONVENTIONS,
        "frame:ecliptic-true-of-date",
        "frame:equator-true-of-date",
        "stars:place-apparent",
        "contacts:points-as-given",
        "contacts:point-declination-true-obliquity",
        "contacts:orbs-inclusive-by-magnitude-class"
      ],
      record
    )
  });
}

/**
 * The stars in contact with a natal chart's points: `chart` is a chart from
 * the root's `natalChart`, read at its own instant (its `input.utc` on its
 * time scale, with its pinned ΔT where it has one). The stars' apparent
 * places are computed at that instant; the bodies and angles are the
 * chart's own.
 */
export function natalFixedStarConjunctions(
  chart: Pick<Chart, "input" | "bodies" | "angles" | "flags"> & { readonly ephemeris?: { readonly name: string; readonly version: string } },
  options?: FixedStarContactOptions
): FixedStarContactsResult {
  const label = "natalFixedStarConjunctions";
  const read = readContactOptions(options, label);
  const instant = chartInstantOf(chart, `${label} chart`);
  const chartAngles = (chart as { angles?: Angles | null }).angles ?? null;
  const angles = read.angles ?? chartAngles !== null;
  if (angles && chartAngles === null) throw new RangeError(`${label} options.angles: the chart has no angles (its time or place is unknown)`);
  const available = pointsOf((chart as { bodies?: unknown }).bodies, angles ? chartAngles : null, instant.ttDays, `${label} chart`);
  return contactsAt("natal", label, instant, available, read, angles, chartRecord(chart), label);
}

/**
 * The stars in contact with the bodies of `transit`, the result of the
 * root's `transits(natal, date)` (or any `{ at, positions }` with those
 * fields): the moving bodies at `at`, read on UTC, with the stars' apparent
 * places at the same instant.
 */
export function transitFixedStarConjunctions(
  transit: { readonly at: Date; readonly positions: readonly BodyPosition[] },
  options?: FixedStarContactOptions
): FixedStarContactsResult {
  const label = "transitFixedStarConjunctions";
  const read = readContactOptions(options, label);
  if (read.angles === true) throw new RangeError(`${label} options.angles: transits have no angles`);
  const at = (transit as { at?: unknown } | null)?.at;
  if (!(at instanceof Date)) throw new RangeError(`${label} transit must be a result of transits(): its at is not a Date`);
  const instant = instantOf(at, "utc", `${label} transit`);
  const positions = (transit as { positions?: unknown }).positions;
  const available = pointsOf(positions, null, instant.ttDays, `${label} transit`);
  return contactsAt("transit", label, instant, available, read, false, transitsRecord(positions as readonly unknown[]), label);
}
