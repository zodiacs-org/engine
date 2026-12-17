// The seams of the 3.1.0-rc.1 time basis at 1972-01-01 and 1973-01-02, and
// the UT1 table from 1973-01-02 against the carried 3.0.0 archive's.
//
//   node docs/evidence/3.1.0-rc.1-20261207/seams/measure-seams.mjs > docs/evidence/3.1.0-rc.1-20261207/seams/results.json
//
// Run from the checkout after `npm run build`, with TMPDIR outside it. It
// reads this build's dist/time.js, the committed finals2000A rows
// (scripts/time-scale-sources/) and the carried 3.0.0 archive's dist/time.js
// (scripts/carried-archive.mjs, checked against its SHA-256), and prints one
// JSON object. Every number is this engine's own arithmetic: a regression
// record, not accuracy evidence.
import { readFileSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";

import { unpackCarried } from "../../../../scripts/carried-archive.mjs";

const ROOT = realpathSync(fileURLToPath(new URL("../../../../", import.meta.url)));
const outside = relative(ROOT, realpathSync(tmpdir()));
if (outside !== ".." && !outside.startsWith(`..${sep}`)) throw new Error("TMPDIR must be outside the checkout");
const DAY = 86_400_000;
const J2000 = Date.UTC(2000, 0, 1, 12);
const msOfMjd = (mjd) => (mjd - 40_587) * DAY;
const { timeBasis } = await import(pathToFileURL(resolve(ROOT, "dist/time.js")).href);
const ENGINE_VERSION = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8")).version;
const ut1Of = (ms, scale = "utc") => J2000 + timeBasis(ms, scale).ut1Days * DAY;
const ttOf = (ms, scale = "utc") => J2000 + timeBasis(ms, scale).ttDays * DAY;
const basisOf = (ms, scale = "utc") => timeBasis(ms, scale).timeScale.basis;

const LEAP = Date.UTC(1972, 0, 1);
const TABLE = Date.UTC(1973, 0, 2);
const firstUt1 = ut1Of(TABLE);
// The first UTC label whose bridge UT1 reaches the table's first UT1, by bisection to the spacing of doubles there.
let [low, high] = [TABLE - 10, TABLE];
for (let round = 0; round < 64; round += 1) {
  const middle = (low + high) / 2;
  if (middle === low || middle === high) break;
  if (ut1Of(middle) >= firstUt1) high = middle;
  else low = middle;
}
// The identity ΔT = 32.184 s + (TAI − UTC) − (UT1 − UTC) inside the two leap seconds of 1972, on TT input.
let identity = 0;
for (const [at, old] of [[Date.UTC(1972, 6, 1), 10], [Date.UTC(1973, 0, 1), 11]]) {
  for (let fraction = 0; fraction < 1000; fraction += 1) {
    const basis = timeBasis(at + old * 1000 + fraction + 32_184, "tt");
    const { leapSeconds, ut1MinusUtc } = basis.timeScale;
    if (leapSeconds.taiMinusUtc !== old) throw new Error("a 1972 leap second read with the new TAI - UTC");
    identity = Math.max(identity, Math.abs(32.184 + leapSeconds.taiMinusUtc - ut1MinusUtc.seconds - basis.deltaT.seconds));
  }
}

// The largest |UT1 − UTC| on the bridge, at every minute of UTC from 1972-01-01 to 1973-01-01 (it is linear in
// UTC between leap seconds, so the largest lies on a minute), and the sidereal time it makes, 15.04″ a second.
let bridgeLargest = { seconds: 0, at: null };
for (let ms = LEAP; ms < TABLE; ms += 60_000) {
  const { seconds } = timeBasis(ms).timeScale.ut1MinusUtc;
  if (Math.abs(seconds) > Math.abs(bridgeLargest.seconds)) bridgeLargest = { seconds, at: new Date(ms).toISOString() };
}

// From 1973-01-02 every day of finals2000A.all, at 0h UTC, on UTC, UT1 and TT input, against 3.0.0.
const rows = gunzipSync(readFileSync(resolve(ROOT, "scripts/time-scale-sources/finals2000A-20260924-ut1.csv.gz")))
  .toString("utf8").trim().split("\n").slice(1).map((line) => line.split(","));
const archive = unpackCarried("3.0.0");
let compared = 0;
let identical = 0;
let bridged = 0;
let worst = 0;
const digests = new Set();
try {
  const then = (await archive.load("time.js")).timeBasis;
  for (const [mjd, , , value] of rows) {
    const ms = msOfMjd(Number(mjd));
    const utc = timeBasis(ms);
    worst = Math.max(worst, Math.abs(utc.timeScale.ut1MinusUtc.seconds - Number(value)));
    for (const [instant, scale] of [[ms, "utc"], [J2000 + utc.ut1Days * DAY, "ut1"], [J2000 + utc.ttDays * DAY, "tt"]]) {
      const now = timeBasis(instant, scale);
      if (now.timeScale.basis === "leap-utc-model-ut1") {
        bridged += 1;
        continue;
      }
      const old = then(instant, scale);
      digests.add(`${old.deltaT.tableDigest} -> ${now.deltaT.tableDigest}`);
      compared += 1;
      if (JSON.stringify({ ...now, deltaT: { ...now.deltaT, tableDigest: old.deltaT.tableDigest } }) === JSON.stringify(old)) identical += 1;
    }
  }
} finally {
  archive.remove();
}

const ms3 = (value) => Number(value.toFixed(6));
process.stdout.write(`${JSON.stringify({
  build: { engine: `@zodiacs/engine@${ENGINE_VERSION}`, node: process.versions.node },
  leapSecondsBegin: {
    at: new Date(LEAP).toISOString(),
    bases: [basisOf(LEAP - 1), basisOf(LEAP)],
    ttStepOnUtcInputMs: ms3(ttOf(LEAP) - ttOf(LEAP - 1) - 1),
    ut1StepOnUtcInputMs: ms3(ut1Of(LEAP) - ut1Of(LEAP - 1) - 1),
    ttStepOnUt1InputMs: ms3(ttOf(LEAP, "ut1") - ttOf(LEAP - 1, "ut1") - 1),
    ut1StepOnTtInputMs: ms3(ut1Of(LEAP + 42_229, "tt") - ut1Of(LEAP + 42_228, "tt") - 1)
  },
  tableBegins: {
    at: new Date(TABLE).toISOString(),
    bases: [basisOf(TABLE - 1), basisOf(TABLE)],
    ttStepOnUtcInputMs: ms3(ttOf(TABLE) - ttOf(TABLE - 1) - 1),
    ut1StepOnUtcInputMs: ms3(ut1Of(TABLE) - ut1Of(TABLE - 1) - 1),
    ut1MinusUtcBefore: timeBasis(TABLE - 1).timeScale.ut1MinusUtc,
    ut1MinusUtcFrom: timeBasis(TABLE).timeScale.ut1MinusUtc,
    firstUt1: new Date(firstUt1).toISOString(),
    firstUt1AfterUtcMs: firstUt1 - TABLE,
    ttStepOnUt1InputMs: ms3(ttOf(firstUt1, "ut1") - ttOf(firstUt1 - 1, "ut1") - 1),
    ut1StepOnTtInputMs: ms3(ut1Of(TABLE + 44_184, "tt") - ut1Of(TABLE + 44_183, "tt") - 1),
    utcLabelsWithTableUt1Ms: TABLE - high,
    bisectionWidthMs: high - low
  },
  leapSecondIdentityMaxSeconds: identity,
  bridgeLargestUt1MinusUtc: {
    seconds: bridgeLargest.seconds,
    at: bridgeLargest.at,
    siderealArcsec: Math.abs(bridgeLargest.seconds) * 1.00273781191135448 * 15
  },
  tableFrom1973: {
    finalsDays: rows.length,
    maxDifferenceFromDailyRowsSeconds: worst,
    instantsBridged: bridged,
    instantsCompared: compared,
    identicalToThe3_0_0ArchiveButTheDigest: identical,
    digests: [...digests]
  }
}, null, 2)}\n`);
