// What the 1972 bridge of 3.1.0-rc.1 changes against the IERS EOP 20 C04
// series, which the repository no longer carries: aggregate statistics only.
//
//   node docs/evidence/3.1.0-rc.1-20261207/c04/compare-c04.mjs PATH > docs/evidence/3.1.0-rc.1-20261207/c04/results.json
//
// PATH (or C04_FILE) names a copy of C04 kept outside the repository: the
// 367-row extract that 3.0.0 and earlier carried as
// scripts/time-scale-sources/eopc04-1972.txt (SHA-256 e85f6211...), or the
// whole eopc04.1962-now it was cut from (SHA-256 e16cfbba...). Any other file
// is refused. Run from the checkout after `npm run build`, with TMPDIR
// outside it: this build's dist/ and the carried 3.0.0 archive
// (scripts/carried-archive.mjs) are each asked for a chart at 0h UTC on every
// day of the 367, at a synthetic place (51.48 N, 0.00 E, Placidus).
//
// For each day it compares this build's UT1 − UTC (the ΔT model's, on the
// bridge) with C04's, and this build's TT, Moon and angles with 3.0.0's, whose
// UT1 − UTC in 1972 was interpolated from C04. It writes no row, no per-day
// value or residual, no date and no sign of a difference: only counts, the
// largest absolute differences, the root mean square and the mean over the
// 367 days, which do not give back any one day's C04 value.
import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { unpackCarried } from "../../../../scripts/carried-archive.mjs";

const ROOT = realpathSync(fileURLToPath(new URL("../../../../", import.meta.url)));
const outside = relative(ROOT, realpathSync(tmpdir()));
if (outside !== ".." && !outside.startsWith(`..${sep}`)) throw new Error("TMPDIR must be outside the checkout");
const PINNED = {
  e85f6211d216b8dc1988fddef6da9c079c522e1e4830fda3ac9a4639fe317d55: "the 367-row extract 3.0.0 carried (scripts/time-scale-sources/eopc04-1972.txt)",
  e16cfbba34574b8bad3cf81e2e56a84c2b4bbfd3c822cf9ebdd860bf97d711dc: "eopc04.1962-now, Last-Modified 2026-09-28T13:21:06Z, 5,172,852 bytes"
};
const path = process.argv[2] ?? process.env.C04_FILE;
if (!path) throw new Error("usage: compare-c04.mjs PATH (or C04_FILE=PATH)");
const bytes = readFileSync(path);
const sha256 = createHash("sha256").update(bytes).digest("hex");
if (!Object.hasOwn(PINNED, sha256)) throw new Error(`${path} has SHA-256 ${sha256}, neither of the pinned files`);
if (relative(ROOT, realpathSync(path)).split(sep)[0] !== "..") throw new Error("the C04 copy must be outside the checkout");

const FROM = 41_317;
const TO = 41_683;
const DAY = 86_400_000;
const J2000 = Date.UTC(2000, 0, 1, 12);
const msOfMjd = (mjd) => (mjd - 40_587) * DAY;
const iso = (mjd) => new Date(msOfMjd(mjd)).toISOString().slice(0, 10);
const c04 = new Map();
for (const line of bytes.toString("latin1").split("\n")) {
  if (line.startsWith("#") || !line.trim()) continue;
  // YR MM DD HH MJD x y UT1-UTC ...
  const fields = line.trim().split(/\s+/);
  const mjd = Math.round(Number(fields[4]));
  if (mjd >= FROM && mjd <= TO) c04.set(mjd, Number(fields[7]));
}
if (c04.size !== TO - FROM + 1) throw new Error(`expected ${TO - FROM + 1} days from MJD ${FROM} to ${TO}, found ${c04.size}`);

const load = (file) => import(pathToFileURL(resolve(ROOT, "dist", file)).href);
const now = { ...(await load("time.js")), ...(await load("index.js")) };
const archive = unpackCarried("3.0.0");
try {
  const then = { ...(await archive.load("time.js")), ...(await archive.load("index.js")) };
  const place = { latitude: 51.48, longitude: 0, houseSystem: "placidus" };
  // The largest absolute difference only: neither its sign nor its day is kept.
  const largest = () => ({ value: 0 });
  const keep = (slot, value) => {
    slot.value = Math.max(slot.value, Math.abs(value));
  };
  const ut1 = largest();
  const ttLeap = largest();
  const ttThen = largest();
  const moon = largest();
  const mc = largest();
  const asc = largest();
  let sum = 0;
  let squares = 0;
  let withinSigma = 0;
  let withinTwoSigma = 0;
  const bases = new Set();
  const arcsec = (a, b) => (((a - b + 540) % 360) - 180) * 3600;
  for (let mjd = FROM; mjd <= TO; mjd += 1) {
    const ms = msOfMjd(mjd);
    const basis = now.timeBasis(ms);
    bases.add(basis.timeScale.basis);
    const dut1 = (J2000 + basis.ut1Days * DAY - ms) / 1000;
    const error = dut1 - c04.get(mjd);
    keep(ut1, error);
    sum += error;
    squares += error * error;
    if (Math.abs(error) <= basis.timeScale.ut1MinusUtc.sigma) withinSigma += 1;
    if (Math.abs(error) <= 2 * basis.timeScale.ut1MinusUtc.sigma) withinTwoSigma += 1;
    const tai = basis.timeScale.leapSeconds.taiMinusUtc;
    keep(ttLeap, (J2000 + basis.ttDays * DAY - (ms + tai * 1000 + 32_184)) / 1000);
    keep(ttThen, (basis.ttDays - then.timeBasis(ms).ttDays) * 86_400);
    const a = now.natalChart({ utc: new Date(ms), ...place });
    const b = then.natalChart({ utc: new Date(ms), ...place });
    keep(moon, arcsec(a.bodies.find((row) => row.body === "Moon").lon, b.bodies.find((row) => row.body === "Moon").lon));
    keep(mc, arcsec(a.angles.mc, b.angles.mc));
    keep(asc, arcsec(a.angles.asc, b.angles.asc));
  }
  const days = TO - FROM + 1;
  // Round every C04-derived aggregate coarsely upward (mean rounded to 0.0001 s) so no 7-decimal daily C04 value
  // can be recovered by subtracting a published extremum from the engine's own values.
  const ceilDec = (value, decimals) => {
    const factor = 10 ** decimals;
    return Number((Math.ceil(value * factor - 1e-12) / factor).toFixed(decimals));
  };
  const roundDec = (value, decimals) => {
    const factor = 10 ** decimals;
    return Number((Math.round(value * factor) / factor).toFixed(decimals));
  };
  const out = {
    what: "This build's 1972 bridge against IERS EOP 20 C04 and against 3.0.0, which interpolated C04 in 1972: coarsely rounded aggregates over every day at 0h UTC, with no row, per-day value, date, sign or full-precision extremum",
    source: { sha256, bytes: bytes.length, file: PINNED[sha256] },
    build: { engine: `@zodiacs/engine@${now.ENGINE_VERSION}`, node: process.versions.node },
    reference: { archive: `@zodiacs/engine@${then.ENGINE_VERSION}`, sha256: archive.sha256 },
    span: { from: iso(FROM), to: iso(TO), days, bases: [...bases] },
    place: { ...place, note: "synthetic: the Moon and the angles of a chart at 0h UTC on each day" },
    ut1MinusUtcAgainstC04: {
      maxAbsSeconds: ceilDec(ut1.value, 4),
      rmsSeconds: ceilDec(Math.sqrt(squares / days), 4),
      meanSeconds: roundDec(sum / days, 4),
      daysWithinBand: withinSigma,
      daysWithinTwiceBand: withinTwoSigma,
      band: 0.03
    },
    ttAgainstLeapSeconds: { maxAbsSeconds: ttLeap.value },
    ttAgainst3_0_0: { maxAbsSeconds: ceilDec(ttThen.value, 8) },
    moonAgainst3_0_0: { maxAbsArcsec: ceilDec(moon.value, 8) },
    mcAgainst3_0_0: { maxAbsArcsec: ceilDec(mc.value, 3) },
    ascAgainst3_0_0: { maxAbsArcsec: ceilDec(asc.value, 3) }
  };
  process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
} finally {
  archive.remove();
}
