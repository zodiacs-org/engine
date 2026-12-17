/*
 * Rebuilds the knots of DELTA_T_TABLE (src/deltat.ts, the ΔT model
 * "zodiacs-deltat/1") from inputs committed in scripts/time-scale-sources/,
 * and checks that src/deltat.ts holds them, knot for knot and digest for
 * digest. It writes nothing: the table is part of the model's source, and a
 * refresh edits it there, with this check to hold the edit to its sources.
 *
 * - historic_deltat.data: TT - UT1 at half-year steps from 1657 to 1984.5,
 *   byte for byte as the US Naval Observatory serves it at USNO.url
 *   (Last-Modified 2026-06-18T17:26:25Z), a work of the US Government. The
 *   whole-year knots from 1941.0 to 1973.0 are its rows, rounded to 0.01 s.
 *   1973.0 is 1972-12-31T18:00Z on the model's years (y = 2000 + (MJD -
 *   51544.5) / 365.25), before finals2000A.all begins on 1973-01-02, so it is
 *   USNO's too.
 * - finals2000A-20260924-ut1.csv.gz and leap-seconds.list, the inputs of
 *   scripts/build-time-scales.mjs: from 1974.0, ΔT = 32.184 s + (TAI - UTC) -
 *   (UT1 - UTC) on each day of finals2000A.all at 0h UTC, linear between
 *   days, at each whole year before the last observed row (flag I), at that
 *   row, and at four instants evenly spaced from it to the last predicted row
 *   (flag P). Rounded to 0.01 s.
 *
 * Knots are stored in 0.01 s, the first absolute and the rest differences.
 * The digest is the first 16 hex digits of SHA-256 over the JSON text
 * [from, observedTo, predictedTo, ...knots].
 *
 *   node scripts/build-deltat-table.mjs [--print]
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

import { FINALS, LEAP_SECONDS, SOURCES, parseFinalsRows, parseLeapSeconds } from "./build-time-scales.mjs";

export const USNO = Object.freeze({
  file: "historic_deltat.data",
  url: "https://maia.usno.navy.mil/ser7/historic_deltat.data",
  lastModified: "2026-06-18T17:26:25Z",
  bytes: 30_345,
  sha256: "9f43514119060601a00624a5d9287a91b0b1f5e12bec5209bbabda90b392b70b"
});
/** The first whole-year knot, and the last one taken from USNO. */
export const FROM = 1941;
export const USNO_TO = 1973;
const PREDICTION_STEPS = 4;

const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const mjdOfNtp = (ntp) => ntp / 86400 + 15020;
export const yearOfMjd = (mjd) => 2000 + (mjd - 51544.5) / 365.25;
export const mjdOfYear = (year) => 51544.5 + (year - 2000) * 365.25;

/**
 * Hundredths of a second, rounded half to even as the table's first build
 * rounded them. A value within 1e-6 of a half is refused rather than decided
 * by the last bits of a binary fraction.
 */
export function centiseconds(seconds) {
  const scaled = seconds * 100;
  const floor = Math.floor(scaled);
  const fraction = scaled - floor;
  if (Math.abs(fraction - 0.5) < 1e-6) throw new Error(`deltat-table: ${seconds} s lies on a half of 0.01 s`);
  return fraction < 0.5 ? floor : floor + 1;
}

/** historic_deltat.data's rows: decimal year -> TT - UT1, s. */
export function parseUsno(text) {
  const rows = new Map();
  for (const line of text.split("\n")) {
    const [year, value] = line.trim().split(/\s+/);
    if (!/^\d{4}\.\d{3}$/.test(year ?? "") || !/^-?\d+(?:\.\d+)?$/.test(value ?? "")) continue;
    rows.set(Number(year), Number(value));
  }
  return rows;
}

/**
 * The table from its inputs: `usnoText`, historic_deltat.data; `finals`,
 * finals2000A's rows ([MJD, flag, UT1 - UTC, error]); `leapText`, the
 * leap-second list.
 */
export function buildTable({ usnoText, finals, leapText }) {
  const usno = parseUsno(usnoText);
  const changes = parseLeapSeconds(leapText).rows.map(([ntp, dtai]) => [mjdOfNtp(ntp), dtai]);
  const taiMinusUtc = (mjd) => {
    let value = null;
    for (const [from, dtai] of changes) if (mjd >= from) value = dtai;
    if (value === null) throw new Error(`deltat-table: no TAI - UTC on MJD ${mjd}`);
    return value;
  };
  const daily = new Map(finals.map(([mjd, flag, ut1]) => [mjd, { flag, deltaT: 32.184 + taiMinusUtc(mjd) - ut1 }]));
  const first = finals[0][0];
  const at = (mjd) => {
    const day = Math.floor(mjd);
    const fraction = mjd - day;
    const a = daily.get(day);
    const b = fraction === 0 ? a : daily.get(day + 1);
    if (!a || !b) throw new Error(`deltat-table: finals2000A.all has no row for MJD ${mjd}`);
    return fraction === 0 ? a.deltaT : a.deltaT * (1 - fraction) + b.deltaT * fraction;
  };
  const observedTo = finals.filter(([, flag]) => flag === "I").at(-1)[0];
  const predictedTo = finals.at(-1)[0];
  if (mjdOfYear(USNO_TO) >= first) throw new Error("deltat-table: USNO's last knot is not before finals2000A.all begins");
  if (mjdOfYear(USNO_TO + 1) < first) throw new Error("deltat-table: a whole year falls between USNO's last knot and finals2000A.all");
  const absolute = [];
  const sources = [];
  for (let year = FROM; year < yearOfMjd(observedTo); year += 1) {
    if (year <= USNO_TO) {
      if (!usno.has(year)) throw new Error(`deltat-table: historic_deltat.data has no row for ${year}.0`);
      absolute.push(centiseconds(usno.get(year)));
      sources.push("usno");
    } else {
      absolute.push(centiseconds(at(mjdOfYear(year))));
      sources.push("finals");
    }
  }
  const step = (predictedTo - observedTo) / PREDICTION_STEPS;
  for (let k = 0; k <= PREDICTION_STEPS; k += 1) {
    absolute.push(centiseconds(at(observedTo + k * step)));
    sources.push(k === 0 ? "observed" : "predicted");
  }
  const knots = absolute.map((value, index) => (index === 0 ? value : value - absolute[index - 1]));
  const digest = sha256(JSON.stringify([FROM, observedTo, predictedTo, ...knots])).slice(0, 16);
  const iso = new Date((observedTo - 40587) * 86_400_000).toISOString().slice(0, 10);
  return { version: iso, digest, from: FROM, observedTo, predictedTo, knots, absolute, sources };
}

/** DELTA_T_TABLE as src/deltat.ts writes it. */
export function committedTable(text) {
  const block = text.match(/export const DELTA_T_TABLE: DeltaTTable = [^]*?\n\}\);/)?.[0];
  if (!block) throw new Error("deltat-table: src/deltat.ts has no DELTA_T_TABLE");
  const field = (name) => block.match(new RegExp(`\\b${name}: ("[^"]*"|-?\\d+)`))?.[1];
  const knots = block.match(/knots: [^[]*\[([^\]]*)\]/)?.[1];
  if (!knots) throw new Error("deltat-table: DELTA_T_TABLE has no knots");
  return {
    version: JSON.parse(field("version")),
    digest: JSON.parse(field("digest")),
    from: Number(field("from")),
    observedTo: Number(field("observedTo")),
    predictedTo: Number(field("predictedTo")),
    knots: knots.split(",").map((value) => Number(value.trim()))
  };
}

/** The committed inputs, checked against their pinned digests. */
export function readSources(root) {
  const at = (file) => resolve(root, SOURCES, file);
  const usnoBytes = readFileSync(at(USNO.file));
  if (usnoBytes.length !== USNO.bytes || sha256(usnoBytes) !== USNO.sha256) throw new Error(`deltat-table: ${USNO.file} is not the pinned file, SHA-256 ${USNO.sha256}`);
  const leapText = readFileSync(at(LEAP_SECONDS.file), "utf8");
  if (sha256(leapText) !== LEAP_SECONDS.sha256) throw new Error(`deltat-table: ${LEAP_SECONDS.file} has another SHA-256 than ${LEAP_SECONDS.sha256}`);
  const finalsText = gunzipSync(readFileSync(at(FINALS.file))).toString("utf8");
  if (sha256(finalsText) !== FINALS.rowsSha256) throw new Error(`deltat-table: ${FINALS.file} holds other rows than ${FINALS.rowsSha256}`);
  return { usnoText: usnoBytes.toString("latin1"), leapText, finals: parseFinalsRows(finalsText) };
}

/** Where the committed table differs from the rebuilt one: an empty list when they agree. */
export function differences(built, committed) {
  const found = [];
  for (const key of ["version", "digest", "from", "observedTo", "predictedTo"]) {
    if (built[key] !== committed[key]) found.push(`${key} is ${JSON.stringify(committed[key])}, rebuilt ${JSON.stringify(built[key])}`);
  }
  if (built.knots.length !== committed.knots.length) found.push(`${committed.knots.length} knots, rebuilt ${built.knots.length}`);
  built.knots.forEach((knot, index) => {
    if (committed.knots[index] !== knot) found.push(`knot ${index} (${index < built.knots.length - 5 ? `${FROM + index}.0` : `tail ${index - built.knots.length + 5}`}) is ${committed.knots[index]}, rebuilt ${knot}`);
  });
  return found;
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const built = buildTable(readSources(root));
  const committed = committedTable(readFileSync(resolve(root, "src/deltat.ts"), "utf8"));
  if (process.argv.includes("--print")) {
    console.log(JSON.stringify({ version: built.version, digest: built.digest, from: built.from, observedTo: built.observedTo, predictedTo: built.predictedTo, knots: built.knots }));
  }
  const found = differences(built, committed);
  if (found.length > 0) {
    console.error(`deltat-table: src/deltat.ts differs from its sources:\n  ${found.join("\n  ")}`);
    process.exit(1);
  }
  const usno = built.sources.filter((source) => source === "usno").length;
  console.log(
    `deltat-table: DELTA_T_TABLE matches ${SOURCES}/: ${built.knots.length} knots (${usno} from ${USNO.file}, ${FROM}.0 to ${USNO_TO}.0; ` +
      `${built.knots.length - usno} from finals2000A.all), digest ${built.digest}`
  );
}

const direct = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (direct) main();
