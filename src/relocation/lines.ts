/*
 * The relocation entry's functions: the chart of a birth at another place,
 * the astrocartography lines of its bodies, its local space lines, and where
 * a great-circle path crosses the lines. Each reads the positions once, at
 * the natal instant, and the rest is spherical geometry in closed form
 * (sphere.ts), so the work of a call is known before the ephemeris is read.
 * docs/relocation.md is the guide.
 */
import { natalChart, resolvedChart } from "../api.js";
import type { NatalSource } from "../api.js";
import { eclipticToEquatorial } from "../declination.js";
import { gastHours, onChartClock } from "../ephemeris.js";
import { tilt } from "../nutation.js";
import { readOptions } from "../read-options.js";
import type { BodyName, Chart, ChartFlag, DeltaT, DetailedResult, TimeScale } from "../types.js";
import { RAD, angleLine, angleLongitudeAt, arcBound, dot, gridArc, meetingsOf, pin, placeOf, sightOf, tangentsOf, toward, vector, wrap180 } from "./sphere.js";
import type { Angle, GeoPlace } from "./sphere.js";

/** The four angles a body can be on: rising, setting, and on the meridian above and below the horizon. */
export const ACG_ANGLES: readonly AcgAngle[] = /*#__PURE__*/ Object.freeze(["ASC", "DSC", "MC", "IC"] as const);
export type AcgAngle = Angle;

/** The bodies a call reads when it names none: the Sun, the Moon and the planets to Pluto. The nodes can be named. */
export const RELOCATION_BODIES: readonly BodyName[] = /*#__PURE__*/ Object.freeze([
  "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"
] as const);

/**
 * What every result of this entry is computed on. A body's place is its
 * apparent geocentric right ascension and declination on the true equator and
 * equinox of date, turned from the engine's ecliptic longitude and latitude
 * with the true obliquity. The Earth is a sphere and a place's latitude is
 * taken as given. The horizon is the plane through the Earth's centre at a
 * right angle to the place's vertical, and a body is on it when its centre
 * is: no refraction, no parallax, no semidiameter, no height.
 */
export const RELOCATION_CONVENTIONS = /*#__PURE__*/ Object.freeze({
  id: "zodiacs-relocation/1",
  frame: "true equator and equinox of date",
  place: "geocentric, apparent, body centre",
  earth: "sphere, latitude as given",
  horizon: "geocentric, no refraction, no parallax"
} as const);

/** The vertices a call may give when `maxVertices` is not set. */
export const DEFAULT_MAX_VERTICES = 20_000;
/** The most `maxVertices` may be. */
export const MAX_VERTICES = 200_000;
/** The coarsest grid, degrees. */
export const MAX_STEP = 30;

/**
 * Thrown, before the ephemeris is read, when the lines a call asks for could
 * hold more vertices than it allows: `required` is the most they could hold
 * on the grid asked for, `maxVertices` what the call allowed. A coarser
 * `step`, fewer bodies or lines, or a larger `maxVertices` (to
 * `MAX_VERTICES`) fits it. An Error, not a RangeError, as `WindowBudgetError` is.
 */
export class RelocationBudgetError extends Error {
  override readonly name = "RelocationBudgetError";
  constructor(
    readonly required: number,
    readonly maxVertices: number
  ) {
    super(`The lines could hold ${required} vertices, over the ${maxVertices} allowed (maxVertices).`);
  }
}

/** What a relocation result was computed on, on every result: the fields a chart at the natal instant carries. */
export interface RelocationLabel {
  /**
   * The ephemeris the bodies were read from at this call: `"jpl-de440"` with
   * the pack's SHA-256 after `useDe440()`, astronomy-engine's name and version
   * otherwise (the default, or a fallback that `flags` then names), or the
   * source `withEphemeris` ran the call with.
   */
  readonly ephemeris: { readonly name: string; readonly version: string };
  /**
   * The flags of a chart at the natal instant with angles: the natal input's
   * own time flags, `"outside-reference-span"`, `"delta-t-extrapolated"`
   * (every line turns with UT1), and `"de440-unavailable"` or
   * `"outside-de440-span"` where the bodies are astronomy-engine's as a
   * fallback from the shipped DE440 pack.
   */
  readonly flags: readonly ChartFlag[];
  readonly engineVersion: string;
  /** The ΔT (TT − UT1) of the instant, as on a chart. */
  readonly deltaT: DeltaT;
  /** How the instant became UT1 and TT, as on a chart. */
  readonly timeScale: TimeScale;
  /** Greenwich apparent sidereal time at the instant, degrees in [0, 360). */
  readonly gast: number;
  /** The true obliquity of the ecliptic of date, degrees. */
  readonly obliquity: number;
  readonly conventions: typeof RELOCATION_CONVENTIONS;
}

/** `"mundo"`: a body's own right ascension and declination. `"zodiacal"`: those of its ecliptic longitude at latitude 0, the degree a chart's angles are compared with. */
export type RelocationProjection = "mundo" | "zodiacal";

export interface RelocationOptions {
  /** The bodies, each once; `RELOCATION_BODIES` when absent. */
  readonly bodies?: readonly BodyName[];
  /** `"mundo"` when absent. */
  readonly projection?: RelocationProjection;
}

export interface LineOptions extends RelocationOptions {
  /** The grid's step, degrees in (0, `MAX_STEP`]; 1 when absent. Parallels at -90 + i·step, meridians at -180 + j·step. */
  readonly step?: number;
  /** The most vertices the call may give, a whole number to `MAX_VERTICES`; `DEFAULT_MAX_VERTICES` when absent. */
  readonly maxVertices?: number;
}

export interface AstrocartographyOptions extends LineOptions {
  /** The angles, each once; all four when absent. */
  readonly lines?: readonly AcgAngle[];
}

/** A body's place and what follows from it alone. */
export interface AcgBody {
  readonly body: BodyName;
  /** Right ascension of date, degrees in [0, 360). */
  readonly ra: number;
  /** Declination of date, degrees. */
  readonly dec: number;
  /** Where the body is at the zenith: latitude `dec`, on its MC line. */
  readonly zenith: GeoPlace;
  /**
   * 90 − |dec|, degrees. Between this latitude south and north the body
   * rises and sets, and its ASC and DSC lines run. Beyond it they do not
   * exist: toward the pole on the body's side of the equator it never sets,
   * toward the other it never rises (`circumpolar`).
   */
  readonly horizonLimit: number;
  /** Where the ASC and DSC lines meet, south then north, at latitudes ∓`horizonLimit`: on the MC line where the body is on the horizon at its highest, on the IC line at its lowest. The poles when `dec` is 0. */
  readonly tangents: readonly [south: GeoPlace, north: GeoPlace];
  /** Beyond `horizonLimit`: whether the body stays `"above"` or `"below"` the horizon north of it and south of it. Null when `dec` is 0 and no latitude is beyond. */
  readonly circumpolar: { readonly north: "above" | "below"; readonly south: "above" | "below" } | null;
}

export interface AcgLine {
  readonly body: BodyName;
  readonly angle: AcgAngle;
  /**
   * The line from south to north as polylines, cut at the antimeridian, where
   * one ends at longitude 180 and the next begins at -180 or the reverse. An
   * MC or IC line is one meridian from pole to pole: its first and last
   * vertices are the poles, where every meridian meets and no body is on an
   * angle. An ASC or DSC line begins and ends at the body's `tangents`.
   */
  readonly segments: readonly (readonly GeoPlace[])[];
}

export interface Astrocartography extends RelocationLabel {
  readonly projection: RelocationProjection;
  readonly step: number;
  readonly bodies: readonly AcgBody[];
  /** Each body's lines in the order of `lines`, body by body. */
  readonly lines: readonly AcgLine[];
  /** The vertices given, at most `maxVertices`. */
  readonly vertices: number;
}

export interface LocalSpaceOptions extends LineOptions {
  /** Where the lines start; the natal chart's own place when absent. Not a pole. */
  readonly origin?: GeoPlace;
  /** How far each line runs, degrees of arc in (0, 360]; 360, the whole circle, when absent. */
  readonly length?: number;
}

export interface LocalSpaceLine {
  readonly body: BodyName;
  /** The body's azimuth at the origin, degrees from north through east in [0, 360); null with the body at the zenith or the nadir. */
  readonly azimuth: number | null;
  /** The body's altitude at the origin, degrees; negative below the horizon. */
  readonly altitude: number;
  /**
   * The great circle that leaves the origin toward `azimuth`, as
   * `AcgLine.segments` gives a line: it passes under the body after
   * 90 − `altitude` degrees, reaches the origin's antipode after 180, and
   * returns from the opposite direction. Empty where `azimuth` is null.
   */
  readonly segments: readonly (readonly GeoPlace[])[];
}

export interface LocalSpace extends RelocationLabel {
  readonly projection: RelocationProjection;
  readonly origin: GeoPlace;
  readonly step: number;
  readonly length: number;
  readonly lines: readonly LocalSpaceLine[];
  readonly vertices: number;
}

export interface PathCrossingsOptions extends LineOptions {
  /** The angles looked for, each once; all four when absent. */
  readonly lines?: readonly AcgAngle[];
}

export interface PathCrossing {
  readonly body: BodyName;
  readonly angle: AcgAngle;
  readonly place: GeoPlace;
  /** Degrees of arc from the path's start. */
  readonly distance: number;
}

export interface PathCrossings extends RelocationLabel {
  readonly projection: RelocationProjection;
  readonly from: GeoPlace;
  readonly to: GeoPlace;
  /** The path's length, degrees of arc in (0, 180). */
  readonly length: number;
  readonly step: number;
  /** The shortest great-circle path from `from` to `to`, as `AcgLine.segments` gives a line. */
  readonly path: readonly (readonly GeoPlace[])[];
  /** Where the path meets a line, nearest the start first: at most four for each body. A meeting at a pole is not one. */
  readonly crossings: readonly PathCrossing[];
  /** The lines the path runs along, which it meets at no one point: it lies on the body's meridian or on its horizon circle. */
  readonly coincident: readonly { readonly body: BodyName; readonly angle: AcgAngle }[];
  readonly vertices: number;
}

/** A body read for a call: its place in the sky, and the longitude of its MC line. */
interface Seen {
  readonly body: BodyName;
  readonly ra: number;
  readonly dec: number;
  readonly longitude: number;
}

/** The bodies a call may name: the ten, and the Moon's nodes as a chart has them. A function, so that a program that reads neither list keeps neither. */
const namedBodies = (): readonly string[] => [...RELOCATION_BODIES, "North Node", "South Node"];

/** A list of distinct names among `allowed`, or `fallback` when absent. */
function namesOf<T extends string>(value: unknown, allowed: readonly string[], fallback: readonly T[], label: string): readonly T[] {
  if (value === undefined) return fallback;
  if (!Array.isArray(value) || value.length === 0 || new Set(value).size !== value.length || !value.every((name) => allowed.includes(name as string))) {
    throw new RangeError(`${label} must list one or more of ${allowed.join(", ")}, each once.`);
  }
  return Object.freeze([...value]) as readonly T[];
}

function projectionOf(value: unknown): RelocationProjection {
  if (value !== undefined && value !== "mundo" && value !== "zodiacal") throw new RangeError('projection must be "mundo" or "zodiacal".');
  return value ?? "mundo";
}

/** A place on the sphere, copied and frozen. */
function placeAt(value: unknown, label: string): GeoPlace {
  const { latitude, longitude } = (value ?? {}) as Record<string, unknown>;
  if (typeof latitude !== "number" || !(Math.abs(latitude) <= 90) || typeof longitude !== "number" || !(Math.abs(longitude) <= 180)) {
    throw new RangeError(`${label} needs a latitude from -90 to 90 and a longitude from -180 to 180 degrees.`);
  }
  return Object.freeze({ latitude, longitude });
}

const LINE_OPTIONS = ["bodies", "projection", "step", "maxVertices"];

/**
 * The grid of a call that draws lines, with its allowance checked against the
 * most vertices the lines could hold, `bound(step)`: arithmetic on the
 * options alone, before the natal source is looked at.
 */
function budgetOf(options: Readonly<Record<string, unknown>>, bound: (step: number) => number): number {
  const { step = 1, maxVertices = DEFAULT_MAX_VERTICES } = options;
  if (typeof step !== "number" || !(step > 0 && step <= MAX_STEP)) throw new RangeError(`step must be a number of degrees above 0, at most ${MAX_STEP}.`);
  if (!Number.isInteger(maxVertices) || (maxVertices as number) < 1 || (maxVertices as number) > MAX_VERTICES) {
    throw new RangeError(`maxVertices must be a whole number from 1 to ${MAX_VERTICES}.`);
  }
  const required = bound(step);
  if (!(required <= (maxVertices as number))) throw new RelocationBudgetError(required, maxVertices as number);
  return step;
}

/**
 * The natal source's validated input: a birth is computed and a supplied
 * chart checked, as every entry that takes a natal source does. Refused
 * without a birth time, since every result here turns with the Earth.
 */
function inputOf(natal: NatalSource): Chart["input"] {
  const { input } = resolvedChart(natal).chart;
  if (!input.timeKnown) throw new RangeError("Relocation needs a known birth time: the lines and the angles turn a degree in four minutes.");
  return input;
}

/**
 * The sky of a natal instant: a chart computed now at that instant, for its
 * bodies and their label, and the sidereal time and obliquity that chart's
 * angles are computed with. A supplied chart's own bodies are not used: they
 * are its claim, and what is returned names what computed it.
 */
function skyOf(input: Chart["input"], bodies: readonly BodyName[], projection: RelocationProjection): { label: RelocationLabel; seen: readonly Seen[] } {
  const chart = natalChart({ ...input, latitude: 0, longitude: 0, houseSystem: "whole" });
  const [gast, obliquity] = onChartClock(+input.utc, input.timeScale ?? "utc", input.deltaT, (time) => [gastHours(time) * 15, tilt(time.tt).tobl]);
  const seen = bodies.map((body) => {
    const { lon, lat } = chart.bodies.find((row) => row.body === body)!;
    // None of these bodies comes near a celestial pole, where a right ascension is undefined.
    const { ra, dec } = eclipticToEquatorial(lon, projection === "mundo" ? lat : 0, obliquity);
    return { body, ra: ra ?? 0, dec, longitude: wrap180((ra ?? 0) - gast) };
  });
  const label: RelocationLabel = Object.freeze({
    ephemeris: Object.freeze({ ...chart.ephemeris! }),
    flags: Object.freeze([...chart.flags]),
    engineVersion: chart.engineVersion,
    deltaT: kept(chart.deltaT),
    timeScale: kept(chart.timeScale),
    gast,
    obliquity,
    conventions: RELOCATION_CONVENTIONS
  });
  return { label, seen };
}

/** A chart's record of its time copied and frozen, with the records inside it: a result is frozen all the way down. */
const kept = <T>(value: T): T =>
  value && typeof value === "object"
    ? (Object.freeze(Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, kept(inner as unknown)]))) as T)
    : value;

/** A call's polylines, frozen, and how many vertices they hold. */
function drawn(lines: readonly (readonly (readonly GeoPlace[])[])[]): number {
  let vertices = 0;
  for (const segments of lines) {
    for (const segment of segments) {
      vertices += segment.length;
      segment.forEach(Object.freeze);
      Object.freeze(segment);
    }
    Object.freeze(segments);
  }
  return vertices;
}

/**
 * The chart of the natal instant at another place: the natal chart's instant,
 * time scale, pinned ΔT, house system and time flags, with `place` for its
 * latitude and longitude, computed as `natalChart` computes any chart. The
 * bodies are read again, on the source in force at the call, and the chart
 * names it (`ephemeris`, and a fallback flag) as every chart does. The angles
 * and houses are the place's: inside the polar circle a Placidus or Koch
 * chart falls back to whole-sign houses and says so (`"polar-fallback"`,
 * `"polar-angles"`), whatever the natal chart did at its own latitude.
 */
export function relocatedChart(natal: NatalSource, place: GeoPlace): Chart {
  const { latitude, longitude } = placeAt(place, "place");
  return natalChart({ ...inputOf(natal), latitude, longitude });
}

/**
 * The longitude, degrees east in [-180, 180), at which `body` is on `angle`
 * at `latitude` at the natal instant: the point of its astrocartography line
 * on that parallel. Null at a pole, and for ASC and DSC at a latitude beyond
 * 90 − |declination|, where the body does not rise or set.
 */
export function angleLongitude(natal: NatalSource, body: BodyName, angle: AcgAngle, latitude: number, options?: RelocationOptions): number | null {
  return angleLongitudeDetailed(natal, body, angle, latitude, options).value;
}

/** `angleLongitude`'s longitude as `value`, with the ephemeris the body came from and the flags of a chart at the natal instant (`DetailedResult`). */
export function angleLongitudeDetailed(
  natal: NatalSource,
  body: BodyName,
  angle: AcgAngle,
  latitude: number,
  options?: RelocationOptions
): DetailedResult<number | null, ChartFlag> {
  const read = readOptions(options, ["projection"], "angleLongitude options");
  const projection = projectionOf(read.projection);
  namesOf([body], namedBodies(), [], "body");
  namesOf([angle], ACG_ANGLES, [], "angle");
  if (typeof latitude !== "number" || !(Math.abs(latitude) <= 90)) throw new RangeError("latitude must be a number from -90 to 90 degrees.");
  const { label, seen } = skyOf(inputOf(natal), [body], projection);
  return Object.freeze({ value: angleLongitudeAt(seen[0]!.dec, seen[0]!.longitude, angle, latitude), ephemeris: label.ephemeris, flags: label.flags });
}

/**
 * The astrocartography lines of the natal instant: for each body, the places
 * where it is rising (ASC), setting (DSC), on the upper meridian (MC) and on
 * the lower (IC), each a polyline whose vertices are where the line meets the
 * parallels and meridians of a grid of `step` degrees. Refused with a
 * `RelocationBudgetError`, before anything is computed, where the lines asked
 * for could hold more than `maxVertices`.
 */
export function astrocartography(natal: NatalSource, options?: AstrocartographyOptions): Astrocartography {
  const read = readOptions(options, [...LINE_OPTIONS, "lines"], "astrocartography options");
  const names = namesOf<BodyName>(read.bodies, namedBodies(), RELOCATION_BODIES, "bodies");
  const angles = namesOf<AcgAngle>(read.lines, ACG_ANGLES, ACG_ANGLES, "lines");
  const projection = projectionOf(read.projection);
  const step = budgetOf(read, (grid) => names.length * angles.length * arcBound(grid, 0.5));
  const { label, seen } = skyOf(inputOf(natal), names, projection);
  const lines: AcgLine[] = [];
  const bodies = seen.map(({ body, ra, dec, longitude }): AcgBody => {
    for (const angle of angles) lines.push(Object.freeze({ body, angle, segments: angleLine(dec, longitude, angle, step) }));
    const [south, north] = tangentsOf(dec, longitude);
    return Object.freeze({
      body,
      ra,
      dec,
      zenith: Object.freeze({ latitude: dec, longitude }),
      horizonLimit: 90 - Math.abs(dec),
      tangents: Object.freeze([Object.freeze(south), Object.freeze(north)] as const),
      circumpolar: dec === 0 ? null : Object.freeze({ north: dec > 0 ? "above" : "below", south: dec > 0 ? "below" : "above" } as const)
    });
  });
  const vertices = drawn(lines.map((line) => line.segments));
  return Object.freeze({ ...label, projection, step, bodies: Object.freeze(bodies), lines: Object.freeze(lines), vertices });
}

/**
 * The local space lines of the natal instant at an origin: for each body, its
 * azimuth and altitude there, and the great circle that leaves the origin in
 * that direction, on the grid of `step`. Refused with a
 * `RelocationBudgetError` as `astrocartography` is, and with a RangeError for
 * an origin at a pole, where no direction is north or east.
 */
export function localSpace(natal: NatalSource, options?: LocalSpaceOptions): LocalSpace {
  const read = readOptions(options, [...LINE_OPTIONS, "origin", "length"], "localSpace options");
  const names = namesOf<BodyName>(read.bodies, namedBodies(), RELOCATION_BODIES, "bodies");
  const projection = projectionOf(read.projection);
  const { length = 360 } = read;
  if (typeof length !== "number" || !(length > 0 && length <= 360)) throw new RangeError("length must be a number of degrees above 0, at most 360.");
  const step = budgetOf(read, (grid) => names.length * arcBound(grid, 1));
  const input = inputOf(natal);
  const origin = placeAt(read.origin ?? input, read.origin === undefined ? "localSpace without an origin: the natal chart" : "origin");
  if (Math.abs(origin.latitude) === 90) throw new RangeError("origin must not be a pole: no direction there is north or east.");
  const { label, seen } = skyOf(input, names, projection);
  const here = vector(origin.latitude, origin.longitude);
  const lines = seen.map(({ body, dec, longitude }): LocalSpaceLine => {
    const { altitude, azimuth, heading } = sightOf(origin, dec, longitude);
    const segments = heading ? gridArc(here, heading, length, step) : [];
    if (heading) {
      pin(segments[0]![0]!, origin);
      if (length === 360) pin(segments[segments.length - 1]!.at(-1)!, origin);
    }
    return Object.freeze({ body, azimuth, altitude, segments });
  });
  const vertices = drawn(lines.map((line) => line.segments));
  return Object.freeze({ ...label, projection, origin, step, length, lines: Object.freeze(lines), vertices });
}

/**
 * Where the shortest great-circle path between two places crosses the
 * astrocartography lines of the natal instant, nearest the start first, with
 * the path itself on the grid of `step`. Each crossing is the meeting of two
 * great circles, in closed form: at most four for each body. Refused with a
 * RangeError for two places that are one or antipodal, which no one shortest
 * path joins, and with a `RelocationBudgetError` as `astrocartography` is.
 */
export function pathCrossings(natal: NatalSource, from: GeoPlace, to: GeoPlace, options?: PathCrossingsOptions): PathCrossings {
  const read = readOptions(options, [...LINE_OPTIONS, "lines"], "pathCrossings options");
  const names = namesOf<BodyName>(read.bodies, namedBodies(), RELOCATION_BODIES, "bodies");
  const angles = namesOf<AcgAngle>(read.lines, ACG_ANGLES, ACG_ANGLES, "lines");
  const projection = projectionOf(read.projection);
  const ends = [placeAt(from, "from"), placeAt(to, "to")] as const;
  const start = vector(ends[0].latitude, ends[0].longitude);
  const end = vector(ends[1].latitude, ends[1].longitude);
  const heading = toward(start, end);
  if (!heading) throw new RangeError("from and to must be two places that are not antipodal: no one shortest path joins them.");
  const step = budgetOf(read, (grid) => arcBound(grid, 1));
  const { label, seen } = skyOf(inputOf(natal), names, projection);
  const length = Math.atan2(dot(heading, end), dot(start, end)) / RAD;
  const crossings: PathCrossing[] = [];
  const coincident: { body: BodyName; angle: AcgAngle }[] = [];
  for (const { body, dec, longitude } of seen) {
    const { meetings, along: run } = meetingsOf(start, heading, length, dec, longitude);
    for (const { angle, at, distance } of meetings) {
      if (!angles.includes(angle)) continue;
      // An end of the path is the place given, not its image through a vector.
      const place = distance === 0 ? ends[0] : distance === length ? ends[1] : Object.freeze(placeOf(at));
      crossings.push(Object.freeze({ body, angle, place, distance }));
    }
    for (const angle of run) if (angles.includes(angle)) coincident.push(Object.freeze({ body, angle }));
  }
  crossings.sort((first, second) => first.distance - second.distance);
  const path = gridArc(start, heading, length, step);
  pin(path[0]![0]!, ends[0]);
  pin(path[path.length - 1]!.at(-1)!, ends[1]);
  const vertices = drawn([path]);
  return Object.freeze({
    ...label, projection, from: ends[0], to: ends[1], length, step, path,
    crossings: Object.freeze(crossings), coincident: Object.freeze(coincident), vertices
  });
}
