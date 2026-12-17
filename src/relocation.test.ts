/**
 * The relocation entry on the engine's positions.
 *
 * Accuracy, against references that are not this engine:
 *
 * - `src/fixtures/relocation-reference.json`, section `sky`: for the 240
 *   places of the conformance suite's L1 vectors (JPL Horizons, apparent
 *   geocentric, from DE441, at 24 TT instants from 1851 to 2149), the right
 *   ascension and declination, the place each body is over, the longitudes at
 *   which it rises and sets on a recorded parallel, and its altitude and
 *   azimuth at a recorded origin, computed by
 *   `docs/evidence/relocation-2026-12-14/tools/relocation_reference.py` with
 *   ERFA's sidereal time (gst06a) and obliquity (obl06 + nut06a) and its own
 *   spherical trigonometry. The tolerances and the reason for each are in the
 *   fixture (`tolerances`); this file holds the engine to them.
 * - `conformance/vectors/L2-houses-angles.json`: the ascendant, the MC, the
 *   house cusps and the Vertex and East Point of ERFA-based arbiters, for the
 *   chart a birth is relocated to.
 *
 * The geometry alone (lines, circles, paths and crossings from given
 * declinations and longitudes) is held to an independent closed-form
 * reference in `src/relocation/sphere.test.ts`.
 *
 * The rest pins behaviour (what is kept from the natal chart, budgets,
 * refusals, labels) or checks one part of the engine against another, and
 * says so where it does: that is not accuracy evidence. Births are synthetic.
 */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DE440_PACK, shippedDe440Source, useDe440 } from "./de440-pack.js";
import { ENGINE_VERSION, EPHEMERIS, HOUSE_SYSTEMS, chartPoints, natalChart, setDefaultEphemeris, withEphemeris } from "./index.js";
import type { BirthInput, BodyName, HouseSystem, PositionSource } from "./index.js";
import {
  ACG_ANGLES,
  DEFAULT_MAX_VERTICES,
  MAX_STEP,
  MAX_VERTICES,
  RELOCATION_BODIES,
  RELOCATION_CONVENTIONS,
  RelocationBudgetError,
  angleLongitude,
  angleLongitudeDetailed,
  astrocartography,
  localSpace,
  pathCrossings,
  relocatedChart
} from "./relocation.js";
import type { AcgAngle, GeoPlace } from "./relocation.js";

interface SkyCase {
  id: string;
  body: BodyName;
  ms: number;
  deltaT: number;
  gast: number;
  obliquity: number;
  ra: number;
  dec: number;
  longitude: number;
  parallel: number;
  ASC: number;
  DSC: number;
  origin: [number, number];
  altitude: number;
  azimuth: number;
}
interface Reference {
  tolerances: Record<
    "geometryDegrees" | "skyZenithArcsec" | "skyDerivedArcsec" | "skySiderealTimeArcsec" | "skyObliquityArcsec" | "skyAstronomyEngineArcsec",
    { value: number; reason: string }
  >;
  sky: SkyCase[];
}
const reference = JSON.parse(readFileSync(new URL("./fixtures/relocation-reference.json", import.meta.url), "utf8")) as Reference;
const { tolerances } = reference;

interface L2Vector {
  id: string;
  kind: string;
  input: { jd_ut1: number; lat: number; lon: number; system?: string };
  expected: { asc?: number; mc?: number; cusps?: number[]; status?: string; vertex?: number; east_point?: number };
}
const l2 = (JSON.parse(readFileSync(new URL("../conformance/vectors/L2-houses-angles.json", import.meta.url), "utf8")) as { vectors: L2Vector[] }).vectors;

const RAD = Math.PI / 180;
/** a − b on the circle, arcseconds. */
const wrapArcsec = (a: number, b: number): number => ((((a - b) % 360) + 540) % 360 - 180) * 3600;
/** a − b on the circle, degrees. */
const wrapDegrees = (a: number, b: number): number => wrapArcsec(a, b) / 3600;
const dateOfJd = (jd: number): Date => new Date(Math.round((jd - 2_440_587.5) * 86_400_000));
/** The angle between two places on the sphere, arcseconds, by the haversine formula. */
function apartArcsec(a: readonly [number, number], b: readonly [number, number]): number {
  const half = (x: number) => Math.sin((x * RAD) / 2) ** 2;
  const h = half(a[0] - b[0]) + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * half(a[1] - b[1]);
  return (2 * Math.asin(Math.sqrt(h)) * 3600) / RAD;
}

/** A sky case's instant as the reference took it: TT, with the ΔT that gave its UT1. */
const instantOf = (sky: SkyCase): BirthInput => ({ utc: new Date(sky.ms), timeScale: "tt", deltaT: sky.deltaT });
/** The sky cases instant by instant: 24 instants of ten bodies. */
const byInstant = [...new Set(reference.sky.map((sky) => sky.ms))].map((ms) => reference.sky.filter((sky) => sky.ms === ms));

const DE440 = { name: "jpl-de440", version: DE440_PACK.sha256 };
const ASTRONOMY_ENGINE = { name: EPHEMERIS.name, version: EPHEMERIS.version };

/** Synthetic births, used throughout. */
const BIRTH: BirthInput = { utc: "1987-03-14T09:26:00Z", latitude: 44.43, longitude: 26.1, houseSystem: "placidus" };
const SOUTH: BirthInput = { utc: "2004-11-02T21:40:00Z", latitude: -33.87, longitude: 151.21, houseSystem: "koch" };

afterEach(() => setDefaultEphemeris("astronomy-engine"));

describe("the sky of a natal instant, against ERFA and JPL Horizons", () => {
  it("has 240 cases at 24 instants, each tolerance with its reason", () => {
    expect(reference.sky).toHaveLength(240);
    expect(byInstant).toHaveLength(24);
    for (const cases of byInstant) expect(cases.map((sky) => sky.body)).toEqual(RELOCATION_BODIES);
    for (const { value, reason } of Object.values(tolerances)) {
      expect(value).toBeGreaterThan(0);
      expect(reason.length).toBeGreaterThan(40);
    }
    // The limits this file holds, as the fixture and docs/relocation.md state them.
    expect(Object.fromEntries(Object.entries(tolerances).map(([name, { value }]) => [name, value]))).toEqual({
      geometryDegrees: 1e-9,
      skyZenithArcsec: 0.05,
      skyDerivedArcsec: 0.2,
      skySiderealTimeArcsec: 0.004,
      skyObliquityArcsec: 0.002,
      skyAstronomyEngineArcsec: 60
    });
  });

  it("on the shipped DE440 pack: sidereal time, obliquity, and where each body is overhead", () => {
    useDe440();
    for (const cases of byInstant) {
      const result = astrocartography(instantOf(cases[0]!), { lines: ["MC"], step: MAX_STEP });
      expect(result.ephemeris).toEqual(DE440);
      expect(result.flags.filter((flag) => flag !== "outside-reference-span")).toEqual([]);
      expect(Math.abs(wrapArcsec(result.gast, cases[0]!.gast))).toBeLessThanOrEqual(tolerances.skySiderealTimeArcsec.value);
      expect(Math.abs(result.obliquity - cases[0]!.obliquity) * 3600).toBeLessThanOrEqual(tolerances.skyObliquityArcsec.value);
      for (const [index, sky] of cases.entries()) {
        const body = result.bodies[index]!;
        expect(body.body).toBe(sky.body);
        const limit = tolerances.skyZenithArcsec.value;
        expect(Math.abs(wrapArcsec(body.ra, sky.ra)), `${sky.id} right ascension`).toBeLessThanOrEqual(limit);
        expect(Math.abs(body.dec - sky.dec) * 3600, `${sky.id} declination`).toBeLessThanOrEqual(limit);
        expect(body.zenith.latitude).toBe(body.dec);
        expect(Math.abs(wrapArcsec(body.zenith.longitude, sky.longitude)), `${sky.id} zenith longitude`).toBeLessThanOrEqual(limit);
        expect(Math.abs(body.horizonLimit - (90 - Math.abs(sky.dec))) * 3600).toBeLessThanOrEqual(limit);
        // The MC line is the meridian of that longitude, and the IC line the one opposite.
        expect(result.lines[index]!.segments).toHaveLength(1);
        for (const vertex of result.lines[index]!.segments[0]!) expect(vertex.longitude).toBe(body.zenith.longitude);
      }
    }
  });

  it("on the shipped DE440 pack: the longitudes at which each body is on the four angles at a parallel", () => {
    useDe440();
    let compared = 0;
    for (const sky of reference.sky) {
      const natal = natalChart({ ...instantOf(sky), latitude: 12, longitude: 34 });
      const expected: Record<AcgAngle, number> = { ASC: sky.ASC, DSC: sky.DSC, MC: sky.longitude, IC: sky.longitude + 180 };
      for (const angle of ACG_ANGLES) {
        const detailed = angleLongitudeDetailed(natal, sky.body, angle, sky.parallel);
        expect(detailed.ephemeris).toEqual(DE440);
        const limit = angle === "MC" || angle === "IC" ? tolerances.skyZenithArcsec.value : tolerances.skyDerivedArcsec.value;
        expect(Math.abs(wrapArcsec(detailed.value!, expected[angle])), `${sky.id} ${angle}`).toBeLessThanOrEqual(limit);
        expect(detailed.value).toBeGreaterThanOrEqual(-180);
        expect(detailed.value).toBeLessThan(180);
        compared += 1;
      }
    }
    expect(compared).toBe(960);
  });

  it("on the shipped DE440 pack: each body's altitude and azimuth at an origin", () => {
    useDe440();
    for (const sky of reference.sky) {
      const origin = { latitude: sky.origin[0], longitude: sky.origin[1] };
      const result = localSpace(instantOf(sky), { origin, bodies: [sky.body], step: MAX_STEP, length: 1 });
      expect(result.ephemeris).toEqual(DE440);
      const [line] = result.lines;
      expect(Math.abs(line!.altitude - sky.altitude) * 3600, `${sky.id} altitude`).toBeLessThanOrEqual(2 * tolerances.skyZenithArcsec.value);
      expect(Math.abs(wrapArcsec(line!.azimuth!, sky.azimuth)), `${sky.id} azimuth`).toBeLessThanOrEqual(tolerances.skyDerivedArcsec.value);
    }
  });

  it("on astronomy-engine, the default source: each body is overhead within an arcminute of the reference's place", () => {
    let largest = 0;
    for (const cases of byInstant) {
      const result = astrocartography(instantOf(cases[0]!), { lines: ["MC"], step: MAX_STEP });
      expect(result.ephemeris).toEqual(ASTRONOMY_ENGINE);
      expect(result.flags.filter((flag) => flag !== "outside-reference-span")).toEqual([]);
      // The sidereal time and the obliquity are the engine's own on either source.
      expect(Math.abs(wrapArcsec(result.gast, cases[0]!.gast))).toBeLessThanOrEqual(tolerances.skySiderealTimeArcsec.value);
      expect(Math.abs(result.obliquity - cases[0]!.obliquity) * 3600).toBeLessThanOrEqual(tolerances.skyObliquityArcsec.value);
      for (const [index, sky] of cases.entries()) {
        const { zenith } = result.bodies[index]!;
        const apart = apartArcsec([zenith.latitude, zenith.longitude], [sky.dec, sky.longitude]);
        expect(apart, sky.id).toBeLessThanOrEqual(tolerances.skyAstronomyEngineArcsec.value);
        largest = Math.max(largest, apart);
      }
    }
    // The two sources are not the same: the limit above is not met by a copy of the pack's places.
    expect(largest).toBeGreaterThan(tolerances.skyZenithArcsec.value);
  });
});

describe("a relocated chart, against the ERFA arbiters of the conformance suite", () => {
  const SYSTEMS: Record<string, HouseSystem> = { "whole-sign": "whole" };
  /** Where the synthetic birth happened: never the place it is relocated to. */
  const born = { latitude: -12.5, longitude: 77.25 };
  const natalAt = (vector: L2Vector, houseSystem: HouseSystem = "porphyry"): BirthInput => ({
    utc: dateOfJd(vector.input.jd_ut1),
    timeScale: "ut1",
    ...born,
    houseSystem
  });
  const placeOf = (vector: L2Vector): GeoPlace => ({ latitude: vector.input.lat, longitude: vector.input.lon });
  const of = (kind: string) => l2.filter((vector) => vector.kind === kind);

  it("gives the destination's ascendant and MC within 1″ at the 60 angle vectors", () => {
    const vectors = of("angles.asc-mc");
    expect(vectors).toHaveLength(60);
    for (const vector of vectors) {
      const chart = relocatedChart(natalAt(vector), placeOf(vector));
      expect(Math.abs(wrapArcsec(chart.angles!.asc, vector.expected.asc!)), `${vector.id} asc`).toBeLessThanOrEqual(1);
      expect(Math.abs(wrapArcsec(chart.angles!.mc, vector.expected.mc!)), `${vector.id} mc`).toBeLessThanOrEqual(1);
    }
  });

  it("gives the destination's Vertex and East Point within 1″ at the 10 vectors for them", () => {
    const vectors = of("angles.vertex-east-point");
    expect(vectors).toHaveLength(10);
    for (const vector of vectors) {
      const { points } = chartPoints(relocatedChart(natalAt(vector), placeOf(vector)));
      const lon = (name: string) => points.find((point) => point.point === name)!.lon;
      expect(Math.abs(wrapArcsec(lon("Vertex"), vector.expected.vertex!)), `${vector.id} vertex`).toBeLessThanOrEqual(1);
      expect(Math.abs(wrapArcsec(lon("East Point"), vector.expected.east_point!)), `${vector.id} east point`).toBeLessThanOrEqual(1);
    }
  });

  it("keeps the natal house system and gives its cusps at the destination within 1″, or says they are undefined there", () => {
    const vectors = of("houses.cusps");
    expect(vectors).toHaveLength(80);
    let cusps = 0;
    let undefinedThere = 0;
    for (const vector of vectors) {
      const system = SYSTEMS[vector.input.system!] ?? (vector.input.system as HouseSystem);
      expect(HOUSE_SYSTEMS).toContain(system);
      const natal = natalChart(natalAt(vector, system));
      // At the birthplace, 12.5° S, every system has its own cusps.
      expect(natal.houses!.system).toBe(system);
      expect(natal.flags).not.toContain("polar-fallback");
      const chart = relocatedChart(natal, placeOf(vector));
      expect(chart.input.houseSystem).toBe(system);
      if (vector.expected.status === "undefined") {
        // The arbiter finds no Placidus or Koch cusps at this place: the chart falls back and says so.
        expect(chart.flags).toContain("polar-fallback");
        expect(chart.flags).toContain("polar-angles");
        expect(chart.houses!.system).toBe("whole");
        undefinedThere += 1;
        continue;
      }
      expect(chart.flags).not.toContain("polar-fallback");
      expect(chart.houses!.system).toBe(system);
      expect(chart.houses!.cusps).toHaveLength(12);
      for (const [index, cusp] of chart.houses!.cusps.entries()) {
        expect(Math.abs(wrapArcsec(cusp, vector.expected.cusps![index]!)), `${vector.id} cusp ${index + 1}`).toBeLessThanOrEqual(1);
        cusps += 1;
      }
    }
    expect([cusps, undefinedThere]).toEqual([840, 10]);
  });

  it("computes Placidus and Koch at the destination when the natal chart, born inside the polar circle, had fallen back", () => {
    const vectors = of("houses.cusps").filter((vector) => /^(placidus|koch)$/u.test(vector.input.system!) && vector.expected.cusps);
    expect(vectors.length).toBeGreaterThanOrEqual(10);
    for (const vector of vectors) {
      const system = vector.input.system as HouseSystem;
      const natal = natalChart({ utc: dateOfJd(vector.input.jd_ut1), timeScale: "ut1", latitude: 78.2, longitude: 15.6, houseSystem: system });
      expect(natal.flags).toEqual(expect.arrayContaining(["polar-fallback", "polar-angles"]));
      expect(natal.houses!.system).toBe("whole");
      // Whether the natal source is the birth or the chart computed from it.
      for (const source of [natal, natal.input]) {
        const chart = relocatedChart(source, placeOf(vector));
        expect(chart.flags).not.toContain("polar-fallback");
        expect(chart.houses!.system).toBe(system);
        for (const [index, cusp] of chart.houses!.cusps.entries()) {
          expect(Math.abs(wrapArcsec(cusp, vector.expected.cusps![index]!)), `${vector.id} cusp ${index + 1}`).toBeLessThanOrEqual(1);
        }
      }
    }
  });
});

describe("relocatedChart: what it keeps and what it computes again", () => {
  const place = { latitude: 35.68, longitude: 139.69 };

  it("keeps the instant, its time scale, a pinned ΔT, the house system and the caller's time flags", () => {
    const natal: BirthInput = { utc: "1987-03-14T09:26:00.500Z", timeScale: "ut1", deltaT: 55.3, latitude: 44.43, longitude: 26.1, houseSystem: "koch", flags: ["lmt", "dst-fold"] };
    const before = natalChart(natal);
    const after = relocatedChart(natal, place);
    expect(after.input).toEqual({ ...before.input, ...place });
    expect(+after.input.utc).toBe(Date.parse("1987-03-14T09:26:00.500Z"));
    expect(after.input.timeScale).toBe("ut1");
    expect(after.input.deltaT).toBe(55.3);
    expect(after.input.houseSystem).toBe("koch");
    expect(after.input.flags).toEqual(before.input.flags);
    expect(after.flags).toEqual(before.flags);
    expect(after.flags).toEqual(expect.arrayContaining(["lmt", "dst-fold"]));
    expect(after.deltaT).toEqual(before.deltaT);
    expect(after.timeScale).toEqual(before.timeScale);
    expect(after.engineVersion).toBe(ENGINE_VERSION);
  });

  it("leaves the bodies and their aspects where they were, and moves the angles and houses", () => {
    for (const natal of [BIRTH, SOUTH]) {
      const before = natalChart(natal);
      const after = relocatedChart(natal, place);
      expect(after.bodies).toEqual(before.bodies);
      expect(after.aspects).toEqual(before.aspects);
      expect(after.ephemeris).toEqual(before.ephemeris);
      expect(after.angles).not.toEqual(before.angles);
      expect(after.houses!.cusps).not.toEqual(before.houses!.cusps);
      // It is the chart natalChart gives for the same instant at the place.
      expect(after).toEqual(natalChart({ ...natal, ...place }));
      // And the same from the chart as from the birth.
      expect(relocatedChart(before, place)).toEqual(after);
    }
  });

  it("is the natal chart again when relocated to the birthplace", () => {
    const before = natalChart(BIRTH);
    expect(relocatedChart(before, { latitude: BIRTH.latitude!, longitude: BIRTH.longitude! })).toEqual(before);
  });

  it("flags a destination inside the polar circle, and not one outside it, whatever the birthplace", () => {
    const polar = relocatedChart(BIRTH, { latitude: 78.22, longitude: 15.65 });
    expect(polar.flags).toEqual(["polar-fallback", "polar-angles"]);
    expect(polar.houses!.system).toBe("whole");
    expect(polar.input.houseSystem).toBe("placidus");
    const back = relocatedChart(polar, { latitude: 44.43, longitude: 26.1 });
    expect(back.flags).toEqual([]);
    expect(back).toEqual(natalChart(BIRTH));
    // A system that is defined at every latitude stays itself.
    const equal = relocatedChart({ ...BIRTH, houseSystem: "equal" }, { latitude: 78.22, longitude: 15.65 });
    expect(equal.flags).toEqual(["polar-angles"]);
    expect(equal.houses!.system).toBe("equal");
  });

  it("gives a place to a birth that had none", () => {
    const chart = relocatedChart({ utc: "1987-03-14T09:26:00Z" }, place);
    expect(chart.angles).not.toBeNull();
    expect(chart).toEqual(natalChart({ utc: "1987-03-14T09:26:00Z", ...place }));
  });

  it("refuses a birth without a known time, and a place that is not one", () => {
    expect(() => relocatedChart({ utc: "1987-03-14", timeKnown: false }, place)).toThrow(/known birth time/u);
    expect(() => relocatedChart({ utc: "1987-03-14T12:00:00Z", timeKnown: false, latitude: 1, longitude: 2 }, place)).toThrow(RangeError);
    for (const bad of [{ latitude: 91, longitude: 0 }, { latitude: 0, longitude: 181 }, { latitude: Number.NaN, longitude: 0 }, { latitude: "1", longitude: 2 }, { latitude: 1 }, null, undefined]) {
      expect(() => relocatedChart(BIRTH, bad as never), JSON.stringify(bad)).toThrow(/place needs a latitude from -90 to 90 and a longitude from -180 to 180 degrees/u);
    }
  });
});

describe("astrocartography on a birth", () => {
  it("gives each body its four lines, in order, with the label of a chart at the instant", () => {
    const result = astrocartography(BIRTH);
    const chart = natalChart(BIRTH);
    expect(result.bodies.map((body) => body.body)).toEqual(RELOCATION_BODIES);
    expect(result.lines.map((line) => `${line.body} ${line.angle}`)).toEqual(RELOCATION_BODIES.flatMap((body) => ACG_ANGLES.map((angle) => `${body} ${angle}`)));
    expect(result.ephemeris).toEqual(chart.ephemeris);
    expect(result.flags).toEqual([]);
    expect(result.engineVersion).toBe(ENGINE_VERSION);
    expect(result.deltaT).toEqual(chart.deltaT);
    expect(result.timeScale).toEqual(chart.timeScale);
    expect(result.conventions).toBe(RELOCATION_CONVENTIONS);
    expect(result.projection).toBe("mundo");
    expect(result.step).toBe(1);
    expect(result.vertices).toBe(result.lines.reduce((sum, line) => sum + line.segments.reduce((count, segment) => count + segment.length, 0), 0));
    expect(result.vertices).toBeLessThanOrEqual(DEFAULT_MAX_VERTICES);
    // From the chart as from the birth.
    expect(astrocartography(chart)).toEqual(result);
  });

  it("runs each line from south to north, cut at the antimeridian, between the places its body says", () => {
    for (const natal of [BIRTH, SOUTH]) {
      const result = astrocartography(natal, { step: 5 });
      for (const line of result.lines) {
        const body = result.bodies.find((row) => row.body === line.body)!;
        const all = line.segments.flat();
        const [first, last] = [all[0]!, all.at(-1)!];
        if (line.angle === "MC" || line.angle === "IC") {
          const meridian = line.angle === "MC" ? body.zenith.longitude : (((body.zenith.longitude + 360) % 360) - 180);
          expect(line.segments).toHaveLength(1);
          expect([first.latitude, last.latitude]).toEqual([-90, 90]);
          for (const vertex of all) expect(Math.abs(wrapDegrees(vertex.longitude, meridian))).toBeLessThanOrEqual(1e-12);
        } else {
          expect(first).toEqual(body.tangents[0]);
          expect(last).toEqual(body.tangents[1]);
          expect(Math.abs(first.latitude)).toBe(body.horizonLimit);
          for (const vertex of all) expect(Math.abs(vertex.latitude)).toBeLessThanOrEqual(body.horizonLimit);
        }
        for (const [index, vertex] of all.entries()) {
          expect(vertex.longitude).toBeGreaterThanOrEqual(-180);
          expect(vertex.longitude).toBeLessThanOrEqual(180);
          if (index) expect(vertex.latitude).toBeGreaterThanOrEqual(all[index - 1]!.latitude);
        }
        // A cut is at the antimeridian, written 180 on one side and -180 on the other, at one latitude.
        for (const [index, segment] of line.segments.entries()) {
          expect(segment.length).toBeGreaterThanOrEqual(2);
          for (const vertex of segment.slice(1, -1)) expect(Math.abs(vertex.longitude)).toBeLessThan(180);
          const next = line.segments[index + 1];
          if (!next) continue;
          expect(Math.abs(segment.at(-1)!.longitude)).toBe(180);
          expect(next[0]!.longitude).toBe(-segment.at(-1)!.longitude);
          expect(next[0]!.latitude).toBe(segment.at(-1)!.latitude);
        }
      }
    }
  });

  it("says on which side of each limit a body never sets and never rises", () => {
    const result = astrocartography(BIRTH);
    for (const body of result.bodies) {
      expect(body.horizonLimit).toBe(90 - Math.abs(body.dec));
      expect(body.circumpolar).toEqual(body.dec > 0 ? { north: "above", south: "below" } : { north: "below", south: "above" });
      expect(body.tangents[0].latitude).toBe(-body.horizonLimit);
      expect(body.tangents[1].latitude).toBe(body.horizonLimit);
      // Beyond the limit no rising or setting longitude exists; at it and inside it one does.
      const beyond = (body.horizonLimit + 90) / 2;
      for (const angle of ["ASC", "DSC"] as const) {
        expect(angleLongitude(BIRTH, body.body, angle, beyond)).toBeNull();
        expect(angleLongitude(BIRTH, body.body, angle, -beyond)).toBeNull();
        expect(angleLongitude(BIRTH, body.body, angle, body.horizonLimit - 0.5)).not.toBeNull();
      }
      expect(angleLongitude(BIRTH, body.body, "MC", beyond)).toBe(body.zenith.longitude);
      // No body is on an angle at a pole.
      for (const angle of ACG_ANGLES) expect(angleLongitude(BIRTH, body.body, angle, 90)).toBeNull();
    }
  });

  it("puts the rising line where the body's centre is on the horizon and east of the meridian, the setting line west", () => {
    // The altitude and hour angle of the engine's own right ascension and declination, by the
    // textbook formulas: this checks the lines against the bodies they were drawn from, not the bodies.
    const result = astrocartography(SOUTH, { step: 3, lines: ["ASC", "DSC"] });
    for (const line of result.lines) {
      const body = result.bodies.find((row) => row.body === line.body)!;
      for (const vertex of line.segments.flat()) {
        const hourAngle = wrapDegrees(vertex.longitude, body.zenith.longitude);
        const sinAltitude =
          Math.sin(vertex.latitude * RAD) * Math.sin(body.dec * RAD) + Math.cos(vertex.latitude * RAD) * Math.cos(body.dec * RAD) * Math.cos(hourAngle * RAD);
        expect(Math.abs(Math.asin(sinAltitude) / RAD)).toBeLessThanOrEqual(1e-9);
        if (Math.abs(vertex.latitude) === body.horizonLimit) continue;
        // East of the body's meridian it has yet to culminate: it is rising.
        expect(Math.sign(hourAngle)).toBe(line.angle === "ASC" ? -1 : 1);
      }
    }
  });

  it("draws the nodes when they are named, each opposite the other", () => {
    const result = astrocartography(BIRTH, { bodies: ["North Node", "South Node"], lines: ["MC", "IC"], step: 10 });
    const [north, south] = result.bodies;
    expect(Math.abs(north!.dec + south!.dec)).toBeLessThanOrEqual(1e-12);
    expect(Math.abs(wrapDegrees(north!.ra + 180, south!.ra))).toBeLessThanOrEqual(1e-12);
    expect(Math.abs(wrapDegrees(north!.zenith.longitude + 180, south!.zenith.longitude))).toBeLessThanOrEqual(1e-12);
    const chart = natalChart(BIRTH);
    expect(chart.bodies.find((row) => row.body === "North Node")!.lat).toBe(0);
  });

  it("reads the lines named, for the bodies named, and refuses a name it does not know or has twice", () => {
    const result = astrocartography(BIRTH, { bodies: ["Moon", "Sun"], lines: ["IC", "ASC"], step: 10 });
    expect(result.lines.map((line) => `${line.body} ${line.angle}`)).toEqual(["Moon IC", "Moon ASC", "Sun IC", "Sun ASC"]);
    const whole = astrocartography(BIRTH, { step: 10 });
    for (const line of result.lines) expect(line).toEqual(whole.lines.find((row) => row.body === line.body && row.angle === line.angle));
    for (const bad of [{ bodies: [] }, { bodies: ["Sun", "Sun"] }, { bodies: ["Chiron"] }, { bodies: "Sun" }, { lines: [] }, { lines: ["MC", "MC"] }, { lines: ["Vertex"] }, { projection: "ecliptic" }]) {
      expect(() => astrocartography(BIRTH, bad as never), JSON.stringify(bad)).toThrow(RangeError);
    }
    expect(() => astrocartography(BIRTH, { steps: 2 } as never)).toThrow(/unknown option: steps/u);
    expect(() => astrocartography(BIRTH, [] as never)).toThrow(/must be an options object/u);
  });

  it("is frozen all the way down", () => {
    const result = astrocartography(BIRTH, { step: 15 });
    const frozen = (value: unknown): boolean =>
      typeof value !== "object" || value === null || (Object.isFrozen(value) && Object.values(value).every(frozen));
    expect(frozen(result)).toBe(true);
    expect(frozen(localSpace(BIRTH, { step: 15 }))).toBe(true);
    expect(frozen(pathCrossings(BIRTH, { latitude: 10, longitude: 20 }, { latitude: 40, longitude: 100 }, { step: 15 }))).toBe(true);
    expect(frozen(angleLongitudeDetailed(BIRTH, "Sun", "ASC", 10))).toBe(true);
    // The control: a chart is not frozen, and the check sees it.
    expect(frozen(natalChart(BIRTH))).toBe(false);
    // The record of the time is the chart's, copied.
    expect(result.deltaT).toEqual(natalChart(BIRTH).deltaT);
    expect(result.timeScale).toEqual(natalChart(BIRTH).timeScale);
  });
});

describe("the zodiacal projection, against the chart's own angles (one part of the engine against another)", () => {
  // Not accuracy evidence: the ascendant and the MC of a relocated chart are computed by the chart's
  // own code from the same sidereal time and obliquity. A place on a body's zodiacal ASC line must be
  // one where that chart's ascendant is the body's longitude, and so for the other three angles.
  it("puts each body's degree on the angle of the chart relocated to a place on its line", () => {
    const chart = natalChart(BIRTH);
    const result = astrocartography(BIRTH, { projection: "zodiacal", step: 15 });
    expect(result.projection).toBe("zodiacal");
    let compared = 0;
    for (const line of result.lines) {
      const { lon } = chart.bodies.find((row) => row.body === line.body)!;
      for (const place of line.segments.flat()) {
        // Away from the poles and from the limit, where the ascendant turns fastest.
        if (Math.abs(place.latitude) > 60 || Math.abs(place.longitude) === 180) continue;
        const angles = relocatedChart(chart, place).angles!;
        const found = { ASC: angles.asc, DSC: angles.asc + 180, MC: angles.mc, IC: angles.mc + 180 }[line.angle];
        expect(Math.abs(wrapDegrees(found, lon)), `${line.body} ${line.angle} at ${place.latitude}, ${place.longitude}`).toBeLessThanOrEqual(1e-9);
        compared += 1;
      }
    }
    expect(compared).toBeGreaterThan(400);
  });

  it("differs from the body's own place by its ecliptic latitude, and not at all for the Sun's line to a milliarcsecond's order", () => {
    const mundo = astrocartography(BIRTH, { bodies: ["Sun", "Moon", "Pluto"], lines: ["MC"], step: 30 });
    const zodiacal = astrocartography(BIRTH, { bodies: ["Sun", "Moon", "Pluto"], lines: ["MC"], step: 30, projection: "zodiacal" });
    const chart = natalChart(BIRTH);
    for (const [index, body] of mundo.bodies.entries()) {
      const { lat } = chart.bodies.find((row) => row.body === body.body)!;
      const apart = apartArcsec([body.dec, body.zenith.longitude], [zodiacal.bodies[index]!.dec, zodiacal.bodies[index]!.zenith.longitude]);
      // The two places are the body and the foot of its latitude on the ecliptic: |latitude| apart.
      expect(Math.abs(apart - Math.abs(lat) * 3600)).toBeLessThanOrEqual(1e-6);
    }
    expect(Math.abs(chart.bodies.find((row) => row.body === "Pluto")!.lat)).toBeGreaterThan(5);
  });
});

describe("localSpace on a birth", () => {
  it("starts every line at the birthplace when no origin is given, and returns there after the whole circle", () => {
    const result = localSpace(BIRTH, { step: 10 });
    expect(result.origin).toEqual({ latitude: 44.43, longitude: 26.1 });
    expect(result.length).toBe(360);
    expect(result.lines.map((line) => line.body)).toEqual(RELOCATION_BODIES);
    for (const line of result.lines) {
      expect(line.azimuth).toBeGreaterThanOrEqual(0);
      expect(line.azimuth).toBeLessThan(360);
      expect(line.segments[0]![0]).toEqual(result.origin);
      expect(line.segments.at(-1)!.at(-1)).toEqual(result.origin);
      // A whole great circle crosses the antimeridian twice, or runs through it.
      expect(line.segments.length).toBeGreaterThanOrEqual(2);
    }
    expect(result.vertices).toBe(result.lines.reduce((sum, line) => sum + line.segments.flat().length, 0));
    expect(localSpace(natalChart(BIRTH), { step: 10 })).toEqual(result);
  });

  it("passes under the body after 90° less its altitude (the geometry of the line, on the engine's own place)", () => {
    const { bodies } = astrocartography(SOUTH, { lines: ["MC"], step: MAX_STEP });
    const origin = { latitude: 20, longitude: -40 };
    for (const body of bodies) {
      const short = localSpace(SOUTH, { origin, bodies: [body.body], step: MAX_STEP, length: 0.001 }).lines[0]!;
      const reach = 90 - short.altitude;
      expect(Math.abs(apartArcsec([origin.latitude, origin.longitude], [body.zenith.latitude, body.zenith.longitude]) / 3600 - reach)).toBeLessThanOrEqual(1e-9);
      // The line's end at that length is the place the body is over.
      const line = localSpace(SOUTH, { origin, bodies: [body.body], step: MAX_STEP, length: reach }).lines[0]!;
      const end = line.segments.at(-1)!.at(-1)!;
      expect(apartArcsec([end.latitude, end.longitude], [body.zenith.latitude, body.zenith.longitude])).toBeLessThanOrEqual(1e-5);
    }
  });

  it("refuses a birth with no place and no origin, an origin at a pole, and a length that is none", () => {
    expect(() => localSpace({ utc: "1987-03-14T09:26:00Z" }, { step: 10 })).toThrow(/localSpace without an origin: the natal chart needs a latitude/u);
    expect(localSpace({ utc: "1987-03-14T09:26:00Z" }, { step: 10, origin: { latitude: 1, longitude: 2 } }).origin).toEqual({ latitude: 1, longitude: 2 });
    expect(() => localSpace(BIRTH, { origin: { latitude: 90, longitude: 0 } })).toThrow(/origin must not be a pole/u);
    expect(() => localSpace(BIRTH, { origin: { latitude: -90, longitude: 10 } })).toThrow(/origin must not be a pole/u);
    for (const length of [0, -1, 360.5, Number.NaN, "90"]) expect(() => localSpace(BIRTH, { length } as never)).toThrow(/length must be a number of degrees above 0, at most 360/u);
    expect(() => localSpace(BIRTH, { lines: ["MC"] } as never)).toThrow(/unknown option: lines/u);
  });
});

describe("pathCrossings on a birth", () => {
  const from = { latitude: 51.5, longitude: -0.12 };
  const to = { latitude: -33.87, longitude: 151.21 };

  it("orders the crossings from the start, each on the line it names (one function of the entry against another)", () => {
    const result = pathCrossings(BIRTH, from, to, { step: 10 });
    expect(result.from).toEqual(from);
    expect(result.to).toEqual(to);
    expect(result.path[0]![0]).toEqual(from);
    expect(result.path.at(-1)!.at(-1)).toEqual(to);
    expect(result.length).toBeGreaterThan(0);
    expect(result.length).toBeLessThan(180);
    // The path's length is the angle between its ends, by the haversine formula.
    expect(Math.abs(result.length - apartArcsec([from.latitude, from.longitude], [to.latitude, to.longitude]) / 3600)).toBeLessThanOrEqual(1e-9);
    expect(result.crossings.length).toBeGreaterThan(0);
    for (const [index, crossing] of result.crossings.entries()) {
      expect(crossing.distance).toBeGreaterThanOrEqual(index ? result.crossings[index - 1]!.distance : 0);
      expect(crossing.distance).toBeLessThanOrEqual(result.length);
      expect(Math.abs(apartArcsec([from.latitude, from.longitude], [crossing.place.latitude, crossing.place.longitude]) / 3600 - crossing.distance)).toBeLessThanOrEqual(1e-9);
      const on = angleLongitude(BIRTH, crossing.body, crossing.angle, crossing.place.latitude)!;
      expect(Math.abs(wrapDegrees(on, crossing.place.longitude)), `${crossing.body} ${crossing.angle}`).toBeLessThanOrEqual(1e-7);
    }
    // At most four for each body, and each body's angle at most twice.
    for (const body of RELOCATION_BODIES) expect(result.crossings.filter((crossing) => crossing.body === body).length).toBeLessThanOrEqual(4);
    expect(result.coincident).toEqual([]);
    expect(pathCrossings(natalChart(BIRTH), from, to, { step: 10 })).toEqual(result);
  });

  it("keeps only the lines and bodies named", () => {
    const all = pathCrossings(BIRTH, from, to, { step: 10 });
    const some = pathCrossings(BIRTH, from, to, { step: 10, bodies: ["Moon", "Mars"], lines: ["MC", "ASC"] });
    expect(some.crossings).toEqual(all.crossings.filter((crossing) => ["Moon", "Mars"].includes(crossing.body) && ["MC", "ASC"].includes(crossing.angle)));
    expect(some.path).toEqual(all.path);
  });

  it("names a line the path runs along, and gives it no crossing", () => {
    const { bodies } = astrocartography(BIRTH, { bodies: ["Venus"], lines: ["MC"], step: MAX_STEP });
    const meridian = bodies[0]!.zenith.longitude;
    const result = pathCrossings(BIRTH, { latitude: -20, longitude: meridian }, { latitude: 35, longitude: meridian }, { bodies: ["Venus"], step: 10 });
    expect(result.coincident).toEqual([{ body: "Venus", angle: "MC" }]);
    expect(result.crossings.filter((crossing) => crossing.angle === "MC")).toEqual([]);
    expect(Math.abs(result.length - 55)).toBeLessThanOrEqual(1e-9);
  });

  it("refuses two places that are one or antipodal, and a place that is not one", () => {
    expect(() => pathCrossings(BIRTH, from, from)).toThrow(/two places that are not antipodal/u);
    expect(() => pathCrossings(BIRTH, { latitude: 10, longitude: 20 }, { latitude: -10, longitude: -160 })).toThrow(/two places that are not antipodal/u);
    expect(() => pathCrossings(BIRTH, { latitude: 100, longitude: 20 }, to)).toThrow(/from needs a latitude/u);
    expect(() => pathCrossings(BIRTH, from, { latitude: 0, longitude: 200 })).toThrow(/to needs a latitude/u);
    expect(() => pathCrossings(BIRTH, from, to, { origin: from } as never)).toThrow(/unknown option: origin/u);
  });
});

describe("work budgets", () => {
  /** A source that counts what is read from it. */
  function counting(): { source: PositionSource; reads: () => number } {
    const pack = shippedDe440Source();
    let reads = 0;
    const source: PositionSource = {
      ephemeris: { name: "counting-test-source", version: "1" },
      place(body, ttDays) {
        reads += 1;
        const { lon, lat } = pack.place(body, ttDays);
        return { lon, lat };
      },
      trueNode(ttDays) {
        reads += 1;
        return pack.trueNode(ttDays);
      }
    };
    return { source, reads: () => reads };
  }
  /** A natal source that says when it is looked at. */
  function watched(): { natal: BirthInput; looks: () => number } {
    let looks = 0;
    const natal = {
      get utc() {
        looks += 1;
        return "1987-03-14T09:26:00Z";
      },
      latitude: 44.43,
      longitude: 26.1
    };
    return { natal: natal as BirthInput, looks: () => looks };
  }

  it("knows the most vertices a call could give from its options alone: the bound's arithmetic", () => {
    // An astrocartography line is half a circle on which latitude never turns back: it meets each of
    // the grid's parallels once and half its meridians, and 6 more for its ends and a vertex given twice
    // at the antimeridian (sphere.ts, arcBound). At step 1 that is 181 + 180 + 6 = 367; at step 0.5,
    // 361 + 360 + 6 = 727. A whole circle meets each parallel twice and each meridian once: at step 1,
    // 362 + 360 + 6 = 728; at step 30, 14 + 12 + 6 = 32. A path is allowed what a whole circle is.
    const over = (run: () => unknown): RelocationBudgetError => {
      try {
        run();
      } catch (error) {
        expect(error).toBeInstanceOf(RelocationBudgetError);
        return error as RelocationBudgetError;
      }
      throw new Error("not refused");
    };
    expect(over(() => astrocartography(BIRTH, { maxVertices: 1 })).required).toBe(10 * 4 * 367);
    expect(over(() => astrocartography(BIRTH, { maxVertices: 1, bodies: ["Sun"], lines: ["ASC"] })).required).toBe(367);
    expect(over(() => astrocartography(BIRTH, { maxVertices: 1, step: 0.5 })).required).toBe(10 * 4 * 727);
    expect(over(() => localSpace(BIRTH, { maxVertices: 1 })).required).toBe(10 * 728);
    expect(over(() => localSpace(BIRTH, { maxVertices: 1, bodies: ["Sun", "Moon"], step: 30 })).required).toBe(2 * 32);
    expect(over(() => pathCrossings(BIRTH, { latitude: 1, longitude: 2 }, { latitude: 3, longitude: 4 }, { maxVertices: 1 })).required).toBe(728);
    const error = over(() => astrocartography(BIRTH, { step: 0.5 }));
    expect([error.required, error.maxVertices]).toEqual([29_080, DEFAULT_MAX_VERTICES]);
    expect(error.name).toBe("RelocationBudgetError");
    expect(error).not.toBeInstanceOf(RangeError);
    expect(error.message).toBe("The lines could hold 29080 vertices, over the 20000 allowed (maxVertices).");
  });

  it("refuses before the natal source is looked at and before the ephemeris is read", () => {
    const { source, reads } = counting();
    const { natal, looks } = watched();
    withEphemeris(source, () => {
      expect(() => astrocartography(natal, { step: 0.5 })).toThrow(RelocationBudgetError);
      expect(() => localSpace(natal, { step: 0.02 })).toThrow(RelocationBudgetError);
      expect(() => pathCrossings(natal, { latitude: 1, longitude: 2 }, { latitude: 3, longitude: 4 }, { step: 0.01 })).toThrow(RelocationBudgetError);
      for (const bad of [{ step: 0 }, { step: -1 }, { step: 30.5 }, { step: Number.NaN }, { step: "1" }, { maxVertices: 0 }, { maxVertices: 1.5 }, { maxVertices: MAX_VERTICES + 1 }, { maxVertices: "100" }]) {
        expect(() => astrocartography(natal, bad as never), JSON.stringify(bad)).toThrow(RangeError);
        expect(() => localSpace(natal, bad as never), JSON.stringify(bad)).toThrow(RangeError);
      }
    });
    expect([looks(), reads()]).toEqual([0, 0]);
    // The control: a call inside its allowance looks at the birth and reads the source, and names it.
    const result = withEphemeris(source, () => astrocartography(natal, { step: 0.5, maxVertices: 29_080 }));
    expect(looks()).toBeGreaterThan(0);
    expect(reads()).toBeGreaterThan(0);
    expect(result.ephemeris).toEqual({ name: "counting-test-source", version: "1" });
    expect(result.vertices).toBeLessThanOrEqual(29_080);
    expect(() => withEphemeris(source, () => astrocartography(natal, { step: 0.5, maxVertices: 29_079 }))).toThrow(RelocationBudgetError);
  });

  it("reads each body's place once for a call, however fine the grid", () => {
    const read = (step: number): number => {
      const { source, reads } = counting();
      withEphemeris(source, () => astrocartography(BIRTH, { step, maxVertices: MAX_VERTICES }));
      return reads();
    };
    expect(read(0.25)).toBe(read(30));
  });

  it("never gives more vertices than the bound, at the finest grids the default allows and at the largest allowance", () => {
    for (const natal of [BIRTH, SOUTH, ...byInstant.slice(0, 6).map((cases) => instantOf(cases[0]!))]) {
      for (const [step, bound] of [[1, 10 * 4 * 367], [0.75, 10 * 4 * 487], [7, 10 * 4 * 58], [30, 10 * 4 * 19]] as const) {
        const result = astrocartography(natal, { step });
        expect(result.vertices).toBeLessThanOrEqual(bound);
        expect(bound).toBeLessThanOrEqual(DEFAULT_MAX_VERTICES);
      }
      expect(localSpace(natal, { step: 1, origin: { latitude: 40, longitude: 0 } }).vertices).toBeLessThanOrEqual(10 * 728);
    }
    const fine = astrocartography(BIRTH, { step: 0.08, maxVertices: MAX_VERTICES });
    expect(fine.vertices).toBeLessThanOrEqual(10 * 4 * 4507);
    expect(10 * 4 * 4507).toBeLessThanOrEqual(MAX_VERTICES);
    // The finest grid the largest allowance fits for all forty lines is not far below that.
    expect(() => astrocartography(BIRTH, { step: 0.07, maxVertices: MAX_VERTICES })).toThrow(RelocationBudgetError);
  });
});

describe("never a silent fallback: every result names what computed it", () => {
  type PackText = (real: string) => string;
  async function entryWith(text: PackText | null) {
    vi.resetModules();
    if (text) {
      vi.doMock("./de440/pack-data.js", async (original) => {
        const real = (await original()) as { DE440_PACK_BASE64: string };
        return { DE440_PACK_BASE64: text(real.DE440_PACK_BASE64) };
      });
    } else vi.doUnmock("./de440/pack-data.js");
    const root = await import("./index.js");
    expect(root.defaultEphemeris().name).toBe("astronomy-engine");
    try {
      (await import("./de440-pack.js")).useDe440();
    } catch (error) {
      if (!text) throw error;
    }
    expect(root.defaultEphemeris().name).toBe("de440");
    return { root, relocation: await import("./relocation.js") };
  }
  afterEach(() => {
    vi.doUnmock("./de440/pack-data.js");
    vi.resetModules();
  });
  const oneCharacterChanged: PackText = (real) => {
    const at = Math.floor(real.length / 2);
    return real.slice(0, at) + (real[at] === "A" ? "B" : "A") + real.slice(at + 1);
  };

  type Entry = Awaited<ReturnType<typeof entryWith>>["relocation"];
  /** Every function of the entry at `iso`, as the label its result carries. */
  function labels(entry: Entry, iso: string): Record<string, { ephemeris: unknown; flags: readonly string[] }> {
    const birth = { utc: iso, latitude: 51.5, longitude: -0.12 };
    const detailed = entry.angleLongitudeDetailed(birth, "Moon", "ASC", 20);
    // The plain function's number is the detailed one's value.
    expect(entry.angleLongitude(birth, "Moon", "ASC", 20)).toBe(detailed.value);
    const chart = entry.relocatedChart(birth, { latitude: 35.68, longitude: 139.69 });
    const picked = ({ ephemeris, flags }: { ephemeris?: unknown; flags: readonly string[] }) => ({ ephemeris, flags });
    return {
      astrocartography: picked(entry.astrocartography(birth, { step: 30 })),
      localSpace: picked(entry.localSpace(birth, { step: 30 })),
      pathCrossings: picked(entry.pathCrossings(birth, { latitude: 10, longitude: 20 }, { latitude: 40, longitude: 100 }, { step: 30 })),
      angleLongitudeDetailed: picked(detailed),
      relocatedChart: picked(chart)
    };
  }
  const FUNCTIONS = ["astrocartography", "localSpace", "pathCrossings", "angleLongitudeDetailed", "relocatedChart"];

  it("the shipped pack whole: jpl-de440 with the pack's digest, and no flag", async () => {
    const { relocation } = await entryWith(null);
    const found = labels(relocation, "1987-03-14T09:26:00Z");
    expect(Object.keys(found)).toEqual(FUNCTIONS);
    for (const [name, label] of Object.entries(found)) expect(label, name).toEqual({ ephemeris: DE440, flags: [] });
  });

  it("the pack damaged: astronomy-engine, flagged de440-unavailable", async () => {
    const { relocation } = await entryWith(oneCharacterChanged);
    for (const [name, label] of Object.entries(labels(relocation, "1987-03-14T09:26:00Z"))) {
      expect(label, name).toEqual({ ephemeris: ASTRONOMY_ENGINE, flags: ["de440-unavailable"] });
    }
  });

  it("an instant outside the pack's years, 1750 and 2230: astronomy-engine, flagged outside-de440-span", async () => {
    const { relocation } = await entryWith(null);
    for (const iso of ["1750-06-01T12:00:00Z", "2230-06-01T12:00:00Z"]) {
      for (const [name, label] of Object.entries(labels(relocation, iso))) {
        expect(label.ephemeris, `${name} ${iso}`).toEqual(ASTRONOMY_ENGINE);
        expect(label.flags, `${name} ${iso}`).toContain("outside-de440-span");
        expect(label.flags).not.toContain("de440-unavailable");
      }
    }
  });

  it("astronomy-engine as the caller's own choice: named, and not flagged", async () => {
    const { root, relocation } = await entryWith(null);
    root.setDefaultEphemeris("astronomy-engine");
    for (const [name, label] of Object.entries(labels(relocation, "1987-03-14T09:26:00Z"))) {
      expect(label, name).toEqual({ ephemeris: ASTRONOMY_ENGINE, flags: [] });
    }
  });

  it("a caller's source through withEphemeris: named on every result", async () => {
    const { root, relocation } = await entryWith(null);
    const pack = (await import("./de440-pack.js")).shippedDe440Source();
    const source = { ephemeris: { name: "caller-source", version: "7" }, place: pack.place.bind(pack), trueNode: pack.trueNode.bind(pack) };
    const found = root.withEphemeris(source, () => labels(relocation, "1987-03-14T09:26:00Z"));
    for (const [name, label] of Object.entries(found)) expect(label, name).toEqual({ ephemeris: { name: "caller-source", version: "7" }, flags: [] });
  });

  it("says when ΔT was extrapolated, on every result, since each turns with UT1", () => {
    const found = labels({ astrocartography, localSpace, pathCrossings, angleLongitudeDetailed, angleLongitude, relocatedChart } as Entry, "2190-06-01T12:00:00Z");
    for (const [name, label] of Object.entries(found)) expect(label.flags, name).toContain("delta-t-extrapolated");
  });
});

describe("the figures docs/relocation.md states", () => {
  // The guide quotes what docs/evidence/relocation-2026-12-14/tools/measure.mjs measured on the built
  // package (measured.json) beside the limits this file holds. This holds the guide to that file, that
  // file to the limits, and both to this build: a new version is measured again before it is quoted.
  const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const guide = read("docs/relocation.md").replace(/\s+/gu, " ");
  interface Sky {
    cases: number;
    largestArcsec: Record<"siderealTime" | "obliquity" | "rightAscension" | "declination" | "zenithLongitude" | "zenithOnTheSphere" | "rising" | "setting" | "altitude" | "azimuth", number>;
  }
  const measured = JSON.parse(read("docs/evidence/relocation-2026-12-14/measured.json")) as {
    engineVersion: string;
    skyOnTheShippedDe440Pack: Sky;
    skyOnAstronomyEngine: Sky;
    onTheGround: { metresPerArcsecond: number; mcLineOnThePack: number; mcLineOnAstronomyEngine: number };
    relocatedChart: { counts: Record<string, number>; largestArcsec: Record<"ascendant" | "mc" | "vertex" | "eastPoint" | "cusp", number> };
    vertices: Record<"astrocartography" | "localSpace", { mostVertices: number; bound: number; defaultAllowance: number }>;
  };
  const pack = measured.skyOnTheShippedDe440Pack.largestArcsec;
  const other = measured.skyOnAstronomyEngine.largestArcsec;

  it("were measured on this version (run measure.mjs again after a version change, and quote what it gives)", () => {
    expect(measured.engineVersion).toBe(ENGINE_VERSION);
    expect([measured.skyOnTheShippedDe440Pack.cases, measured.skyOnAstronomyEngine.cases]).toEqual([240, 240]);
  });

  it("are the measurements, each inside the limit beside it", () => {
    const rows: [string, number, keyof Sky["largestArcsec"]][] = [
      ["Sidereal time (`gast`)", tolerances.skySiderealTimeArcsec.value, "siderealTime"],
      ["Obliquity", tolerances.skyObliquityArcsec.value, "obliquity"],
      ["Right ascension", tolerances.skyZenithArcsec.value, "rightAscension"],
      ["Declination", tolerances.skyZenithArcsec.value, "declination"],
      ["Longitude of the MC line", tolerances.skyZenithArcsec.value, "zenithLongitude"],
      ["Longitude of the ASC line on a parallel", tolerances.skyDerivedArcsec.value, "rising"],
      ["Longitude of the DSC line on a parallel", tolerances.skyDerivedArcsec.value, "setting"],
      ["Altitude at an origin", 2 * tolerances.skyZenithArcsec.value, "altitude"],
      ["Azimuth at an origin", tolerances.skyDerivedArcsec.value, "azimuth"]
    ];
    for (const [label, limit, key] of rows) {
      expect(guide).toContain(`| ${label} | ${limit}″ | ${pack[key]}″ | ${other[key]}″ |`);
      expect(pack[key]).toBeLessThanOrEqual(limit);
    }
    expect(guide).toContain(`within ${tolerances.skyAstronomyEngineArcsec.value}″ on the sphere of the reference's (largest measured ${other.zenithOnTheSphere}″)`);
    expect(other.zenithOnTheSphere).toBeLessThanOrEqual(tolerances.skyAstronomyEngineArcsec.value);
    expect(pack.zenithOnTheSphere).toBeLessThanOrEqual(tolerances.skyZenithArcsec.value);
    const ground = measured.onTheGround;
    expect(guide).toContain(
      `an arcsecond of longitude is ${ground.metresPerArcsecond} metres on the equator, so there the pack's MC lines are within ${ground.mcLineOnThePack} metre of the reference's and astronomy-engine's within ${ground.mcLineOnAstronomyEngine} metres`
    );
    const { counts, largestArcsec: chart } = measured.relocatedChart;
    expect(counts).toEqual({ angles: 60, points: 10, cuspVectors: 70, cusps: 840, undefinedThere: 10 });
    expect(guide).toContain(
      `(largest measured: ascendant ${chart.ascendant}″, MC ${chart.mc}″, Vertex ${chart.vertex}″, East Point ${chart.eastPoint}″, a cusp ${chart.cusp}″)`
    );
    for (const value of Object.values(chart)) expect(value).toBeLessThanOrEqual(1);
  });

  it("are the vertex counts and bounds, and the sizes the package check and the comparison with 3.0.0 hold", () => {
    const thousands = (value: number): string => value.toLocaleString("en-US");
    const { astrocartography: lines, localSpace: circles } = measured.vertices;
    expect([lines.bound, circles.bound, lines.defaultAllowance]).toEqual([14_680, 7_280, DEFAULT_MAX_VERTICES]);
    expect(guide).toContain(`can give at most ${thousands(lines.bound)} vertices, and a default \`localSpace\` at most ${thousands(circles.bound)}`);
    expect(guide).toContain(`call gave at most ${thousands(lines.mostVertices)} vertices and the default \`localSpace\` call at most ${thousands(circles.mostVertices)}`);
    expect(lines.mostVertices).toBeLessThanOrEqual(lines.bound);
    expect(circles.mostVertices).toBeLessThanOrEqual(circles.bound);
    expect(guide).toContain(`\`MAX_STEP\` (${MAX_STEP})`);
    expect(guide).toContain(`\`MAX_VERTICES\` (${thousands(MAX_VERTICES)})`);
    expect(guide).toContain(`\`DEFAULT_MAX_VERTICES\` (${thousands(DEFAULT_MAX_VERTICES)})`);
    const bytes = /^relocation\.js: new, (\d+) bytes$/mu.exec(read("docs/evidence/relocation-2026-12-14/dist-against-3.0.0.txt"))![1]!;
    expect(guide).toContain(`\`dist/relocation.js\` is ${thousands(Number(bytes))} bytes`);
    const budget = /"\.\/relocation": ([\d_]+)/u.exec(read("scripts/verify-package-contents.mjs"))![1]!.replaceAll("_", "");
    expect(guide).toContain(`is held under ${thousands(Number(budget))} bytes by \`npm run package:contents\``);
  });
});

describe("the entry's constants", () => {
  it("are what the guide says", () => {
    expect(ACG_ANGLES).toEqual(["ASC", "DSC", "MC", "IC"]);
    expect(RELOCATION_BODIES).toEqual(["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]);
    expect([DEFAULT_MAX_VERTICES, MAX_VERTICES, MAX_STEP]).toEqual([20_000, 200_000, 30]);
    expect(RELOCATION_CONVENTIONS).toEqual({
      id: "zodiacs-relocation/1",
      frame: "true equator and equinox of date",
      place: "geocentric, apparent, body centre",
      earth: "sphere, latitude as given",
      horizon: "geocentric, no refraction, no parallax"
    });
    for (const frozen of [ACG_ANGLES, RELOCATION_BODIES, RELOCATION_CONVENTIONS]) expect(Object.isFrozen(frozen)).toBe(true);
  });
});
