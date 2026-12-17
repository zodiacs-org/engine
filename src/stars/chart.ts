/**
 * The points of a caller's chart or transits that the stars are compared
 * with: the bodies' ecliptic places as the root computed them, the angles,
 * and each point's right ascension and declination on the true equator of
 * date, from its longitude and latitude with the true obliquity at the
 * instant (the rotation the root's `eclipticToEquatorial` makes).
 */
import { tilt } from "../nutation.js";
import { normalizeLongitude } from "../signs.js";
import type { Angles, BodyName, BodyPosition } from "../types.js";
import type { StarsPointsRecord } from "./common.js";

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

/** A point a star is compared with: a body of the chart, or one of its angles. */
export type FixedStarPointName = BodyName | "ASC" | "MC" | "DSC" | "IC";

/** The order points are listed in, and the only names they take. */
export const POINT_ORDER: readonly FixedStarPointName[] = /*#__PURE__*/ Object.freeze([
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
  "South Node",
  "ASC",
  "MC",
  "DSC",
  "IC"
] as const);

/** The ten bodies parans read by default: the Sun, the Moon and the planets to Pluto. */
export const PLANETS: readonly BodyName[] = /*#__PURE__*/ Object.freeze([
  "Sun",
  "Moon",
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
  "Pluto"
] as const);

const ANGLE_NAMES = ["ASC", "MC", "DSC", "IC"] as const;
const ANGLE_KEYS = { ASC: "asc", MC: "mc", DSC: "dsc", IC: "ic" } as const;

/** A point with its places of date. */
export interface ChartPoint {
  readonly name: FixedStarPointName;
  /** Ecliptic longitude of date, degrees in [0, 360), as the chart gives it. */
  readonly lon: number;
  /** Ecliptic latitude, degrees, as the chart gives it; 0 for an angle. */
  readonly lat: number;
  /** Right ascension on the true equator and equinox of date, degrees in [0, 360). */
  readonly ra: number;
  /** Declination on the true equator of date, degrees. */
  readonly dec: number;
}

/** Right ascension and declination from an ecliptic longitude and latitude, with the obliquity `obliquity` (degrees). */
export function equatorialOf(lon: number, lat: number, obliquity: number): { ra: number; dec: number } {
  const l = lon * DEG;
  const b = lat * DEG;
  const e = obliquity * DEG;
  const cb = Math.cos(b);
  const x = cb * Math.cos(l);
  const y = cb * Math.sin(l) * Math.cos(e) - Math.sin(b) * Math.sin(e);
  const z = cb * Math.sin(l) * Math.sin(e) + Math.sin(b) * Math.cos(e);
  return { ra: normalizeLongitude(Math.atan2(y, x) * RAD), dec: Math.atan2(z, Math.hypot(x, y)) * RAD };
}

const isPointName = (name: unknown): name is FixedStarPointName => POINT_ORDER.includes(name as FixedStarPointName);

function finiteIn(value: unknown, low: number, high: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= low && value <= high;
}

/**
 * The points of `bodies` (a chart's `bodies`, or `transits()`' `positions`)
 * and, when `angles` is given, of the angles, in POINT_ORDER, at `ttDays`.
 * A row that is not a body with a finite longitude and a latitude in
 * [−90, 90], or a body named twice, is a RangeError.
 */
export function pointsOf(bodies: unknown, angles: Angles | null, ttDays: number, label: string): ChartPoint[] {
  if (!Array.isArray(bodies)) throw new RangeError(`${label} has no list of bodies`);
  const obliquity = tilt(ttDays).tobl;
  const found = new Map<FixedStarPointName, ChartPoint>();
  const add = (name: FixedStarPointName, lon: number, lat: number) => {
    if (found.has(name)) throw new RangeError(`${label} gives ${name} twice`);
    // A longitude already in [0, 360) is kept to the bit, as the chart gives it.
    found.set(name, Object.freeze({ name, lon: lon >= 0 && lon < 360 ? lon : normalizeLongitude(lon), lat, ...equatorialOf(lon, lat, obliquity) }));
  };
  for (const row of Array.from(bodies as unknown[])) {
    const { body, lon, lat } = (row ?? {}) as Partial<BodyPosition>;
    if (!isPointName(body) || (ANGLE_NAMES as readonly string[]).includes(body)) throw new RangeError(`${label} has a row that is not a body`);
    if (!Number.isFinite(lon) || !finiteIn(lat ?? 0, -90, 90)) throw new RangeError(`${label}: ${body} has no finite longitude and latitude`);
    add(body, lon!, lat ?? 0);
  }
  if (angles !== null) {
    for (const name of ANGLE_NAMES) {
      const lon = (angles as unknown as Record<string, unknown>)[ANGLE_KEYS[name]];
      if (typeof lon !== "number" || !Number.isFinite(lon)) throw new RangeError(`${label}: the angle ${name} is not a finite longitude`);
      add(name, lon, 0);
    }
  }
  return POINT_ORDER.filter((name) => found.has(name)).map((name) => found.get(name)!);
}

/** The points a list names, in POINT_ORDER; a RangeError for a name that is not among `available`. */
export function pickPoints(available: readonly ChartPoint[], wanted: unknown, label: string): ChartPoint[] {
  if (wanted === undefined) return [...available];
  if (!Array.isArray(wanted)) throw new RangeError(`${label} must be an array of point names`);
  const names = new Set<FixedStarPointName>();
  for (const name of Array.from(wanted as unknown[])) {
    if (!available.some((point) => point.name === name)) throw new RangeError(`${label}: ${JSON.stringify(name)} is not a point of this chart`);
    names.add(name as FixedStarPointName);
  }
  return available.filter((point) => names.has(point.name));
}

/** What a result records about a chart from `natalChart`: its ephemeris and its flags. */
export function chartRecord(chart: { readonly ephemeris?: unknown; readonly flags?: unknown }): StarsPointsRecord {
  const ephemeris = chart.ephemeris as { name?: unknown; version?: unknown } | undefined;
  return Object.freeze({
    from: "natalChart" as const,
    ephemeris:
      ephemeris && typeof ephemeris.name === "string" && typeof ephemeris.version === "string"
        ? Object.freeze({ name: ephemeris.name, version: ephemeris.version })
        : null,
    flags: Object.freeze(Array.isArray(chart.flags) ? (chart.flags as unknown[]).filter((flag): flag is string => typeof flag === "string") : [])
  });
}

/**
 * What a result records about `transits()`' positions: the ephemeris their
 * rows name, where they all name one (the name alone; the rows carry no
 * version), and the union of their flags and fallbacks.
 */
export function transitsRecord(positions: readonly unknown[]): StarsPointsRecord {
  const names = new Set<string>();
  const flags = new Set<string>();
  for (const row of positions) {
    const { ephemeris, fallback, flags: rowFlags } = (row ?? {}) as Partial<BodyPosition>;
    if (typeof ephemeris === "string") names.add(ephemeris);
    if (typeof fallback === "string") flags.add(fallback);
    if (Array.isArray(rowFlags)) for (const flag of rowFlags) if (typeof flag === "string") flags.add(flag);
  }
  const [name] = names;
  return Object.freeze({
    from: "transits" as const,
    ephemeris: names.size === 1 && name !== undefined ? Object.freeze({ name, version: null }) : null,
    flags: Object.freeze([...flags].sort())
  });
}
