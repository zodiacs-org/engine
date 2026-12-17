/**
 * A fixed star's place at an instant, on the ecliptic and the equator of
 * date. The method follows Ephemera's src/stars.cpp (MIT, Copyright (c) 2026
 * Intellecat; NOTICE), with ERFA's formulas:
 *
 * - space motion from the catalogue's epoch, J2000.0, along a straight line
 *   (proper motion, and radial velocity where there is a parallax), at the
 *   instant's TT taken as TDB;
 * - annual parallax, from the Earth's barycentric position;
 * - for the apparent place, the Sun's light deflection (ERFA's eraLdsun) and
 *   relativistic annual aberration with the Earth's barycentric velocity
 *   (eraAb);
 * - the frame bias, ICRS to the mean equator and equinox of J2000.0 (IERS
 *   Conventions 2010, eq. 5.21, to first order), then the engine's IAU 2006
 *   precession and IAU 2000B nutation (src/frame.ts, src/equator.ts), to the
 *   true ecliptic and equator of date, or for the astrometric place the mean
 *   ones, without nutation.
 *
 * The Earth's and the Sun's states come from the source src/stars/source.ts
 * chooses. The catalogue's ICRS directions and those states are taken in one
 * frame; the frame bias between astronomy-engine's EQJ and the ICRS moves the
 * parallax and the aberration they enter by under a microarcsecond.
 */
import { equatorRows, eclipticRows, turn } from "../equator.js";
import type { Rows } from "../equator.js";
import { normalizeLongitude } from "../signs.js";
import type { FixedStar } from "./catalogue.js";
import type { EarthAndSun } from "./source.js";

type Vec3 = readonly [number, number, number];

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const ARCSEC = DEG / 3600;
const AU_KM = 149597870.7;
/** Light-time for one au, seconds (IAU 2009). */
const LIGHT_TIME_AU = 499.004783836;
const C_KM_S = AU_KM / LIGHT_TIME_AU;
/** au in a parsec: 648000/π. */
const AU_PER_PARSEC = 648000 / Math.PI;
/** mas a Julian year to radians a day. */
const MAS_A_YEAR = ARCSEC / 1000 / 365.25;
/** 2GM/c^2 for the Sun, au (ERFA's ERFA_SRS). */
const SRS = 1.97412574336e-8;

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: Vec3): Vec3 => {
  const n = Math.sqrt(dot(v, v));
  return [v[0] / n, v[1] / n, v[2] / n];
};

/**
 * The frame bias, ICRS to the mean equator and equinox of J2000.0, to first
 * order in its three angles (IERS Conventions 2010, eq. 5.21; ERFA's eraBi00
 * values): dα0 = −0.0146″, ξ0 = dψ sin ε0 with dψ = −0.041775″ and
 * ε0 = 84381.448″, η0 = dε = −0.0068192″. The second-order terms are under
 * 10⁻¹³ radian.
 */
const BIAS: Rows = (() => {
  const da = -0.0146 * ARCSEC;
  const xi = -0.041775 * ARCSEC * Math.sin(84381.448 * ARCSEC);
  const eta = -0.0068192 * ARCSEC;
  return [1, da, -xi, -da, 1, -eta, xi, eta, 1];
})();

/** Which place: apparent (deflection, aberration, nutation) or astrometric (mean, of date). */
export type FixedStarPlace = "apparent" | "astrometric";

/** A star's direction of date, with its distance. */
export interface StarDirection {
  /** Ecliptic longitude of date, degrees in [0, 360): the true ecliptic and equinox for the apparent place, the mean for the astrometric. */
  readonly lon: number;
  /** Ecliptic latitude of date, degrees. */
  readonly lat: number;
  /** Right ascension on the equator and equinox of date (true or mean, as `lon`), degrees in [0, 360). */
  readonly ra: number;
  /** Declination on the equator of date, degrees. */
  readonly dec: number;
  /** Distance from the Earth, parsecs, or null where the catalogue has no parallax. */
  readonly distanceParsecs: number | null;
}

const angles = (v: Vec3): { lon: number; lat: number } => ({
  lon: normalizeLongitude(Math.atan2(v[1], v[0]) * RAD),
  lat: Math.atan2(v[2], Math.hypot(v[0], v[1])) * RAD
});

/**
 * The place of `star` at `ttDays` (TT days past J2000.0) seen from the Earth
 * whose state, with the Sun's, `states` gives at that instant.
 */
export function starDirection(star: FixedStar, ttDays: number, states: EarthAndSun, place: FixedStarPlace): StarDirection {
  const ra = star.ra * DEG;
  const dec = star.dec * DEG;
  const ca = Math.cos(ra);
  const sa = Math.sin(ra);
  const cd = Math.cos(dec);
  const sd = Math.sin(dec);
  const u: Vec3 = [cd * ca, cd * sa, sd];
  const ea: Vec3 = [-sa, ca, 0];
  const ed: Vec3 = [-sd * ca, -sd * sa, cd];
  const ma = star.pmRa * MAS_A_YEAR * ttDays;
  const md = star.pmDec * MAS_A_YEAR * ttDays;
  const near = star.parallax > 0;
  // Barycentric position at the instant, au, or for a star without a parallax its direction alone.
  const d = near ? (AU_PER_PARSEC * 1000) / star.parallax : 1;
  const radial = near ? ((star.radialVelocity * 86400) / AU_KM) * ttDays : 0;
  let p: Vec3 = [
    d * (u[0] + ma * ea[0] + md * ed[0]) + radial * u[0],
    d * (u[1] + ma * ea[1] + md * ed[1]) + radial * u[1],
    d * (u[2] + ma * ea[2] + md * ed[2]) + radial * u[2]
  ];
  const earth: Vec3 = [states.earth.position[0] / AU_KM, states.earth.position[1] / AU_KM, states.earth.position[2] / AU_KM];
  if (near) p = [p[0] - earth[0], p[1] - earth[1], p[2] - earth[2]];
  const distAu = Math.sqrt(dot(p, p));
  let q = unit(p);

  if (place === "apparent") {
    // The Sun's light deflection, eraLdsun: e from the Sun to the Earth, em its length in au.
    const sun: Vec3 = [states.sun.position[0] / AU_KM, states.sun.position[1] / AU_KM, states.sun.position[2] / AU_KM];
    const toEarth: Vec3 = [earth[0] - sun[0], earth[1] - sun[1], earth[2] - sun[2]];
    const em = Math.sqrt(dot(toEarth, toEarth));
    const e: Vec3 = [toEarth[0] / em, toEarth[1] / em, toEarth[2] / em];
    const limit = 1e-6 / Math.max(em * em, 1);
    const w = SRS / em / Math.max(dot(q, [q[0] + e[0], q[1] + e[1], q[2] + e[2]]), limit);
    const bend = cross(q, cross(e, q));
    q = [q[0] + w * bend[0], q[1] + w * bend[1], q[2] + w * bend[2]];
    // Annual aberration, eraAb, with the Earth's barycentric velocity in units of c.
    const v: Vec3 = [states.earth.velocity[0] / C_KM_S, states.earth.velocity[1] / C_KM_S, states.earth.velocity[2] / C_KM_S];
    const bm1 = Math.sqrt(1 - dot(v, v));
    const pdv = dot(q, v);
    const w1 = 1 + pdv / (1 + bm1);
    const w2 = SRS / em;
    q = unit([
      q[0] * bm1 + w1 * v[0] + w2 * (v[0] - pdv * q[0]),
      q[1] * bm1 + w1 * v[1] + w2 * (v[1] - pdv * q[1]),
      q[2] * bm1 + w1 * v[2] + w2 * (v[2] - pdv * q[2])
    ]);
  }

  const j2000 = turn(BIAS, q[0], q[1], q[2]);
  const kind = place === "apparent" ? "true" : "mean";
  const ecliptic = angles(turn(eclipticRows(ttDays, kind), j2000[0], j2000[1], j2000[2]));
  const equator = angles(turn(equatorRows(ttDays, kind), j2000[0], j2000[1], j2000[2]));
  if (![ecliptic.lon, ecliptic.lat, equator.lon, equator.lat, distAu].every(Number.isFinite)) {
    throw new RangeError(`${star.name} has no determinable place at this instant`);
  }
  return {
    lon: ecliptic.lon,
    lat: ecliptic.lat,
    ra: equator.lon,
    dec: equator.lat,
    distanceParsecs: near ? distAu / AU_PER_PARSEC : null
  };
}
