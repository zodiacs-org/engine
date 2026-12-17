import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";

// astronomy-engine 2.1.19 ships ESM in a package without "type": "module"; plain
// Node loads it as ESM only from 20.19.0 on the 20 line and from 22.7.0 on. From
// 3.0.0 the package has no CommonJS stub, and require() loads its ES modules
// (require(esm), unflagged) only from 20.19.0 and from 22.12.0 on.
const [major, minor] = process.versions.node.split(".").map(Number);
if (!((major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major > 22)) {
  console.error(`Node ${process.version} is outside @zodiacs/engine's supported range (^20.19.0 || >=22.12.0): ` +
    "it would load astronomy-engine's ESM as CommonJS, or not load the package through require(). Use Node 20.19.0, 22.12.0 or later.");
  process.exit(1);
}
const artifactArgument = process.argv[2];
assert(artifactArgument, "Usage: consumer:smoke /absolute/path/to/engine.tgz");
assert(isAbsolute(artifactArgument), "Pass the exact packed artifact as an absolute path.");
const artifact = realpathSync(artifactArgument);
const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
// The consumer lives in a fresh temporary directory, removed however the check ends.
const directory = mkdtempSync(join(tmpdir(), "zodiacs-engine-consumer-"));
let report;
try {
// Module resolution walks up the directory tree, so a node_modules above the
// consumer would leak packages into it. Refuse such a location outright.
for (let parent = dirname(directory); ; parent = dirname(parent)) {
  assert(!existsSync(join(parent, "node_modules")),
    `${join(parent, "node_modules")} lies above the temporary consumer; set TMPDIR to a directory with no node_modules above it.`);
  if (dirname(parent) === parent) break;
}
const run = (command, args) =>
  execFileSync(command, args, {
    cwd: directory,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 120_000
  });
writeFileSync(join(directory, "package.json"), JSON.stringify({ private: true, type: "module" }));
// This creates a real consumer dependency tree, with no workspace aliases or
// links. Ignore lifecycle scripts; neither this ESM package nor tsc needs one.
run("npm", [
  "install",
  "--ignore-scripts",
  "--no-audit",
  "--no-fund",
  artifact,
  "typescript@5.9.3"
]);
const installed = JSON.parse(
  readFileSync(join(directory, "node_modules/@zodiacs/engine/package.json"), "utf8")
);
assert.equal(installed.version, manifest.version);
assert.equal(installed.license, "MIT AND CC-BY-4.0");
assert.deepEqual(installed.engines, { node: "^20.19.0 || >=22.12.0" });
assert(
  realpathSync(join(directory, "node_modules/@zodiacs/engine")).startsWith(realpathSync(directory))
);
for (const name of ["LICENSE", "LICENSING.md", "NOTICE"]) {
  assert(readFileSync(join(directory, "node_modules/@zodiacs/engine", name), "utf8").length > 0);
}
writeFileSync(
  join(directory, "consumer.ts"),
  `
import { natalChart, transits, synastry, moonPhase, positions, progressedInstant, progressedBodies, PROGRESSION_DAYS_PER_YEAR, type BodyPosition, type DateInput, type Chart, type BirthInput, type ChartFlag, saturnReturn } from "@zodiacs/engine";
import { chartDeclinations, createAspectPolicy, findConfiguredAspects, eclipticToEquatorial, type AspectPolicy, type ChartDeclinations, type ConfiguredAspectResult } from "@zodiacs/engine";
import { EPHEMERIS_SPAN, SUN_BOUND_LATITUDE, type DeclinationRow } from "@zodiacs/engine";
import { resolveBirth, createGeoNamesClient } from "@zodiacs/engine/geo";
import { createNatalEnvelope, parseNatalEnvelope, serializeNatalEnvelope, natalReplayInput, redactNatalEnvelope } from "@zodiacs/engine/receipt";
import { CONVENTIONS_REGISTRY, conventionAddress, conventionId, natalConventionIds, parseConventionId, type ConventionIdParts } from "@zodiacs/engine/conventions";
import { findLongitudeCrossingsWith, searchLongitudeCrossingsWith, type CrossingSearchResult, type LongitudeCrossing } from "@zodiacs/engine/crossings";
import { annualProfection, firdaria, profectionAt, solarArc, zodiacalReleasingAt, type ProfectionAt, type TimingFlag, type TimingOrigin } from "@zodiacs/engine/timing";
import { siderealChart, nakshatraOf, type SiderealChart, type NakshatraPosition } from "@zodiacs/engine/vedic";
import { ayanamsa, type AyanamsaValue } from "@zodiacs/engine/vedic";
import { housePosition, coAscendants, houseSpeeds, SIDEREAL_TIME_RATE, SIDEREAL_RATE, type AngleInput, type CoAscendants, type EclipticPosition, type HouseSpeeds } from "@zodiacs/engine/houses";
import { planetaryReturns, type PlanetaryReturns } from "@zodiacs/engine/timing";
import { prepareLocalTime, resolveLocalToUtc, julianToGregorian, TZDB, type LocalTimeResolution, type ZoneTransition, type TransitionCause, type CalendarName } from "@zodiacs/engine/geo";
import { type TimeScale, type TimeScaleName, type LeapSeconds, type Ut1MinusUtc } from "@zodiacs/engine";
import { natalChart as coreNatalChart, setDefaultEphemeris as coreSetDefault, type Chart as CoreChart } from "@zodiacs/engine/core";
coreSetDefault("astronomy-engine");
const fromCore: Chart = coreNatalChart({utc: "1990-06-15T12:30:00Z", timeScale: "tt", timeKnown: false}) satisfies CoreChart;
void fromCore;
const onTt: Chart = natalChart({utc: "1990-06-15T12:30:00Z", timeScale: "tt" satisfies TimeScaleName, timeKnown: false});
const basis: TimeScale = onTt.timeScale;
const leapSeconds: LeapSeconds | null = basis.leapSeconds;
const ut1: Ut1MinusUtc | null = basis.ut1MinusUtc;
void leapSeconds; void ut1;
const ayanamsaValue: AyanamsaValue = ayanamsa("lahiri", "1990-06-15T12:30:00Z", {timeScale: "tt"});
import { timeBasis, elapsedDays, eclipticFrame, eclipticOfDate, meanEcliptic, tilt, timeBands, TIME_SCALE_NAMES, DELTA_T_IERS_MODEL, EPHEMERIS_SPAN as TIME_SPAN, type TimeBasis, type TimeBands, type EclipticFrame, type Tilt, type DeltaTSegment } from "@zodiacs/engine/time";
const leapBasis: TimeBasis = timeBasis(Date.UTC(2017, 0, 1), "utc");
const leapTai: number | undefined = leapBasis.timeScale.leapSeconds?.taiMinusUtc;
const frameOfDate: EclipticFrame = eclipticFrame(leapBasis.ttDays);
const tiltOfDate: Tilt = tilt(leapBasis.ttDays);
const timeSegment: DeltaTSegment = leapBasis.deltaT.segment;
const lonOfDate: number = eclipticOfDate(1, 0, 0, leapBasis.ttDays).lon;
const meanVector: [number, number, number] = meanEcliptic(frameOfDate, 1, 0, 0);
const twoDays: number = elapsedDays(leapBasis, timeBasis(Date.UTC(2017, 0, 3)), 2);
const scaleNames: readonly TimeScaleName[] = TIME_SCALE_NAMES;
const iersModel: "iers-utc/1" = DELTA_T_IERS_MODEL;
const timeSpanStart: -730000 = TIME_SPAN.daysFromJ2000.from;
const leapBands: TimeBands = timeBands(leapBasis);
const ttBand: number = timeBands(onTt).ut1;
void leapTai; void tiltOfDate; void timeSegment; void lonOfDate; void meanVector; void twoDays; void scaleNames; void iersModel; void timeSpanStart; void leapBands; void ttBand;
const ayanamsaScale: TimeScale = ayanamsaValue.timeScale;
void ayanamsaScale;
await prepareLocalTime("1883-11-18", "America/New_York");
const resolved: LocalTimeResolution = resolveLocalToUtc("1883-11-18", "12:02", "America/New_York", {longitude: -74.006, calendar: "gregorian" satisfies CalendarName});
const transition: ZoneTransition | null = resolved.transition;
const cause: TransitionCause | undefined = transition?.cause;
const gregorian: string | null = julianToGregorian("1917-10-25");
const tzdbVersion: string = TZDB.version;
void cause; void gregorian; void tzdbVersion;

import { calc, houses, events, searchStations, searchLunations, chart as calcChart, type CalcRequest, type CalcPosition, type CalcRefusal, type CalcUserAyanamsa, type CalcAyanamsaValue, type CalcSiderealChart, type CalcTimeBand } from "@zodiacs/engine/calc";
const april = { from: "2024-04-01", to: "2024-05-01" };
const stations = searchStations({ ...april, body: "Mercury" });
if (stations.status === "ok") { const motion: "direct" | "retrograde" = stations.events[0]!.direction; void motion; }
const lunations = searchLunations({ ...april, phaseDegrees: 90 });
if (lunations.status === "ok") { const phase: 0 | 90 | 180 | 270 = lunations.events[0]!.phaseDegrees; void phase; }
const calcRequest: CalcRequest = {body: "Mars", time: {jd: 2451545, scale: "tt"}, frame: "equatorial-icrs", center: {topocentric: {latitude: 0, longitude: 0}}, flags: {correction: "astrometric", cartesian: true}};
const calcResult: CalcPosition | CalcRefusal = calc(calcRequest);
if (calcResult.status === "ok") { const replayed: CalcRequest = calcResult.receipt.request; const band: CalcTimeBand | null = calcResult.band; const ttBand: number | undefined = band?.time.tt; void replayed; void ttBand; } else { const reason: string = calcResult.reason; void reason; }
const userAyanamsa: CalcUserAyanamsa = {epoch: {jd: 2451545, scale: "tt"}, value: 23.85};
const siderealResult = calc({body: "Moon", time: "2000-02-29", zodiac: {sidereal: userAyanamsa}});
if (siderealResult.status === "ok") { const subtracted: CalcAyanamsaValue | null = siderealResult.ayanamsa; void subtracted; }
if (siderealResult.status === "ok" && siderealResult.ayanamsa) { const which: "true" | "mean" = siderealResult.ayanamsa.subtracted; const mean: number = siderealResult.ayanamsa.mean; const bound: number | null = siderealResult.ayanamsa.bound.value; void which; void mean; void bound; }
const siderealChartResult = calcChart({time: "2000-02-29", zodiac: {sidereal: "lahiri"}});
if (siderealChartResult.status === "ok") { const sidereal: CalcSiderealChart | null = siderealChartResult.sidereal; void sidereal; }
if (siderealChartResult.status === "ok" && siderealChartResult.sidereal) { const chartAyanamsa: CalcAyanamsaValue = siderealChartResult.sidereal.ayanamsa; void chartAyanamsa; }
void houses; void events;
import { birthWindow, WINDOW_VERIFICATION, WindowBudgetError, type BirthWindow, type WindowChange, type WindowUnresolved } from "@zodiacs/engine/window";
const windowed: BirthWindow = birthWindow({start: "2000-02-29T11:50:00Z", end: "2000-02-29T12:10:00Z", latitude: 0, longitude: 180, houseSystem: "placidus", rounding: {recorded: "2000-02-29T12:00:00Z", minutes: 5}});
const firstChanges: readonly WindowChange[] = windowed.switches[0]?.changes ?? [];
const label: string = WINDOW_VERIFICATION;
const open: readonly WindowUnresolved[] = windowed.unresolved;
const budget: Error = new WindowBudgetError();
void firstChanges; void label; void open; void budget;
const degreePerDay = (_body: string, date: Date) => (date.getTime() / 86_400_000) % 360;
const passes: LongitudeCrossing[] = findLongitudeCrossingsWith(degreePerDay, "Sun", 1.5, new Date(0), new Date(4 * 86_400_000), 1);
const search: CrossingSearchResult = searchLongitudeCrossingsWith(degreePerDay, "Sun", 1.5, new Date(0), new Date(4 * 86_400_000), {stepDays: 1, maxSamples: 2});
if (search.status === "refused") { const none: [] = search.crossings; void none; }
void passes;
const chart: Chart = natalChart(resolveBirth({date: "2000-02-29", time: "12:00", timeZone: "UTC", latitude: 0, longitude: 180}));
const declinations: ChartDeclinations = chartDeclinations(chart);
const sidereal: SiderealChart = siderealChart(chart, "lahiri");
const lunarMansion: NakshatraPosition = nakshatraOf(sidereal.bodies[1]!);
void lunarMansion;
const configured: ConfiguredAspectResult = findConfiguredAspects(chart.bodies, createAspectPolicy({aspects: [{type: "quincunx", orb: {applying: 2, separating: 1, stationary: 0.5}}], bodyOrbs: {Moon: 1}}));
const rightAscension: number | null = eclipticToEquatorial(90, 5, 23.4).ra;
const arithmetic: AspectPolicy["conventions"]["arithmetic"] = configured.policy.conventions.arithmetic;
void declinations; void configured; void rightAscension; void arithmetic;
const margin: DeclinationRow["boundMarginArcsec"] = declinations.rows[0].boundMarginArcsec;
const spanStart: -730000 = EPHEMERIS_SPAN.daysFromJ2000.from;
const spanScale: "TT" = EPHEMERIS_SPAN.timeScale;
const sunLatitude: number = SUN_BOUND_LATITUDE;
void margin; void spanStart; void spanScale; void sunLatitude;
const profection: ProfectionAt = profectionAt(chart, "2026-09-07T12:00:00Z", {point: "Sun", months: "thirteenths"});
const profectionOrigin: TimingOrigin = annualProfection("virgo", 34).origin;
const timingFlags: readonly TimingFlag[] = [...firdaria(chart).flags, ...solarArc(chart.input.utc, "2026-09-07").flags, ...zodiacalReleasingAt(chart, "Lot of Spirit", "2026-09-07").flags];
void profection; void profectionOrigin; void timingFlags;
transits(chart, "2026-09-07T12:00:00Z");
synastry(chart, { utc: "2001-01-01", timeKnown: false });
moonPhase("2024-04-08T18:21:00Z");
positions(0);
const progressionBirth: DateInput = new Date("2019-12-31T00:00:00Z");
const progressionAt: Date = progressedInstant(progressionBirth, "2020-12-30T05:48:46.080Z");
const progressionRows: BodyPosition[] = progressedBodies(progressionBirth, Date.parse("2020-12-30T05:48:46.080Z"));
const progressionYear: number = PROGRESSION_DAYS_PER_YEAR;
void progressionAt; void progressionRows; void progressionYear;
const places: ReturnType<typeof createGeoNamesClient> = createGeoNamesClient({baseUrl: "https://example.test/cities"});
void places;
const typedFlags: readonly ChartFlag[] = ["dst-gap", "dst-fold", "lmt", "no-time", "polar-fallback", "calendar-unknown", "polar-angles"];
const echoed: BirthInput = {utc: "2000-02-29T08:30:00Z", timeKnown: false, flags: [typedFlags[3]]};
const echoChart: Chart = natalChart(echoed);
saturnReturn(echoed);
synastry(echoChart, chart);
const encoded = serializeNatalEnvelope(createNatalEnvelope(chart));
const parsed = parseNatalEnvelope(encoded);
if (parsed.ok) { natalChart(natalReplayInput(parsed.envelope)); redactNatalEnvelope(parsed.envelope); }
const houseInput: AngleInput = {gastHours: 3, latitude: 51.5, longitude: 0, obliquity: 23.44};
const housePlace: number | null = housePosition("placidus", houseInput, {lon: 120, lat: 4} satisfies EclipticPosition);
const coAscendantPoints: CoAscendants = coAscendants(houseInput);
const cuspSpeeds: HouseSpeeds = houseSpeeds("koch", houseInput);
const jupiterReturns: PlanetaryReturns = planetaryReturns(chart, "Jupiter", "2030-01-01", "2031-01-01");
if (jupiterReturns.status === "complete") { const pass: number | undefined = jupiterReturns.returns[0]?.pass; void pass; }
void housePlace; void coAscendantPoints; void cuspSpeeds; const siderealTimeRate: number = SIDEREAL_TIME_RATE; void siderealTimeRate;
// The deprecated name stays exported, with its type, until 2.0.
const siderealRate: number = SIDEREAL_RATE; void siderealRate;
import { solarReturn, lunarReturn, davisonChart, compositeChart, voidOfCourseAt, essentialDignities, dignityFor, moonSignsBetween, type SolarReturn, type LunarReturn, type DavisonChart, type CompositeChart, type VoidOfCourseStatus, type VoidOfCourseWindow, type PlanetDignities, type SignDignity } from "@zodiacs/engine/techniques";
const solarReturned: SolarReturn = solarReturn(chart, "2010-03-01");
const lunarReturned: LunarReturn = lunarReturn(chart, "2010-03-01", {location: {latitude: 0, longitude: 180}});
const davison: DavisonChart = davisonChart(chart, echoChart);
const composite: CompositeChart = compositeChart(chart, echoChart);
const voidStatus: VoidOfCourseStatus = voidOfCourseAt("2020-06-02T12:00:00Z");
const voidWindow: VoidOfCourseWindow | null = voidStatus.current;
const marsDignities: PlanetDignities = essentialDignities("Mars", 10, "day");
const sunInLeo: SignDignity | null = dignityFor("Sun", "leo");
const moonSigns: readonly string[] = moonSignsBetween("2020-06-01T00:00:00Z", "2020-06-05T00:00:00Z");
void solarReturned; void lunarReturned; void davison; void composite; void voidWindow; void marsDignities; void sunInLeo; void moonSigns;
import { sectReading, orientality, findDeclinationAspects as liteParallels, declinationsForBodies as liteDeclinations, compositeMidpoints as liteMidpoints, compositeAspects as liteCompositeAspects, essentialDignities as liteEssential, dignitiesFor as liteDignitiesFor, SECT_CONVENTIONS, DIURNAL_PLANETS, type SectReading, type SectInput, type SectConvention, type Orientality, type AltitudeSectInput, type EclipticSectInput, type DeclinationAspect as LiteDeclinationAspect, type CompositeAspect as LiteCompositeAspect, type SignDignity as LiteSignDignity } from "@zodiacs/engine/lite";
const liteByAltitude: AltitudeSectInput = {convention: "altitude", sunAltitude: -3, sunLon: 10, mercuryLon: null};
const liteByEcliptic: EclipticSectInput = {convention: "ecliptic", ascendant: 0, sunLon: 200};
const liteInputs: SectInput[] = [liteByAltitude, liteByEcliptic];
const liteReadings: SectReading[] = liteInputs.map((input) => sectReading(input));
const liteConventions: readonly SectConvention[] = SECT_CONVENTIONS;
const liteSide: Orientality = orientality(100, 120);
const liteDayPlanets: readonly ["Sun", "Jupiter", "Saturn"] = DIURNAL_PLANETS;
const liteDeclinationAspects: LiteDeclinationAspect[] = liteParallels([{body: "Sun", lon: 90, lat: 0}, {body: "Moon", lon: 91, lat: 0.5}], 23.4392911);
// One declaration per name: the lite entry's types are the root's and the techniques entry's own.
const liteRow: DeclinationRow = liteDeclinations([{body: "Mars", lon: 10, lat: 1}], 23.44).rows[0];
const liteMarsDignities: PlanetDignities = liteEssential("Mars", 10, "day");
const liteCompositeRows: readonly LiteCompositeAspect[] = liteCompositeAspects(liteMidpoints([{body: "Sun", lon: 0}], [{body: "Sun", lon: 2}]));
const liteSunInLeo: readonly LiteSignDignity[] = liteDignitiesFor("Sun", "leo");
void liteReadings; void liteConventions; void liteSide; void liteDayPlanets; void liteDeclinationAspects; void liteRow; void liteMarsDignities; void liteCompositeRows; void liteSunInLeo;
import { skyEvents, planetaryHours, planetaryHourAt, STANDARD_REFRACTION_ARCMIN, type SkyEvents, type SkyEventKind, type Observer, type PlanetaryDay, type PlanetaryHour } from "@zodiacs/engine/sky";
const observer: Observer = {latitude: 51.48, longitude: 0, height: 45};
const sunEvents: SkyEvents = skyEvents("Sun", observer, "2024-06-21T00:00:00Z", "2024-06-22T00:00:00Z", {limb: "upper", refraction: "standard"});
if (sunEvents.status === "complete") { const kinds: SkyEventKind[] = sunEvents.events.map((event) => event.kind); void kinds; } else { const none: readonly [] = sunEvents.events; void none; }
const hoursOfDay: PlanetaryDay = planetaryHours(observer, "2024-06-21", {utcOffsetMinutes: 60});
if (hoursOfDay.status === "complete") { const first: PlanetaryHour | undefined = hoursOfDay.hours[0]; void first; }
const hourNow: PlanetaryHour | null = planetaryHourAt(observer, "2024-06-21T12:00:00Z").hour;
const refraction: number = STANDARD_REFRACTION_ARCMIN;
void hourNow; void refraction;
const idsEnvelope = createNatalEnvelope(natalChart({ utc: "2000-01-01T12:00:00Z" }));
const carriedIds: string[] | undefined = idsEnvelope.receipt.conventionIds;
const derivedIds: string[] = natalConventionIds(idsEnvelope);
const splitId: ConventionIdParts = parseConventionId(conventionId("zodiac", "tropical"));
const idAddress: string = conventionAddress(splitId.namespace + ":" + splitId.value) + CONVENTIONS_REGISTRY;
void carriedIds; void derivedIds; void idAddress;
import { withEphemeris, type PositionSource } from "@zodiacs/engine";
import { openDe440Pack, De440Error, REDUCED_BODIES, type De440Source, type De440ErrorCode } from "@zodiacs/engine/de440";
const opening: Promise<De440Source> = openDe440Pack(new Uint8Array(0), { expectDigest: "0".repeat(64) });
const asSource = (source: De440Source): PositionSource => source;
const inside: number = withEphemeris({ ephemeris: { name: "x", version: "0" }, place: () => ({ lon: 0, lat: 0 }), trueNode: () => 0 }, () => 1);
const errorCode = (error: unknown): De440ErrorCode | null => (error instanceof De440Error ? error.code : null);
import { DE440_PACK, de440PackBytes, openShippedDe440Pack, useDe440, type De440PackDescription } from "@zodiacs/engine/de440/pack";
const shippedPack: De440PackDescription = DE440_PACK;
const shippedBytes: () => Uint8Array = de440PackBytes;
const shippedSource: () => Promise<De440Source> = openShippedDe440Pack;
const toPack: () => De440Source = useDe440;
void shippedPack; void shippedBytes; void shippedSource; void toPack;
void opening.catch(() => {}); void asSource; void inside; void errorCode; void REDUCED_BODIES;
import { MINOR_BODIES, MINOR_BODIES_SPAN, chiron, minorBodyPosition, minorBodyPositions, type MinorBodyName, type MinorBodyPosition, type MinorBodySpec } from "@zodiacs/engine/minor-bodies";
const chironPlace: MinorBodyPosition = minorBodyPosition(chiron, "2000-01-01T12:00:00Z", { timeScale: "tt" });
const namedPlaces: MinorBodyPosition[] = minorBodyPositions(new Date(0), ["Vesta", chiron]);
const firstSpec: MinorBodySpec | undefined = MINOR_BODIES[0];
const chironName: MinorBodyName = chiron.name;
const spanEnd: number = MINOR_BODIES_SPAN.toJdTt + chironPlace.speed + chiron.table.maxFitResidualKm;
void namedPlaces; void firstSpec; void chironName; void spanEnd;
import {
  ACG_ANGLES, DEFAULT_MAX_VERTICES, MAX_STEP, MAX_VERTICES, RELOCATION_BODIES, RELOCATION_CONVENTIONS, RelocationBudgetError,
  angleLongitude, angleLongitudeDetailed, astrocartography, localSpace, pathCrossings, relocatedChart,
  type AcgAngle, type AcgBody, type AcgLine, type Astrocartography, type AstrocartographyOptions, type GeoPlace, type LineOptions,
  type LocalSpace, type LocalSpaceLine, type LocalSpaceOptions, type PathCrossing, type PathCrossings, type PathCrossingsOptions,
  type DetailedResult as MovedDetail, type RelocationLabel, type RelocationOptions, type RelocationProjection
} from "@zodiacs/engine/relocation";
import type { Chart as MovedChart, ChartFlag as MovedFlag } from "@zodiacs/engine";
const movedBirth = { utc: "2000-01-01T12:00:00Z", latitude: 10, longitude: 20 };
const there: GeoPlace = { latitude: 60, longitude: -150 };
const movedChart: MovedChart = relocatedChart(movedBirth, there);
const lineOptions: AstrocartographyOptions & LineOptions & RelocationOptions = { bodies: ["Sun", "North Node"], lines: ["MC", "ASC"], step: 5, projection: "zodiacal", maxVertices: 2_000 };
const acg: Astrocartography = astrocartography(movedBirth, lineOptions);
const acgLabel: RelocationLabel = acg;
const acgBody: AcgBody | undefined = acg.bodies[0];
const acgLine: AcgLine | undefined = acg.lines[0];
const firstVertex: GeoPlace | undefined = acgLine?.segments[0]?.[0];
const acgAngle: AcgAngle | undefined = ACG_ANGLES[0];
const acgProjection: RelocationProjection = acg.projection;
const onParallel: number | null = angleLongitude(movedChart, "Moon", "DSC", 45, { projection: "mundo" });
const onParallelDetailed: MovedDetail<number | null, MovedFlag> = angleLongitudeDetailed(movedBirth, "Moon", "DSC", 45);
const localOptions: LocalSpaceOptions = { origin: there, length: 90, step: 10 };
const local: LocalSpace = localSpace(movedBirth, localOptions);
const localLine: LocalSpaceLine | undefined = local.lines[0];
const bearing: number | null | undefined = localLine?.azimuth;
const pathOptions: PathCrossingsOptions = { lines: ["IC"], step: 15 };
const crossed: PathCrossings = pathCrossings(movedBirth, movedBirth, there, pathOptions);
const crossing: PathCrossing | undefined = crossed.crossings[0];
const overBudget = (error: unknown): number | null => (error instanceof RelocationBudgetError ? error.required - error.maxVertices : null);
const relocationLimits: number = DEFAULT_MAX_VERTICES + MAX_VERTICES + MAX_STEP + RELOCATION_BODIES.length;
const relocationConventionId: "zodiacs-relocation/1" = RELOCATION_CONVENTIONS.id;
void acgLabel; void acgBody; void firstVertex; void acgAngle; void acgProjection; void onParallel; void onParallelDetailed; void bearing; void crossing; void overBudget;
void relocationLimits; void relocationConventionId;
`
);
// An explicit project: "types": [] keeps @types packages in parent directories
// out of the check, so only the packed declarations and TypeScript's own
// default library (ES2022 with DOM) are in scope.
writeFileSync(
  join(directory, "tsconfig.json"),
  JSON.stringify({
    compilerOptions: { strict: true, module: "nodenext", moduleResolution: "nodenext", target: "ES2022", noEmit: true, types: [] },
    files: ["consumer.ts"]
  }, null, 2)
);
run(process.execPath, [resolve(directory, "node_modules/typescript/bin/tsc"), "-p", "tsconfig.json"]);
writeFileSync(
  join(directory, "consumer.mjs"),
  `
import assert from "node:assert/strict";
import { natalChart, positions, transits, synastry, moonPhase, progressedInstant, progressedBodies, PROGRESSION_DAYS_PER_YEAR, ENGINE_VERSION, saturnReturn } from "@zodiacs/engine";
import { chartDeclinations, createAspectPolicy, findConfiguredAspects, eclipticToEquatorial, declinationsForBodies, findDeclinationAspects } from "@zodiacs/engine";
import { EPHEMERIS_SPAN, SUN_BOUND_LATITUDE } from "@zodiacs/engine";
import { resolveBirth, createGeoNamesClient } from "@zodiacs/engine/geo";
import { prepareLocalTime, resolveLocalToUtc, julianToGregorian, TZDB, ZoneHistoryNotLoadedError } from "@zodiacs/engine/geo";
import { createNatalEnvelope, parseNatalEnvelope, serializeNatalEnvelope, natalReplayInput, redactNatalEnvelope } from "@zodiacs/engine/receipt";
import { findLongitudeCrossingsWith, searchLongitudeCrossingsWith } from "@zodiacs/engine/crossings";
import { annualProfection, firdariaPeriods, releasingAt, solarArc } from "@zodiacs/engine/timing";
import { searchLongitudeCrossings, houseOf } from "@zodiacs/engine";
import * as vedic from "@zodiacs/engine/vedic";
import * as houses from "@zodiacs/engine/houses";
import { planetaryReturns } from "@zodiacs/engine/timing";
import * as root from "@zodiacs/engine";
// The checks below pin values written on astronomy-engine, the package's
// default from 3.0.0, set here all the same; the shipped DE440 pack is checked
// in its own block at the end, which loads it with useDe440().
root.setDefaultEphemeris("astronomy-engine");
import { calc } from "@zodiacs/engine/calc";
import { birthWindow, WINDOW_VERIFICATION, WindowBudgetError } from "@zodiacs/engine/window";
import * as techniques from "@zodiacs/engine/techniques";
import * as sky from "@zodiacs/engine/sky";
import * as time from "@zodiacs/engine/time";
import * as lite from "@zodiacs/engine/lite";
import * as core from "@zodiacs/engine/core";
globalThis.fetch = () => { throw new Error("Calculation attempted a network request"); };
const chart = natalChart({utc: "2001-12-21T00:00:00Z", latitude: 78.2232, longitude: 15.6267, houseSystem: "placidus"});
assert.equal(chart.houses.system, "whole");
assert(chart.flags.includes("polar-fallback"));
assert(chart.flags.includes("polar-angles"));
assert(((chart.angles.asc-chart.angles.mc+360)%360) < 180);
assert.equal(chart.houses.cusps[0], Math.floor(chart.angles.asc/30)*30);
const sidereal = vedic.siderealChart(chart, "lahiri");
assert.equal(sidereal.houseSystem, "whole");
assert(sidereal.flags.includes("polar-fallback"));
assert.equal(sidereal.cusps[0].lon, Math.floor(sidereal.ascendant.lon/30)*30);
assert.equal(vedic.KP_SUBS.length, 249);
assert.equal("ayanamsa" in root, false);
assert.equal(positions("2000-02-29").length, 12);
assert.equal(calc({body: "Moon", time: "2000-02-29"}).lon, positions("2000-02-29")[1].lon);
assert.equal(calc({body: "Moon", time: "1700-01-01"}).reason, "out-of-range");
assert.deepEqual(calc({body: "Moon", time: "2000-02-29"}).band.time, time.timeBands(calc({body: "Moon", time: "2000-02-29"}).receipt.instants[0]));
assert.equal(calc({body: "Moon", time: "2000-02-29", zodiac: {sidereal: "lahiri"}}).lon, vedic.siderealLongitude(positions("2000-02-29")[1].lon, vedic.ayanamsa("lahiri", "2000-02-29")).lon);
assert.equal(PROGRESSION_DAYS_PER_YEAR, 365.2422);
assert.equal(progressedInstant("2019-12-31", "2020-12-30T05:48:46.080Z").toISOString(), "2020-01-01T00:00:00.000Z");
assert.deepEqual(progressedBodies("2019-12-31", "2020-12-30T05:48:46.080Z"), positions("2020-01-01"));
assert.throws(() => progressedBodies("2020-01-01", "2023-02-29"), RangeError);
assert(Math.abs(progressedInstant(0, -365.2422 * 86_400_000).getTime() + 86_400_000) <= 1);
const configuredPolicy = createAspectPolicy({bodies: ["Mars", "Saturn"], aspects: [{type: "quincunx", orb: {applying: 2, separating: 0.5, stationary: 0}}], bodyOrbs: {Mars: 1}});
const configured = findConfiguredAspects([{body: "Mars", lon: 0, speed: 0}, {body: "Saturn", lon: 149, speed: 1}], configuredPolicy);
assert.equal(configured.aspects.length, 1);
assert.equal(configured.aspects[0].motion, "applying");
assert.equal(configured.aspects[0].maximumOrb, 1);
assert(Object.isFrozen(configured.policy.aspects[0].orb));
assert(Object.isFrozen(configured.aspects[0]));
const declinations = chartDeclinations(chart);
assert.equal(declinations.rows.length, chart.bodies.length);
assert.equal(declinations.utc, chart.input.utc.toISOString());
assert.deepEqual(declinations.deltaT, chart.deltaT);
assert.equal(declinations.receiptScope, "not-included-in-natal-receipt");
assert.equal(chartDeclinations({...chart.input, deltaT: 1000}).deltaT.seconds, 1000);
assert.deepEqual(chartDeclinations(chart), declinations);
assert(Math.abs(eclipticToEquatorial(90, 5, 23.4).dec - 28.4) < 1e-12);
assert.equal(declinationsForBodies([{body: "Synthetic", lon: 90, lat: 5}], 23.4).rows[0].outOfBounds, true);
// Exact binary decisions: 8 + 2^-50 is outside an 8° conjunction; 6.3 − 314 + 360 − 45 is exactly the double 7.3.
assert.equal(findConfiguredAspects([{body: "Mars", lon: 7.6999999999999895, speed: 1}, {body: "Saturn", lon: 359.7, speed: 0}], createAspectPolicy()).aspects.length, 0);
assert.equal(findConfiguredAspects([{body: "Jupiter", lon: 6.3, speed: 0}, {body: "Sun", lon: 314, speed: 0}], createAspectPolicy({bodies: ["Jupiter", "Sun"], aspects: [{type: "semisquare", orb: 7.3}]})).aspects[0].orb, 7.3);
assert.equal(createAspectPolicy().conventions.arithmetic, "exact-binary64;reported-orb-rounded-half-even");
assert.equal(findDeclinationAspects([{body: "A", lon: 0, lat: 0.1}, {body: "B", lon: 10, lat: 1.1}], 0).length, 0);
// By convention the Sun is not flagged while its latitude is within SUN_BOUND_LATITUDE; its margin is still
// reported. At this solstice the engine puts it 0.19" beyond the bound, where the real Sun is 0.59" inside.
const solstice = chartDeclinations({utc: "2024-06-20T20:51:00Z", latitude: 10, longitude: 20, houseSystem: "placidus"});
const solsticeSun = solstice.rows.find((row) => row.body === "Sun");
assert(Math.abs(solsticeSun.lat) <= SUN_BOUND_LATITUDE);
assert(solsticeSun.boundMarginArcsec > 0 && solsticeSun.boundMarginArcsec < 1);
assert.equal(solsticeSun.outOfBounds, false);
for (const row of solstice.rows.filter((item) => item.body !== "Sun")) {
  assert.equal(row.boundMarginArcsec, (Math.abs(row.dec) - solstice.trueObliquity) * 3600);
  assert.equal(row.outOfBounds, row.boundMarginArcsec > 0);
}
assert.equal(declinationsForBodies([{body: "Sun", lon: 90, lat: 8}], 23.4).rows[0].outOfBounds, true);
// Far from J2000 the ephemeris's own solar latitude passes 0.001°; the chart's Sun is still not flagged.
const farSun = chartDeclinations({utc: "2600-06-21T00:50:56Z", timeKnown: false}).rows.find((row) => row.body === "Sun");
assert(Math.abs(farSun.lat) > SUN_BOUND_LATITUDE && farSun.boundMarginArcsec > 0);
assert.equal(farSun.outOfBounds, false);
// Longitude separations are reduced exactly modulo 360 and rounded once.
assert.equal(findDeclinationAspects([{body: "A", lon: -0.1, lat: 0}, {body: "B", lon: 0.2, lat: 0}], 23.4)[0].separation, 0.30000000000000004);
assert.equal(findDeclinationAspects([{body: "A", lon: -1e-20, lat: 0}, {body: "B", lon: 0, lat: 0}], 23.4)[0].separation, 1e-20);
// Outside astronomy-engine's tabulated years every calculation refuses at once.
assert.deepEqual(EPHEMERIS_SPAN.daysFromJ2000, {from: -730000, to: 730000});
assert.throws(() => positions("4000-01-01"), {name: "RangeError", message: /^The instant is outside the ephemeris span/});
assert.throws(() => natalChart({utc: "0001-01-01T00:00:00Z"}), {name: "RangeError", message: /^The instant is outside the ephemeris span/});
for (const label of [" Mars", "Mars\\u0000", "x".repeat(200)]) {
  assert.throws(() => declinationsForBodies([{body: label, lon: 0, lat: 0}], 23.4), RangeError);
  assert.throws(() => createAspectPolicy({bodies: [label]}), RangeError);
}
assert.throws(() => progressedBodies(8.64e15, 8.64e15), RangeError);
assert.throws(() => positions(-8.64e15), RangeError);
assert.equal(transits(chart, "2026-09-07T12:00:00Z").positions.length, 12);
// Outside REFERENCE_SPAN positions() flags each row as natalChart() flags the chart (from 2.0.0).
const edgeRows = positions("2200-01-01T00:00:00Z");
assert(edgeRows.every((row) => row.flags.includes("outside-reference-span")));
assert.deepEqual(edgeRows[0].flags, natalChart({utc: "2200-01-01T00:00:00Z"}).flags);
assert(positions("2000-01-01T12:00:00Z").every((row) => !("flags" in row)));
assert(synastry(chart, {utc: "2000-01-01", timeKnown: false}).aspects.length > 0);
assert(moonPhase("2024-04-08T18:21:00Z").illumination < 0.001);
const unknown = natalChart(resolveBirth({date: "2000-02-29", timeZone: "UTC", timeKnown: false}));
assert.equal(unknown.angles, null);
assert.equal(unknown.houses, null);
assert(unknown.flags.includes("no-time"));
assert.throws(() => natalChart({utc: "2023-02-29T12:00:00Z"}), RangeError);
assert.throws(() => natalChart({utc: "2000-01-01T12:00:00"}), RangeError);
assert.throws(() => natalChart({utc: "2000-01-01", houseSystem: "unsupported"}), RangeError);
// A calendar date with no time is refused unless the birth time is declared unknown.
assert.throws(() => natalChart({utc: "2000-01-01"}), {name: "RangeError", message: /calendar date with no time/});
assert(natalChart({utc: "2000-01-01", timeKnown: false}).flags.includes("no-time"));
assert.throws(() => saturnReturn("2000-01-01"), {name: "RangeError", message: /calendar date with no time/});
for (const name of ["react", "@zodiacs/sdk"]) {
  assert.throws(() => import.meta.resolve(name), {code: "ERR_MODULE_NOT_FOUND"});
}
let indexRequests = 0;
let shardRequests = 0;
const places = createGeoNamesClient({baseUrl: "https://example.test/cities", fetch: async (url) => {
  if (url.endsWith("/index.json")) {
    indexRequests += 1;
    return indexRequests === 1 ? new Response("Unavailable", {status: 503}) : Response.json({version: 1, source: "Synthetic", count: 1, tz: ["UTC"], admin1: ["Synthetic"], countries: ["Synthetic"], shards: ["n"]});
  }
  assert(url.endsWith("/n.json"));
  shardRequests += 1;
  return shardRequests === 1 ? new Response("{invalid") : Response.json([["New Test City", 0, 0, 0, 1000, 2000, 0, 100]]);
}});
await assert.rejects(places.preload(), {message: "GeoNames fetch failed: 503"});
await assert.rejects(places.searchCities("new"), SyntaxError);
const [first, concurrent] = await Promise.all([places.searchCities("new"), places.searchCities("new t")]);
assert.equal(first[0].name, "New Test City");
assert.equal(first[0].timeZone, "UTC");
assert.deepEqual(first, concurrent);
await places.preload();
await places.searchCities("new");
assert.equal(indexRequests, 2);
assert.equal(shardRequests, 2);
let schemaIndexRequests = 0;
let schemaShardRequests = 0;
const schemaPlaces = createGeoNamesClient({baseUrl: "https://example.test/cities", fetch: async (url) => {
  if (url.endsWith("/index.json")) {
    schemaIndexRequests += 1;
    return Response.json(schemaIndexRequests === 1 ? {error: "Temporary HTTP-200 envelope"} :
      {version: 1, source: "Synthetic", count: 1, tz: ["UTC"], admin1: [""], countries: ["Synthetic"], shards: ["n"]});
  }
  assert(url.endsWith("/n.json"));
  schemaShardRequests += 1;
  return Response.json([["New Test City", 0, schemaShardRequests === 1 ? "__proto__" : 0, 0, 1000, 2000, 0, 100]]);
}});
const schemaFailures = await Promise.allSettled([schemaPlaces.preload(), schemaPlaces.preload()]);
for (const failure of schemaFailures) {
  assert.equal(failure.status, "rejected");
  assert(failure.reason instanceof TypeError);
  assert.equal(failure.reason.message, "Invalid GeoNames index data.");
}
assert.equal(schemaFailures[0].reason, schemaFailures[1].reason);
assert.equal(schemaIndexRequests, 1);
await assert.rejects(schemaPlaces.searchCities("new"), {name: "TypeError", message: "Invalid GeoNames shard data."});
const [schemaFirst, schemaConcurrent] = await Promise.all([schemaPlaces.searchCities("new"), schemaPlaces.searchCities("new t")]);
assert.equal(schemaFirst[0].admin1, "");
assert.equal(schemaFirst[0].timeZone, "UTC");
assert.deepEqual(schemaFirst, schemaConcurrent);
const mutableMetadata = await schemaPlaces.preload();
mutableMetadata.timeZones[0] = "Synthetic/Mutation";
mutableMetadata.shards.length = 0;
assert.deepEqual((await schemaPlaces.preload()).timeZones, ["UTC"]);
assert.deepEqual(await schemaPlaces.searchCities("new"), schemaFirst);
assert.equal(schemaIndexRequests, 2);
assert.equal(schemaShardRequests, 2);
const envelope = createNatalEnvelope(chart, {extensions: {syntheticSecret: "PRIVATE_DIAGNOSTIC_SENTINEL"}});
const encoded = serializeNatalEnvelope(envelope);
const parsed = parseNatalEnvelope(encoded);
assert.equal(parsed.ok, true);
const replayInput = natalReplayInput(parsed.envelope);
assert.equal(replayInput.houseSystem, "placidus");
const replayed = natalChart(replayInput);
assert.deepEqual(replayed.bodies, chart.bodies);
assert.deepEqual(replayed.angles, chart.angles);
assert.deepEqual(replayed.houses, chart.houses);
assert.deepEqual(replayed.flags, chart.flags);
assert.equal(parsed.envelope.extensions.syntheticSecret, "PRIVATE_DIAGNOSTIC_SENTINEL");
const diagnostic = JSON.stringify(redactNatalEnvelope(parsed.envelope));
for (const secret of ["PRIVATE_DIAGNOSTIC_SENTINEL", "2001-12-21", ENGINE_VERSION, "78.2232", "15.6267"]) assert(!diagnostic.includes(secret));
const explicitReference = natalChart(resolveBirth({date: "2000-02-29", time: "08:30", timeZone: "UTC", timeKnown: false}));
const unknownEnvelope = createNatalEnvelope(explicitReference);
assert.equal(unknownEnvelope.receipt.reference, "supplied-instant");
assert.equal(unknownEnvelope.receipt.instant, "2000-02-29T08:30:00.000Z");
assert.equal(natalChart(natalReplayInput(unknownEnvelope)).houses, null);
const echoedUnknown = natalChart({utc: "2000-02-29T08:30:00Z", timeKnown: false, flags: ["no-time", "lmt", "no-time", "lmt"]});
assert.deepEqual(echoedUnknown.input.flags, ["lmt"]);
assert.deepEqual(echoedUnknown.flags, ["lmt", "no-time"]);
const echoedPolar = natalChart({...chart.input, flags: ["polar-fallback", "polar-fallback"]});
assert.deepEqual(echoedPolar.input.flags, []);
assert.deepEqual(echoedPolar.flags, ["polar-fallback", "polar-angles"]);
for (const value of [echoedUnknown, echoedPolar]) {
  const parsedEcho = parseNatalEnvelope(serializeNatalEnvelope(createNatalEnvelope(value)));
  assert.equal(parsedEcho.ok, true);
  assert.deepEqual(natalChart(natalReplayInput(parsedEcho.envelope)), value);
}
assert.equal(createNatalEnvelope(echoedUnknown).receipt.instant, "2000-02-29T08:30:00.000Z");
assert.equal(synastry(echoedPolar, echoedUnknown).a, echoedPolar);
const legacy = {...echoedPolar, input: {...echoedPolar.input, flags: ["polar-fallback"]}, flags: ["polar-fallback", "polar-fallback"]};
const normalized = synastry(legacy, echoedUnknown).a;
assert.notEqual(normalized, legacy);
assert.equal(normalized.bodies, legacy.bodies);
assert.equal(normalized.angles, legacy.angles);
assert.equal(normalized.houses, legacy.houses);
assert.equal(normalized.aspects, legacy.aspects);
assert.deepEqual(normalized.input.flags, []);
assert.deepEqual(legacy.flags, ["polar-fallback", "polar-fallback"]);
assert.throws(() => synastry({...echoedPolar, flags: []}, echoedUnknown), RangeError);
let hooks = 0;
const accessorFlags = ["lmt"];
Object.defineProperty(accessorFlags, "0", {get() { hooks++; return "lmt"; }});
for (const flags of [["PRIVATE_FLAG_SENTINEL"], ["dst-gap", "dst-fold"], ["no-time"], ["polar-fallback"], "lmt", new Set(["lmt"]), [null], Array(1), accessorFlags, Array(65).fill("lmt")]) {
  assert.throws(() => natalChart({utc: "2000-01-01T00:00:00Z", flags}), (error) => error instanceof RangeError && !error.message.includes("PRIVATE_FLAG_SENTINEL"));
}
assert.equal(hooks, 0);
const iterableFlags = ["lmt"];
iterableFlags[Symbol.iterator] = () => { throw new Error("Custom iterator called"); };
assert.deepEqual(natalChart({utc: "2000-01-01T00:00:00Z", flags: iterableFlags}).flags, ["lmt"]);
let latitudeReads = 0;
const captured = natalChart({utc: "2000-01-01T00:00:00Z", get latitude() { return ++latitudeReads === 1 ? 0 : 999; }, longitude: 0});
assert.equal(latitudeReads, 1);
assert.equal(captured.input.latitude, 0);
const originalFormatter = Intl.DateTimeFormat;
let intlCalls = 0;
try {
  Intl.DateTimeFormat = function() { intlCalls++; throw new Error("Invalid settings reached Intl"); };
  for (const settings of [{latitude: 91, longitude: 0}, {houseSystem: null}, {timeKnown: null}, {time: null}]) {
    assert.throws(() => resolveBirth({date: "2000-01-01", time: "12:00", timeZone: "UTC", ...settings}), RangeError);
  }
} finally { Intl.DateTimeFormat = originalFormatter; }
assert.equal(intlCalls, 0);
assert.equal(parseNatalEnvelope("{" ).ok, false);
assert.equal(parseNatalEnvelope(" ".repeat(65537)).ok, false);
const degreePerDay = (_body, date) => (date.getTime() / 86_400_000) % 360;
assert.deepEqual(findLongitudeCrossingsWith(degreePerDay, "Sun", 1.5, new Date(0), new Date(4 * 86_400_000), 1).map((crossing) => crossing.retrograde), [false]);
assert.deepEqual(searchLongitudeCrossingsWith(degreePerDay, "Sun", 1.5, new Date(0), new Date(4 * 86_400_000), {stepDays: 1, maxSamples: 2}), {status: "refused", reason: "sample-budget", samples: 0, maxSamples: 2, crossings: []});
assert.equal(searchLongitudeCrossings("Moon", 0, new Date("2000-01-01"), new Date("2007-02-13"), {stepDays: 0.25}).crossings.length, 95);
assert.equal(annualProfection("virgo", 34).sign, "cancer");
assert.deepEqual(firdariaPeriods("night", {variant: "bonatti"}).map((period) => period.endAge), [9, 20, 32, 39, 42, 44, 54, 62, 75]);
assert.equal(releasingAt("pisces", "2000-01-01", new Date(Date.parse("2000-01-01") + 1305 * 86_400_000)).periods[3].sign, "gemini");
// Saunders, "Solar Arc Directions" (1996), p. 3, Figure 1: Christopher Reeve (1952-2004), true SA 42°20′.
assert.equal(Math.floor(solarArc("1952-09-25T07:12:00Z", "1995-05-26T06:02:46Z").arc * 60), 42 * 60 + 20);
assert.equal("annualProfection" in await import("@zodiacs/engine"), false);
// The time basis: from 1972, TT from the leap seconds and UT1 from IERS; a
// chart can be given on UT1 or TT, and the Vedic ayanamsa reads its clock.
const leapChart = natalChart({utc: "1990-06-15T12:30:00Z", timeKnown: false});
assert.deepEqual(leapChart.timeScale.leapSeconds, {taiMinusUtc: 25, listed: true});
assert.equal(leapChart.deltaT.model, "iers-utc/1");
assert.equal(natalChart({utc: "1960-06-15T12:30:00Z", timeKnown: false}).deltaT.model, "zodiacs-deltat/1");
const ttChart = natalChart({utc: "1990-06-15T12:30:00Z", timeScale: "tt", latitude: 40, longitude: -74});
assert.equal(ttChart.timeScale.input, "tt");
assert.deepEqual(vedic.siderealChart(ttChart, "lahiri").ayanamsaValue.timeScale, ttChart.timeScale);
assert.throws(() => natalChart({utc: "1990-06-15T12:30:00Z", timeScale: "tai"}), RangeError);
// The time entry gives that clock and the frame of date without the ephemeris: the last leap second, a chart's ΔT, the root's span.
assert.equal(time.timeBasis(Date.UTC(2017, 0, 1)).timeScale.leapSeconds.taiMinusUtc, 37);
assert.equal(time.timeBasis(Date.UTC(2017, 0, 1) - 1).timeScale.leapSeconds.taiMinusUtc, 36);
assert.deepEqual(time.timeBasis(Date.parse("1990-06-15T12:30:00Z")).deltaT, leapChart.deltaT);
assert.equal(time.EPHEMERIS_SPAN, EPHEMERIS_SPAN);
assert(Object.isFrozen(time.eclipticFrame(0).rows));
assert.throws(() => time.timeBasis(Number.NaN), RangeError);
assert.deepEqual(time.timeBands(leapChart), {tt: 0, ut1: leapChart.timeScale.ut1MinusUtc.sigma});
// Wall times before 1970 read the packed tzdb 2026f history, loaded lazily.
assert.equal(TZDB.version, "2026f");
assert.throws(() => resolveLocalToUtc("1947-07-01", "12:00", "Europe/Stockholm"), (error) => error instanceof ZoneHistoryNotLoadedError && /prepareLocalTime/.test(error.message));
await prepareLocalTime("1947-07-01", "Europe/Stockholm");
const stockholm = resolveLocalToUtc("1947-07-01", "12:00", "Europe/Stockholm");
assert.equal(stockholm.offsetMinutes, 60);
assert.equal(stockholm.zone.dataForm, "main+backzone");
await prepareLocalTime("1870-06-15", "America/New_York");
const birthplace = resolveLocalToUtc("1870-06-15", "12:00", "America/New_York", {longitude: -78.88});
assert.equal(birthplace.utc.toISOString(), "1870-06-15T17:15:31.000Z");
assert.deepEqual(birthplace.flags, ["lmt"]);
assert.equal(julianToGregorian("1917-10-25"), "1917-11-07");
assert.equal(resolveLocalToUtc("1917-10-25", "12:00", "Etc/GMT-3", {calendar: "julian"}).utc.toISOString(), "1917-11-07T09:00:00.000Z");
assert.throws(() => resolveLocalToUtc("2000-01-01", "12:00", "UTC", {calender: "julian"}), RangeError);
// A date a calendar changeover skipped, given with no country, is flagged; with the country, the note says it instead.
const skipped = resolveLocalToUtc("1752-09-08", "12:00", "Etc/UTC");
assert.deepEqual(skipped.flags, ["calendar-unknown"]);
assert(natalChart({utc: skipped.utc, flags: skipped.flags}).flags.includes("calendar-unknown"));
assert.deepEqual(resolveLocalToUtc("1752-09-08", "12:00", "Etc/UTC", {country: "GB"}).flags, []);
// A country the table does not date leaves it flagged; a receipt refuses the flag on an instant no changeover skipped.
assert.deepEqual(resolveLocalToUtc("1752-09-08", "12:00", "Etc/UTC", {country: "ZZ"}).flags, ["calendar-unknown"]);
assert.throws(() => createNatalEnvelope(natalChart({utc: "1990-05-03T12:00:00Z", flags: ["calendar-unknown"]})));
assert.throws(() => resolveBirth({date: "2000-01-01", time: "12:00", timeZone: "UTC", calender: "julian"}), RangeError);
const windowed = birthWindow({start: "2001-12-21T08:40:00Z", end: "2001-12-21T09:20:00Z", latitude: 78.2232, longitude: 15.6267, houseSystem: "placidus"});
assert.equal(windowed.verification, "sampled at one-second resolution");
assert.equal(WINDOW_VERIFICATION, windowed.verification);
assert(windowed.flags.includes("polar-fallback"));
assert.deepEqual(windowed.unresolved, []);
assert(new WindowBudgetError() instanceof Error);
assert.equal(windowed.cells.reduce((total, cell) => total + cell.milliseconds, 0), 40 * 60_000);
for (const cell of windowed.cells) {
  const at = natalChart({utc: cell.start, latitude: 78.2232, longitude: 15.6267, houseSystem: "placidus"});
  assert.equal(cell.features.houseSystem, at.houses.system);
  for (const body of at.bodies) {
    assert.equal(cell.features.signs[body.body], body.sign);
    assert.equal(cell.features.houses[body.body], houseOf(body.lon, at.houses.cusps));
  }
}
assert.throws(() => birthWindow({start: "2000-01-01T00:00:00Z", end: "2000-01-03T00:00:01Z", latitude: 0, longitude: 0}), RangeError);
assert.equal("housePosition" in root, false);
const houseInput = {gastHours: 0.5, latitude: 55, longitude: 0, obliquity: 23.4392911};
assert.equal(houses.coAscendants(houseInput).equatorialAscendant, root.eastPointOf(houseInput));
const ascendantPosition = houses.housePosition("campanus", houseInput, {lon: root.computeAngles(houseInput).asc});
assert(Math.abs(((ascendantPosition - 1 + 6) % 12) - 6) < 1e-9);
assert.deepEqual(houses.houseSpeeds("placidus", {...houseInput, latitude: 70}).cusps, Array(12).fill(0));
const moonReturns = planetaryReturns(chart, "Moon", "2002-01-01", "2002-02-01");
assert.equal(moonReturns.status, "complete");
assert.equal(moonReturns.returns.length, 1);
assert.equal(planetaryReturns(chart, "Moon", "2002-01-01", "2002-02-01", {maxSamples: 3}).status, "refused");
// The techniques entry, on an invented birth and the polar chart above: each
// return puts its body back on the natal longitude; a Davison chart is cast
// for the mean of the two instants; a composite body is the nearer midpoint;
// the dignities are the cited tables'; the void-of-course and Moon-sign
// functions agree with the charts.
assert.equal("solarReturn" in root, false);
const wrapped = (degrees) => Math.abs(((degrees % 360) + 540) % 360 - 180);
const invented = natalChart({utc: "2000-02-29T12:00:00Z", latitude: 0, longitude: 180, houseSystem: "placidus"});
const solarReturned = techniques.solarReturn(invented, "2010-03-01");
assert.equal(solarReturned.selection, "nearest");
assert(wrapped(solarReturned.chart.bodies[0].lon - invented.bodies[0].lon) < 1e-6);
assert(Math.abs(solarReturned.instant.getTime() - Date.parse("2010-03-01")) < 3 * 86_400_000);
const lunarReturned = techniques.lunarReturn(invented, "2010-03-01");
assert(wrapped(lunarReturned.chart.bodies[1].lon - invented.bodies[1].lon) < 1e-5);
assert(lunarReturned.instant.getTime() > Date.parse("2010-03-01") && lunarReturned.instant.getTime() < Date.parse("2010-03-29"));
const davison = techniques.davisonChart(invented, chart);
assert.equal(davison.instant.getTime(), Math.floor((invented.input.utc.getTime() + chart.input.utc.getTime()) / 2));
const composite = techniques.compositeChart(invented, chart);
const [sunA, sunB] = [invented.bodies[0].lon, chart.bodies[0].lon];
assert(wrapped(composite.bodies.find((row) => row.body === "Sun").lon - (sunA + (((sunB - sunA + 540) % 360) - 180) / 2)) < 1e-9);
assert.equal(techniques.dignityFor("Sun", "leo"), "domicile");
assert.deepEqual(techniques.essentialDignities("Mars", 10, "day").dignities, ["domicile"]);
assert.deepEqual(techniques.EGYPTIAN_TERMS.aries.map(([planet]) => planet), ["Jupiter", "Venus", "Mercury", "Mars", "Saturn"]);
const moonSign = (at) => natalChart({utc: at, timeKnown: false}).bodies[1].sign;
const moonSigns = techniques.moonSignsBetween("2020-06-01T00:00:00Z", "2020-06-05T00:00:00Z");
assert.equal(moonSigns[0], moonSign("2020-06-01T00:00:00Z"));
assert.equal(moonSigns.at(-1), moonSign("2020-06-05T00:00:00Z"));
const voids = techniques.voidOfCourseWindows("2020-06-01T00:00:00Z", "2020-06-08T00:00:00Z");
assert(voids.length > 0);
const voidStatus = techniques.voidOfCourseAt(new Date((voids[0].from.getTime() + voids[0].to.getTime()) / 2));
assert.equal(voidStatus.isVoid, true);
assert.equal(voidStatus.current.to.getTime(), voids[0].to.getTime());
assert.equal(moonSign(new Date(voids[0].to.getTime() + 1000).toISOString()), voids[0].nextSign);
// The lite entry: copies of the root's declinations and the techniques
// entry's composite and dignities, with the same answers and not the same
// functions, and the sect under a named convention, whose ecliptic one is the
// root's sectOf.
assert.equal(Object.keys(lite).length, 27);
assert.equal("sectReading" in root, false);
const liteBodies = chart.bodies.map(({body, lon, lat}) => ({body, lon, lat}));
assert.deepEqual(lite.findDeclinationAspects(liteBodies, 23.4392911), findDeclinationAspects(liteBodies, 23.4392911));
assert.notEqual(lite.findDeclinationAspects, findDeclinationAspects);
assert.deepEqual(lite.compositeMidpoints(invented.bodies, chart.bodies), techniques.compositeMidpoints(invented.bodies, chart.bodies));
assert.deepEqual(lite.essentialDignities("Mars", 10, "day"), techniques.essentialDignities("Mars", 10, "day"));
assert.equal(lite.sectReading({convention: "ecliptic", ascendant: chart.angles.asc, sunLon: chart.bodies[0].lon}).sect, root.sectOf(chart.angles.asc, chart.bodies[0].lon));
assert.equal(lite.sectReading({convention: "altitude", sunAltitude: 0, sunLon: 0}).sect, "day");
assert.throws(() => lite.sectReading({sunAltitude: 1, sunLon: 0}), RangeError);
// The core entry: from 3.0.0 the root under its 2.x name, each of its names
// the root's own, so one setting for both; on astronomy-engine, with no DE440
// pack loaded, until useDe440() (the last block).
assert.deepEqual(Object.keys(core).sort(), Object.keys(root).sort());
for (const name of Object.keys(root)) assert.equal(core[name], root[name], name);
assert.equal(core.defaultEphemeris().name, "astronomy-engine");
assert.equal(core.defaultEphemeris().de440.opened, false);
assert.deepEqual(core.natalChart({utc: "2001-12-21T00:00:00Z", latitude: 78.2232, longitude: 15.6267, houseSystem: "placidus"}), chart);
assert.deepEqual(core.natalChart({utc: "2000-01-01T12:00:00Z", timeKnown: false}).ephemeris, {...root.EPHEMERIS});
// The sky entry: the Sun's rise at Greenwich on 2024-06-21, a Friday, begins
// Venus's day; its hours follow the Chaldean order; the rise is where the
// Sun's upper limb meets the standard refraction.
assert.equal("skyEvents" in root, false);
const greenwich = {latitude: 51.48, longitude: 0};
const day = sky.planetaryHours(greenwich, "2024-06-21");
assert.equal(day.status, "complete");
assert.equal(day.ruler, "Venus");
assert.equal(day.hours.length, 24);
day.hours.forEach((hour, index) => assert.equal(hour.ruler, sky.CHALDEAN_ORDER[(sky.CHALDEAN_ORDER.indexOf("Venus") + index) % 7]));
const sunEvents = sky.skyEvents("Sun", greenwich, "2024-06-21T00:00:00Z", "2024-06-22T00:00:00Z");
assert.equal(sunEvents.status, "complete");
assert.deepEqual(sunEvents.events.map((event) => event.kind), ["lower-transit", "rise", "upper-transit", "set"]);
const sunrise = sunEvents.events[1];
assert.equal(sunrise.at.getTime(), day.sunrise.getTime());
assert(sunrise.altitude < -sky.STANDARD_REFRACTION_ARCMIN / 60 && sunrise.altitude > -sky.STANDARD_REFRACTION_ARCMIN / 60 - 0.3);
const noon = Date.parse("2024-06-21T12:00:00Z");
assert.equal(sky.planetaryHourAt(greenwich, noon).hour.ruler, day.hours.find((hour) => hour.start.getTime() <= noon && noon < hour.end.getTime()).ruler);
assert.throws(() => sky.skyEvents("Sun", {latitude: 91, longitude: 0}, "2024-06-21T00:00:00Z", "2024-06-22T00:00:00Z"), RangeError);
// What else 1.0 adds (the zone history above throws its ZoneHistoryNotLoadedError):
// calc's ayanamsa epochs anywhere in EPHEMERIS_SPAN, which rc.17 refused outside
// 1800 to 2200, and its refusal beyond; the frozen tables, and the lookups that
// return their entries; and SIDEREAL_TIME_RATE, of which the deprecated
// SIDEREAL_RATE is the same number.
{
  const calcEntry = await import("@zodiacs/engine/calc");
  const earlyEpoch = calcEntry.calc({body: "Moon", time: "2000-02-29", zodiac: {sidereal: {epoch: {jd: 2086302.5, scale: "tt"}, value: 10.5}}});
  assert.equal(earlyEpoch.status, "ok");
  const farEpoch = calcEntry.calc({body: "Moon", time: "2000-02-29", zodiac: {sidereal: {epoch: {jd: 0.5, scale: "tt"}, value: 23.85}}});
  assert.equal(farEpoch.status, "refused");
  assert.equal(farEpoch.reason, "epoch-out-of-range");
  const rootEntry = await import("@zodiacs/engine");
  assert(rootEntry.EPHEMERIS_SPAN !== undefined && farEpoch.epochSpan === rootEntry.EPHEMERIS_SPAN);
  const aries = rootEntry.signForLongitude(15);
  assert(aries === rootEntry.SIGNS[0] && Object.isFrozen(aries));
  const trine = rootEntry.matchAspect("Sun", 0, "Mars", 120)?.definition;
  assert(rootEntry.ASPECTS.includes(trine) && Object.isFrozen(trine));
  // An export that is missing reads as undefined, which Object.isFrozen calls frozen.
  for (const name of ["SIGNS", "ASPECTS", "ASPECT_TYPES", "SIGN_SLUGS", "SIGN_NAMES", "ELEMENTS", "MODALITIES", "HOUSE_SYSTEMS", "POLAR_UNDEFINED_HOUSE_SYSTEMS", "LOTS"]) {
    assert(Array.isArray(rootEntry[name]) && Object.isFrozen(rootEntry[name]), name);
  }
  assert(rootEntry.SIGNS.every(Object.isFrozen) && rootEntry.ASPECTS.every(Object.isFrozen));
  assert.equal(rootEntry.SIGN_NAMES, rootEntry.SIGN_SLUGS);
  for (const name of ["CALC_BODIES", "CALC_AYANAMSAS", "CALC_FRAMES"]) assert(Array.isArray(calcEntry[name]) && Object.isFrozen(calcEntry[name]), name);
  const housesEntry = await import("@zodiacs/engine/houses");
  assert.equal(typeof housesEntry.SIDEREAL_TIME_RATE, "number");
  assert.equal(housesEntry.SIDEREAL_RATE, housesEntry.SIDEREAL_TIME_RATE);
}
{
  const conventionsEntry = await import("@zodiacs/engine/conventions");
  const envelope = createNatalEnvelope(natalChart({utc: "2000-01-01T12:00:00Z", latitude: 51.5, longitude: -0.1, houseSystem: "placidus"}));
  const natal = envelope.receipt;
  assert.deepEqual(natal.conventionIds, conventionsEntry.natalConventionIds(envelope));
  assert(natal.conventionIds.includes("conventionIds:zodiacs-conventions-registry;receipt-and-result;sorted-unique;in-receipt"));
  assert(natal.conventionIds.includes("ephemeris:astronomy-engine@2.1.19") && natal.conventionIds.includes("time-basis:iers"));
  assert.deepEqual(envelope.requiredFeatures, ["convention-ids"]);
  assert.equal(conventionsEntry.conventionAddress("zodiac:tropical"), "https://zodiacs.org/developers/conventions/#zodiac:tropical");
  assert.deepEqual(conventionsEntry.parseConventionId("frame:a:b"), {namespace: "frame", value: "a:b"});
  assert.equal(parseNatalEnvelope(serializeNatalEnvelope(createNatalEnvelope(natalChart({utc: "2000-01-01T12:00:00Z"})))).ok, true);
}
{
  // The DE440 entry: it refuses what is not a pack, and the root's switch runs a source.
  const de440 = await import("@zodiacs/engine/de440");
  await assert.rejects(() => de440.openDe440Pack(new Uint8Array(64), { expectDigest: "0".repeat(64) }), de440.De440Error);
  const flat = { ephemeris: { name: "flat", version: "0" }, place: () => ({ lon: 10, lat: 0 }), trueNode: () => 20 };
  const rows = root.withEphemeris(flat, () => positions("2000-01-01T12:00:00Z"));
  assert.equal(rows.find((row) => row.body === "Sun").lon, 10);
  assert.equal(rows.find((row) => row.body === "North Node").lon, 20);
  assert.notEqual(positions("2000-01-01T12:00:00Z").find((row) => row.body === "Sun").lon, 10);
}
{
  // The shipped DE440 pack: the sealed bytes docs/de440.md names, opened with no
  // file and no digest from the caller, and a chart from it inside the root's
  // switch. The Sun is held to the conformance suite's vector L1-POS-0001
  // (JPL Horizons, DE441, in the IAU 2006/2000A true ecliptic of date), 1″.
  const shipped = await import("@zodiacs/engine/de440/pack");
  const { createHash } = await import("node:crypto");
  const bytes = shipped.de440PackBytes();
  assert.equal(bytes.byteLength, 2489664);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), "51428874d9a47213abc0ff42cbcec65f338624eaa2d8831f0e6ddc3654bf1fa7");
  assert.equal(shipped.DE440_PACK.sha256, "51428874d9a47213abc0ff42cbcec65f338624eaa2d8831f0e6ddc3654bf1fa7");
  const source = await shipped.openShippedDe440Pack();
  assert.deepEqual(source.ephemeris, { name: "jpl-de440", version: shipped.DE440_PACK.sha256 });
  const instant = new Date(Math.round((2397195.6924745925 - 2440587.5) * 86400000));
  const chart = root.withEphemeris(source, () => natalChart({ utc: instant, timeScale: "tt", timeKnown: false }));
  assert.deepEqual(chart.ephemeris, source.ephemeris);
  const sun = chart.bodies.find((row) => row.body === "Sun");
  assert(Math.abs(sun.lon - 353.0330254813) * 3600 <= 1 && Math.abs(sun.lat - -0.0000304792) * 3600 <= 1, "the shipped pack's Sun is not within 1 arcsecond of Horizons");
  // The default source (3.0.0): a plain call is on astronomy-engine, which no
  // opening of the pack changes; setDefaultEphemeris("de440") with no pack
  // loaded stays on it, flagged; useDe440() loads the shipped pack and makes it
  // the default, and a plain call is then on it, names it, and gives the same
  // Sun; after setDefaultEphemeris("astronomy-engine") it is on astronomy-engine
  // and names it, unflagged.
  const plainInput = { utc: instant, timeScale: "tt", timeKnown: false };
  assert.equal(root.defaultEphemeris().name, "astronomy-engine");
  assert.match(root.defaultEphemeris().de440.error, /useDe440\\(\\) from @zodiacs\\/engine\\/de440\\/pack/);
  assert.deepEqual(natalChart(plainInput).ephemeris, { ...root.EPHEMERIS });
  root.setDefaultEphemeris("de440");
  assert.deepEqual(natalChart(plainInput).flags, ["no-time", "de440-unavailable"]);
  assert.equal(shipped.useDe440(), shipped.shippedDe440Source());
  assert.equal(shipped.useDe440(), shipped.shippedDe440Source());
  assert.deepEqual(root.defaultEphemeris().de440.version, shipped.DE440_PACK.sha256);
  const plain = natalChart(plainInput);
  assert.deepEqual(plain.ephemeris, source.ephemeris);
  assert.deepEqual(plain.bodies, chart.bodies);
  // Never a silent fallback (1.1.0-rc.10): outside the pack's years the chart
  // names astronomy-engine and is flagged; calc() and birthWindow() are on the
  // pack with natalChart(); the caller's own choice is named and not flagged.
  assert.deepEqual(plain.flags, ["no-time"]);
  const outside = natalChart({ utc: "1700-06-01T00:00:00Z", timeKnown: false });
  assert.deepEqual(outside.ephemeris, { ...root.EPHEMERIS });
  assert.equal(outside.flags.at(-1), "outside-de440-span");
  assert(outside.bodies.every((row) => row.ephemeris === "astronomy-engine" && row.fallback === "outside-de440-span"));
  const calcEntry = await import("@zodiacs/engine/calc");
  const windowEntry = await import("@zodiacs/engine/window");
  // The same instant given the same way, so that the two read one Date: calc()'s Sun is natalChart()'s to the bit.
  const sunOnPack = calcEntry.calc({ body: "Sun", time: "1990-04-15T08:30:00Z" });
  const sunOfChart = natalChart({ utc: "1990-04-15T08:30:00Z", timeKnown: false }).bodies.find((row) => row.body === "Sun");
  assert.deepEqual([sunOnPack.lon, sunOnPack.lat, sunOnPack.speeds.lon], [sunOfChart.lon, sunOfChart.lat, sunOfChart.speed]);
  assert.deepEqual(sunOnPack.receipt.engine.ephemeris, source.ephemeris);
  assert.deepEqual(sunOnPack.flags, []);
  const windowOnPack = windowEntry.birthWindow({ start: "1990-04-15T08:00:00Z", end: "1990-04-15T08:10:00Z", latitude: 51.5, longitude: -0.12 });
  assert.deepEqual(windowOnPack.ephemeris, source.ephemeris);
  assert.deepEqual(windowOnPack.flags, []);
  root.setDefaultEphemeris("astronomy-engine");
  assert.equal(root.defaultEphemeris().name, "astronomy-engine");
  const chosen = natalChart(plainInput);
  assert.deepEqual(chosen.ephemeris, { ...root.EPHEMERIS });
  assert.deepEqual(chosen.flags, ["no-time"]);
  assert(chosen.bodies.every((row) => row.ephemeris === "astronomy-engine" && !("fallback" in row)));
}
{
  // The minor bodies (3.0.0): Chiron at JD 2378497.234567 TT, the first of the
  // independent checks from JPL Horizons (src/fixtures/minor-bodies-horizons-oos.json):
  // 231.3383009, 2.1202538 degrees, within 5 arcseconds on astronomy-engine's
  // Earth and 1 on the pack's, which useDe440() makes the default; outside the
  // tables' span, refused.
  const minor = await import("@zodiacs/engine/minor-bodies");
  const at = new Date(Math.round((2378497.234567 - 2440587.5) * 86400000));
  const near = (place, limit) => Math.abs(place.lon - 231.3383009) * 3600 <= limit && Math.abs(place.lat - 2.1202538) * 3600 <= limit;
  root.setDefaultEphemeris("astronomy-engine");
  const plainChiron = minor.minorBodyPosition(minor.chiron, at, { timeScale: "tt" });
  assert.equal(plainChiron.ephemeris.name, "astronomy-engine");
  assert(near(plainChiron, 5), "Chiron on astronomy-engine is not within 5 arcseconds of Horizons");
  (await import("@zodiacs/engine/de440/pack")).useDe440();
  const packChiron = minor.minorBodyPosition(minor.chiron, at, { timeScale: "tt" });
  assert.equal(packChiron.ephemeris.name, "jpl-de440");
  assert(near(packChiron, 1), "Chiron on the pack is not within 1 arcsecond of Horizons");
  root.setDefaultEphemeris("astronomy-engine");
  assert.deepEqual(minor.minorBodyPositions("2000-01-01T00:00:00Z").map((place) => place.body), ["Chiron", "Ceres", "Pallas", "Juno", "Vesta"]);
  assert.throws(() => minor.minorBodyPosition(minor.chiron, "1799-12-31T00:00:00Z"), RangeError);
}
console.log(JSON.stringify({version: ENGINE_VERSION, minorBodies: "passed", de440: "passed", de440Pack: "passed", birthWindow: "passed", techniques: "passed", sky: "passed", houses: "passed", planetaryReturns: "passed", timeBasis: "passed", timeEntry: "passed", liteEntry: "passed", zoneHistory: "passed", timing: "passed", configuredAspects: "passed", exactAspectBoundaries: "passed", chartDeclinations: "passed", sunConvention: "passed", boundMargin: "passed", exactSeparation: "passed", ephemerisSpan: "passed", metadata: "passed", bodyLabels: "passed", ephemerisRangeErrors: "passed", crossings: "passed", publicExamples: "passed", errors: "passed", optionalIsolation: "passed", geoRetry: "passed", geoSchemaRecovery: "passed", geoCacheMutationIsolation: "passed", natalEnvelope: "passed", redactedDiagnostic: "passed", typedFlagCompatibility: "passed", derivedEchoReplay: "passed", suppliedChartMetadata: "passed", flagRejections: "passed", scalarSnapshots: "passed", civilSettingsBeforeIntl: "passed", oneZeroAdditions: "passed", conventionIds: "passed"}));
`
);
const result = JSON.parse(run(process.execPath, ["consumer.mjs"]).trim());

// Never a silent fallback, on the installed package itself (1.1.0-rc.10). The
// pack is base64 text in one file under dist/ (dist/de440-pack.js from
// 3.0.0). That text is taken away (missing), changed in one character
// (damaged: the SHA-256 is wrong), cut short (damaged) and replaced by text
// that is not base64 (undecodable); each time a new process, which calls
// useDe440(), must find every result flagged "de440-unavailable" and naming
// astronomy-engine, and nothing naming DE440. The file is restored; a process
// that asks for the pack with setDefaultEphemeris("de440") and no useDe440()
// must find the same (not loaded, from 3.0.0), and a last process, which
// calls useDe440(), must find the pack whole again and nothing flagged.
const distDirectory = join(directory, "node_modules/@zodiacs/engine/dist");
const packText = /"([A-Za-z0-9+/=]{3000000,})"/u;
const holders = readdirSync(distDirectory).filter((name) => name.endsWith(".js") && packText.test(readFileSync(join(distDirectory, name), "utf8")));
assert.equal(holders.length, 1, "exactly one installed file holds the pack's text");
const holder = join(distDirectory, holders[0]);
const whole = readFileSync(holder, "utf8");
const text = whole.match(packText)[1];
writeFileSync(
  join(directory, "fallback.mjs"),
  `
import assert from "node:assert/strict";
import * as root from "@zodiacs/engine";
import { calc, chart, events, searchStations, searchLunations } from "@zodiacs/engine/calc";
import { birthWindow } from "@zodiacs/engine/window";
import * as techniques from "@zodiacs/engine/techniques";
import { bodyLongitude, bodyLongitudeDetailed } from "@zodiacs/engine/internal";
import { createNatalEnvelope, parseNatalEnvelope, serializeNatalEnvelope } from "@zodiacs/engine/receipt";
import { useDe440 } from "@zodiacs/engine/de440/pack";
import * as minor from "@zodiacs/engine/minor-bodies";
import * as relocation from "@zodiacs/engine/relocation";
const expectUnavailable = process.argv[2] !== "whole";
// From 3.0.0 the shipped pack is the default after useDe440(), which throws where the pack cannot be opened and
// leaves the default on it; "not-loaded" asks for the pack with setDefaultEphemeris("de440") alone.
if (process.argv[2] === "not-loaded") root.setDefaultEphemeris("de440");
else {
  try {
    useDe440();
  } catch (error) {
    if (!expectUnavailable) throw error;
  }
}
const flags = expectUnavailable ? ["de440-unavailable"] : [];
const name = expectUnavailable ? "astronomy-engine" : "jpl-de440";
const birth = { utc: "1990-04-15T08:30:00Z", latitude: 51.5, longitude: -0.12 };
assert.equal(root.defaultEphemeris().name, "de440");
const status = root.defaultEphemeris().de440;
assert.equal(status.opened, !expectUnavailable);
assert.equal(typeof status.error, expectUnavailable ? "string" : "object");
const natal = root.natalChart(birth);
assert.deepEqual(natal.flags, flags);
assert.equal(natal.ephemeris.name, name);
assert(natal.bodies.every((row) => row.ephemeris === name && row.fallback === flags[0]));
assert.equal(JSON.stringify(natal).includes("jpl-de440"), !expectUnavailable);
const envelope = createNatalEnvelope(natal);
assert.deepEqual(envelope.receipt.resultFlags, flags);
assert.equal(envelope.receipt.engine.ephemeris.name, name);
assert.equal(parseNatalEnvelope(serializeNatalEnvelope(envelope)).ok, true);
assert(root.positions(birth.utc).every((row) => row.ephemeris === name && row.fallback === flags[0]));
assert.equal(root.moonPhase(birth.utc).ephemeris, name);
assert.equal(root.moonPhase(birth.utc).fallback, flags[0]);
assert.deepEqual(root.saturnReturn(birth.utc).flags, flags);
assert.equal(root.saturnReturn(birth.utc).ephemeris, name);
// chartPoints and chartDeclinations of a birth, and of the chart (1.1.0-rc.12): the chart's label, carried.
for (const derived of [root.chartPoints(birth), root.chartDeclinations(birth), root.chartPoints(natal), root.chartDeclinations(natal)]) {
  assert.deepEqual(derived.flags, flags);
  assert.equal(derived.ephemeris.name, name);
}
// From 3.0.0, True Black Moon Lilith, the one point read from an ephemeris, labels itself as a body does; and a
// minor body's place names the Earth it was reduced with, flagged as the chart is.
const lilith = root.chartPoints(birth).points.find((point) => point.point === "True Black Moon Lilith");
assert.equal(lilith.ephemeris, name);
assert.equal(lilith.fallback, flags[0]);
for (const place of [minor.minorBodyPosition(minor.ceres, birth.utc), ...minor.minorBodyPositions(birth.utc)]) {
  assert.deepEqual(place.flags, flags);
  assert.equal(place.ephemeris.name, name);
}
// The relocation entry: every result names what its bodies were read from, of a birth and of a supplied chart, and a
// relocated chart labels itself as any chart does.
for (const natalSource of [birth, natal]) {
  for (const result of [
    relocation.astrocartography(natalSource, { step: 10 }),
    relocation.localSpace(natalSource, { step: 10 }),
    relocation.pathCrossings(natalSource, { latitude: 51.5, longitude: -0.12 }, { latitude: 35.7, longitude: 139.7 }, { step: 10 }),
    relocation.angleLongitudeDetailed(natalSource, "Moon", "ASC", 30),
    relocation.relocatedChart(natalSource, { latitude: 35.7, longitude: 139.7 })
  ]) {
    assert.deepEqual(result.flags, flags);
    assert.equal(result.ephemeris.name, name);
  }
}
assert(relocation.relocatedChart(birth, { latitude: 35.7, longitude: 139.7 }).bodies.every((row) => row.ephemeris === name && row.fallback === flags[0]));
assert.deepEqual(root.searchLongitudeCrossings("Sun", 30, "1990-01-01T00:00:00Z", "1991-01-01T00:00:00Z").flags, flags);
for (const body of ["Sun", "Moon", "Pluto", "North Node"]) {
  const position = calc({ body, time: birth.utc });
  assert.deepEqual(position.flags, flags);
  assert.equal(position.receipt.engine.ephemeris.name, name);
}
const whole = chart({ time: birth.utc, place: { latitude: 51.5, longitude: -0.12 } });
assert.deepEqual(whole.chart.flags, flags);
assert.equal(whole.receipt.engine.ephemeris.name, name);
// A calendar date with no time is refused by calc's chart() too, unless the birth time is declared unknown.
assert.throws(() => chart({ time: "2000-01-01", place: { latitude: 51.5, longitude: -0.12 } }), { name: "RangeError", message: /calendar date with no time/ });
assert(chart({ time: "2000-01-01", timeKnown: false }).chart.flags.includes("no-time"));
const found = events({ kind: "longitude-crossing", body: "Sun", longitude: 30, from: "1990-01-01T00:00:00Z", to: "1991-01-01T00:00:00Z" });
assert.deepEqual(found.flags, flags);
assert.equal(found.receipt.engine.ephemeris.name, name);
const april = { from: "2024-04-01", to: "2024-05-01" };
const stations = searchStations({ ...april, body: "Mercury" });
const lunations = searchLunations({ ...april, phaseDegrees: 90 });
for (const search of [stations, lunations]) {
  assert.equal(search.status, "ok");
  assert.equal(search.ephemeris.name, name);
  assert.deepEqual(search.receipt.engine.ephemeris, natal.ephemeris);
  assert.deepEqual(search.flags, flags);
  for (const event of search.events) {
    assert.deepEqual(event.ephemeris, search.receipt.engine.ephemeris);
    assert.deepEqual(event.flags, flags);
  }
}
assert.deepEqual(stations.events.map(event => event.direction), ["retrograde", "direct"]);
assert.deepEqual(lunations.events.map(event => event.phaseDegrees), [90]);
const window = birthWindow({ start: "1990-04-15T08:00:00Z", end: "1990-04-15T08:10:00Z", latitude: 51.5, longitude: -0.12 });
assert.deepEqual(window.flags, flags);
assert.equal(window.ephemeris.name, name);
// The techniques entry (1.1.0-rc.11): a Date through its detailed form, objects, and a list's elements.
const returned = techniques.solarReturnInstantDetailed(25, "2024-03-01T00:00:00Z");
assert.equal(returned.value.getTime(), techniques.solarReturnInstant(25, "2024-03-01T00:00:00Z").getTime());
assert.deepEqual(returned.flags, flags);
assert.equal(returned.ephemeris.name, name);
for (const labelled of [
  techniques.voidOfCourseAt("2024-03-01T00:00:00Z"),
  techniques.compositeChart(birth, { utc: "1992-07-01T12:00:00Z" }),
  techniques.chartAspectPatterns(birth),
  ...techniques.moonIngresses("2024-03-01T00:00:00Z", "2024-03-06T00:00:00Z")
]) {
  assert.deepEqual(labelled.flags, flags);
  assert.equal(labelled.ephemeris.name, name);
}
const longitude = bodyLongitudeDetailed("Mars", new Date(birth.utc));
assert.equal(longitude.value, bodyLongitude("Mars", new Date(birth.utc)));
assert.deepEqual(longitude.flags, flags);
assert.equal(longitude.ephemeris.name, name);
console.log(JSON.stringify({ expected: process.argv[2], error: status.error, natalFlags: natal.flags, ephemeris: natal.ephemeris.name }));
`
);
const middle = Math.floor(text.length / 2);
const fallbackCases = {
  missing: "",
  "damaged-one-character": text.slice(0, middle) + (text[middle] === "A" ? "B" : "A") + text.slice(middle + 1),
  "damaged-cut-short": text.slice(0, 4 * Math.floor(text.length / 8)),
  undecodable: "not base64 !!"
};
const fallback = {};
try {
  for (const [label, replacement] of Object.entries(fallbackCases)) {
    writeFileSync(holder, whole.replace(text, replacement));
    fallback[label] = JSON.parse(run(process.execPath, ["fallback.mjs", "unavailable"]).trim());
    assert.deepEqual(fallback[label].natalFlags, ["de440-unavailable"]);
  }
} finally {
  writeFileSync(holder, whole);
}
fallback["not-loaded"] = JSON.parse(run(process.execPath, ["fallback.mjs", "not-loaded"]).trim());
assert.deepEqual(fallback["not-loaded"].natalFlags, ["de440-unavailable"]);
assert.match(fallback["not-loaded"].error, /^the shipped DE440 pack is not loaded: call useDe440\(\) from @zodiacs\/engine\/de440\/pack/);
fallback.restored = JSON.parse(run(process.execPath, ["fallback.mjs", "whole"]).trim());
assert.deepEqual(fallback.restored.natalFlags, []);

// A CommonJS consumer (from 3.0.0, which has no CommonJS stub and no "require"
// condition): require() of every entry point loads the very module import() of
// the same name loads, as require(esm) does unflagged on every Node in the
// engines range, and the two share one module state, so useDe440() through
// require() puts the root on the shipped pack.
writeFileSync(
  join(directory, "require.cjs"),
  `
const assert = require("node:assert/strict");
const entries = ${JSON.stringify(Object.keys(installed.exports).map((subpath) => (subpath === "." ? "@zodiacs/engine" : `@zodiacs/engine/${subpath.slice(2)}`)))};
const required = entries.map((name) => require(name));
const root = require("@zodiacs/engine");
const birth = { utc: "2000-01-01T12:00:00Z", timeKnown: false };
assert.equal(root.natalChart(birth).ephemeris.name, "astronomy-engine");
const source = require("@zodiacs/engine/de440/pack").useDe440();
assert.deepEqual(root.natalChart(birth).ephemeris, source.ephemeris);
assert.equal(require("@zodiacs/engine/calc").calc({ body: "Sun", time: birth.utc }).receipt.engine.ephemeris.name, "jpl-de440");
root.setDefaultEphemeris("astronomy-engine");
Promise.all(entries.map((name) => import(name))).then((imported) => {
  imported.forEach((entry, index) => assert.equal(entry, required[index], entries[index]));
  console.log(JSON.stringify({ entries: entries.length, required: "loaded", sameAsImport: true, useDe440: source.ephemeris.name }));
});
`
);
const requireCheck = JSON.parse(run(process.execPath, ["require.cjs"]).trim());
assert.equal(requireCheck.entries, Object.keys(manifest.exports).length);

report = {
  ...result,
  require: requireCheck,
  fallback,
  artifact,
  sha256: createHash("sha256").update(readFileSync(artifact)).digest("hex"),
  runtime: process.version,
  typescript: "5.9.3",
  typeRoots: "none (types: [])",
  directory,
  types: "passed"
};
} finally {
  rmSync(directory, { recursive: true, force: true });
}
console.log(JSON.stringify({ ...report, directoryRemoved: !existsSync(directory) }, null, 2));
