// The floor F of zodiacs-deltat/1's σ band before 1956 (the pairs
// 1840, 0.46, 1956, 0.46 of SIG in src/deltat.ts), derived again without
// IERS EOP 20 C04. Writes floor.json beside it.
//
//   node docs/evidence/3.1.0-rc.1-20261207/sigma/derive-floor.mjs
//
// F is the RMS of Table S15 (2016), evaluated as its piecewise cubics, minus
// USNO historic_deltat.data's TT - UT1, over every day at 0h UTC from
// 1962-01-01 to 1971-12-31 (3,652 days), rounded up to 0.01 s. A day's
// decimal year is y = 2000 + (MJD - 51544.5) / 365.25, the model's argument
// and the convention of the original tool (lib.py's year_of_mjd); the USNO
// value at y is linear in y between the two half-year rows around it. The
// original tool (the site's derive_sigma.py, floor_F) took the same residual
// against IERS 20 C04 daily values instead. Sensitivity: the same RMS on the
// 20 half-year rows 1962.0 to 1971.5, on the 10 whole-year rows 1962 to 1971,
// and on daily grids of 3,650 days (1962-01-01 to 1971-12-29) and 3,653 days
// (1962-01-01 to 1972-01-01, which is also every 0h UTC day with
// 1962.0 <= y < 1972.0). It stops with exit code 1 if the binding grid does
// not give the engine's 0.46 s; it writes floor.json either way.
import {
  fix, inputRecord, isoOfMjd, mjdOf, parseS15, parseUsno, readInput, roundUpCenti, s15At, usnoAt, usnoRow,
  writeResult, yearOfMjd
} from "./lib.mjs";

const ENGINE_FLOOR = 0.46; // s, src/deltat.ts SIG: 1840, 0.46, 1956, 0.46

const s15 = parseS15(readInput("s15").toString("latin1"));
const usno = parseUsno(readInput("usno").toString("latin1"));

/** RMS and largest absolute value of residuals S15 - USNO, and the RMS rounded up to 0.01 s. */
function summary(residuals) {
  const n = residuals.length;
  const rms = Math.sqrt(residuals.reduce((s, r) => s + r * r, 0) / n);
  const maxAbs = Math.max(...residuals.map(Math.abs));
  return { n, rmsSeconds: fix(rms), maxAbsSeconds: fix(maxAbs), rmsRoundedUpSeconds: roundUpCenti(rms) };
}

/** Every 0h UTC day from MJD first, count days, at the model's decimal year. */
function daily(first, count) {
  const residuals = [];
  for (let k = 0; k < count; k++) {
    const y = yearOfMjd(first + k);
    residuals.push(s15At(s15, y) - usnoAt(usno, y));
  }
  return {
    grid: `every day at 0h UTC, ${isoOfMjd(first)} to ${isoOfMjd(first + count - 1)}`,
    firstYear: fix(yearOfMjd(first)),
    lastYear: fix(yearOfMjd(first + count - 1)),
    ...summary(residuals)
  };
}

/** The USNO rows at the given years, S15 evaluated at the row's year. */
function rows(years, grid) {
  return { grid, ...summary(years.map((y) => s15At(s15, y) - usnoRow(usno, y))) };
}

const first = mjdOf(1962, 1, 1);
const binding = daily(first, mjdOf(1971, 12, 31) - first + 1);
if (binding.n !== 3652) throw new Error(`binding grid has ${binding.n} days, not 3,652`);

const halfYears = Array.from({ length: 20 }, (_, k) => 1962 + k / 2);
const wholeYears = Array.from({ length: 10 }, (_, k) => 1962 + k);
const sensitivity = [
  rows(halfYears, "the 20 half-year USNO rows 1962.0 to 1971.5"),
  rows(wholeYears, "the 10 whole-year USNO rows 1962.0 to 1971.0"),
  daily(first, 3650),
  daily(first, 3653)
];

const derived = binding.rmsRoundedUpSeconds;
const out = {
  what: "The floor F of the zodiacs-deltat/1 σ band before 1956: RMS of Table S15 (2016) minus USNO historic_deltat.data TT - UT1, rounded up to 0.01 s. No IERS C04 data is read.",
  residual: "S15(y) - USNO(y) in seconds; S15 is Table S15 (2016) as its piecewise cubics, row i for K_i <= y < K_i+1; USNO(y) is linear in decimal year between the half-year rows around y",
  dayToYear: "y = 2000 + (MJD - 51544.5) / 365.25 at 0h UTC of the day, the model's argument; the original tool (derive_sigma.py with lib.py's year_of_mjd) used the same mapping",
  rounding: "ceil(100 * RMS - 1e-9) / 100, as the original tool",
  engineFloorSeconds: ENGINE_FLOOR,
  derivedFloorSeconds: derived,
  unchanged: derived === ENGINE_FLOOR,
  binding,
  sensitivity,
  inputs: inputRecord(["s15", "usno"])
};
const written = writeResult("floor.json", out);
console.log(`${written}: F = ${derived} s (RMS ${binding.rmsSeconds} s, max ${binding.maxAbsSeconds} s, ${binding.n} days); engine ${ENGINE_FLOOR} s`);
for (const s of sensitivity) console.log(`  ${s.grid}: n ${s.n}, RMS ${s.rmsSeconds} s, max ${s.maxAbsSeconds} s, rounded up ${s.rmsRoundedUpSeconds} s`);
if (!out.unchanged) {
  console.error(`the derived floor ${derived} s is not the engine's ${ENGINE_FLOOR} s`);
  process.exitCode = 1;
}
