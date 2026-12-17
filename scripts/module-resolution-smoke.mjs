import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import { LITE_NAMES, LITE_PARTS, checkLiteEntry, checkLiteNames, declaredNames } from "./lite-entry.mjs";
import { UNMARKED_SOURCE, assertNoBreaches, checkBuild } from "./pure-tables.mjs";
import { OPT_IN_SOURCE, checkRootIsolation, readModuleList, staticGraph } from "./root-isolation.mjs";

const engine = await import("@zodiacs/engine");
const core = await import("@zodiacs/engine/core");
const calc = await import("@zodiacs/engine/calc");
const crossings = await import("@zodiacs/engine/crossings");
const deltat = await import("@zodiacs/engine/deltat");
const geo = await import("@zodiacs/engine/geo");
const houses = await import("@zodiacs/engine/houses");
const receipt = await import("@zodiacs/engine/receipt");
const conventions = await import("@zodiacs/engine/conventions");
const techniques = await import("@zodiacs/engine/techniques");
const time = await import("@zodiacs/engine/time");
const timing = await import("@zodiacs/engine/timing");
const vedic = await import("@zodiacs/engine/vedic");
const window = await import("@zodiacs/engine/window");
const sky = await import("@zodiacs/engine/sky");
const internal = await import("@zodiacs/engine/internal");
const internalMath = await import("@zodiacs/engine/internal/math");
const lite = await import("@zodiacs/engine/lite");
const de440 = await import("@zodiacs/engine/de440");
const de440Pack = await import("@zodiacs/engine/de440/pack");
const minorBodies = await import("@zodiacs/engine/minor-bodies");
const relocation = await import("@zodiacs/engine/relocation");

// The checks below pin values and receipts written on astronomy-engine, and
// compare the root with the entries that compute on it (calc, window, sky).
// From 3.0.0 astronomy-engine is the package's default, set here all the
// same; the shipped DE440 pack has its own checks further down, which load
// it with useDe440() and set this back.
engine.setDefaultEphemeris("astronomy-engine");

for (const name of [
  "positions",
  "progressedInstant",
  "progressedBodies",
  "natalChart",
  "transits",
  "synastry",
  "moonPhase",
  "saturnReturn",
  "createAspectPolicy",
  "findConfiguredAspects",
  "chartDeclinations",
  "eclipticToEquatorial",
  "findDeclinationAspects"
]) {
  assert.equal(typeof engine[name], "function", `missing root export: ${name}`);
}

// The Vedic API is its own entry; none of it is in the root.
for (const name of [
  "ayanamsa",
  "userAyanamsa",
  "siderealLongitude",
  "declareSiderealLongitude",
  "siderealChart",
  "nakshatraOf",
  "vargaOf",
  "vargaSensitivity",
  "kpLordsOf",
  "vimshottariDasha",
  "dashaSubperiods",
  "vimshottariAt",
  "yoginiDasha",
  "ashtottariDasha"
]) {
  assert.equal(typeof vedic[name], "function", `missing vedic export: ${name}`);
  assert.equal(name in engine, false, `vedic leaked into root: ${name}`);
}
for (const name of ["AYANAMSAS", "NAKSHATRAS", "VARGAS", "VARGA_POINTS", "KP_SUBS", "YOGINIS", "DASHA_YEAR_DAYS"]) {
  assert.ok(Object.isFrozen(vedic[name]), `vedic ${name} must be frozen`);
  assert.equal(name in engine, false, `vedic leaked into root: ${name}`);
}
assert.equal(vedic.KP_SUBS.length, 249);
assert.equal(vedic.VARGA_POINTS.length, 13);

// The timing techniques are a separate entry point, absent from the root.
for (const name of [
  "annualProfection",
  "profectionAt",
  "profectionYear",
  "firdaria",
  "firdariaAt",
  "firdariaPeriods",
  "firdariaSequence",
  "releasingPeriods",
  "releasingAt",
  "zodiacalReleasing",
  "zodiacalReleasingAt",
  "solarArc",
  "solarArcDirections",
  "directLongitudes",
  "planetaryReturns"
]) {
  assert.equal(typeof timing[name], "function", `missing timing export: ${name}`);
  assert.equal(name in engine, false, `timing leaked into root: ${name}`);
}
for (const name of Object.keys(timing)) {
  assert.equal(name in engine, false, `timing leaked into root: ${name}`);
}

// Hellenistic timing: worked examples the unit tests pin, checked again
// through the built package (Valens IV.11; Birchfield's Table 2; Valens IV.10
// on the 255th day of Mercury's period, whose fourth level is Taurus until
// 5 hours before the day ends and Gemini after; Saunders's 42°20′ arc). See
// docs/evidence/timing-hellenistic-2026-09-28/README.md.
assert.deepEqual(timing.annualProfection("virgo", 34), {
  age: 34,
  origin: { point: null, lon: null, sign: "virgo" },
  sign: "cancer",
  ruler: "Moon",
  house: 11
});
assert.deepEqual(
  timing.firdariaPeriods("night", { variant: "bonatti" }).map((period) => period.endAge),
  [9, 20, 32, 39, 42, 44, 54, 62, 75]
);
assert.throws(() => timing.firdariaPeriods("night", { variant: "unknown" }), RangeError);
for (const [days, fourth] of [[1304.5, "taurus"], [1305, "gemini"]]) {
  assert.deepEqual(
    timing.releasingAt("pisces", "2000-01-01", new Date(Date.parse("2000-01-01") + days * 86_400_000)).periods.map((period) => period.sign),
    ["pisces", "gemini", "scorpio", fourth]
  );
}
// Saunders, "Solar Arc Directions" (1996), p. 3, Figure 1: Christopher Reeve (1952-2004), true SA 42°20′.
assert(Math.abs(timing.solarArc("1952-09-25T07:12:00Z", "1995-05-26T06:02:46Z").arc - (42 + 20 / 60)) < 1 / 60);
for (const name of ["TRADITIONAL_RULERS", "VALENS_MINOR_YEARS", "FIRDARIA_YEARS", "RELEASING_UNIT_DAYS", "PROFECTION_MONTH_CONVENTIONS"]) {
  assert.ok(Object.isFrozen(timing[name]), `${name} must be frozen`);
}

// The techniques moved from Zodiacs.org are a separate entry point, absent from the root.
for (const name of [
  "solarReturnInstant",
  "mostRecentSolarReturnInstant",
  "lunarReturnInstant",
  "solarReturn",
  "lunarReturn",
  "compositeMidpoints",
  "compositeAspects",
  "compositeChart",
  "davisonChart",
  "davisonPlace",
  "moonIngresses",
  "moonAspects",
  "voidOfCourseWindows",
  "voidOfCourseAt",
  "aspectPatterns",
  "chartAspectPatterns",
  "patternContainment",
  "dignityFor",
  "dignitiesFor",
  "hasClassicalDignities",
  "dignityRulersAt",
  "essentialDignities",
  "mutualReceptions",
  "moonSignCandidates",
  "moonSignsBetween"
]) {
  assert.equal(typeof techniques[name], "function", `missing techniques export: ${name}`);
}
for (const name of Object.keys(techniques)) {
  assert.equal(name in engine, false, `techniques leaked into root: ${name}`);
}
for (const name of ["VOID_BODIES", "VOID_OF_COURSE_CONVENTION", "PATTERN_BODIES", "EGYPTIAN_TERMS", "CHALDEAN_FACES", "TRIPLICITY_LORDS", "EVERY_ZONE_OFFSETS"]) {
  assert.ok(Object.isFrozen(techniques[name]), `techniques ${name} must be frozen`);
}
// Worked examples the unit tests pin, checked again through the built package:
// Lilly's three receptions (Christian Astrology, 1647, p. 112), a grand trine,
// the site's composite case, the every-time-zone span of a date, and the
// Egyptian terms of Aries (Tetrabiblos I.20). See docs/techniques.md.
assert.deepEqual(techniques.mutualReceptions([{ body: "Sun", lon: 15 }, { body: "Mars", lon: 135 }]), [
  { a: "Sun", b: "Mars", aReceivesB: ["domicile"], bReceivesA: ["domicile"] }
]);
assert.deepEqual(
  techniques.mutualReceptions([{ body: "Venus", lon: 10 }, { body: "Sun", lon: 40 }], { dignities: ["triplicity"], sect: "day" }),
  [{ a: "Sun", b: "Venus", aReceivesB: ["triplicity"], bReceivesA: ["triplicity"] }]
);
assert.deepEqual(
  techniques.mutualReceptions([{ body: "Venus", lon: 23.5 }, { body: "Mars", lon: 75.5 }], { dignities: ["term"] }).map((row) => row.aReceivesB),
  [["term"]]
);
assert.throws(() => techniques.mutualReceptions([], { dignities: ["triplicity"] }), RangeError);
const trine = [{ body: "Mercury", lon: 0 }, { body: "Venus", lon: 120 }, { body: "Mars", lon: 240 }];
assert.deepEqual(
  techniques.aspectPatterns(trine, [
    { a: "Mercury", b: "Venus", type: "trine", orb: 0 },
    { a: "Mercury", b: "Mars", type: "trine", orb: 0 },
    { a: "Venus", b: "Mars", type: "trine", orb: 0 }
  ]).patterns.map((pattern) => pattern.id),
  ["grand-trine:Mercury,Venus,Mars"]
);
assert.deepEqual(techniques.compositeMidpoints([{ body: "Sun", lon: 359 }], [{ body: "Sun", lon: 1 }]), [{ body: "Sun", lon: 0 }]);
const untimed = techniques.moonSignCandidates("2000-04-11");
assert.deepEqual([untimed.from.toISOString(), untimed.to.toISOString()], ["2000-04-10T10:00:00.000Z", "2000-04-12T11:59:59.999Z"]);
assert.deepEqual(techniques.EGYPTIAN_TERMS.aries, [["Jupiter", 6], ["Venus", 12], ["Mercury", 20], ["Mars", 25], ["Saturn", 30]]);
assert.equal(techniques.VOID_OF_COURSE_CONVENTION.name, "last-exact-ptolemaic-aspect-to-sign-exit");

// House positions, co-ascendants and speeds are their own entry, absent from the root.
assert.deepEqual(Object.keys(houses).sort(), ["SIDEREAL_RATE", "SIDEREAL_TIME_RATE", "coAscendants", "housePosition", "houseSpeeds"]);
for (const name of Object.keys(houses)) {
  assert.equal(name in engine, false, `houses leaked into root: ${name}`);
}
assert.equal(houses.SIDEREAL_TIME_RATE, 360.98564736629);
assert.equal(houses.SIDEREAL_RATE, houses.SIDEREAL_TIME_RATE);
{
  const input = { gastHours: 0.5, latitude: 55, longitude: 0, obliquity: 23.4392911 };
  const angles = engine.computeAngles(input);
  const cusps = engine.computeHouses("regiomontanus", input, angles).houses.cusps;
  cusps.forEach((cusp, index) => {
    const position = houses.housePosition("regiomontanus", input, { lon: cusp });
    assert(Math.abs(((position - 1 - index + 18) % 12) - 6) < 1e-9, `regiomontanus cusp ${index + 1} is not at its house`);
  });
  assert.equal(houses.coAscendants(input).equatorialAscendant, engine.eastPointOf(input));
  assert.equal(houses.houseSpeeds("placidus", input).cusps.length, 12);
}
// Planetary returns are in the timing entry: an invented chart's Jupiter,
// direct, retrograde and direct over its natal degree in 2037-38 (as JPL
// Horizons has it; src/timing/fixtures/planetary-returns-horizons.json).
{
  const jupiter = timing.planetaryReturns({ utc: "2025-10-26T23:39:00Z" }, "Jupiter", "2037-08-01", "2038-07-31");
  assert.equal(jupiter.status, "complete");
  assert.deepEqual(jupiter.returns.map((row) => [row.retrograde, row.pass]), [[false, 1], [true, 1], [false, 1]]);
}
// Rise, set, transits and planetary hours are their own entry, absent from the
// root. A worked example the unit tests pin is checked again through the built
// package (docs/sky.md).
for (const name of ["skyEvents", "skyEventsOn", "planetaryHours", "planetaryHourAt"]) {
  assert.equal(typeof sky[name], "function", `missing sky export: ${name}`);
  assert.equal(name in engine, false, `sky leaked into root: ${name}`);
}
for (const name of ["PLANETARY_DAY_RULERS", "SKY_RADII_KM"]) assert.ok(Object.isFrozen(sky[name]), `${name} must be frozen`);
assert.equal(sky.CHALDEAN_ORDER, timing.CHALDEAN_ORDER, "one Chaldean order for the sky and timing entries");
{
  // Heindel (1919): latitude 40, a Thursday in December, Mars from 1:32 to 2:18 P.M.
  const { hour } = sky.planetaryHourAt({ latitude: 40, longitude: -75 }, "2025-12-18T19:00:00Z", { utcOffsetMinutes: -300 });
  assert.equal(hour.ruler, "Mars");
  assert.ok(Math.abs(hour.start.getTime() - Date.parse("2025-12-18T18:32:00Z")) <= 300_000);
}

for (const name of [
  "createNatalEnvelope",
  "parseNatalEnvelope",
  "serializeNatalEnvelope",
  "natalReplayInput",
  "redactNatalEnvelope"
]) {
  assert.equal(typeof receipt[name], "function", `missing receipt export: ${name}`);
  assert.equal(name in engine, false, `receipt leaked into root: ${name}`);
}

// The conventions entry names the registry's ids, which a natal receipt carries.
for (const name of ["conventionId", "parseConventionId", "conventionAddress", "natalConventionIds"]) {
  assert.equal(typeof conventions[name], "function", `missing conventions export: ${name}`);
  assert.equal(name in engine, false, `conventions leaked into root: ${name}`);
}
assert.equal(conventions.CONVENTIONS_REGISTRY, "https://zodiacs.org/developers/conventions/");
{
  const envelope = receipt.createNatalEnvelope(
    engine.natalChart({ utc: "2000-01-01T12:00:00Z", latitude: 51.5, longitude: -0.1, houseSystem: "placidus" })
  );
  assert.deepEqual(envelope.receipt.conventionIds, conventions.natalConventionIds(envelope));
  for (const id of ["zodiac:tropical", "house:placidus", "time-basis:iers"]) assert(envelope.receipt.conventionIds.includes(id), id);
  assert.deepEqual(envelope.requiredFeatures, ["convention-ids"]);
}

// One crossing solver: the root entry re-exports the crossings entry's
// functions, and the ephemeris-bound wrappers stay in the root.
for (const name of ["findLongitudeCrossingsWith", "searchLongitudeCrossingsWith"]) {
  assert.equal(typeof crossings[name], "function", `missing crossings export: ${name}`);
  assert.equal(engine[name], crossings[name], `root and crossings entry disagree: ${name}`);
}
for (const name of ["findLongitudeCrossings", "searchLongitudeCrossings"]) {
  assert.equal(typeof engine[name], "function", `missing root export: ${name}`);
  assert.equal(name in crossings, false, `ephemeris-bound solver in the crossings entry: ${name}`);
}

// The ΔT model is one module: the root re-exports the dependency-free entry.
for (const name of ["deltaT", "deltaTAt", "DELTA_T_MODEL", "DELTA_T_TABLE"]) {
  assert.ok(name in deltat, `missing deltat export: ${name}`);
  assert.equal(engine[name], deltat[name], `root and deltat entry disagree: ${name}`);
}
assert.ok(Object.isFrozen(deltat.DELTA_T_TABLE), "the ΔT table must be frozen");

// The spans: REFERENCE_SPAN is where positions were compared, EPHEMERIS_SPAN
// where astronomy-engine can evaluate at all; outside it every calculation refuses.
assert.ok(Object.isFrozen(engine.REFERENCE_SPAN) && Object.isFrozen(engine.EPHEMERIS_SPAN), "the spans must be frozen");
assert.deepEqual(engine.EPHEMERIS_SPAN.daysFromJ2000, { from: -730000, to: 730000 });
assert.throws(() => engine.positions("4000-01-01"), (error) => error instanceof RangeError && /outside the ephemeris span/u.test(error.message));
assert.equal(engine.SUN_BOUND_LATITUDE, 0.001);
assert.equal("chartBodyDeclinations" in engine, false, "the chart-only declination helper leaked into the root entry");

// The time entry gives the clock and the frame of date the root's charts are
// computed on, without the ephemeris: its own names, none of them the root's
// but the span and the model name, which are the root's own values.
assert.deepEqual(Object.keys(time), [
  "DELTA_T_IERS_MODEL", "EPHEMERIS_SPAN", "TIME_SCALE_NAMES", "eclipticFrame", "eclipticOfDate", "elapsedDays", "meanEcliptic", "tilt", "timeBands",
  "timeBasis"
], "the time entry's runtime exports changed");
for (const name of Object.keys(time)) {
  if (name === "EPHEMERIS_SPAN" || name === "DELTA_T_IERS_MODEL") assert.equal(time[name], engine[name], `root and time entry disagree: ${name}`);
  else assert.equal(name in engine, false, `time leaked into root: ${name}`);
}
assert.ok(Object.isFrozen(time.TIME_SCALE_NAMES), "TIME_SCALE_NAMES must be frozen");
assert.deepEqual(time.TIME_SCALE_NAMES, ["utc", "ut1", "tt"]);
{
  // 2017-01-01, the day of the last leap second: TAI - UTC is 37 s from 0h UTC and 36 s a millisecond before.
  const at = Date.UTC(2017, 0, 1);
  const basis = time.timeBasis(at);
  assert.equal(basis.timeScale.leapSeconds.taiMinusUtc, 37);
  assert.equal(time.timeBasis(at - 1).timeScale.leapSeconds.taiMinusUtc, 36);
  const chart = engine.natalChart({ utc: new Date(at), timeKnown: false });
  assert.deepEqual([basis.deltaT, basis.timeScale], [chart.deltaT, chart.timeScale], "the time entry's basis differs from the chart's");
  const frame = time.eclipticFrame(basis.ttDays);
  assert.ok(Object.isFrozen(frame) && Object.isFrozen(frame.rows) && Object.isFrozen(frame.tilt), "the time entry's frame must be a frozen copy");
  assert.throws(() => time.timeBasis(Number.NaN), RangeError);
  // The bands of the time basis: on UTC input on the IERS basis TT is exact and UT1 carries UT1 - UTC's band.
  assert.deepEqual(time.timeBands(basis), { tt: 0, ut1: basis.timeScale.ut1MinusUtc.sigma });
  assert.deepEqual(time.timeBands(chart), time.timeBands(basis));
  assert.throws(() => time.timeBands({ deltaT: basis.deltaT }), RangeError);
}

// The lite entry: the root's declinations and the techniques entry's
// composite and dignities, each part built into a file that imports nothing
// (scripts/build-lite.mjs), and the sect under a named convention. Its names
// are the 51 of scripts/lite-entry.mjs (L8 of
// docs/evidence/1.1.0-rc.2-20261102/lite/PREREGISTRATION.md), none lost to
// two parts exporting it. Its functions and tables are copies: equal values,
// never the same objects (L5). The sect names are its own.
{
  const parts = {};
  for (const part of LITE_PARTS) parts[part] = Object.keys(await import(new URL(`../dist/lite-${part}.js`, import.meta.url).href));
  checkLiteNames({ runtime: Object.keys(lite), parts, declared: declaredNames(fileURLToPath(new URL("../dist/lite.d.ts", import.meta.url))) });
  for (const [part, home] of [["declinations", engine], ["composite", techniques], ["dignities", techniques]]) {
    for (const name of LITE_NAMES[part].values) {
      assert.equal(typeof lite[name], typeof home[name], `the lite entry's ${name} is not its home entry's kind of value`);
      if (typeof lite[name] === "function" || typeof lite[name] === "object") assert.notEqual(lite[name], home[name], `the lite entry shares ${name}`);
      if (typeof lite[name] !== "function") assert.deepEqual(lite[name], home[name], `the lite entry's ${name} differs from its home entry's`);
    }
  }
  for (const name of LITE_NAMES.sect.values) {
    assert.equal(name in engine || name in techniques, false, `the lite entry's ${name} is in the root or the techniques entry`);
  }
  for (const name of ["SECT_CONVENTIONS", "DIURNAL_PLANETS", "NOCTURNAL_PLANETS", "EGYPTIAN_TERMS", "TRIPLICITY_LORDS", "DEFAULT_DECLINATION_ORB_POLICY"]) {
    assert.ok(Object.isFrozen(lite[name]), `lite ${name} must be frozen`);
  }
  // The same answers as the entries they are copied from, and the same refusals.
  const bodies = [{ body: "Sun", lon: 89.5, lat: 0 }, { body: "Moon", lon: 271, lat: 4.9 }, { body: "Mars", lon: 95, lat: 1.2 }, { body: "Pluto", lon: 300, lat: -11 }];
  assert.deepEqual(lite.declinationsForBodies(bodies, 23.4392911), engine.declinationsForBodies(bodies, 23.4392911));
  assert.deepEqual(lite.findDeclinationAspects(bodies, 23.44, { orb: 2, luminaryOrb: 3 }), engine.findDeclinationAspects(bodies, 23.44, { orb: 2, luminaryOrb: 3 }));
  const first = [{ body: "Sun", lon: 359 }, { body: "Moon", lon: 10 }, { body: "Venus", lon: 100 }];
  const second = [{ body: "Sun", lon: 1 }, { body: "Moon", lon: 190 }, { body: "Venus", lon: 222 }];
  assert.deepEqual(lite.compositeAspects(lite.compositeMidpoints(first, second)), techniques.compositeAspects(techniques.compositeMidpoints(first, second)));
  assert.deepEqual(lite.mutualReceptions([{ body: "Sun", lon: 15 }, { body: "Mars", lon: 135 }]), techniques.mutualReceptions([{ body: "Sun", lon: 15 }, { body: "Mars", lon: 135 }]));
  assert.deepEqual(lite.essentialDignities("Mars", 10, "day"), techniques.essentialDignities("Mars", 10, "day"));
  for (const [ascendant, sun] of [[100, 100], [100, 280], [17.25, 3], [300, 10]]) {
    assert.equal(lite.sectReading({ convention: "ecliptic", ascendant, sunLon: sun }).sect, engine.sectOf(ascendant, sun), "the ecliptic convention differs from sectOf");
  }
  assert.equal(lite.sectReading({ convention: "altitude", sunAltitude: -0, sunLon: 0 }).sect, "day");
  for (const [run, again] of [
    [() => lite.findDeclinationAspects([{ body: "Sun", lon: 0, lat: 0 }, { body: "Sun", lon: 1, lat: 0 }], 23.44), () => engine.findDeclinationAspects([{ body: "Sun", lon: 0, lat: 0 }, { body: "Sun", lon: 1, lat: 0 }], 23.44)],
    [() => lite.compositeMidpoints([{ body: "Chiron", lon: 0 }], []), () => techniques.compositeMidpoints([{ body: "Chiron", lon: 0 }], [])],
    [() => lite.dignityFor("Sun", "Leo"), () => techniques.dignityFor("Sun", "Leo")]
  ]) {
    assert.throws(run, RangeError);
    assert.throws(again, RangeError);
  }
  assert.throws(() => lite.sectReading({ sunAltitude: 1, sunLon: 0 }), RangeError);
}

assert.equal(engine.PROGRESSION_DAYS_PER_YEAR, 365.2422);
assert.equal(engine.progressedInstant("2019-12-31", "2020-12-30T05:48:46.080Z").toISOString(), "2020-01-01T00:00:00.000Z");
assert.deepEqual(engine.progressedBodies("2019-12-31", "2020-12-30T05:48:46.080Z"), engine.positions("2020-01-01"));

for (const name of [
  "resolveLocalToUtc",
  "resolveLocalBirth",
  "resolveBirth",
  "prepareLocalTime",
  "offsetAt",
  "zoneOffsetAt",
  "createGeoNamesClient",
  "calendarNote",
  "gregorianAdoption",
  "julianToGregorian",
  "gregorianToJulian",
  "julianDayNumber",
  "dateOfJulianDayNumber",
  "localMeanTimeOffset"
]) {
  assert.equal(typeof geo[name], "function", `missing geo export: ${name}`);
  assert.equal(name in engine, false, `geo leaked into the core entry: ${name}`);
}
assert.equal(geo.TZDB.version, "2026f");
assert.equal(geo.GREGORIAN_ADOPTION.length, 18);
assert.deepEqual(geo.gregorianAdoption("NL"), {
  code: "NL", country: "Netherlands", region: "Holland", firstGregorian: "1583-01-01", lastJulian: "1582-12-21",
  sources: ["tzdb"], note: geo.gregorianAdoption("NL").note
});
assert.deepEqual(Object.keys(geo.GREGORIAN_ADOPTION_SOURCES), ["tzdb", "grotefend-1891", "grotefend-1898"]);
assert.equal(
  geo.resolveLocalToUtc("1917-10-25", "12:00", "Etc/GMT-3", { calendar: "julian" }).utc.toISOString(),
  "1917-11-07T09:00:00.000Z"
);
await geo.prepareLocalTime("1947-07-01", "Europe/Stockholm");
assert.equal(geo.resolveLocalToUtc("1947-07-01", "12:00", "Europe/Stockholm").offsetMinutes, 60);

// The uniform calculation API is its own entry point: the root neither
// re-exports it nor loads its code (checked on the build graph below).
for (const name of ["calc", "houses", "events", "chart"]) {
  assert.equal(typeof calc[name], "function", `missing calc export: ${name}`);
  assert.equal(name in engine, false, `calc leaked into root: ${name}`);
}
const sun = calc.calc({ body: "Sun", time: "2020-01-01" });
assert.equal(sun.status, "ok");
assert.equal(sun.lon, engine.positions("2020-01-01")[0].lon);
// The sidereal zodiac: the Vedic entry's sidereal longitude, to the bit.
const siderealMoon = calc.calc({ body: "Moon", time: "2020-01-01", zodiac: { sidereal: "lahiri" } });
assert.equal(siderealMoon.status, "ok");
assert.equal(
  siderealMoon.lon,
  vedic.siderealLongitude(engine.positions("2020-01-01")[1].lon, vedic.ayanamsa("lahiri", "2020-01-01")).lon
);

// Birth-time windows are their own entry, so the root entry does not grow.
assert.equal(typeof window.birthWindow, "function", "missing window export: birthWindow");
assert.equal(window.WINDOW_VERIFICATION, "sampled at one-second resolution");
assert.ok(Object.isFrozen(window.WINDOW_RATE_BOUNDS), "window rate bounds must be frozen");
assert.equal(new window.WindowBudgetError().name, "WindowBudgetError");
for (const name of ["birthWindow", "WINDOW_RATE_BOUNDS", "WINDOW_VERIFICATION", "MAX_WINDOW_MS", "WindowBudgetError"]) {
  assert.equal(name in engine, false, `window leaked into the root entry: ${name}`);
}

for (const name of ["bodyLongitude", "longitudeSpeed", "computeBodies", "computeChart"]) {
  assert.equal(typeof internal[name], "function", `missing internal site export: ${name}`);
}
assert.equal(typeof internalMath.computeAngles, "function");
assert.equal(typeof internalMath.findAspects, "function");
const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
assert.equal(engine.ENGINE_VERSION, manifest.version);
assert.equal(internalMath.ENGINE_VERSION, manifest.version);
assert.equal("computeChart" in internalMath, false, "ephemeris leaked into internal math entry");

// The optional codec must remain a browser-safe data boundary, and the
// crossing solver must stay free of the ephemeris. Inspect the controlled ESM
// build graph, including shared chunks, without importing the root's graph as
// evidence that each entry is isolated.
function checkSelfContained(entry, allowed = []) {
  const visited = new Set();
  const visit = (url) => {
    if (visited.has(url.href)) return;
    visited.add(url.href);
    assert(!/\/tzdb-[^/]*$/u.test(url.pathname), `zone-history shard in the static ${entry} graph`);
    const code = readFileSync(url, "utf8");
    assert(!/\bimport\s*\(/u.test(code), `dynamic import in ${entry} build`);
    for (const match of code.matchAll(/\b(?:from\s*|import\s*)["']([^"']+)["']/gu)) {
      const specifier = match[1];
      if (allowed.includes(specifier)) continue;
      assert(specifier.startsWith("./"), `external dependency in ${entry} build: ${specifier}`);
      const dependency = new URL(specifier, url);
      assert(dependency.href.startsWith(new URL("../dist/", import.meta.url).href));
      visit(dependency);
    }
  };
  visit(new URL(`../dist/${entry}.js`, import.meta.url));
}
checkSelfContained("receipt");
checkSelfContained("conventions");
// The houses entry is one file: it imports nothing, the root's modules included.
checkSelfContained("houses-extra");
assert(!/^(?:import|export)\s[^;]*?\bfrom\s*["']/mu.test(readFileSync(new URL("../dist/houses-extra.js", import.meta.url), "utf8")),
  "the houses entry imports a module");
checkSelfContained("crossings");
checkSelfContained("deltat");
// The time entry loads no ephemeris: its graph has no external import at all.
checkSelfContained("time");
// Nor does the lite entry: dist/lite.js and its four parts, which import nothing.
checkSelfContained("lite");
// The DE440 entry reads the caller's pack: no ephemeris package, nothing lazy.
checkSelfContained("de440");
for (const name of ["openDe440Pack", "openDe440PackSync", "De440Error", "REDUCED_BODIES", "BARYCENTRE_NOT_CENTRE", "DE440_EPHEMERIS_NAME"]) {
  assert.ok(name in de440, `@zodiacs/engine/de440 exports ${name}`);
}
// The entry that ships the pack: ./de440's graph, the default setting the
// root reads (src/ephemeris-default.ts) and its own file, which holds the
// pack; no ephemeris package, nothing lazy, nothing fetched. It opens as a
// source that names the pack by its SHA-256.
checkSelfContained("de440-pack");
for (const name of ["DE440_PACK", "de440PackBytes", "openShippedDe440Pack", "shippedDe440Source", "useDe440"]) {
  assert.ok(name in de440Pack, `@zodiacs/engine/de440/pack exports ${name}`);
}
assert.equal(de440Pack.de440PackBytes().byteLength, de440Pack.DE440_PACK.bytes, "the shipped pack is the size its description gives");
assert.deepEqual((await de440Pack.openShippedDe440Pack()).ephemeris, { name: de440.DE440_EPHEMERIS_NAME, version: de440Pack.DE440_PACK.sha256 },
  "the shipped pack opens as a DE440 source that names it");
assert.equal(typeof engine.withEphemeris, "function", "the root exports withEphemeris");
assert.equal(de440Pack.shippedDe440Source(), await de440Pack.openShippedDe440Pack(), "the pack entry gives one source, with or without a promise");
for (const name of ["defaultEphemeris", "setDefaultEphemeris"]) assert.equal(typeof engine[name], "function", `the root exports ${name}`);
// The default source (3.0.0): astronomy-engine, with no pack loaded; the
// root's graph holds none of the pack (checked on the build below). Opening
// the pack above did not make it the default. setDefaultEphemeris("de440")
// before useDe440() computes on astronomy-engine and flags each result, never
// silently; useDe440() loads the shipped pack and makes it the default of the
// root and of each entry point that shares its ephemeris, the calc entry's
// among them, and returns the one source at every call.
{
  const first = engine.defaultEphemeris();
  assert.equal(first.name, "astronomy-engine", "the root's default source is astronomy-engine");
  assert.equal(first.de440.opened, false, "the root opens no pack before useDe440()");
  assert.match(first.de440.error, /useDe440\(\) from @zodiacs\/engine\/de440\/pack/u, "defaultEphemeris() says how to load the pack");
  const plain = engine.natalChart({ utc: "2000-01-01T12:00:00Z", timeKnown: false });
  assert.deepEqual(plain.ephemeris, { ...engine.EPHEMERIS }, "a plain chart names astronomy-engine");
  assert(!plain.flags.includes("de440-unavailable") && plain.bodies.every((row) => !("fallback" in row)), "the package's default is not flagged as a fallback");
  engine.setDefaultEphemeris("de440");
  const unloaded = engine.natalChart({ utc: "2000-01-01T12:00:00Z", timeKnown: false });
  assert.deepEqual(unloaded.ephemeris, { ...engine.EPHEMERIS }, 'setDefaultEphemeris("de440") before useDe440() computes on astronomy-engine');
  assert.equal(unloaded.flags.at(-1), "de440-unavailable", 'setDefaultEphemeris("de440") before useDe440() flags each chart');
  assert.equal(calc.calc({ body: "Sun", time: "2000-01-01" }).flags.at(-1), "de440-unavailable", "and each calc() result, which follows the root's setting");
  const source = de440Pack.useDe440();
  assert.equal(source, de440Pack.shippedDe440Source(), "useDe440() returns the shipped source");
  assert.equal(de440Pack.useDe440(), source, "useDe440() gives the same source at every call");
  assert.deepEqual(engine.defaultEphemeris().de440.version, de440Pack.DE440_PACK.sha256, "after useDe440() the root's default source is the shipped pack");
  assert.deepEqual(engine.natalChart({ utc: "2000-01-01T12:00:00Z", timeKnown: false }).ephemeris,
    { name: de440.DE440_EPHEMERIS_NAME, version: de440Pack.DE440_PACK.sha256 }, "after useDe440() a plain chart names the shipped pack");
  assert.deepEqual(calc.calc({ body: "Sun", time: "2000-01-01" }).receipt.engine.ephemeris,
    { name: de440.DE440_EPHEMERIS_NAME, version: de440Pack.DE440_PACK.sha256 }, "after useDe440() calc() computes on the shipped pack too");
}
// Never a silent fallback (1.1.0-rc.10): outside the pack's years a plain chart
// names astronomy-engine and carries the flag; after the caller's own choice of
// astronomy-engine it names it and carries no fallback flag.
{
  const outside = engine.natalChart({ utc: "1700-01-01T12:00:00Z", timeKnown: false });
  assert.deepEqual(outside.ephemeris, { ...engine.EPHEMERIS }, "a plain chart outside the pack's years names astronomy-engine");
  assert.equal(outside.flags.at(-1), "outside-de440-span", "a plain chart outside the pack's years is flagged as a fallback");
  assert(outside.bodies.every((row) => row.ephemeris === "astronomy-engine" && row.fallback === "outside-de440-span"), "and so is each of its bodies");
  const inside = engine.natalChart({ utc: "2000-01-01T12:00:00Z", timeKnown: false });
  assert(!inside.flags.includes("outside-de440-span") && !inside.flags.includes("de440-unavailable"), "a plain chart on the pack carries no fallback flag");
  engine.setDefaultEphemeris("astronomy-engine");
  const chosen = engine.natalChart({ utc: "2000-01-01T12:00:00Z", timeKnown: false });
  assert.deepEqual(chosen.ephemeris, { ...engine.EPHEMERIS }, 'after setDefaultEphemeris("astronomy-engine") a plain chart names astronomy-engine');
  assert(!chosen.flags.includes("de440-unavailable") && chosen.bodies.every((row) => !("fallback" in row)), "the caller's own choice is not flagged as a fallback");
  // Once useDe440() has loaded the pack, setDefaultEphemeris("de440") returns to it.
  engine.setDefaultEphemeris("de440");
  assert.equal(engine.natalChart({ utc: "2000-01-01T12:00:00Z", timeKnown: false }).ephemeris.name, de440.DE440_EPHEMERIS_NAME,
    'setDefaultEphemeris("de440") after useDe440() computes on the pack again');
  engine.setDefaultEphemeris("astronomy-engine");
}
// The root entry reaches no zone history and loads nothing lazily; its one
// dependency is the ephemeris. (Until ZOD-292 these checks called the root
// "the core"; @zodiacs/engine/core is now an entry of its own.)
checkSelfContained("index", ["astronomy-engine"]);

// The root imports no subpath: no module of an opt-in entry (timing, Vedic,
// geo, calc, window, techniques, houses, sky, time, lite, and from 3.0.0
// again the DE440 reader and the shipped pack, which were the root's own from
// 1.1.0-rc.9 to 2.1.0), and no zone history, is in its static graph
// (OPT_IN_SOURCE in scripts/root-isolation.mjs).
// That script reads the graph from the build's own module list
// (dist/metafile-esm.json and dist/metafile-lite.json, which `npm run build`
// writes, read as one, and which must match dist/ byte for byte) and from
// every `// src/...` marker the build writes, whatever the extension.
const distUrl = new URL("../dist/", import.meta.url);
const readBuilt = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const metafile = readModuleList(distUrl);
const builtFiles = readdirSync(distUrl).filter((name) => name.endsWith(".js")).map((name) => `dist/${name}`);
const root = checkRootIsolation({ metafile, files: builtFiles, read: readBuilt });
for (const reading of [root.sources, root.held, root.marked]) {
  assert(reading.includes("src/api.ts") && reading.includes("src/ephemeris.ts"), "the build no longer lists or marks its modules' sources");
  // The conventions entry and the ids the receipt codec shares with it are not the root's.
  assert(!reading.some((source) => /^src\/convention(?:s|-ids)\.ts$/u.test(source)), "the root reaches the conventions entry");
}
// The conventions entry loads its own two modules and nothing else.
{
  const graph = staticGraph({ metafile, read: readBuilt, entryOutput: "dist/conventions.js", entrySource: "src/conventions.ts" });
  for (const reading of [graph.sources, graph.held, graph.marked]) {
    assert.deepEqual([...new Set(reading)].sort(), ["src/convention-ids.ts", "src/conventions.ts"], "the conventions entry reaches another module");
  }
}
// The lite entry's files, read four ways (scripts/lite-entry.mjs, L1 to L3):
// dist/lite.js imports its four parts and nothing else, and the parts import
// nothing; no file holds a dynamic import or a string that comes only with
// the ephemeris; and the entry holds its pinned source modules and no other.
const liteGraph = checkLiteEntry({ metafile, files: builtFiles, read: readBuilt });
// L4: the lite entry loads in a Node that cannot load astronomy-engine
// (scripts/refuse-ephemeris.mjs), with every export defined; the root, the
// control, fails there with the hook's error.
{
  const probe = (specifier) => spawnSync(process.execPath, [
    "--import", new URL("./refuse-ephemeris.mjs", import.meta.url).href, "--input-type=module", "-e",
    `const entry = await import(${JSON.stringify(specifier)}); console.log(JSON.stringify(Object.keys(entry).filter((name) => entry[name] !== undefined)));`
  ], { cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8" });
  const loaded = probe("@zodiacs/engine/lite");
  assert.equal(loaded.status, 0, `the lite entry does not load without astronomy-engine: ${loaded.stderr}`);
  assert.deepEqual(JSON.parse(loaded.stdout), Object.keys(lite), "the lite entry loaded without astronomy-engine leaves an export undefined");
  const refused = probe("@zodiacs/engine");
  assert.notEqual(refused.status, 0, "the root entry loaded where astronomy-engine is refused: the refusing hook does not work");
  assert.match(refused.stderr, /refuse-ephemeris: astronomy-engine may not be loaded/u, "the root entry failed, but not with the refusing hook's error");
}
// The time entry's graph, read both ways, holds its own file, the time basis,
// the ΔT model, the spans, the nutation and the frame of date, with the two
// modules they import (src/houses.ts, src/signs.ts), and the bands of the time
// basis (src/time-bands.ts), and nothing else: no module that imports
// astronomy-engine, and of the opt-in modules only its own.
{
  const graph = staticGraph({ metafile, read: readBuilt, entryOutput: "dist/time.js", entrySource: "src/time.ts" });
  const own = [
    "src/deltat.ts", "src/frame.ts", "src/houses.ts", "src/nutation.ts", "src/reference-span.ts", "src/signs.ts",
    "src/time-bands.ts", "src/time-scale-data.ts", "src/time-scale.ts", "src/time.ts"
  ];
  assert.deepEqual(graph.sources, own, "the time entry's source graph changed");
  for (const source of new Set([...graph.held, ...graph.marked])) {
    assert(own.includes(source), `the time entry's graph holds ${source}`);
    assert(!(metafile.inputs[source]?.imports ?? []).some((edge) => edge.path === "astronomy-engine"),
      `the time entry's graph holds ${source}, which imports astronomy-engine`);
    assert(!OPT_IN_SOURCE.test(source) || /^src\/time(?:-bands)?\.ts$/u.test(source), `the time entry's graph holds ${source}, an opt-in entry's module`);
  }
}

// The core entry: from 3.0.0 the root under its 2.x name (src/core.ts
// re-exports src/index.ts), built by tsup with the other entry points. It
// exports the root's names, each the very object the root exports, so it
// shares the root's module state (the default source, withEphemeris,
// useDe440()); its static graph, read both ways, is the root's with
// dist/core.js and src/core.ts in place of dist/index.js and nothing added,
// so it holds no DE440 file either. Its verdicts on the conformance suite's
// 240 position vectors are those committed for the engine on
// astronomy-engine (48 pass).
{
  assert.deepEqual(Object.keys(core).sort(), Object.keys(engine).sort(), "the core entry exports other names than the root");
  for (const name of Object.keys(engine)) assert.equal(core[name], engine[name], `the core entry's ${name} is not the root's`);
  checkSelfContained("core", ["astronomy-engine"]);
  const graph = staticGraph({ metafile, read: readBuilt, entryOutput: "dist/core.js", entrySource: "src/core.ts" });
  const besideRoot = (reading) => reading.filter((entry) => entry !== "dist/index.js");
  assert.deepEqual(besideRoot(graph.outputs), besideRoot(root.outputs.map((file) => (file === "dist/index.js" ? "dist/core.js" : file))).sort(),
    "the core entry loads other files than the root's");
  assert.deepEqual(graph.sources, [...root.sources, "src/core.ts"].sort(), "the core entry's source graph is not the root's and src/core.ts");
  assert.deepEqual(graph.held, [...root.held, "src/core.ts"].sort(), "dist/core.js and its chunks hold other modules than the root's and src/core.ts");
  // src/core.ts only re-exports, so it leaves no code to mark.
  assert.deepEqual(graph.marked, root.marked, "dist/core.js and its chunks mark other modules than the root's");
  for (const source of graph.sources) {
    assert(!OPT_IN_SOURCE.test(source) || source === "src/core.ts", `the core entry reaches ${source}, an opt-in entry's module`);
  }
  engine.setDefaultEphemeris("astronomy-engine");
  const chart = core.natalChart({ utc: "1987-06-15T03:21:00Z", latitude: 51.5, longitude: -0.1, houseSystem: "placidus" });
  assert.deepEqual(chart.ephemeris, { ...engine.EPHEMERIS }, "a chart from the core entry names astronomy-engine");
  assert(!chart.flags.includes("de440-unavailable") && !chart.flags.includes("outside-de440-span"), "a chart from the core entry is not flagged as a fallback");
  const conformance = spawnSync(process.execPath, [
    "conformance/harness/run.mjs", "--adapter", `"${process.execPath}" conformance/adapters/zodiacs-engine.mjs --entry core`,
    "--levels", "L1", "--check", "conformance/results/zodiacs-engine-astronomy-engine.json"
  ], { cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8" });
  assert.equal(conformance.status, 0, `the core entry's L1 verdicts differ from those committed for the engine on astronomy-engine: ${conformance.stderr}`);
  assert.match(conformance.stdout, /^ {2}L1: 48 pass, 192 fail, 0 unsupported, 0 error \(of 240\)$/mu, "the core entry does not pass 48 of the 240 position vectors");
}

// The build keeps what lets a bundler leave out a table nothing reads
// (scripts/pure-tables.mjs), module by module as the markers above attribute
// its code.
assertNoBreaches(checkBuild({ files: builtFiles, read: readBuilt }), "dist/");
// The check leaves out the modules UNMARKED_SOURCE names because only ./calc
// and ./vedic reach them through their static imports: no other entry point's
// static graph, read both ways, holds one. (A dynamic import is not read.)
const exportsMap = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).exports;
for (const [subpath, target] of Object.entries(exportsMap)) {
  if (subpath === "./calc" || subpath === "./vedic") continue;
  const entry = /^\.\/dist\/([a-z0-9-]+)\.js$/u.exec(target.default)[1];
  const graph = staticGraph({ metafile, read: readBuilt, entryOutput: `dist/${entry}.js`, entrySource: `src/${entry}.ts` });
  for (const source of new Set([...graph.sources, ...graph.held, ...graph.marked])) {
    assert(!UNMARKED_SOURCE.test(source), `${subpath} reaches ${source}, which the table check leaves out because only ./calc and ./vedic reach it`);
  }
}
// The shipped pack's data, src/de440/pack-data.ts, is in the static graph of
// ./de440/pack alone, read both ways (from 3.0.0; from 1.1.0-rc.9 to 2.1.0 the
// root's graph held it, and so did every graph that loads the root's
// ephemeris).
for (const [subpath, target] of Object.entries(exportsMap)) {
  const entry = /^\.\/dist\/([a-z0-9-]+)\.js$/u.exec(target.default)[1];
  const graph = staticGraph({ metafile, read: readBuilt, entryOutput: `dist/${entry}.js`, entrySource: `src/${entry}.ts` });
  const holds = [graph.sources, graph.held, graph.marked].map((reading) => reading.includes("src/de440/pack-data.ts"));
  assert.deepEqual(holds, Array(3).fill(subpath === "./de440/pack"), `${subpath}'s graph ${subpath === "./de440/pack" ? "does not hold" : "holds"} the shipped pack's data`);
}
for (const [entry, own] of [
  ["timing", /^src\/timing\//u],
  ["vedic", /^src\/vedic\//u],
  ["geo", /^src\/geo\//u],
  ["calc", /^src\/calc-[a-z]+\.ts$/u],
  ["window", /^src\/window-ranges\.ts$/u],
  ["techniques", /^src\/techniques\//u],
  ["houses-extra", /^src\/houses-extra\.ts$/u],
  ["time", /^src\/time\.ts$/u],
  // The modules under src/lite/ only re-export, so they leave no code to mark;
  // src/sect.ts, which only the lite entry loads, is its own and marked.
  ["lite", /^src\/(?:lite\/|sect\.ts$)/u],
  ["sky", /^src\/sky\//u]
]) {
  const graph = staticGraph({ metafile, read: readBuilt, entryOutput: `dist/${entry}.js`, entrySource: `src/${entry}.ts` });
  for (const reading of [graph.sources, graph.held, graph.marked]) {
    assert(reading.some((source) => own.test(source)), `the ${entry} entry's own modules are not listed or marked`);
  }
}

// The minor-bodies entry (from 3.0.0): its graph, read both ways, holds its
// own modules, the five tables among them, and of the opt-in modules only its
// own: no DE440 file, no root ephemeris; it imports astronomy-engine and
// nothing lazy. A position follows the root's default source: astronomy-engine,
// then the shipped pack after useDe440().
{
  checkSelfContained("minor-bodies", ["astronomy-engine"]);
  for (const name of [
    "MINOR_BODIES", "MINOR_BODIES_PROVENANCE", "MINOR_BODIES_SPAN", "MINOR_BODY_NAMES", "MINOR_BODY_SPEED_STEP_DAYS",
    "ceres", "chiron", "juno", "minorBodyPosition", "minorBodyPositions", "pallas", "vesta"
  ]) {
    assert.ok(name in minorBodies, `@zodiacs/engine/minor-bodies exports ${name}`);
  }
  const graph = staticGraph({ metafile, read: readBuilt, entryOutput: "dist/minor-bodies.js", entrySource: "src/minor-bodies.ts" });
  for (const reading of [graph.sources, graph.held, graph.marked]) {
    assert(reading.includes("src/minor-bodies/pack-data.ts") && reading.includes("src/minor-bodies/reduce.ts"), "the minor-bodies entry's own modules are not listed or marked");
    for (const source of reading) {
      assert(!OPT_IN_SOURCE.test(source) || /^src\/minor-bodies(?:\/|\.ts$)/u.test(source), `the minor-bodies entry reaches ${source}, another opt-in entry's module`);
      assert(source !== "src/ephemeris.ts", "the minor-bodies entry reaches the root's ephemeris");
    }
  }
  engine.setDefaultEphemeris("astronomy-engine");
  const plain = minorBodies.minorBodyPosition(minorBodies.chiron, "2000-01-01T12:00:00Z");
  assert.deepEqual([plain.ephemeris.name, plain.flags], ["astronomy-engine", []], "a minor body's Earth is astronomy-engine's by default");
  de440Pack.useDe440();
  const packed = minorBodies.minorBodyPosition(minorBodies.chiron, "2000-01-01T12:00:00Z");
  assert.deepEqual([packed.ephemeris.name, packed.flags], [de440.DE440_EPHEMERIS_NAME, []], "after useDe440() a minor body's Earth is the pack's");
  assert(Math.abs(packed.lon - plain.lon) * 3600 < 5, "the two Earths give Chiron's place to within 5 arcseconds");
  engine.setDefaultEphemeris("astronomy-engine");
  assert.throws(() => minorBodies.minorBodyPosition(minorBodies.chiron, "2200-01-02T00:00:00Z"), RangeError, "a minor body outside its tables is refused");
}

// The relocation entry: its graph, read both ways, holds its own two modules
// and of the opt-in modules only its own, and the build gives it no chunk of
// its own: every other file it loads is one the root loads, or the chunk that
// reads an options object, which the techniques entry loads. So it adds
// dist/relocation.js to a program that has those and nothing else. Its
// results follow the root's default source and name it:
// astronomy-engine, then the shipped pack after useDe440(); a call over its
// vertex allowance is refused before anything is read; and a chart moved inside
// the polar circle says that its Placidus houses fell back.
{
  for (const name of [
    "ACG_ANGLES", "DEFAULT_MAX_VERTICES", "MAX_STEP", "MAX_VERTICES", "RELOCATION_BODIES", "RELOCATION_CONVENTIONS", "RelocationBudgetError",
    "angleLongitude", "angleLongitudeDetailed", "astrocartography", "localSpace", "pathCrossings", "relocatedChart"
  ]) {
    assert.ok(name in relocation, `@zodiacs/engine/relocation exports ${name}`);
  }
  assert.equal(Object.keys(relocation).length, 13, "@zodiacs/engine/relocation exports other names than the thirteen listed");
  const graph = staticGraph({ metafile, read: readBuilt, entryOutput: "dist/relocation.js", entrySource: "src/relocation.ts" });
  for (const reading of [graph.sources, graph.held, graph.marked]) {
    assert(reading.includes("src/relocation/lines.ts") && reading.includes("src/relocation/sphere.ts"), "the relocation entry's own modules are not listed or marked");
    for (const source of reading) {
      assert(!OPT_IN_SOURCE.test(source) || /^src\/relocation(?:\/|\.ts$)/u.test(source), `the relocation entry reaches ${source}, another opt-in entry's module`);
    }
  }
  const techniquesOutputs = staticGraph({ metafile, read: readBuilt, entryOutput: "dist/techniques.js", entrySource: "src/techniques.ts" }).outputs;
  const shared = new Set([...root.outputs, ...techniquesOutputs]);
  assert.deepEqual(graph.outputs.filter((file) => file !== "dist/relocation.js" && !shared.has(file)), [],
    "the relocation entry loads a file that neither the root nor the techniques entry loads");
  assert.deepEqual(graph.outputs.filter((file) => !root.outputs.includes(file)).map((file) => Object.keys(metafile.outputs[file].inputs)),
    [["src/read-options.ts"], ["src/relocation/sphere.ts", "src/relocation/lines.ts", "src/relocation.ts"]],
    "beside the root's files the relocation entry loads the options reader and its own file");
  assert(!root.outputs.includes("dist/relocation.js"), "the root loads the relocation entry");
  engine.setDefaultEphemeris("astronomy-engine");
  const birth = { utc: "1987-06-15T03:21:00Z", latitude: 51.5, longitude: -0.1, houseSystem: "placidus" };
  const plain = relocation.astrocartography(birth, { step: 10 });
  assert.deepEqual([plain.ephemeris, plain.flags, plain.engineVersion], [{ ...engine.EPHEMERIS }, [], engine.ENGINE_VERSION], "astrocartography names astronomy-engine by default");
  assert.equal(plain.lines.length, 40, "ten bodies have four lines each");
  assert.equal(plain.vertices, plain.lines.reduce((sum, line) => sum + line.segments.reduce((count, segment) => count + segment.length, 0), 0), "vertices counts the vertices given");
  const detailed = relocation.angleLongitudeDetailed(birth, "Sun", "MC", 0);
  assert.deepEqual([detailed.value, detailed.ephemeris, detailed.flags], [plain.bodies[0].zenith.longitude, { ...engine.EPHEMERIS }, []],
    "the Sun's MC line is the meridian of the place it is over");
  assert.equal(relocation.angleLongitude(birth, "Sun", "MC", 0), detailed.value, "angleLongitude is angleLongitudeDetailed's value");
  de440Pack.useDe440();
  const packed = relocation.astrocartography(birth, { step: 10 });
  assert.deepEqual([packed.ephemeris.name, packed.flags], [de440.DE440_EPHEMERIS_NAME, []], "after useDe440() the lines are the pack's bodies'");
  assert(Math.abs(packed.bodies[0].zenith.longitude - plain.bodies[0].zenith.longitude) * 3600 < 5, "the two sources put the Sun's MC line within 5 arcseconds");
  assert.equal(relocation.relocatedChart(birth, { latitude: 10, longitude: 20 }).ephemeris.name, de440.DE440_EPHEMERIS_NAME, "after useDe440() a relocated chart is the pack's");
  engine.setDefaultEphemeris("astronomy-engine");
  const moved = relocation.relocatedChart(birth, { latitude: 78.2, longitude: 15.6 });
  assert.deepEqual([moved.input.houseSystem, moved.houses.system, moved.flags], ["placidus", "whole", ["polar-fallback", "polar-angles"]],
    "a Placidus chart moved inside the polar circle falls back to whole-sign houses and says so");
  assert.deepEqual([moved.input.utc.toISOString(), moved.input.latitude, moved.input.longitude], ["1987-06-15T03:21:00.000Z", 78.2, 15.6], "a relocated chart keeps the instant and takes the place");
  assert.deepEqual(moved.bodies, engine.natalChart(birth).bodies, "a relocated chart's bodies are the natal chart's");
  assert.throws(() => relocation.astrocartography(birth, { maxVertices: 100 }), (error) =>
    error instanceof relocation.RelocationBudgetError && !(error instanceof RangeError) && error.required > 100 && error.maxVertices === 100,
  "lines over the allowance are refused with a RelocationBudgetError");
  assert.throws(() => relocation.astrocartography({ ...birth, timeKnown: false }), RangeError, "relocation without a birth time is refused");
}

// The geo entry reaches the zone histories only through dynamic imports, one
// per shard file. Since ./techniques shares the local-time code, that code,
// and so the imports, can sit in a chunk of the geo entry's static graph.
const outputsOf = (entry) =>
  staticGraph({ metafile, read: readBuilt, entryOutput: `dist/${entry}.js`, entrySource: `src/${entry}.ts` }).outputs;
const lazy = outputsOf("geo").flatMap((file) =>
  [...readBuilt(file).matchAll(/\bimport\s*\(\s*["']([^"']+)["']\s*\)/gu)].map((match) => match[1])
);
assert.equal(lazy.length, 16, "the geo entry should load 16 zone-history shards lazily");
assert(lazy.every((specifier) => /^\.\/tzdb-2026f-\d{2}-[A-Za-z0-9]+\.js$/u.test(specifier)));
for (const entry of ["geo", "techniques"]) {
  for (const file of outputsOf(entry)) assert(!/(?:^|\/)tzdb-[^/]*$/u.test(file), `zone-history shard in the static ${entry} graph`);
}

// require() of every entry point, by the package's own name, loads the very
// module import() of the same name loaded above (from 3.0.0, which has no
// CommonJS stub and no "require" condition: require(esm), unflagged in Node
// from 20.19.0 and 22.12.0, the engines range). So a CommonJS caller shares
// the module state: useDe440() through require() puts the imported root on
// the pack. No file under dist/ awaits at its top level, which require()
// refuses (scripts/verify-dist-purity.mjs checks every file).
const requireHere = createRequire(import.meta.url);
for (const subpath of Object.keys(exportsMap)) {
  const name = subpath === "." ? "@zodiacs/engine" : `@zodiacs/engine/${subpath.slice(2)}`;
  assert.equal(requireHere(name), await import(name), `require("${name}") does not give the module import("${name}") gives`);
}
{
  engine.setDefaultEphemeris("astronomy-engine");
  const pack = requireHere("@zodiacs/engine/de440/pack");
  assert.equal(pack.useDe440(), de440Pack.shippedDe440Source(), "useDe440() through require() returns the shipped source");
  assert.equal(engine.natalChart({ utc: "2000-01-01T12:00:00Z", timeKnown: false }).ephemeris.name, de440.DE440_EPHEMERIS_NAME,
    "useDe440() through require() puts the imported root on the pack");
  engine.setDefaultEphemeris("astronomy-engine");
}
console.log(
  "@zodiacs/engine export smoke test passed; receipt, conventions, crossings, deltat, time and lite graphs have no external imports, " +
    `the lite entry holds its ${liteGraph.sources.length} pinned source modules in ${liteGraph.outputs.length} files that import nothing ` +
    "and loads where astronomy-engine cannot, " +
    `the root's graph (${root.sources.length} source modules in the build's module list, ${root.marked.length} marked in ` +
    `${root.outputs.length} files) reaches no module of an opt-in entry and no zone history, ` +
    "the root's default source is astronomy-engine until useDe440() loads the shipped pack, which no graph but ./de440/pack's holds, " +
    "the core entry is the root under its 2.x name, the minor-bodies entry holds its tables and no DE440 file and follows the default source, " +
    "the relocation entry shares the root's chunks, adds one file of its own and follows the default source, " +
    "the geo entry loads its 16 shards lazily, require() of every entry point loads the module import() loads, and a bundler can leave out every table of the built files a program does not read, but in programs that load ./calc or ./vedic"
);
