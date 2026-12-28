// The ΔT model zodiacs-deltat/1 of this build (its table of 3.1.0-rc.1,
// digest 8b631e8e2776bd7d) against the references the repository carries
// without IERS C04:
//
//   node docs/evidence/3.1.0-rc.1-20261207/deltat/measure-deltat.mjs > docs/evidence/3.1.0-rc.1-20261207/deltat/results.json
//
// - every IERS finals2000A.all day flagged I (observed), 1973-01-02 to
//   2026-09-24, ΔT = 32.184 s + (TAI − UTC) − (UT1 − UTC) at 0h UTC, from the
//   committed rows and leap-second list (scripts/time-scale-sources/);
// - the ten dated values of gate 1, src/fixtures/iers-10.json;
// - USNO historic_deltat.data (scripts/time-scale-sources/): its whole-year
//   rows 1941.0 to 1973.0, which the knots round, and its half-year rows
//   1962.5 to 1972.5, which lie between knots (src/fixtures/usno-deltat-holdout.json).
// The model is evaluated at y = 2000 + (MJD − 51544.5) / 365.25 (UTC days
// read as UT1, under a second apart, which moves ΔT by under 3e-8 s), or at a
// USNO row's own year. Run from the checkout after `npm run build`.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const { deltaTAt, DELTA_T_TABLE } = await import(pathToFileURL(resolve(ROOT, "dist/deltat.js")).href);
const read = (path) => readFileSync(resolve(ROOT, path));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const PINS = {
  "scripts/time-scale-sources/historic_deltat.data": "9f43514119060601a00624a5d9287a91b0b1f5e12bec5209bbabda90b392b70b",
  "scripts/time-scale-sources/leap-seconds.list": "db5a895f16853b03bfc865e8d68f9fc8710ef1740e3400c701cd46a5bbbc3433"
};
for (const [path, digest] of Object.entries(PINS)) if (sha256(read(path)) !== digest) throw new Error(`${path} is not the pinned file`);
const finalsText = gunzipSync(read("scripts/time-scale-sources/finals2000A-20260924-ut1.csv.gz")).toString("utf8");
if (sha256(finalsText) !== "50210f290866a54121f2e452191be4c3988ddda5962713f58af3dfba6d3bab89") throw new Error("the finals2000A rows are not the pinned ones");

const changes = read("scripts/time-scale-sources/leap-seconds.list").toString("utf8").split("\n")
  .filter((line) => line.trim() && !line.startsWith("#")).map((line) => line.trim().split(/\s+/).slice(0, 2).map(Number))
  .map(([ntp, dtai]) => [ntp / 86400 + 15020, dtai]);
const taiMinusUtc = (mjd) => changes.filter(([from]) => mjd >= from).at(-1)[1];
const model = (year) => deltaTAt((year - 2000) * 365.25).seconds;
const yearOfMjd = (mjd) => 2000 + (mjd - 51544.5) / 365.25;
const iso = (mjd) => new Date((mjd - 40587) * 86_400_000).toISOString().slice(0, 10);
const summary = (residuals) => {
  let max = { value: 0, at: null };
  let squares = 0;
  for (const [at, value] of residuals) {
    squares += value * value;
    if (Math.abs(value) > Math.abs(max.value)) max = { value, at };
  }
  return { n: residuals.length, maxAbsSeconds: Math.abs(max.value), maxAt: max.at, rmsSeconds: Math.sqrt(squares / residuals.length) };
};

const observed = finalsText.trim().split("\n").slice(1).map((line) => line.split(","))
  .filter(([, , flag]) => flag === "I")
  .map(([mjd, , , ut1]) => [iso(Number(mjd)), model(yearOfMjd(Number(mjd))) - (32.184 + taiMinusUtc(Number(mjd)) - Number(ut1))]);
const gate = JSON.parse(read("src/fixtures/iers-10.json").toString("utf8")).values
  .map((value) => [value.date, model(yearOfMjd(value.mjd)) - value.ttMinusUt1]);
const usno = read("scripts/time-scale-sources/historic_deltat.data").toString("latin1").split("\n")
  .map((line) => line.trim().split(/\s+/)).filter(([year]) => /^\d{4}\.\d{3}$/.test(year ?? ""))
  .map(([year, value]) => [Number(year), Number(value)]);
const knots = usno.filter(([year]) => year >= 1941 && year <= 1973 && year % 1 === 0).map(([year, value]) => [`${year}.0`, model(year) - value]);
const holdout = usno.filter(([year]) => year >= 1962.5 && year <= 1972.5 && year % 1 === 0.5).map(([year, value]) => [String(year), model(year) - value]);

process.stdout.write(`${JSON.stringify({
  model: "zodiacs-deltat/1",
  table: { version: DELTA_T_TABLE.version, digest: DELTA_T_TABLE.digest },
  node: process.versions.node,
  finals2000AObservedDays: { from: observed[0][0], to: observed.at(-1)[0], ...summary(observed) },
  gate1TenValues: summary(gate),
  usnoWholeYears1941To1973: summary(knots),
  usnoHalfYears1962_5To1972_5: summary(holdout)
}, null, 2)}\n`);
