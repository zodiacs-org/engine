/*
 * The spherical geometry of the relocation entry: unit vectors on a spherical
 * Earth, a great-circle arc cut by a grid of parallels and meridians, its cut
 * at the antimeridian and at the poles, where two great circles meet, and on
 * these the lines of a body that is at the zenith of a known place. No other
 * module is loaded here, and nothing here reads a position, so the arithmetic
 * is checked on its own against an independent reference
 * (src/relocation/sphere.test.ts).
 */

/** Latitude north in [-90, 90] and longitude east in [-180, 180], degrees. */
export interface GeoPlace {
  readonly latitude: number;
  readonly longitude: number;
}

/** A unit vector: x toward latitude 0 and longitude 0, y toward longitude 90 east, z toward the north pole. */
export type Vec = readonly [number, number, number];

export const RAD = Math.PI / 180;
/** The length below which a direction is undefined: a body at the zenith, two places that are one or antipodal. */
export const TINY = 1e-12;
/** Arc parameters closer than this, in degrees, are one vertex. */
const SAME = 1e-9;

/** `degrees` in [-180, 180), exact for a value already there. */
export const wrap180 = (degrees: number): number => {
  const w = degrees % 360;
  return (w >= 180 ? w - 360 : w < -180 ? w + 360 : w) + 0;
};

export const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const vector = (latitude: number, longitude: number): Vec => {
  const c = Math.cos(latitude * RAD);
  return [c * Math.cos(longitude * RAD), c * Math.sin(longitude * RAD), Math.sin(latitude * RAD)];
};

/** The point `a cos s + b sin s` of a great circle, `s` in degrees, for orthonormal `a` and `b`. */
export const along = (a: Vec, b: Vec, s: number): Vec => {
  const c = Math.cos(s * RAD);
  const k = Math.sin(s * RAD);
  return [a[0] * c + b[0] * k, a[1] * c + b[1] * k, a[2] * c + b[2] * k];
};

export const placeOf = (v: Vec): GeoPlace => ({
  latitude: Math.atan2(v[2], Math.hypot(v[0], v[1])) / RAD + 0,
  longitude: wrap180(Math.atan2(v[1], v[0]) / RAD)
});

/** The unit vector at a right angle to `a`, in the plane of `a` and `b`, on `b`'s side; null where `b` is `a` or its antipode. */
export const toward = (a: Vec, b: Vec): Vec | null => {
  const k = dot(a, b);
  const v = [b[0] - k * a[0], b[1] - k * a[1], b[2] - k * a[2]] as const;
  const n = Math.hypot(v[0], v[1], v[2]);
  return n < TINY ? null : [v[0] / n, v[1] / n, v[2] / n];
};

/** The grid of a step: its parallels, latitudes -90 + i·step up to 90, and its meridians, longitudes -180 + j·step below 180. */
export const gridOf = (step: number): { rows: number; columns: number } => ({
  rows: Math.floor(180 / step + SAME) + 1,
  columns: Math.ceil(360 / step - SAME)
});

/**
 * The parameters `s` in [0, 360), degrees, where the great circle
 * `a cos s + b sin s` lies in the plane through the centre whose normal is
 * `normal`: two, half a turn apart, the first where the circle crosses to the
 * normal's side; none where the circle lies in the plane.
 */
export function meets(a: Vec, b: Vec, normal: Vec): [number, number] | null {
  const x = dot(a, normal);
  const y = dot(b, normal);
  if (Math.hypot(x, y) < TINY) return null;
  const s = (Math.atan2(-x, y) / RAD + 360) % 360;
  return [s, (s + 180) % 360];
}

/**
 * The arc `a cos s + b sin s`, `s` from 0 to `length` degrees (at most 360),
 * as polylines whose vertices are its two ends and every point where it meets
 * a parallel or a meridian of the grid of `step`. A vertex on a parallel has
 * that latitude exactly, and one on a meridian that longitude.
 *
 * A polyline ends where the arc meets the antimeridian, and the next begins
 * there: the vertex is given twice, at longitude 180 in the polyline that
 * lies east of it on the map and at -180 in the other. An end of the arc
 * within 1e-9 degree of arc of the antimeridian is put on it. An arc through
 * a pole (within 1e-12 of it in sine) follows one meridian to the pole and
 * another away: the polyline ends at the pole on the first, and the next
 * begins at the pole on the second. A pole at either end of the arc takes the
 * longitude of the vertex beside it.
 */
export function gridArc(a: Vec, b: Vec, length: number, step: number): { latitude: number; longitude: number }[][] {
  const { rows, columns } = gridOf(step);
  // Each cut: where, and the latitude or the longitude that is exact there.
  const cuts: [s: number, latitude: number | null, longitude: number | null][] = [[0, null, null]];
  let endOnSeam = false;
  const cut = (at: number, latitude: number | null, longitude: number | null): void => {
    const s = ((at % 360) + 360) % 360;
    if (s > SAME && s < length - SAME) cuts.push([s, latitude, longitude]);
    else if (longitude === -180) {
      // The antimeridian at an end of the arc: that end is on it.
      const first = Math.min(s, 360 - s) <= SAME;
      if (first) cuts[0]![2] = -180;
      if (Math.abs(s - length) <= SAME || (first && length > 360 - SAME)) endOnSeam = true;
    }
  };
  // sin(latitude) along the arc is r cos(s - top): r the largest, 1 for an arc through the poles.
  const r = Math.hypot(a[2], b[2]);
  const top = Math.atan2(b[2], a[2]) / RAD;
  const polar = r > 1 - TINY;
  if (polar) {
    cut(top, 90, null);
    cut(top + 180, -90, null);
  }
  // Each meridian of the grid once; of an arc through the poles, which meets them all there, the antimeridian alone.
  for (let j = 0; j < (polar ? 1 : columns); j += 1) {
    const longitude = -180 + j * step;
    const c = Math.cos(longitude * RAD);
    const k = Math.sin(longitude * RAD);
    // The arc is in the meridian's plane twice; one of the two is on the meridian, the other on its antimeridian.
    const found = meets(a, b, [-k, c, 0]);
    if (found) cut(dot(along(a, b, found[0]), [c, k, 0]) > 0 ? found[0] : found[1], null, longitude);
  }
  for (let i = 0; i < rows; i += 1) {
    const latitude = Math.min(90, -90 + i * step);
    const q = Math.sin(latitude * RAD) / r;
    // A parallel the arc only touches, and a pole, are not crossings.
    if (Math.abs(q) < 1) {
      const w = Math.acos(q) / RAD;
      cut(top + w, latitude, null);
      cut(top - w, latitude, null);
    }
  }
  cuts.sort((first, second) => first[0] - second[0]);
  cuts.push([length, null, endOnSeam ? -180 : null]);

  const lines: { latitude: number; longitude: number }[][] = [[]];
  for (let index = 0; index < cuts.length; index += 1) {
    const [s] = cuts[index]!;
    let [, latitude, longitude] = cuts[index]!;
    // Cuts at one place are one vertex, on a parallel and a meridian at once.
    while (index + 1 < cuts.length - 1 && cuts[index + 1]![0] - s < SAME) {
      index += 1;
      latitude = cuts[index]![1] ?? latitude;
      longitude = cuts[index]![2] ?? longitude;
    }
    // A whole circle ends where it began.
    const at = placeOf(along(a, b, s === 360 ? 0 : s));
    const vertex = { latitude: latitude ?? at.latitude, longitude: longitude ?? at.longitude };
    lines[lines.length - 1]!.push(vertex);
    // The arc goes on from a pole on another meridian, and from the antimeridian under its other spelling.
    if (s > 0 && s < length && (Math.abs(vertex.latitude) === 90 || longitude === -180)) lines.push([{ ...vertex }]);
  }
  for (const line of lines) {
    line.forEach((vertex, index) => {
      if (Math.abs(vertex.latitude) > 90 - TINY) vertex.longitude = (line[index - 1] ?? line[index + 1] ?? vertex).longitude;
    });
    // The antimeridian is 180 where the polyline lies east of it on the map.
    const first = line[0]!;
    const end = line[line.length - 1]!;
    if (first.longitude === -180 && line[1]!.longitude > 0) first.longitude = 180;
    if (end.longitude === -180 && line[line.length - 2]!.longitude > 0) end.longitude = 180;
  }
  return lines;
}

/**
 * The most vertices `gridArc` gives for one arc on the grid of `step`: `turn`
 * 1 for any arc, which meets each parallel at most twice and each meridian
 * once; 0.5 for half a circle on which latitude is monotonic, which meets
 * each parallel once and half the meridians. The 6 are the two ends and a
 * vertex given twice at the antimeridian or at each pole.
 */
export function arcBound(step: number, turn: 0.5 | 1): number {
  const { rows, columns } = gridOf(step);
  return Math.ceil(turn * (2 * rows + columns)) + 6;
}

/**
 * An end of a line takes the place it is known to end at. It keeps its own
 * spelling of the antimeridian, and at a pole its own meridian.
 */
export function pin(vertex: { latitude: number; longitude: number }, place: GeoPlace): void {
  vertex.latitude = place.latitude;
  if (Math.abs(vertex.longitude) !== 180 && Math.abs(place.latitude) !== 90) vertex.longitude = place.longitude;
}

/*
 * A body at declination `dec` is at the zenith of one place, at latitude
 * `dec` and at the longitude where its hour angle is zero: its right
 * ascension less Greenwich sidereal time. Everything below takes the body as
 * that pair, `dec` and `longitude`, in degrees.
 */

/** Rising, setting, and on the meridian above and below the horizon. */
export type Angle = "ASC" | "DSC" | "MC" | "IC";

/** East on the horizon of the place a body is over. */
const eastOf = (longitude: number): Vec => [-Math.sin(longitude * RAD), Math.cos(longitude * RAD), 0];

/**
 * The longitude, in [-180, 180), where the body is on `angle` at `latitude`:
 * its own meridian for the MC, the opposite one for the IC, and for the ASC
 * and DSC the meridians an hour angle H west and east of its own, with
 * cos H = −tan(latitude) tan(dec). Null at a pole, where no direction is
 * east, and for the ASC and DSC at a latitude beyond 90 − |dec|, where the
 * body does not rise or set. At exactly that latitude the body touches the
 * horizon on its meridian or the opposite one, and ASC and DSC are one place.
 */
export function angleLongitudeAt(dec: number, longitude: number, angle: Angle, latitude: number): number | null {
  if (!(Math.abs(latitude) < 90)) return null;
  if (angle === "MC") return longitude;
  if (angle === "IC") return wrap180(longitude + 180);
  const limit = 90 - Math.abs(dec);
  if (Math.abs(latitude) > limit) return null;
  const h = Math.abs(latitude) === limit && dec !== 0
    ? latitude * dec > 0 ? 180 : 0
    : Math.acos(Math.max(-1, Math.min(1, -Math.tan(latitude * RAD) * Math.tan(dec * RAD)))) / RAD;
  return wrap180(angle === "ASC" ? longitude - h : longitude + h);
}

/**
 * Where the body's ASC and DSC lines meet, south then north: at latitudes
 * ∓(90 − |dec|), each on the body's own meridian where the body is on the
 * horizon at its highest and on the opposite one where it is at its lowest.
 * The poles when `dec` is 0, given on the body's meridian.
 */
export function tangentsOf(dec: number, longitude: number): readonly [south: GeoPlace, north: GeoPlace] {
  const limit = 90 - Math.abs(dec);
  const opposite = wrap180(longitude + 180);
  return [
    { latitude: -limit, longitude: dec < 0 ? opposite : longitude },
    { latitude: limit, longitude: dec > 0 ? opposite : longitude }
  ];
}

/**
 * The body's line for `angle`, from south to north, on the grid of `step`
 * (`gridArc`). The MC and IC lines are one meridian from pole to pole. The
 * ASC and DSC lines are the two halves of the great circle a quarter turn
 * from the place the body is over, from one of `tangentsOf` to the other: the
 * DSC half east of the body's meridian, the ASC half west of it.
 */
export function angleLine(dec: number, longitude: number, angle: Angle, step: number): { latitude: number; longitude: number }[][] {
  if (angle === "MC" || angle === "IC") {
    const meridian = angle === "MC" ? longitude : wrap180(longitude + 180);
    return gridArc([0, 0, -1], vector(0, meridian), 180, step).map((line) => line.map(({ latitude }) => ({ latitude, longitude: meridian })));
  }
  const east = eastOf(longitude);
  const k = Math.sin(dec * RAD);
  // The south end: a quarter turn from the place the body is over, on its meridian or the opposite one.
  const low: Vec = [k * Math.cos(longitude * RAD), k * Math.sin(longitude * RAD), -Math.cos(dec * RAD)];
  const lines = gridArc(low, angle === "DSC" ? east : [-east[0], -east[1], 0], 180, step);
  const [south, north] = tangentsOf(dec, longitude);
  pin(lines[0]![0]!, south);
  pin(lines[lines.length - 1]!.at(-1)!, north);
  return lines;
}

/**
 * The body as seen from `origin`: its altitude, degrees above the horizon
 * through the Earth's centre; its azimuth, degrees from north through east
 * in [0, 360); and `heading`, the unit vector at `origin` that points along
 * the ground toward the place the body is over, which is the direction of
 * that azimuth. The azimuth and the heading are null with the body at the
 * zenith or the nadir (within 1e-12 in the cosine of its altitude).
 */
export function sightOf(origin: GeoPlace, dec: number, longitude: number): { altitude: number; azimuth: number | null; heading: Vec | null } {
  const here = vector(origin.latitude, origin.longitude);
  const body = vector(dec, longitude);
  const up = dot(here, body);
  const flat = [body[0] - up * here[0], body[1] - up * here[1], body[2] - up * here[2]] as const;
  const n = Math.hypot(flat[0], flat[1], flat[2]);
  // Overhead or underfoot: the altitude is the right angle itself.
  if (n < TINY) return { altitude: up > 0 ? 90 : -90, azimuth: null, heading: null };
  const altitude = Math.atan2(up, n) / RAD + 0;
  const heading: Vec = [flat[0] / n, flat[1] / n, flat[2] / n];
  const sin = Math.sin(origin.latitude * RAD);
  const north: Vec = [-sin * Math.cos(origin.longitude * RAD), -sin * Math.sin(origin.longitude * RAD), Math.cos(origin.latitude * RAD)];
  return { altitude, azimuth: (Math.atan2(dot(heading, eastOf(origin.longitude)), dot(heading, north)) / RAD + 360) % 360, heading };
}

/**
 * Where the arc `a cos s + b sin s`, `s` from 0 to `length` degrees (under
 * 180), meets the body's four lines: each `distance` along the arc, the
 * point there, and the angle the body is on at it. `along` names the lines
 * the arc runs along instead, where it lies in the plane of the body's
 * meridian or of its horizon circle and meets them at no one point. A
 * meeting within 1e-9 degree of an end of the arc is at that end; one at a
 * pole is none, since no body is on an angle there.
 */
export function meetingsOf(a: Vec, b: Vec, length: number, dec: number, longitude: number): { meetings: { angle: Angle; at: Vec; distance: number }[]; along: Angle[] } {
  const east = eastOf(longitude);
  const end = along(a, b, length);
  const meetings: { angle: Angle; at: Vec; distance: number }[] = [];
  const run: Angle[] = [];
  // The MC and IC lines are in the plane that east faces, the MC on the body's side; the ASC and DSC lines in the plane the body's place faces, the DSC on the east side.
  for (const [normal, pair, side] of [[east, ["MC", "IC"], vector(0, longitude)], [vector(dec, longitude), ["DSC", "ASC"], east]] as const) {
    const found = meets(a, b, normal);
    if (!found) {
      const sides = [dot(a, side), dot(end, side)];
      if (sides.some((value) => value > TINY)) run.push(pair[0]);
      if (sides.some((value) => value < -TINY)) run.push(pair[1]);
      continue;
    }
    for (const s of found) {
      const distance = s > 360 - SAME ? 0 : s > length && s - length < SAME ? length : s;
      if (distance > length) continue;
      const at = along(a, b, distance);
      if (Math.hypot(at[0], at[1]) >= TINY) meetings.push({ angle: pair[dot(at, side) >= 0 ? 0 : 1], at, distance });
    }
  }
  return { meetings, along: run };
}
