#!/usr/bin/env node
// Measures the built relocation entry (dist/relocation.js) against references
// that are not this engine, and prints the largest differences as JSON:
//
//   npm run build
//   node docs/evidence/relocation-2026-12-14/tools/measure.mjs \
//     > docs/evidence/relocation-2026-12-14/measured.json
//
// The references:
// - src/fixtures/relocation-reference.json, section `sky`: 240 places of the
//   conformance suite's L1 vectors (JPL Horizons, DE441, 24 TT instants from
//   1851 to 2149) carried to right ascension and declination, the place each
//   body is over, its rising and setting longitudes on a recorded parallel
//   and its altitude and azimuth at a recorded origin, by
//   tools/relocation_reference.py with ERFA and its own trigonometry.
// - conformance/vectors/L2-houses-angles.json: the ERFA arbiters' ascendant,
//   MC, house cusps, Vertex and East Point.
//
// Every figure is a largest absolute difference in arcseconds, rounded up at
// the sixth decimal. src/relocation.test.ts holds the engine to the fixture's
// tolerances on every run; this file records what was measured on one build.
import { readFileSync } from "node:fs";

const ROOT = new URL("../../../../", import.meta.url);
const load = (file) => import(new URL(`dist/${file}`, ROOT).href);
const json = (file) => JSON.parse(readFileSync(new URL(file, ROOT), "utf8"));

const engine = await load("index.js");
const relocation = await load("relocation.js");
const { useDe440 } = await load("de440-pack.js");
const reference = json("src/fixtures/relocation-reference.json");
const l2 = json("conformance/vectors/L2-houses-angles.json").vectors;

const RAD = Math.PI / 180;
const wrapArcsec = (a, b) => ((((a - b) % 360) + 540) % 360 - 180) * 3600;
const up = (value) => Math.ceil(value * 1e6) / 1e6;
function apartArcsec(a, b) {
  const half = (x) => Math.sin((x * RAD) / 2) ** 2;
  const h = half(a[0] - b[0]) + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * half(a[1] - b[1]);
  return (2 * Math.asin(Math.sqrt(h)) * 3600) / RAD;
}
const instantOf = (sky) => ({ utc: new Date(sky.ms), timeScale: "tt", deltaT: sky.deltaT });

/** The largest differences from the sky cases on the source in force. */
function sky() {
  const largest = { siderealTime: 0, obliquity: 0, rightAscension: 0, declination: 0, zenithLongitude: 0, zenithOnTheSphere: 0, rising: 0, setting: 0, altitude: 0, azimuth: 0 };
  const see = (name, value) => {
    if (!Number.isFinite(value)) throw new Error(`${name} is ${value}`);
    largest[name] = Math.max(largest[name], Math.abs(value));
  };
  const names = new Set();
  for (const item of reference.sky) {
    const natal = instantOf(item);
    const acg = relocation.astrocartography(natal, { bodies: [item.body], lines: ["MC"], step: 30 });
    names.add(`${acg.ephemeris.name} ${acg.ephemeris.version}`);
    const fallback = acg.flags.filter((flag) => flag !== "outside-reference-span");
    if (fallback.length) throw new Error(`${item.id}: flagged ${fallback.join(", ")}`);
    const [body] = acg.bodies;
    see("siderealTime", wrapArcsec(acg.gast, item.gast));
    see("obliquity", (acg.obliquity - item.obliquity) * 3600);
    see("rightAscension", wrapArcsec(body.ra, item.ra));
    see("declination", (body.dec - item.dec) * 3600);
    see("zenithLongitude", wrapArcsec(body.zenith.longitude, item.longitude));
    see("zenithOnTheSphere", apartArcsec([body.zenith.latitude, body.zenith.longitude], [item.dec, item.longitude]));
    see("rising", wrapArcsec(relocation.angleLongitude(natal, item.body, "ASC", item.parallel), item.ASC));
    see("setting", wrapArcsec(relocation.angleLongitude(natal, item.body, "DSC", item.parallel), item.DSC));
    const origin = { latitude: item.origin[0], longitude: item.origin[1] };
    const [line] = relocation.localSpace(natal, { origin, bodies: [item.body], step: 30, length: 1 }).lines;
    see("altitude", (line.altitude - item.altitude) * 3600);
    see("azimuth", wrapArcsec(line.azimuth, item.azimuth));
  }
  return { ephemeris: [...names], cases: reference.sky.length, largestArcsec: Object.fromEntries(Object.entries(largest).map(([name, value]) => [name, up(value)])) };
}

/** The largest differences of a relocated chart's angles, points and cusps from the L2 vectors. */
function relocated() {
  const dateOfJd = (jd) => new Date(Math.round((jd - 2_440_587.5) * 86_400_000));
  const largest = { ascendant: 0, mc: 0, vertex: 0, eastPoint: 0, cusp: 0 };
  const counts = { angles: 0, points: 0, cuspVectors: 0, cusps: 0, undefinedThere: 0 };
  for (const vector of l2) {
    const system = vector.input.system === "whole-sign" ? "whole" : (vector.input.system ?? "porphyry");
    // Born at one place, relocated to the vector's.
    const natal = { utc: dateOfJd(vector.input.jd_ut1), timeScale: "ut1", latitude: -12.5, longitude: 77.25, houseSystem: system };
    const chart = relocation.relocatedChart(natal, { latitude: vector.input.lat, longitude: vector.input.lon });
    if (vector.kind === "angles.asc-mc") {
      largest.ascendant = Math.max(largest.ascendant, Math.abs(wrapArcsec(chart.angles.asc, vector.expected.asc)));
      largest.mc = Math.max(largest.mc, Math.abs(wrapArcsec(chart.angles.mc, vector.expected.mc)));
      counts.angles += 1;
    } else if (vector.kind === "angles.vertex-east-point") {
      const { points } = engine.chartPoints(chart);
      const lon = (name) => points.find((point) => point.point === name).lon;
      largest.vertex = Math.max(largest.vertex, Math.abs(wrapArcsec(lon("Vertex"), vector.expected.vertex)));
      largest.eastPoint = Math.max(largest.eastPoint, Math.abs(wrapArcsec(lon("East Point"), vector.expected.east_point)));
      counts.points += 1;
    } else if (vector.kind === "houses.cusps") {
      if (vector.expected.status === "undefined") {
        if (!chart.flags.includes("polar-fallback") || chart.houses.system !== "whole") throw new Error(`${vector.id}: no fallback where the arbiter has no cusps`);
        counts.undefinedThere += 1;
        continue;
      }
      if (chart.flags.includes("polar-fallback") || chart.houses.system !== system) throw new Error(`${vector.id}: fell back where the arbiter has cusps`);
      for (const [index, cusp] of chart.houses.cusps.entries()) {
        largest.cusp = Math.max(largest.cusp, Math.abs(wrapArcsec(cusp, vector.expected.cusps[index])));
        counts.cusps += 1;
      }
      counts.cuspVectors += 1;
    } else throw new Error(`${vector.id}: a kind this script does not know, ${vector.kind}`);
  }
  return { counts, largestArcsec: Object.fromEntries(Object.entries(largest).map(([name, value]) => [name, up(value)])) };
}

/** The most vertices a default call gave at the sky cases' 24 instants, beside the bound it is refused over. */
function work() {
  const instants = [...new Set(reference.sky.map((item) => item.ms))].map((ms) => reference.sky.find((item) => item.ms === ms));
  let acg = 0;
  let local = 0;
  for (const item of instants) {
    acg = Math.max(acg, relocation.astrocartography(instantOf(item)).vertices);
    local = Math.max(local, relocation.localSpace(instantOf(item), { origin: { latitude: item.origin[0], longitude: item.origin[1] } }).vertices);
  }
  const bound = (run) => {
    try {
      run();
    } catch (error) {
      if (error instanceof relocation.RelocationBudgetError) return error.required;
      throw error;
    }
    throw new Error("not refused");
  };
  const birth = instantOf(instants[0]);
  return {
    instants: instants.length,
    astrocartography: { step: 1, bodies: 10, lines: 4, mostVertices: acg, bound: bound(() => relocation.astrocartography(birth, { maxVertices: 1 })), defaultAllowance: relocation.DEFAULT_MAX_VERTICES },
    localSpace: { step: 1, bodies: 10, mostVertices: local, bound: bound(() => relocation.localSpace(birth, { origin: { latitude: 1, longitude: 2 }, maxVertices: 1 })), defaultAllowance: relocation.DEFAULT_MAX_VERTICES }
  };
}

/**
 * What an arcsecond of longitude is on the ground at the equator, for a reader's sense of scale: the lines are
 * computed on a sphere with no radius, and this takes the WGS84 equatorial radius, 6,378,137 m.
 */
function onTheGround(pack, astronomyEngine) {
  const metresPerArcsecond = (2 * Math.PI * 6_378_137) / 1_296_000;
  const upTo = (value) => Math.ceil(value * 100) / 100;
  return {
    about: "Metres on the equator, rounded up at the second decimal, for a longitude difference in arcseconds; equatorial radius 6,378,137 m (WGS84).",
    metresPerArcsecond: upTo(metresPerArcsecond),
    mcLineOnThePack: upTo(pack.largestArcsec.zenithLongitude * metresPerArcsecond),
    mcLineOnAstronomyEngine: upTo(astronomyEngine.largestArcsec.zenithLongitude * metresPerArcsecond)
  };
}

const onAstronomyEngine = sky();
const angles = relocated();
const vertices = work();
useDe440();
const onThePack = sky();
engine.setDefaultEphemeris("astronomy-engine");

console.log(
  JSON.stringify(
    {
      about: "Largest absolute differences of dist/relocation.js from independent references, arcseconds, rounded up at the sixth decimal. Written by docs/evidence/relocation-2026-12-14/tools/measure.mjs.",
      engineVersion: engine.ENGINE_VERSION,
      node: process.version,
      reference: { sky: "src/fixtures/relocation-reference.json (JPL Horizons DE441 places, ERFA 2.0.1 sidereal time and obliquity, 24 TT instants from 1851 to 2149)", angles: "conformance/vectors/L2-houses-angles.json (ERFA arbiters)" },
      tolerancesArcsec: Object.fromEntries(Object.entries(reference.tolerances).filter(([name]) => name.startsWith("sky")).map(([name, { value }]) => [name, value])),
      skyOnTheShippedDe440Pack: onThePack,
      skyOnAstronomyEngine: onAstronomyEngine,
      onTheGround: onTheGround(onThePack, onAstronomyEngine),
      relocatedChart: angles,
      vertices
    },
    null,
    2
  )
);
