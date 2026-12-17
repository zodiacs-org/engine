/**
 * The relocation entry's geometry against an independent reference:
 * `src/fixtures/relocation-reference.json`, written by
 * `docs/evidence/relocation-2026-12-14/tools/relocation_reference.py` from the
 * textbook formulas in mpmath at 40 digits, each rising and setting place
 * checked there with ERFA's hd2ae, and the grid crossings of each circle and
 * path found numerically by bisection, a different route from the closed
 * forms in `sphere.ts`. Nothing in that file comes from this engine, and no
 * position is read here: every input is a synthetic declination, longitude
 * or place. The tolerance is the file's, 1e-9 degree, fixed before the
 * engine was run against it.
 *
 * The cases after those are exact: arcs whose vertices are known by hand (the
 * equator, a meridian, the antimeridian, the poles).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  along, angleLine, angleLongitudeAt, arcBound, dot, gridArc, gridOf, meetingsOf, meets, pin, placeOf, sightOf, tangentsOf, toward, vector, wrap180
} from "./sphere.js";
import type { Angle, GeoPlace, Vec } from "./sphere.js";

type Pair = [latitude: number, longitude: number];
interface Reference {
  tolerances: { geometryDegrees: { value: number } };
  lines: { dec: number; longitude: number; step: number; limit: number; tangents: [Pair, Pair]; lines: Record<Angle, Pair[]> }[];
  angleLongitudes: ({ dec: number; longitude: number; latitude: number } & Record<Angle, number | null>)[];
  sights: { origin: Pair; dec: number; longitude: number; altitude: number; azimuth: number }[];
  circles: { origin: Pair; azimuth: number; length: number; step: number; vertices: Pair[] }[];
  paths: {
    from: Pair; to: Pair; step: number; length: number; azimuth: number;
    bodies: { dec: number; longitude: number }[];
    vertices: Pair[];
    crossings: { body: number; angle: Angle; distance: number; place: Pair }[];
  }[];
}
const REFERENCE = JSON.parse(readFileSync(new URL("../fixtures/relocation-reference.json", import.meta.url), "utf8")) as Reference;
const TOLERANCE = REFERENCE.tolerances.geometryDegrees.value;
const RAD = Math.PI / 180;
const ANGLES: readonly Angle[] = ["ASC", "DSC", "MC", "IC"];

/** The angle between two places, degrees, from the chord between them: exact for small angles and at the poles. */
function apart(a: GeoPlace, b: Pair): number {
  const u = vector(a.latitude, a.longitude);
  const v = vector(b[0], b[1]);
  return (2 * Math.asin(Math.min(1, Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) / 2))) / RAD;
}

/** Whether `value` is one of the grid's own latitudes or longitudes, to the reference's twelve decimals. */
const onGrid = (value: number, origin: number, step: number): boolean => Math.abs((value - origin) / step - Math.round((value - origin) / step)) < 1e-10;

/**
 * Polylines against the reference's vertices, which name each place once.
 * Where one polyline ends and the next begins, the two share the place: on
 * the antimeridian, which the reference gives as -180 and which must be 180
 * in the polyline that lies east of it on the map, or at a pole. Returns the
 * vertices with each shared place once.
 */
function expectVertices(segments: readonly (readonly GeoPlace[])[], expected: readonly Pair[], step: number, label: string): GeoPlace[] {
  const flat: GeoPlace[] = [];
  const joins: number[] = [];
  segments.forEach((segment, index) => {
    expect(segment.length, `${label}: a polyline of one vertex`).toBeGreaterThan(1);
    if (index > 0) {
      const before = segments[index - 1]!.at(-1)!;
      const after = segment[0]!;
      expect(after.latitude, `${label}: a join's two copies differ in latitude`).toBe(before.latitude);
      if (Math.abs(before.latitude) !== 90) {
        expect([before.longitude, after.longitude].sort((a, b) => a - b), `${label}: a join that is not on the antimeridian`).toEqual([-180, 180]);
      }
      joins.push(flat.length - 1);
    }
    flat.push(...(index > 0 ? segment.slice(1) : segment));
  });
  expect(flat.length, `${label}: vertices`).toBe(expected.length);
  flat.forEach((vertex, index) => {
    const [latitude, longitude] = expected[index]!;
    expect(apart(vertex, [latitude, longitude]), `${label}: vertex ${index}`).toBeLessThanOrEqual(TOLERANCE);
    const end = index === 0 || index === flat.length - 1;
    // A vertex on a parallel or a meridian of the grid has that latitude or longitude exactly.
    if (!end && onGrid(latitude, -90, step)) expect(vertex.latitude, `${label}: vertex ${index} is not on its parallel`).toBe(latitude);
    if (!end && onGrid(longitude, -180, step) && Math.abs(latitude) !== 90) {
      expect(wrap180(vertex.longitude), `${label}: vertex ${index} is not on its meridian`).toBe(longitude);
    }
    expect(Math.abs(vertex.latitude) <= 90 && vertex.longitude >= -180 && vertex.longitude <= 180, `${label}: vertex ${index} is off the map`).toBe(true);
  });
  // The polylines are cut exactly where the reference crosses the antimeridian, and nowhere else but at a pole.
  const seams = expected.flatMap(([latitude, longitude], index) => (index > 0 && index < expected.length - 1 && longitude === -180 && Math.abs(latitude) !== 90 ? [index] : []));
  expect(joins.filter((index) => Math.abs(flat[index]!.latitude) !== 90), `${label}: cuts at the antimeridian`).toEqual(seams);
  for (const index of seams) {
    // East of the antimeridian on the map is where the reference's longitudes are positive.
    const cameFromEast = expected[index - 1]![1] > 0;
    const segment = segments.find((candidate) => candidate.at(-1) === flat[index] || (candidate.at(-1)!.latitude === flat[index]!.latitude && Math.abs(candidate.at(-1)!.longitude) === 180))!;
    expect(segment.at(-1)!.longitude, `${label}: the antimeridian's spelling where the line reaches it`).toBe(cameFromEast ? 180 : -180);
  }
  // Inside a polyline nothing jumps: its longitudes stay on one side of the antimeridian.
  for (const segment of segments) {
    for (let index = 1; index < segment.length; index += 1) {
      if (Math.abs(segment[index]!.latitude) === 90 || Math.abs(segment[index - 1]!.latitude) === 90) continue;
      expect(Math.abs(segment[index]!.longitude - segment[index - 1]!.longitude), `${label}: a jump inside a polyline`).toBeLessThan(180);
    }
  }
  return flat;
}

const count = (segments: readonly (readonly GeoPlace[])[]): number => segments.reduce((sum, segment) => sum + segment.length, 0);

/** The unit vector at a place that points along the ground at an azimuth, degrees from north through east. */
function headingAt([latitude, longitude]: Pair, azimuth: number): Vec {
  const north: Vec = [-Math.sin(latitude * RAD) * Math.cos(longitude * RAD), -Math.sin(latitude * RAD) * Math.sin(longitude * RAD), Math.cos(latitude * RAD)];
  const east: Vec = [-Math.sin(longitude * RAD), Math.cos(longitude * RAD), 0];
  return [0, 1, 2].map((axis) => north[axis]! * Math.cos(azimuth * RAD) + east[axis]! * Math.sin(azimuth * RAD)) as unknown as Vec;
}

describe("the lines of a body against the independent reference", () => {
  it("has the reference's cases: thirteen bodies, four lines each, on grids of 10, 15 and 7 degrees", () => {
    expect(REFERENCE.lines.length).toBe(13);
    expect([...new Set(REFERENCE.lines.map((body) => body.step))].sort((a, b) => a - b)).toEqual([7, 10, 15]);
    expect(TOLERANCE).toBe(1e-9);
  });

  it.each(REFERENCE.lines.map((body, index) => [index, body] as const))("body %i: each line's vertices are the reference's, in order, cut at the antimeridian", (_, body) => {
    for (const angle of ANGLES) {
      const segments = angleLine(body.dec, body.longitude, angle, body.step);
      const flat = expectVertices(segments, body.lines[angle], body.step, `${angle} of d=${body.dec}`);
      expect(count(segments), `${angle}: over the bound`).toBeLessThanOrEqual(arcBound(body.step, 0.5));
      // South to north: latitude never falls.
      for (let index = 1; index < flat.length; index += 1) expect(flat[index]!.latitude).toBeGreaterThanOrEqual(flat[index - 1]!.latitude);
      if (angle === "MC" || angle === "IC") {
        const meridian = angle === "MC" ? body.longitude : wrap180(body.longitude + 180);
        expect(segments).toEqual([body.lines[angle].map(([latitude]) => ({ latitude, longitude: meridian }))]);
      }
    }
  });

  it.each(REFERENCE.lines.map((body, index) => [index, body] as const))("body %i: the rising and setting lines begin and end at the reference's tangent places", (_, body) => {
    const tangents = tangentsOf(body.dec, body.longitude);
    expect(apart(tangents[0], body.tangents[0])).toBeLessThanOrEqual(TOLERANCE);
    expect(apart(tangents[1], body.tangents[1])).toBeLessThanOrEqual(TOLERANCE);
    expect(Math.abs(tangents[1].latitude - body.limit)).toBeLessThanOrEqual(TOLERANCE);
    expect(tangents[0].latitude).toBe(-tangents[1].latitude);
    if (body.dec === 0) return;
    for (const angle of ["ASC", "DSC"] as const) {
      const segments = angleLine(body.dec, body.longitude, angle, body.step);
      // The two lines meet in the same two places, to the bit, unless one is spelled on the antimeridian.
      for (const [vertex, tangent] of [[segments[0]![0]!, tangents[0]], [segments.at(-1)!.at(-1)!, tangents[1]]] as const) {
        expect(vertex.latitude).toBe(tangent.latitude);
        if (Math.abs(vertex.longitude) !== 180) expect(vertex.longitude).toBe(tangent.longitude);
      }
    }
  });

  it("gives the longitude of each angle on a parallel, and none where the body does not rise or set", () => {
    expect(REFERENCE.angleLongitudes.length).toBe(48);
    let none = 0;
    for (const { dec, longitude, latitude, ...expected } of REFERENCE.angleLongitudes) {
      for (const angle of ANGLES) {
        const found = angleLongitudeAt(dec, longitude, angle, latitude);
        if (expected[angle] === null) {
          none += 1;
          expect(found, `${angle} at ${latitude} of d=${dec}`).toBeNull();
        } else {
          expect(found, `${angle} at ${latitude} of d=${dec}`).not.toBeNull();
          expect(Math.abs(wrap180(found! - expected[angle])) * Math.cos(latitude * RAD), `${angle} at ${latitude} of d=${dec}`).toBeLessThanOrEqual(TOLERANCE);
          expect(found! >= -180 && found! < 180).toBe(true);
        }
      }
    }
    // Sixteen of the forty-eight latitudes are beyond the body's band: no ASC and no DSC there.
    expect(none).toBe(32);
  });
});

describe("a body's azimuth and altitude against ERFA's", () => {
  it("agrees at the reference's forty-eight sights, the azimuth within the tolerance over cos(altitude)", () => {
    expect(REFERENCE.sights.length).toBe(48);
    for (const { origin, dec, longitude, altitude, azimuth } of REFERENCE.sights) {
      const sight = sightOf({ latitude: origin[0], longitude: origin[1] }, dec, longitude);
      expect(Math.abs(sight.altitude - altitude)).toBeLessThanOrEqual(TOLERANCE);
      expect(sight.azimuth).not.toBeNull();
      expect(Math.abs(wrap180(sight.azimuth! - azimuth)) * Math.cos(altitude * RAD)).toBeLessThanOrEqual(TOLERANCE);
      expect(sight.azimuth! >= 0 && sight.azimuth! < 360).toBe(true);
      // The heading is that azimuth's direction, and the place the body is over lies 90 − altitude along it.
      const here = vector(origin[0], origin[1]);
      const expected = headingAt(origin, azimuth);
      expect(Math.hypot(...[0, 1, 2].map((axis) => sight.heading![axis]! - expected[axis]!)) / RAD).toBeLessThanOrEqual(TOLERANCE / Math.cos(altitude * RAD));
      expect(apart(placeOf(along(here, sight.heading!, 90 - altitude)), [dec, longitude])).toBeLessThanOrEqual(2 * TOLERANCE);
    }
  });

  it("has no azimuth with the body at the zenith or the nadir, and exact ones due north and due east", () => {
    expect(sightOf({ latitude: 21.5, longitude: -40 }, 21.5, -40)).toEqual({ altitude: 90, azimuth: null, heading: null });
    expect(sightOf({ latitude: 21.5, longitude: -40 }, -21.5, 140)).toEqual({ altitude: -90, azimuth: null, heading: null });
    const north = sightOf({ latitude: 0, longitude: 0 }, 45, 0);
    expect([north.azimuth, Math.abs(north.altitude - 45) < 1e-13]).toEqual([0, true]);
    const east = sightOf({ latitude: 0, longitude: 0 }, 0, 90);
    expect([Math.abs(east.azimuth! - 90) < 1e-13, Math.abs(east.altitude) < 1e-13]).toEqual([true, true]);
    const west = sightOf({ latitude: 0, longitude: 0 }, 0, -30);
    expect([Math.abs(west.azimuth! - 270) < 1e-13, Math.abs(west.altitude - 60) < 1e-13]).toEqual([true, true]);
  });
});

describe("a great circle on the grid against the independent reference", () => {
  it.each(REFERENCE.circles.map((circle, index) => [index, circle] as const))("circle %i: the vertices are the reference's, in the order travelled", (_, circle) => {
    const here = vector(circle.origin[0], circle.origin[1]);
    const segments = gridArc(here, headingAt(circle.origin, circle.azimuth), circle.length, circle.step);
    expectVertices(segments, circle.vertices, circle.step, `circle from ${circle.origin}`);
    expect(count(segments)).toBeLessThanOrEqual(arcBound(circle.step, 1));
  });

  it("has whole circles and arcs among the reference's ten", () => {
    expect(REFERENCE.circles.length).toBe(10);
    expect(REFERENCE.circles.filter((circle) => circle.length === 360).length).toBe(5);
  });
});

describe("a path and its crossings against the independent reference", () => {
  it.each(REFERENCE.paths.map((path, index) => [index, path] as const))("path %i: its length, its vertices and its crossings of five bodies' lines are the reference's", (_, path) => {
    const start = vector(path.from[0], path.from[1]);
    const end = vector(path.to[0], path.to[1]);
    const heading = toward(start, end)!;
    const length = Math.atan2(dot(heading, end), dot(start, end)) / RAD;
    expect(Math.abs(length - path.length)).toBeLessThanOrEqual(TOLERANCE);
    const expected = headingAt(path.from, path.azimuth);
    expect(Math.hypot(...[0, 1, 2].map((axis) => heading[axis]! - expected[axis]!)) / RAD).toBeLessThanOrEqual(TOLERANCE);
    expectVertices(gridArc(start, heading, length, path.step), path.vertices, path.step, `path from ${path.from}`);

    const found = path.bodies
      .flatMap(({ dec, longitude }, body) => {
        const { meetings, along: run } = meetingsOf(start, heading, length, dec, longitude);
        expect(run).toEqual([]);
        return meetings.map((meeting) => ({ body, ...meeting }));
      })
      .sort((a, b) => a.distance - b.distance);
    expect(found.map(({ body, angle }) => [body, angle])).toEqual(path.crossings.map(({ body, angle }) => [body, angle]));
    found.forEach((meeting, index) => {
      const reference = path.crossings[index]!;
      expect(Math.abs(meeting.distance - reference.distance)).toBeLessThanOrEqual(TOLERANCE);
      expect(apart(placeOf(meeting.at), reference.place)).toBeLessThanOrEqual(TOLERANCE);
    });
  });

  it("has forty-two crossings among the reference's eight paths, of all four angles", () => {
    const crossings = REFERENCE.paths.flatMap((path) => path.crossings);
    expect([REFERENCE.paths.length, crossings.length]).toEqual([8, 42]);
    // And the other cases docs/relocation.md counts: sets of lines, angle longitudes, altitude and azimuth pairs, circles.
    expect([REFERENCE.lines.length, REFERENCE.angleLongitudes.length, REFERENCE.sights.length, REFERENCE.circles.length]).toEqual([13, 48, 48, 10]);
    expect([...new Set(crossings.map((crossing) => crossing.angle))].sort()).toEqual(["ASC", "DSC", "IC", "MC"]);
  });
});

describe("arcs whose vertices are known by hand", () => {
  const places = (segments: readonly (readonly GeoPlace[])[]): Pair[][] => segments.map((segment) => segment.map(({ latitude, longitude }) => [latitude, longitude]));
  const close = (segments: readonly (readonly GeoPlace[])[], expected: Pair[][]): void => {
    expect(segments.map((segment) => segment.length)).toEqual(expected.map((segment) => segment.length));
    segments.forEach((segment, i) => segment.forEach((vertex, j) => expect(apart(vertex, expected[i]![j]!), `polyline ${i}, vertex ${j}`).toBeLessThanOrEqual(TOLERANCE)));
  };

  it("wraps a longitude into [-180, 180), exactly where it is already there", () => {
    expect([180, -180, 540, 190, -190, 0, 179.5, -179.5, 360, 725].map(wrap180)).toEqual([-180, -180, -180, -170, 170, 0, 179.5, -179.5, 0, 5]);
    expect(Object.is(wrap180(-0), 0)).toBe(true);
    expect(Object.is(wrap180(-360), 0)).toBe(true);
  });

  it("counts a grid's parallels and meridians, and bounds an arc's vertices by them", () => {
    expect([1, 7, 30, 0.1, 2.5].map(gridOf)).toEqual([
      { rows: 181, columns: 360 }, { rows: 26, columns: 52 }, { rows: 7, columns: 12 }, { rows: 1801, columns: 3600 }, { rows: 73, columns: 144 }
    ]);
    expect([arcBound(1, 0.5), arcBound(1, 1), arcBound(30, 0.5), arcBound(30, 1), arcBound(7, 1)]).toEqual([367, 728, 19, 32, 110]);
  });

  it("cuts the equator at the antimeridian, eastward and westward, on each grid meridian exactly", () => {
    const east: Vec = [-Math.sin(170 * RAD), Math.cos(170 * RAD), 0];
    expect(places(gridArc(vector(0, 170), east, 40, 10))).toEqual([[[0, 170], [0, 180]], [[0, -180], [0, -170], [0, -160], [0, -150]]]);
    const west: Vec = [Math.sin(-170 * RAD), -Math.cos(-170 * RAD), 0];
    expect(places(gridArc(vector(0, -170), west, 30, 10))).toEqual([[[0, -170], [0, -180]], [[0, 180], [0, 170], [0, 160]]]);
  });

  it("puts an arc that begins or ends on the antimeridian on the side it runs, in one polyline", () => {
    const from = vector(10, 180);
    const northEast = gridArc(from, toward(from, vector(30, -150))!, 20, 10);
    const northWest = gridArc(from, toward(from, vector(30, 150))!, 20, 10);
    expect([northEast.length, northWest.length]).toEqual([1, 1]);
    expect([northEast[0]![0]!.longitude, northWest[0]![0]!.longitude]).toEqual([-180, 180]);
    expect(northEast[0]!.every((vertex) => vertex.longitude < 0) && northWest[0]!.every((vertex) => vertex.longitude > 0)).toBe(true);
    const east: Vec = [-Math.sin(170 * RAD), Math.cos(170 * RAD), 0];
    expect(places(gridArc(vector(0, 170), east, 10, 10))).toEqual([[[0, 170], [0, 180]]]);
    expect(places(gridArc(vector(0, -170), [-east[0], -east[1], 0], 10, 10))).toEqual([[[0, -170], [0, -180]]]);
    // A whole circle from a place on the antimeridian begins on one side and ends on the other.
    const loop = gridArc(vector(0, 180), [0, -1, 0], 360, 90);
    expect(places(loop)).toEqual([[[0, -180], [0, -90], [0, 0], [0, 90], [0, 180]]]);
  });

  it("follows one meridian to a pole and the opposite one away, as two polylines that share the pole", () => {
    const here = vector(60, 20);
    const over = gridArc(here, toward(here, [0, 0, 1])!, 90, 15);
    close(over, [[[60, 20], [75, 20], [90, 20]], [[90, -160], [75, -160], [60, -160], [45, -160], [30, -160]]]);
    expect(over[0]!.at(-1)!.latitude).toBe(90);
    expect(over[1]![0]!.latitude).toBe(90);
    expect([over[0]![1]!.latitude, over[1]![1]!.latitude, over[1]![3]!.latitude]).toEqual([75, 75, 45]);
    // The pole takes the longitude of the vertex beside it, on each side.
    expect(over[0]!.at(-1)!.longitude).toBe(over[0]!.at(-2)!.longitude);
    expect(over[1]![0]!.longitude).toBe(over[1]![1]!.longitude);
  });

  it("gives a whole circle through both poles as three polylines", () => {
    const circle = gridArc(vector(0, 0), [0, 0, 1], 360, 30);
    expect(circle.map((segment) => segment.map((vertex) => vertex.latitude))).toEqual([[0, 30, 60, 90], [90, 60, 30, 0, -30, -60, -90], [-90, -60, -30, 0]]);
    for (const vertex of circle[1]!) if (Math.abs(vertex.latitude) !== 90) expect(Math.abs(vertex.longitude)).toBe(180);
    for (const vertex of [...circle[0]!, ...circle[2]!]) expect(Math.abs(vertex.longitude)).toBeLessThanOrEqual(TOLERANCE);
    expect(count(circle)).toBeLessThanOrEqual(arcBound(30, 1));
  });

  it("gives a meridian line from pole to pole on a step that does not divide 180", () => {
    expect(places(angleLine(12, 33.25, "MC", 40))).toEqual([[[-90, 33.25], [-50, 33.25], [-10, 33.25], [30, 33.25], [70, 33.25], [90, 33.25]]]);
    expect(places(angleLine(12, 33.25, "IC", 60))).toEqual([[[-90, -146.75], [-30, -146.75], [30, -146.75], [90, -146.75]]]);
    // A body over the antimeridian has its MC line there, spelled -180 throughout.
    expect(places(angleLine(12, -180, "MC", 90))).toEqual([[[-90, -180], [0, -180], [90, -180]]]);
  });

  it("ends the rising and setting lines of a body on the equator at the poles", () => {
    const rising = angleLine(0, 33.25, "ASC", 45);
    const setting = angleLine(0, 33.25, "DSC", 45);
    close(rising, [[[-90, -56.75], [-45, -56.75], [0, -56.75], [45, -56.75], [90, -56.75]]]);
    close(setting, [[[-90, 123.25], [-45, 123.25], [0, 123.25], [45, 123.25], [90, 123.25]]]);
    expect([rising[0]![0]!.latitude, rising[0]!.at(-1)!.latitude]).toEqual([-90, 90]);
    expect(tangentsOf(0, 33.25)).toEqual([{ latitude: -90, longitude: 33.25 }, { latitude: 90, longitude: 33.25 }]);
  });

  it("joins rising and setting in one place where the body grazes the horizon, and has neither beyond", () => {
    // d = 20: the band ends at 70. North of the equator the body grazes at its lowest, on the opposite meridian.
    expect([angleLongitudeAt(20, 10, "ASC", 70), angleLongitudeAt(20, 10, "DSC", 70)]).toEqual([-170, -170]);
    expect([angleLongitudeAt(20, 10, "ASC", -70), angleLongitudeAt(20, 10, "DSC", -70)]).toEqual([10, 10]);
    expect([angleLongitudeAt(-20, 10, "ASC", -70), angleLongitudeAt(-20, 10, "DSC", 70)]).toEqual([-170, 10]);
    expect(tangentsOf(20, 10)).toEqual([{ latitude: -70, longitude: 10 }, { latitude: 70, longitude: -170 }]);
    expect(tangentsOf(-20, 10)).toEqual([{ latitude: -70, longitude: -170 }, { latitude: 70, longitude: 10 }]);
    for (const latitude of [70.000001, -70.000001, 80, -89.9]) {
      expect([angleLongitudeAt(20, 10, "ASC", latitude), angleLongitudeAt(20, 10, "DSC", latitude)]).toEqual([null, null]);
      expect([angleLongitudeAt(20, 10, "MC", latitude), angleLongitudeAt(20, 10, "IC", latitude)]).toEqual([10, -170]);
    }
    // At a pole no body is on an angle: every meridian meets there and no direction is east.
    for (const angle of ANGLES) expect([angleLongitudeAt(20, 10, angle, 90), angleLongitudeAt(0, 10, angle, -90)]).toEqual([null, null]);
    // A body on the equator rises and sets a quarter turn from its meridian at every other latitude.
    expect([angleLongitudeAt(0, 10, "ASC", 89), angleLongitudeAt(0, 10, "DSC", -89), angleLongitudeAt(0, 100, "DSC", 0)]).toEqual([-80, 100, -170]);
  });

  it("keeps an end's own spelling of the antimeridian and its meridian at a pole when the end is pinned", () => {
    const vertex = { latitude: 10.000000001, longitude: 180 };
    pin(vertex, { latitude: 10, longitude: -180 });
    expect(vertex).toEqual({ latitude: 10, longitude: 180 });
    const pole = { latitude: 89.99999999999999, longitude: 45 };
    pin(pole, { latitude: 90, longitude: 0 });
    expect(pole).toEqual({ latitude: 90, longitude: 45 });
    const plain = { latitude: 1.0000000001, longitude: 2.0000000001 };
    pin(plain, { latitude: 1, longitude: 2 });
    expect(plain).toEqual({ latitude: 1, longitude: 2 });
  });
});

describe("where a path meets a body's lines, by hand", () => {
  const equator = (from: number, to: number) => {
    const start = vector(0, from);
    const heading = toward(start, vector(0, to))!;
    return { start, heading, length: Math.abs(to - from) };
  };

  it("crosses the meridian of a body once on the equator, and its horizon a quarter turn away", () => {
    const { start, heading, length } = equator(0, 100);
    const { meetings, along: run } = meetingsOf(start, heading, length, 20, 30);
    expect(run).toEqual([]);
    expect(meetings.map(({ angle, distance }) => [angle, Math.round(distance * 1e9) / 1e9])).toEqual([["MC", 30]]);
    const later = equator(100, 130);
    expect(meetingsOf(later.start, later.heading, later.length, 20, 30).meetings.map(({ angle, distance }) => [angle, Math.round(distance * 1e9) / 1e9])).toEqual([["DSC", 20]]);
    const west = equator(-50, -70);
    expect(meetingsOf(west.start, west.heading, west.length, 20, 30).meetings.map(({ angle, distance }) => [angle, Math.round(distance * 1e9) / 1e9])).toEqual([["ASC", 10]]);
    const far = equator(-160, -140);
    expect(meetingsOf(far.start, far.heading, far.length, 20, 30).meetings.map(({ angle, distance }) => [angle, Math.round(distance * 1e9) / 1e9])).toEqual([["IC", 10]]);
  });

  it("puts a meeting within 1e-9 degree of an end of the path at that end", () => {
    const { start, heading, length } = equator(30, 60);
    expect(meetingsOf(start, heading, length, 20, 30).meetings.map(({ angle, distance }) => [angle, distance])).toEqual([["MC", 0]]);
    const back = equator(60, 30);
    expect(meetingsOf(back.start, back.heading, back.length, 20, 30).meetings.map(({ angle, distance }) => [angle, distance])).toEqual([["MC", 30]]);
  });

  it("names the lines a path runs along, and gives no meeting with them", () => {
    const start = vector(10, 30);
    const heading = toward(start, vector(50, 30))!;
    expect(meetingsOf(start, heading, 40, 20, 30)).toEqual({ meetings: [], along: ["MC"] });
    expect(meetingsOf(start, heading, 40, 20, -150)).toEqual({ meetings: [], along: ["IC"] });
    // Over the pole the path runs along the body's meridian and then along the opposite one.
    const north = vector(80, 30);
    const over = meetingsOf(north, toward(north, vector(80, -150))!, 20, 20, 30);
    expect(over).toEqual({ meetings: [], along: ["MC", "IC"] });
    // Along the horizon circle of a body on the equator, which is a meridian: the setting line, east of the body.
    expect(meetingsOf(start, heading, 40, 0, -60).along).toEqual(["DSC"]);
    expect(meetingsOf(start, heading, 40, 0, 120).along).toEqual(["ASC"]);
  });

  it("gives no meeting at a pole, where no body is on an angle", () => {
    const north = vector(80, 10);
    const { meetings, along: run } = meetingsOf(north, toward(north, vector(80, -170))!, 20, 20, 100);
    expect(run).toEqual([]);
    expect(meetings.filter(({ angle }) => angle === "MC" || angle === "IC")).toEqual([]);
  });

  it("finds two great circles in a plane twice, half a turn apart, and not at all where they are one", () => {
    const found = meets([1, 0, 0], [0, 1, 0], [Math.cos(40 * RAD), Math.sin(40 * RAD), 0]);
    expect(found!.map((s) => Math.round(s * 1e9) / 1e9)).toEqual([310, 130]);
    expect(meets([1, 0, 0], [0, 1, 0], [0, 0, 1])).toBeNull();
    expect(toward([1, 0, 0], [1, 0, 0])).toBeNull();
    expect(toward([1, 0, 0], [-1, 0, 0])).toBeNull();
  });
});
