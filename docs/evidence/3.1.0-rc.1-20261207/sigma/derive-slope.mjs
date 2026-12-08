// The slope of zodiacs-deltat/1's σ band more than ten years after the last
// observed day (σ = 0.61·h - 2.3052668 in sigma() of src/deltat.ts), derived
// again by a hindcast without IERS EOP 20 C04. Writes slope.json beside it.
//
//   node docs/evidence/3.1.0-rc.1-20261207/sigma/derive-slope.mjs
//
// A port of the slope derivation in the site's hindcast.py, with one change to
// its record. Record: one ΔT per whole year y, at its start: Table S15 (2016)
// at y to 1940; USNO historic_deltat.data's whole-year row y from 1941 to 1973
// (the original took IERS 20 C04 from 1962 to 1973); from 1974 to 2026, IERS
// finals2000A rows flagged I, ΔT = 32.184 + (TAI - UTC) - (UT1 - UTC) at 0h
// UTC of each MJD, linear between days at MJD = 51544.5 + (y - 2000)·365.25,
// the model's y.0 (lib.py's daily_at and mjd_of_year): 1 January at 0h, 6h or
// 12h UTC, or 31 December at 18h UTC in years after a leap year.
//
// The model's rule, launched at year L with only the record to L, predicts
// L + h as ΔT_L + s·τ(1 - e^(-h/τ)) + C(L, h), with s = ΔT_L - ΔT_(L-1),
// τ = 15 years and C = LT(L + h) - LT(L) - LT'(L)·h, the curvature of the
// integral LT of SMH 2016's eq. (5.1), lod = 1.78t - 4.0 sin(2πt/15) ms with t
// in centuries from 1825. Its error is prediction minus record. In each launch
// window (1851 to 2025, 1955 to 2025, 1700 to 2025; launches with
// L + h <= 2026), p68 at horizon h is the floor(0.68(n - 1))-th (from 0) of the
// n sorted absolute errors. The slope is the smallest value, rounded up to
// 0.01 s/yr, for which σ(10) + slope·(h - 10) >= p68 at every whole-year
// horizon h from 20 to 100 in every window, with σ(10) = 0.12·10^1.5 s. It
// also checks the engine's σ(h) against p68 at every whole-year horizon from
// 1 to 100. It stops with exit code 1 if the slope is not the engine's
// 0.61 s/yr; it writes slope.json either way.
import {
  fix, inputRecord, mjdOfYear, parseFinalsObserved, parseLeapSeconds, parseS15, parseUsno, readInput, roundUpCenti,
  s15At, taiMinusUtc, usnoRow, writeResult
} from "./lib.mjs";

const ENGINE_SLOPE = 0.61; // s/yr, src/deltat.ts sigma(): 0.61 * h - 2.3052668 beyond h = 10
const ENGINE_CONSTANT = 2.3052668; // s
const TAU = 15; // years
const WINDOWS = [[1851, 2025], [1955, 2025], [1700, 2025]];
const LAST_YEAR = 2026;
const SIGMA_10 = 0.12 * 10 ** 1.5;

const s15 = parseS15(readInput("s15").toString("latin1"));
const usno = parseUsno(readInput("usno").toString("latin1"));
const finals = parseFinalsObserved(readInput("finals"));
const leap = parseLeapSeconds(readInput("leap").toString("latin1"));

/** ΔT at 0h UTC of an integer MJD from an observed finals2000A row; stops if there is none. */
function observed(mjd) {
  const u = finals.get(mjd);
  if (u === undefined) throw new Error(`finals2000A: no row flagged I for MJD ${mjd}`);
  return 32.184 + taiMinusUtc(leap, mjd) - u;
}

/** Linear between the daily values at a fractional MJD (lib.py's daily_at). */
function observedAt(mjd) {
  const a = Math.floor(mjd);
  const f = mjd - a;
  return f === 0 ? observed(a) : observed(a) * (1 - f) + observed(a + 1) * f;
}

const record = new Map();
for (let y = 1620; y <= LAST_YEAR; y++) {
  if (y < 1941) record.set(y, s15At(s15, y));
  else if (y <= 1973) record.set(y, usnoRow(usno, y));
  else record.set(y, observedAt(mjdOfYear(y)));
}
const rec = (y) => {
  const v = record.get(y);
  if (v === undefined) throw new Error(`no record for ${y}`);
  return v;
};

// SMH 2016 eq. (5.1) integrated, in s (to a constant), and its rate in s/yr (lib.py's long_term, long_term_rate).
const longTerm = (y) => {
  const t = (y - 1825) / 100;
  return 36.525 * (0.89 * t * t + (30 / Math.PI) * Math.cos((2 * Math.PI * t) / 15));
};
const longTermRate = (y) => {
  const t = (y - 1825) / 100;
  return 0.36525 * (1.78 * t - 4.0 * Math.sin((2 * Math.PI * t) / 15));
};

/** The model's rule launched at L, at horizon h years. */
function modelRule(L, h) {
  const s = rec(L) - rec(L - 1);
  const curve = longTerm(L + h) - longTerm(L) - longTermRate(L) * h;
  return rec(L) + s * TAU * (1 - Math.exp(-h / TAU)) + curve;
}

function p68(errors) {
  const a = errors.map(Math.abs).sort((x, y) => x - y);
  return a[Math.floor(0.68 * (a.length - 1))];
}

/** The engine's σ at h years after the last observed day (sigma() in src/deltat.ts). */
const sigmaEngine = (h) => (h <= 1 ? 0.03 + 0.09 * h ** 0.75 : h <= 10 ? 0.12 * h ** 1.5 : ENGINE_SLOPE * h - ENGINE_CONSTANT);

// p68 of the model's rule at every whole-year horizon 1 to 100 in every window.
const every = [];
for (const [lo, hi] of WINDOWS) {
  for (let h = 1; h <= 100; h++) {
    const errors = [];
    for (let L = lo; L <= hi; L++) if (L + h <= LAST_YEAR) errors.push(modelRule(L, h) - rec(L + h));
    if (errors.length) every.push({ window: `${lo}-${hi}`, h, launches: errors.length, p68: p68(errors) });
  }
}

const needs = every.filter((e) => e.h >= 20 && e.h <= 100).map((e) => ({ ...e, required: (e.p68 - SIGMA_10) / (e.h - 10) }));
// The largest requirement; on a tie the first in window order, then horizon order (as Python's max).
const largest = (list) => list.reduce((best, e) => (e.required > best.required ? e : best));
const binding = largest(needs);
const derived = roundUpCenti(binding.required);
const constant = fix(derived * 10 - SIGMA_10, 7);

const describe = (e) => ({
  window: e.window,
  horizonYears: e.h,
  launches: e.launches,
  p68Seconds: fix(e.p68),
  requiredSlopeSecondsPerYear: fix(e.required),
  roundedUpSecondsPerYear: roundUpCenti(e.required)
});

const windows = WINDOWS.map(([lo, hi]) => {
  const w = `${lo}-${hi}`;
  const mine = needs.filter((e) => e.window === w);
  const cover = every.filter((e) => e.window === w).map((e) => ({ h: e.h, ratio: sigmaEngine(e.h) / e.p68 }));
  const worst = cover.reduce((best, c) => (c.ratio < best.ratio ? c : best));
  return {
    window: w,
    horizonsReached: [cover[0].h, cover.at(-1).h],
    binding: mine.length ? describe(largest(mine)) : null,
    engineSigmaCoverage: {
      what: "the engine's σ(h) over the model rule's p68 at every whole-year horizon the window reaches, 1 to 100",
      minimumRatio: fix(worst.ratio, 4),
      atHorizonYears: worst.h,
      horizonsBelowP68: cover.filter((c) => c.ratio < 1).map((c) => c.h)
    }
  };
});

const out = {
  what: "The slope of the zodiacs-deltat/1 σ band beyond ten years after the last observed day: the smallest value, rounded up to 0.01 s/yr, with σ(10) + slope·(h - 10) >= the model rule's p68 error at every whole-year horizon from 20 to 100 years in every launch window. No IERS C04 data is read.",
  record: "ΔT at the start of each whole year y: Table S15 (2016) at y, 1620 to 1940; USNO historic_deltat.data whole-year row y, 1941 to 1973; IERS finals2000A rows flagged I, 1974 to 2026, ΔT = 32.184 + (TAI - UTC) - (UT1 - UTC), linear between 0h UTC days at MJD = 51544.5 + (y - 2000)·365.25 (1 January at 0h, 6h or 12h UTC, or 31 December at 18h UTC after a leap year)",
  rule: "ΔT_L + s·τ(1 - e^(-h/τ)) + LT(L + h) - LT(L) - LT'(L)·h, s = ΔT_L - ΔT_(L-1), τ = 15 years, LT the integral of SMH 2016 eq. (5.1); error = prediction - record",
  p68: "the floor(0.68(n - 1))-th, counting from 0, of the n sorted absolute errors",
  launchWindows: WINDOWS.map(([lo, hi]) => `${lo}-${hi}, launches with L + h <= ${LAST_YEAR}`),
  sigmaAt10Seconds: fix(SIGMA_10, 7),
  engineSlopeSecondsPerYear: ENGINE_SLOPE,
  derivedSlopeSecondsPerYear: derived,
  unchanged: derived === ENGINE_SLOPE,
  constantSeconds: constant,
  engineConstantSeconds: ENGINE_CONSTANT,
  constantUnchanged: constant === ENGINE_CONSTANT,
  binding: describe(binding),
  windows,
  inputs: inputRecord(["s15", "usno", "finals", "leap"])
};
const written = writeResult("slope.json", out);
console.log(`${written}: slope ${derived} s/yr (requires ${out.binding.requiredSlopeSecondsPerYear} at ${binding.h} years, launches ${binding.window}, n ${binding.launches}, p68 ${out.binding.p68Seconds} s); engine ${ENGINE_SLOPE}`);
for (const w of windows) {
  console.log(`  ${w.window}: requires ${w.binding.requiredSlopeSecondsPerYear} s/yr at ${w.binding.horizonYears} years (n ${w.binding.launches}, p68 ${w.binding.p68Seconds} s); engine σ/p68 at least ${w.engineSigmaCoverage.minimumRatio} (at ${w.engineSigmaCoverage.atHorizonYears} years), below at ${JSON.stringify(w.engineSigmaCoverage.horizonsBelowP68)}`);
}
if (!out.unchanged || !out.constantUnchanged) {
  console.error(`the derived slope ${derived} s/yr (constant ${constant} s) is not the engine's ${ENGINE_SLOPE} s/yr (${ENGINE_CONSTANT} s)`);
  process.exitCode = 1;
}
