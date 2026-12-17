// Shared readers for derive-floor.mjs and derive-slope.mjs: the pinned inputs
// (each checked by SHA-256 and size before it is parsed), Table S15 (2016)
// evaluated as its piecewise cubics, USNO historic_deltat.data, the
// finals2000A UT1 - UTC rows, the IERS leap-second list, and the day and year
// conventions of zodiacs-deltat/1. Plain Node, no dependencies. Ported from the
// site's docs/platform/evidence/deltat-2026-09-25/tools/lib.py.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

export const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(HERE, "..", "..", "..", "..");

export const INPUTS = Object.freeze({
  s15: {
    path: join(HERE, "Table-S15.txt"),
    sha256: "b972e922e6a2b666c7fb4baa4014b84818066458a3c3d300d630d991621cd037",
    bytes: 5194,
    what: "Table S15 of Stephenson, Morrison & Hohenkerk 2016 (CC BY 4.0), copied unchanged"
  },
  usno: {
    path: join(ROOT, "scripts", "time-scale-sources", "historic_deltat.data"),
    sha256: "9f43514119060601a00624a5d9287a91b0b1f5e12bec5209bbabda90b392b70b",
    bytes: 30345,
    what: "USNO historic_deltat.data (https://maia.usno.navy.mil/ser7/historic_deltat.data, Last-Modified 2026-06-18T17:26:25Z), TT - UT1 at half-year steps"
  },
  finals: {
    path: join(ROOT, "scripts", "time-scale-sources", "finals2000A-20260924-ut1.csv.gz"),
    sha256: "b741c4e051866897a60c54f870ef08f329b7f177655f46baa7c92a0a5badb6e1",
    bytes: 215916,
    what: "UT1 - UTC (Bulletin A columns) of IERS finals2000A.all of 2026-09-24, rows flagged I used"
  },
  leap: {
    path: join(ROOT, "scripts", "time-scale-sources", "leap-seconds.list"),
    sha256: "db5a895f16853b03bfc865e8d68f9fc8710ef1740e3400c701cd46a5bbbc3433",
    bytes: 5065,
    what: "IERS leap-seconds.list, TAI - UTC from 1972"
  }
});

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** The bytes of a pinned input; stops if its SHA-256 or size is not the pinned one. */
export function readInput(name) {
  const input = INPUTS[name];
  const bytes = readFileSync(input.path);
  const got = sha256(bytes);
  if (got !== input.sha256) throw new Error(`${input.path}: SHA-256 ${got} is not the pinned ${input.sha256}`);
  if (bytes.length !== input.bytes) throw new Error(`${input.path}: ${bytes.length} bytes, not the pinned ${input.bytes}`);
  return bytes;
}

/** Every input as the results record it: path from the repository root, SHA-256, size. */
export function inputRecord(names) {
  return names.map((name) => {
    const input = INPUTS[name];
    const bytes = readInput(name);
    return { file: relative(ROOT, input.path), sha256: input.sha256, bytes: bytes.length, what: input.what };
  });
}

// ---------------------------------------------------------------- time

/** MJD at 0h UTC of a Gregorian date (Fliegel and Van Flandern), as lib.py's mjd_of. */
export function mjdOf(y, m, d) {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  const jdn = d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  return jdn - 2400001;
}

/** ISO date of an integer MJD. */
export function isoOfMjd(mjd) {
  return new Date((mjd - 40587) * 86400000).toISOString().slice(0, 10);
}

/** The model's year of an MJD: y = 2000 + (MJD - 51544.5) / 365.25 (lib.py's year_of_mjd). */
export const yearOfMjd = (mjd) => 2000 + (mjd - 51544.5) / 365.25;

/** Its inverse (lib.py's mjd_of_year). */
export const mjdOfYear = (y) => 51544.5 + (y - 2000) * 365.25;

/** Rounded up to 0.01, with the original tools' 1e-9 allowance for binary representation. */
export const roundUpCenti = (x) => Math.ceil(x * 100 - 1e-9) / 100;

// ---------------------------------------------------------------- Table S15 (2016)

/** Rows [K_i, K_i+1, a0, a1, a2, a3]: every line of seven fields whose first is an integer (lib.py's read_s15). */
export function parseS15(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    const p = line.trim().split(/\s+/);
    if (p.length === 7 && /^[+-]?\d+$/.test(p[0])) {
      const row = p.slice(1).map(Number);
      if (!row.every(Number.isFinite)) throw new Error(`Table S15: unreadable row ${line}`);
      rows.push(row);
    }
  }
  if (rows.length !== 54) throw new Error(`Table S15: ${rows.length} rows, not 54`);
  if (rows[0][0] !== -720 || rows.at(-1)[1] !== 2016) throw new Error("Table S15: does not span -720 to 2016");
  for (let i = 1; i < rows.length; i++) {
    if (rows[i][0] !== rows[i - 1][1]) throw new Error(`Table S15: row ${i + 1} does not start where row ${i} ends`);
  }
  return rows;
}

/** ΔT from Table S15 as its notes say: K_i <= Y < K_i+1, equality only at the last K (lib.py's s15). */
export function s15At(rows, y) {
  const last = rows.at(-1)[1];
  for (const [k0, k1, a0, a1, a2, a3] of rows) {
    if ((k0 <= y && y < k1) || (y === k1 && k1 === last)) {
      const t = (y - k0) / (k1 - k0);
      return a0 + a1 * t + a2 * t * t + a3 * t ** 3;
    }
  }
  throw new Error(`Table S15: no row for year ${y}`);
}

// ---------------------------------------------------------------- USNO historic_deltat.data

/** Rows [year, TT - UT1, error] in file order: every line whose first three fields are numbers (lib.py's read_usno_historic). */
export function parseUsno(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    const p = line.trim().split(/\s+/);
    if (p.length < 3) continue;
    const v = p.slice(0, 3).map(Number);
    if (v.every(Number.isFinite)) rows.push(v);
  }
  if (rows.length === 0) throw new Error("historic_deltat.data: no rows");
  for (let i = 1; i < rows.length; i++) {
    if (rows[i][0] - rows[i - 1][0] !== 0.5) throw new Error(`historic_deltat.data: rows ${rows[i - 1][0]} and ${rows[i][0]} are not half a year apart`);
  }
  return rows;
}

/** TT - UT1 of the row for year y exactly; stops if there is none. */
export function usnoRow(rows, y) {
  const row = rows.find((r) => r[0] === y);
  if (!row) throw new Error(`historic_deltat.data: no row for ${y}`);
  return row[1];
}

/** TT - UT1 at decimal year y, linear in year between the two rows around it (a row's own value on a row). */
export function usnoAt(rows, y) {
  for (let i = 0; i + 1 < rows.length; i++) {
    const [y0, v0] = rows[i];
    const [y1, v1] = rows[i + 1];
    if (y0 <= y && y < y1) return v0 + ((y - y0) * (v1 - v0)) / (y1 - y0);
  }
  if (y === rows.at(-1)[0]) return rows.at(-1)[1];
  throw new Error(`historic_deltat.data: year ${y} is outside the file`);
}

// ---------------------------------------------------------------- IERS

/** TAI - UTC steps [first MJD, seconds] from leap-seconds.list (NTP seconds from 1900-01-01, MJD 15020). */
export function parseLeapSeconds(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith("#")) continue;
    const [ntp, dtai] = line.trim().split(/\s+/).map(Number);
    if (!Number.isInteger(ntp) || !Number.isInteger(dtai) || ntp % 86400 !== 0) throw new Error(`leap-seconds.list: unreadable row ${line}`);
    rows.push([15020 + ntp / 86400, dtai]);
  }
  return rows;
}

/** TAI - UTC in seconds at 0h UTC of an MJD on or after 1972-01-01. */
export function taiMinusUtc(leap, mjd) {
  let cur = null;
  for (const [start, dtai] of leap) if (mjd >= start) cur = dtai;
  if (cur === null) throw new Error(`leap-seconds.list: no TAI - UTC before 1972 (MJD ${mjd})`);
  return cur;
}

/** MJD -> UT1 - UTC in seconds of the finals2000A rows flagged I (observed). */
export function parseFinalsObserved(gz) {
  const lines = gunzipSync(gz).toString("utf8").split(/\r?\n/);
  if (lines[0] !== "mjd,date,flag,ut1_minus_utc_s,error_s") throw new Error(`finals: unexpected header ${lines[0]}`);
  const out = new Map();
  for (const line of lines.slice(1)) {
    if (!line) continue;
    const [mjd, , flag, ut1utc] = line.split(",");
    if (flag !== "I") continue;
    out.set(Number(mjd), Number(ut1utc));
  }
  return out;
}

/** Writes a result next to the scripts, two-space JSON with a final newline. */
export function writeResult(name, obj) {
  const path = join(HERE, name);
  writeFileSync(path, `${JSON.stringify(obj, null, 2)}\n`);
  return relative(ROOT, path);
}

/** Rounded to n decimals for the results (the derivations use the unrounded values). */
export const fix = (x, n = 6) => Number(x.toFixed(n));
