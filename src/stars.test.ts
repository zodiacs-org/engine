/**
 * `@zodiacs/engine/stars`: the catalogue, the places against ERFA, the
 * contacts with a chart's points, and the parans against astronomy-engine's
 * own horizon transform.
 *
 * Accuracy evidence: src/fixtures/stars-erfa.json and
 * src/fixtures/stars-erfa-equatorial.json are ERFA's apparent places (atci13,
 * with nut06a and obl06 for the ecliptic, and less the equation of the
 * origins for the equator of date) of every entry of the catalogue at
 * 1900.0, J2000.0, 2027-01-01 and 2100.0 TT, 1,644 cases each, written by
 * scripts/stars/make-erfa-reference.py from the catalogue's own astrometry.
 * They test the reduction, not the catalogue's values. The parans' events
 * are checked with astronomy-engine's `Horizon` (NOVAS equ2hor), which this
 * entry does not use.
 *
 * Birth data here is synthetic.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Horizon, Observer, SiderealTime } from "astronomy-engine";
import { build } from "esbuild";
import { afterEach, describe, expect, it } from "vitest";

import { shippedDe440Source, useDe440 } from "./de440-pack.js";
import { registerDe440Source } from "./ephemeris-default.js";
import { chartDeclinations, natalChart, setDefaultEphemeris, transits, withEphemeris } from "./index.js";
import {
  DEFAULT_FIXED_STAR_ORBS,
  FIXED_STARS_CATALOGUE,
  STARS_RECEIPT_SCHEMA,
  findFixedStar,
  fixedStarParans,
  fixedStarPosition,
  fixedStarPositions,
  fixedStarPositionsDetailed,
  fixedStars,
  horizonEvents,
  natalFixedStarConjunctions,
  transitFixedStarConjunctions
} from "./stars.js";
import type { FixedStar, FixedStarContact, FixedStarParan, ParanEvent } from "./stars.js";
import { CATALOGUE_DIGEST, CATALOGUE_SOURCE, STAR_ROWS } from "./stars/catalogue-data.js";
import { ENGINE_VERSION, EPHEMERIS } from "./types.js";
import type { Chart, PositionSource } from "./types.js";

afterEach(() => setDefaultEphemeris("astronomy-engine"));

const ARCSEC = 3600;
const DEG = Math.PI / 180;

/** Great-circle separation of two directions given in degrees, arcseconds (haversine). */
function separation(l1: number, b1: number, l2: number, b2: number): number {
  const a = Math.sin(((b2 - b1) * DEG) / 2) ** 2 + Math.cos(b1 * DEG) * Math.cos(b2 * DEG) * Math.sin(((l2 - l1) * DEG) / 2) ** 2;
  return ((2 * Math.asin(Math.min(1, Math.sqrt(a)))) / DEG) * ARCSEC;
}

const wrap = (degrees: number): number => {
  const r = (((degrees + 180) % 360) + 360) % 360 - 180;
  return r === -180 ? 180 : r;
};

interface ErfaTable {
  readonly source: string;
  readonly cases: readonly (readonly [string, number, number, number])[];
}
const fixture = (name: string): ErfaTable => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")) as ErfaTable;
const ECLIPTIC = fixture("stars-erfa.json");
const EQUATORIAL = fixture("stars-erfa-equatorial.json");
/** The fixtures' four instants, JD TT: 1900.0, J2000.0, 2027-01-01, 2100.0. */
const EPOCHS = [2415020.0, 2451545.0, 2461406.5, 2488070.0];
/** A JD on TT as the epoch milliseconds `timeScale: "tt"` reads. */
const ttMs = (jd: number): number => (jd - 2440587.5) * 86_400_000;

/** The worst separation from ERFA over a table, arcseconds, with its case. */
function worstAgainst(table: ErfaTable, equatorial: boolean): { worst: number; at: string } {
  let worst = 0;
  let at = "";
  for (const [name, jd, a, b] of table.cases) {
    const place = fixedStarPosition(name, ttMs(jd), { timeScale: "tt" });
    const off = equatorial ? separation(place.ra, place.dec, a, b) : separation(place.lon, place.lat, a, b);
    if (off > worst) {
      worst = off;
      at = `${name} at JD ${jd}`;
    }
  }
  return { worst, at };
}

/** A synthetic natal chart. */
const BIRTH = { utc: "1987-09-14T06:42:00Z", latitude: 41.25, longitude: 12.5 } as const;

describe("the fixed-star catalogue", () => {
  it("holds 410 named Hipparcos stars and the Galactic Center, 411 entries, frozen", () => {
    const stars = fixedStars();
    expect(stars).toHaveLength(411);
    expect(FIXED_STARS_CATALOGUE.entries).toBe(411);
    expect(FIXED_STARS_CATALOGUE.stars).toBe(410);
    expect(stars.filter((star) => star.kind === "star")).toHaveLength(410);
    expect(stars.filter((star) => star.hip !== null)).toHaveLength(410);
    const center = stars[410]!;
    expect([center.name, center.kind, center.hip, center.magnitude, center.parallax]).toEqual(["Galactic Center", "galactic-center", null, null, 0]);
    expect(Object.isFrozen(stars)).toBe(true);
    expect(stars.every((star) => Object.isFrozen(star))).toBe(true);
    expect(fixedStars()).toBe(stars);
    expect(Object.isFrozen(FIXED_STARS_CATALOGUE)).toBe(true);
    expect(Object.isFrozen(DEFAULT_FIXED_STAR_ORBS)).toBe(true);
  });

  it("has unique names and Hipparcos numbers, the stars in code-unit order of name, and magnitudes and astrometry for each", () => {
    const stars = fixedStars().slice(0, 410);
    expect(new Set(fixedStars().map((star) => star.name)).size).toBe(411);
    expect(new Set(stars.map((star) => star.hip)).size).toBe(410);
    const names = stars.map((star) => star.name);
    expect(names).toEqual([...names].sort());
    for (const star of stars) {
      expect(Number.isInteger(star.hip) && star.hip! > 0).toBe(true);
      expect(Number.isFinite(star.magnitude)).toBe(true);
      expect(star.ra >= 0 && star.ra < 360).toBe(true);
      expect(Math.abs(star.dec) <= 90).toBe(true);
      expect([star.pmRa, star.pmDec, star.parallax, star.radialVelocity].every(Number.isFinite)).toBe(true);
      expect(star.parallax).toBeGreaterThanOrEqual(0);
    }
  });

  it("matches its recorded digest, SHA-256 of the rows as JSON, and names the file it was ported from", () => {
    const digest = createHash("sha256").update(JSON.stringify(STAR_ROWS)).digest("hex");
    expect(digest).toBe(CATALOGUE_DIGEST);
    expect(FIXED_STARS_CATALOGUE.digest).toBe(CATALOGUE_DIGEST);
    expect(FIXED_STARS_CATALOGUE.source).toBe(CATALOGUE_SOURCE);
    expect(CATALOGUE_SOURCE).toMatchObject({
      repository: "https://github.com/intellecat/ephemera",
      commit: "ce1bc21c7f9e1da150cd6e012d01474073147b15",
      file: "data/stars_data.cpp",
      license: "MIT"
    });
    expect(CATALOGUE_SOURCE.sha256).toMatch(/^[0-9a-f]{64}$/u);
  });

  it("finds an entry by name, designation, the Greek letter spelt out, or Hipparcos number, and nothing else", () => {
    const regulus = findFixedStar("Regulus")!;
    expect(regulus.designation).toBe("alf Leo");
    for (const query of ["regulus", "  REGULUS ", "alf Leo", "alpha Leo", "Alpha   leo", `HIP ${regulus.hip}`, `hip${regulus.hip}`]) {
      expect(findFixedStar(query)).toBe(regulus);
    }
    expect(findFixedStar("Galactic Center")?.kind).toBe("galactic-center");
    for (const query of ["Nibiru", "", "HIP 0", "HIP 1", "zeta"]) expect(findFixedStar(query)).toBeUndefined();
    expect(findFixedStar(42 as never)).toBeUndefined();
  });

  it("is written by scripts/stars/port-catalogue.mjs and holds no data from HYG, Caelus or the Swiss Ephemeris", () => {
    const text = readFileSync(new URL("./stars/catalogue-data.ts", import.meta.url), "utf8");
    expect(text).toContain("scripts/stars/port-catalogue.mjs");
    expect(text).not.toMatch(/\bHYG\b|caelus|swiss ?eph|sweph/iu);
  });
});

describe("fixed-star places against ERFA", () => {
  it("are tables of every entry at four instants, 1,644 cases each", () => {
    for (const table of [ECLIPTIC, EQUATORIAL]) {
      expect(table.cases).toHaveLength(1644);
      expect(table.source).toContain("ERFA");
      expect(table.source).toContain("atci13");
      const names = new Set(table.cases.map(([name]) => name));
      expect(names).toEqual(new Set(fixedStars().map((star) => star.name)));
      expect([...new Set(table.cases.map(([, jd]) => jd))].sort()).toEqual(EPOCHS);
    }
  });

  it("agree with ERFA's apparent places within 0.01″ on astronomy-engine, ecliptic and equatorial", () => {
    const ecliptic = worstAgainst(ECLIPTIC, false);
    const equatorial = worstAgainst(EQUATORIAL, true);
    // Measured on this build: 0.00197″ (Propus at 2100.0) and 0.00225″ (Propus at 2100.0).
    expect(ecliptic.worst, ecliptic.at).toBeLessThan(0.01);
    expect(equatorial.worst, equatorial.at).toBeLessThan(0.01);
  });

  it("agree with ERFA's apparent places within 0.01″ after useDe440(), ecliptic and equatorial", () => {
    useDe440();
    expect(fixedStarPosition("Sirius", ttMs(EPOCHS[1]!), { timeScale: "tt" }).ephemeris.name).toBe("jpl-de440");
    const ecliptic = worstAgainst(ECLIPTIC, false);
    const equatorial = worstAgainst(EQUATORIAL, true);
    expect(ecliptic.worst, ecliptic.at).toBeLessThan(0.01);
    expect(equatorial.worst, equatorial.at).toBeLessThan(0.01);
  });
});

describe("fixedStarPosition and fixedStarPositions", () => {
  const date = "2024-03-20T00:00:00Z";

  it("give a star's place by entry or by name, with its sign, degree, source and flags", () => {
    const spica = findFixedStar("Spica")!;
    const place = fixedStarPosition(spica, date);
    expect(fixedStarPosition("alpha Vir", date)).toEqual(place);
    expect(place.star).toBe(spica);
    expect(place.place).toBe("apparent");
    expect(place.ephemeris).toEqual({ name: EPHEMERIS.name, version: EPHEMERIS.version });
    expect(place.flags).toEqual([]);
    expect(place.sign).toBe(["aries", "taurus", "gemini", "cancer", "leo", "virgo", "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces"][Math.floor(place.lon / 30)]);
    expect(place.degree).toBeCloseTo(place.lon - 30 * Math.floor(place.lon / 30), 12);
    // 1000 / parallax at J2000.0, moved since by the star's radial velocity and the Earth's offset from the barycentre.
    expect(Math.abs(place.distanceParsecs! * spica.parallax - 1000)).toBeLessThan(0.01);
    expect(fixedStarPosition("Galactic Center", date).distanceParsecs).toBeNull();
    expect(Object.isFrozen(place)).toBe(true);
  });

  it("read the instant on UTC by default, and on TT when asked", () => {
    // TT − UTC in 2024 is 69.184 s: 37 leap seconds and 32.184 s.
    const utc = fixedStarPosition("Regulus", date);
    const tt = fixedStarPosition("Regulus", Date.parse(date) + 69_184, { timeScale: "tt" });
    expect(tt.lon).toBeCloseTo(utc.lon, 10);
    expect(tt.dec).toBeCloseTo(utc.dec, 10);
  });

  it("give the astrometric place without deflection, aberration and nutation, within an arcminute of the apparent", () => {
    for (const star of fixedStars()) {
      const apparent = fixedStarPosition(star, date);
      const astrometric = fixedStarPosition(star, date, { place: "astrometric" });
      expect(astrometric.place).toBe("astrometric");
      const off = separation(apparent.lon, apparent.lat, astrometric.lon, astrometric.lat);
      expect(off).toBeGreaterThan(0);
      expect(off).toBeLessThan(60);
    }
  });

  it("list the catalogue in its order, or the stars named, each once", () => {
    const all = fixedStarPositions(date);
    expect(all.map((row) => row.star)).toEqual(fixedStars());
    const some = fixedStarPositions(date, ["Spica", "Aldebaran", "alpha Vir", findFixedStar("Aldebaran")!]);
    expect(some.map((row) => row.star.name)).toEqual(["Aldebaran", "Spica"]);
    expect(some[1]).toEqual(fixedStarPosition("Spica", date));
  });

  it("refuse an unknown star, a list with a hole, unknown options and instants outside the engine's span", () => {
    expect(() => fixedStarPosition("Nibiru", date)).toThrow(RangeError);
    expect(() => fixedStarPosition({ ...findFixedStar("Spica")! } as FixedStar, date)).toThrow(RangeError);
    expect(() => fixedStarPositions(date, "Spica" as never)).toThrow(RangeError);
    // eslint-disable-next-line no-sparse-arrays
    expect(() => fixedStarPositions(date, ["Spica", , "Regulus"] as never)).toThrow(RangeError);
    expect(() => fixedStarPosition("Spica", date, { place: "topocentric" } as never)).toThrow(RangeError);
    expect(() => fixedStarPosition("Spica", date, { timeScale: "tai" } as never)).toThrow(RangeError);
    expect(() => fixedStarPosition("Spica", date, { refraction: true } as never)).toThrow(RangeError);
    expect(() => fixedStarPosition("Spica", "not a date")).toThrow(RangeError);
    expect(() => fixedStarPosition("Spica", "4100-01-01T00:00:00Z")).toThrow(RangeError);
  });

  it("flag an instant outside 1800 to 2200", () => {
    expect(fixedStarPosition("Spica", "1750-06-01T00:00:00Z").flags).toEqual(["outside-reference-span"]);
    expect(fixedStarPosition("Spica", "2250-06-01T00:00:00Z").flags).toEqual(["outside-reference-span"]);
  });

  it("have a labelled form with a receipt", () => {
    const detailed = fixedStarPositionsDetailed(date, ["Spica", "Regulus"]);
    expect(detailed.value).toEqual(fixedStarPositions(date, ["Spica", "Regulus"]));
    expect(detailed.ephemeris).toEqual({ name: EPHEMERIS.name, version: EPHEMERIS.version });
    expect(detailed.flags).toEqual([]);
    const { receipt } = detailed;
    expect(receipt.schema).toBe(STARS_RECEIPT_SCHEMA);
    expect(receipt.request).toEqual({ function: "fixedStarPositions", date, timeScale: "utc", place: "apparent", stars: ["Regulus", "Spica"] });
    expect(receipt.instant).toBe(detailed.instant);
    expect(receipt.instant.utc).toBe("2024-03-20T00:00:00.000Z");
    expect(receipt.instant.jdTt).toBeCloseTo(2460389.5 + 69.184 / 86400, 9);
    expect(receipt.catalogue).toEqual({ digest: CATALOGUE_DIGEST, entries: 411 });
    expect(receipt.engine).toEqual({ name: "@zodiacs/engine", version: ENGINE_VERSION, ephemeris: { name: EPHEMERIS.name, version: EPHEMERIS.version } });
    expect(receipt.points).toBeNull();
    expect(receipt.conventions).toContain("nutation:iau2000b");
    expect(receipt.conventions).toContain("stars:aberration-eraab");
    expect(receipt.conventions.at(-1)).toBe(`ephemeris:${EPHEMERIS.name}@${EPHEMERIS.version}`);
    const astrometric = fixedStarPositionsDetailed(new Date(date), undefined, { place: "astrometric" }).receipt;
    expect(astrometric.request.date).toBe("2024-03-20T00:00:00.000Z");
    expect(astrometric.request.stars).toHaveLength(411);
    expect(astrometric.conventions).not.toContain("nutation:iau2000b");
    expect(astrometric.conventions).not.toContain("stars:aberration-eraab");
    expect(astrometric.conventions).not.toContain("stars:deflection-sun-eraldsun");
    expect(astrometric.conventions).toContain("frame:ecliptic-mean-of-date");
    expect(JSON.parse(JSON.stringify(receipt))).toEqual(receipt);
  });
});

describe("the source of the Earth and the Sun", () => {
  const date = "2001-02-03T04:05:06Z";

  it("follows the default: the pack after useDe440(), and astronomy-engine, flagged, where the pack is not to be had", () => {
    try {
      registerDe440Source(() => {
        throw new Error("no pack");
      });
      setDefaultEphemeris("de440");
      const unavailable = fixedStarPosition("Aldebaran", date);
      expect([unavailable.ephemeris.name, ...unavailable.flags]).toEqual(["astronomy-engine", "de440-unavailable"]);
      expect(fixedStarPositionsDetailed(date, ["Aldebaran"]).flags).toEqual(["de440-unavailable"]);
      const real = shippedDe440Source();
      registerDe440Source(() => ({ ...real, pack: { ...real.pack, startEtSecTdb: 0, stopEtSecTdb: 864_000 } }));
      const outside = fixedStarPosition("Aldebaran", date);
      expect([outside.ephemeris.name, ...outside.flags]).toEqual(["astronomy-engine", "outside-de440-span"]);
      expect(outside.lon).toBe(unavailable.lon);
    } finally {
      registerDe440Source(shippedDe440Source);
    }
    useDe440();
    const packed = fixedStarPosition("Aldebaran", date);
    expect(packed.ephemeris.name).toBe("jpl-de440");
    expect(packed.flags).toEqual([]);
    setDefaultEphemeris("astronomy-engine");
    const plain = fixedStarPosition("Aldebaran", date);
    expect([plain.ephemeris.name, ...plain.flags]).toEqual(["astronomy-engine"]);
    // The two Earths give places within a milliarcsecond of each other.
    expect(separation(packed.lon, packed.lat, plain.lon, plain.lat)).toBeLessThan(0.001);
  });

  it("is the source withEphemeris installs, which must give the Earth's and the Sun's states", () => {
    const de440 = useDe440();
    setDefaultEphemeris("astronomy-engine");
    const inside = withEphemeris(de440, () => fixedStarPosition("Antares", date));
    expect(inside.ephemeris.name).toBe("jpl-de440");
    useDe440();
    expect(inside.lon).toBe(fixedStarPosition("Antares", date).lon);
    setDefaultEphemeris("astronomy-engine");
    const bare: PositionSource = { ephemeris: { name: "test-source", version: "1" }, place: (body, t) => de440.place(body, t), trueNode: (t) => de440.trueNode(t) };
    expect(() => withEphemeris(bare, () => fixedStarPosition("Antares", date))).toThrow(TypeError);
  });
});

describe("natalFixedStarConjunctions and transitFixedStarConjunctions", () => {
  const chart = natalChart(BIRTH);

  /** The contacts found by brute force from the places and the root's own declinations. */
  function expected(points: readonly { name: string; lon: number; dec: number }[], at: string | number, kinds: readonly string[], orb: (star: FixedStar) => number | null) {
    const out: Array<{ kind: string; point: string; star: string; separation: number }> = [];
    for (const place of fixedStarPositions(at)) {
      const limit = orb(place.star);
      if (limit === null) continue;
      for (const point of points) {
        const values = {
          conjunction: wrap(place.lon - point.lon),
          parallel: place.dec - point.dec,
          "contra-parallel": place.dec + point.dec
        } as Record<string, number>;
        for (const kind of kinds) if (Math.abs(values[kind]!) <= limit) out.push({ kind, point: point.name, star: place.star.name, separation: values[kind]! });
      }
    }
    return out;
  }
  const brief = (contacts: readonly FixedStarContact[]) =>
    contacts.map((contact) => ({ kind: contact.kind, point: contact.point, star: contact.star.name, separation: contact.separation }));
  const byKey = <T extends { kind: string; point: string; star: string }>(rows: readonly T[]) =>
    [...rows].sort((a, b) => `${a.point}|${a.kind}|${a.star}`.localeCompare(`${b.point}|${b.kind}|${b.star}`));

  it("find every contact brute force finds, with the root's declinations for the chart's bodies", () => {
    const orbs = [{ maxMagnitude: 6, orb: 4 }];
    const result = natalFixedStarConjunctions(chart, { kinds: ["conjunction", "parallel", "contra-parallel"], orbs, galacticCenterOrb: 4 });
    const declinations = chartDeclinations(chart).rows;
    const points = [
      ...chart.bodies.map((body) => ({ name: body.body, lon: body.lon, dec: declinations.find((row) => row.body === body.body)!.dec })),
      ...(["asc", "mc", "dsc", "ic"] as const).map((key) => {
        const lon = chart.angles![key];
        const e = chartDeclinations(chart).trueObliquity * DEG;
        return { name: key === "asc" ? "ASC" : key.toUpperCase(), lon, dec: Math.asin(Math.sin(e) * Math.sin(lon * DEG)) / DEG };
      })
    ];
    const want = expected(points, Date.parse(BIRTH.utc), ["conjunction", "parallel", "contra-parallel"], (star) => (star.magnitude === null ? 4 : star.magnitude <= 6 ? 4 : null));
    expect(want.length).toBeGreaterThan(50);
    const got = brief(result.contacts);
    expect(byKey(got).map(({ kind, point, star }) => `${point}|${kind}|${star}`)).toEqual(byKey(want).map(({ kind, point, star }) => `${point}|${kind}|${star}`));
    for (const row of got) {
      const other = want.find((w) => w.kind === row.kind && w.point === row.point && w.star === row.star)!;
      expect(row.separation).toBeCloseTo(other.separation, 9);
    }
    expect(result.mode).toBe("natal");
    expect(result.contacts.some((contact) => contact.point === "ASC")).toBe(true);
  });

  it("sort by point, kind, |separation|, then catalogue order", () => {
    const { contacts } = natalFixedStarConjunctions(chart, { kinds: ["contra-parallel", "conjunction", "parallel"], orbs: [{ maxMagnitude: 6, orb: 5 }] });
    const order = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto", "North Node", "South Node", "ASC", "MC", "DSC", "IC"];
    const kinds = ["conjunction", "parallel", "contra-parallel"];
    const index = (star: FixedStar) => fixedStars().indexOf(star);
    for (let i = 1; i < contacts.length; i++) {
      const a = contacts[i - 1]!;
      const b = contacts[i]!;
      const key = (c: FixedStarContact) => [order.indexOf(c.point), kinds.indexOf(c.kind), Math.abs(c.separation), index(c.star)];
      const [ka, kb] = [key(a), key(b)];
      const cmp = ka.findIndex((value, at) => value !== kb[at]);
      expect(cmp === -1 ? 0 : ka[cmp]! < kb[cmp]! ? -1 : 1).toBe(-1);
    }
  });

  it("use the orb of the star's magnitude class, inclusively, and the defaults", () => {
    const regulus = findFixedStar("Regulus")!;
    const at = fixedStarPosition(regulus, BIRTH.utc);
    const sun = chart.bodies.find((body) => body.body === "Sun")!;
    const moved = { ...chart, bodies: chart.bodies.map((body) => (body === sun ? { ...body, lon: at.lon + 0.6 } : body)) } as Chart;
    const found = natalFixedStarConjunctions(moved, { stars: ["Regulus"], points: ["Sun"], kinds: ["conjunction"] });
    expect(found.contacts).toHaveLength(1);
    const contact = found.contacts[0]!;
    expect(contact.orb).toBe(1);
    expect(contact.separation).toBeCloseTo(-0.6, 9);
    expect(contact.pointValue).toBe(moved.bodies.find((body) => body.body === "Sun")!.lon);
    expect(contact.starValue).toBe(at.lon);
    const exact = Math.abs(contact.separation);
    expect(natalFixedStarConjunctions(moved, { stars: ["Regulus"], points: ["Sun"], kinds: ["conjunction"], orbs: [{ maxMagnitude: 2, orb: exact }] }).contacts).toHaveLength(1);
    expect(natalFixedStarConjunctions(moved, { stars: ["Regulus"], points: ["Sun"], kinds: ["conjunction"], orbs: [{ maxMagnitude: 2, orb: exact * (1 - 1e-12) }] }).contacts).toHaveLength(0);
    // Fainter classes have smaller orbs, and a star past every class is left out by default.
    const result = natalFixedStarConjunctions(chart, { orbs: [{ maxMagnitude: 1, orb: 3 }, { maxMagnitude: 2, orb: 2 }, { maxMagnitude: 3, orb: 1 }] });
    for (const c of result.contacts) {
      expect(c.star.magnitude).not.toBeNull();
      expect(c.orb).toBe(c.star.magnitude! <= 1 ? 3 : c.star.magnitude! <= 2 ? 2 : 1);
      expect(c.star.magnitude!).toBeLessThanOrEqual(3);
    }
    const defaults = natalFixedStarConjunctions(chart);
    expect(defaults.receipt.request.orbs).toEqual(DEFAULT_FIXED_STAR_ORBS);
    expect(defaults.receipt.request.declinationOrbs).toEqual(DEFAULT_FIXED_STAR_ORBS);
    expect(defaults.receipt.request.kinds).toEqual(["conjunction", "parallel"]);
    expect(defaults.receipt.request.galacticCenterOrb).toBeNull();
    expect(defaults.receipt.request.angles).toBe(true);
    expect(defaults.receipt.request.stars).toEqual(fixedStars().filter((star) => star.magnitude !== null && star.magnitude <= 3.5).map((star) => star.name));
  });

  it("find a contra-parallel where the point's declination is the star's, negated", () => {
    const spica = fixedStarPosition("Spica", BIRTH.utc);
    // A body at Spica's longitude reflected through 0° Aries has its declination negated, on the ecliptic.
    const moved = {
      ...chart,
      bodies: chart.bodies.map((body) => (body.body === "Mars" ? { ...body, lon: 360 - 180 - (spica.lon - 180), lat: -spica.lat } : body))
    } as Chart;
    const result = natalFixedStarConjunctions(moved, { stars: ["Spica"], points: ["Mars"], kinds: ["contra-parallel"], orbs: [{ maxMagnitude: 2, orb: 1e-6 }] });
    expect(result.contacts).toHaveLength(1);
    expect(Math.abs(result.contacts[0]!.separation)).toBeLessThan(1e-9);
  });

  it("refuse a star no orb reaches, rather than leave it out", () => {
    const faint = fixedStars().find((star) => star.magnitude !== null && star.magnitude > 4)!;
    expect(() => natalFixedStarConjunctions(chart, { stars: [faint.name] })).toThrow(RangeError);
    expect(() => natalFixedStarConjunctions(chart, { stars: ["Galactic Center"] })).toThrow(/galacticCenterOrb/u);
    const center = natalFixedStarConjunctions(chart, { stars: ["Galactic Center"], galacticCenterOrb: 30 });
    const gc = fixedStarPosition("Galactic Center", BIRTH.utc);
    const points = [...chart.bodies.map((body) => ({ name: body.body as string, lon: body.lon })), ...(["asc", "mc", "dsc", "ic"] as const).map((key) => ({ name: key.toUpperCase(), lon: chart.angles![key] }))];
    const near = points.filter((point) => Math.abs(wrap(gc.lon - point.lon)) <= 30).map((point) => point.name);
    expect(center.contacts.filter((c) => c.kind === "conjunction").map((c) => c.point)).toEqual(near);
    expect(center.contacts.every((c) => c.star.kind === "galactic-center" && c.orb === 30)).toBe(true);
  });

  it("refuse malformed options and charts", () => {
    for (const options of [
      { kinds: [] },
      { kinds: ["trine"] },
      { orbs: [] },
      { orbs: [{ maxMagnitude: 2, orb: -1 }] },
      { orbs: [{ maxMagnitude: 2, orb: 1 }, { maxMagnitude: 1, orb: 1 }] },
      { orbs: [{ maxMagnitude: Number.NaN, orb: 1 }] },
      { orbs: [{ maxMagnitude: 2, orb: 1, extra: 1 }] },
      { galacticCenterOrb: Number.POSITIVE_INFINITY },
      { angles: "yes" },
      { points: ["Chiron"] },
      { stars: ["Nibiru"] },
      { orb: 1 }
    ]) {
      expect(() => natalFixedStarConjunctions(chart, options as never), JSON.stringify(options)).toThrow(RangeError);
    }
    expect(() => natalFixedStarConjunctions({ ...chart, input: { ...chart.input, utc: "1990" } } as never)).toThrow(RangeError);
    expect(() => natalFixedStarConjunctions({ ...chart, bodies: [{ body: "Sun", lon: Number.NaN, lat: 0 }] } as never)).toThrow(RangeError);
    expect(() => natalFixedStarConjunctions({ ...chart, bodies: [chart.bodies[0], chart.bodies[0]] } as never)).toThrow(RangeError);
    const noTime = natalChart({ utc: "1987-09-14", timeKnown: false });
    expect(noTime.angles).toBeNull();
    expect(natalFixedStarConjunctions(noTime).receipt.request.angles).toBe(false);
    expect(() => natalFixedStarConjunctions(noTime, { angles: true })).toThrow(RangeError);
    expect(natalFixedStarConjunctions(chart, { angles: false }).receipt.request.points).not.toContain("ASC");
  });

  it("read a chart at its own instant, on its own scale and ΔT", () => {
    const onTt = natalChart({ ...BIRTH, utc: "1987-09-14T06:43:00Z", timeScale: "tt", deltaT: 55.5 });
    const result = natalFixedStarConjunctions(onTt);
    expect(result.instant.timeScale).toBe("tt");
    expect(result.instant.deltaT).toBe(55.5);
    expect(result.instant.deltaTPinned).toBe(true);
    expect(result.instant.jdTt).toBeCloseTo(2440587.5 + Date.parse("1987-09-14T06:43:00Z") / 86_400_000, 9);
    expect(result.receipt.points).toEqual({ from: "natalChart", ephemeris: onTt.ephemeris, flags: onTt.flags });
  });

  it("carry the chart's fallback flags and the stars' own", () => {
    const flagged = { ...chart, flags: [...chart.flags, "de440-unavailable"] } as Chart;
    expect(natalFixedStarConjunctions(flagged).flags).toEqual(["de440-unavailable"]);
    const old = natalChart({ ...BIRTH, utc: "1750-09-14T06:42:00Z" });
    expect(natalFixedStarConjunctions(old).flags).toEqual(["outside-reference-span"]);
    try {
      registerDe440Source(() => {
        throw new Error("no pack");
      });
      setDefaultEphemeris("de440");
      const result = natalFixedStarConjunctions(chart);
      expect([result.ephemeris.name, ...result.flags]).toEqual(["astronomy-engine", "de440-unavailable"]);
    } finally {
      registerDe440Source(shippedDe440Source);
    }
  });

  it("compare transiting bodies with the stars at the transit's instant", () => {
    const at = "2026-12-14T00:00:00Z";
    const transit = transits(chart, at);
    const result = transitFixedStarConjunctions(transit, { kinds: ["conjunction", "parallel"], orbs: [{ maxMagnitude: 6, orb: 3 }] });
    expect(result.mode).toBe("transit");
    expect(result.instant.utc).toBe("2026-12-14T00:00:00.000Z");
    expect(result.receipt.request.function).toBe("transitFixedStarConjunctions");
    expect(result.receipt.request.angles).toBe(false);
    expect(result.receipt.points?.from).toBe("transits");
    expect(result.receipt.points?.ephemeris).toEqual({ name: EPHEMERIS.name, version: null });
    expect(result.contacts.every((c) => !["ASC", "MC", "DSC", "IC"].includes(c.point))).toBe(true);
    const declinations = chartDeclinations(natalChart({ utc: at, timeKnown: false })).rows;
    const points = transit.positions.map((body) => ({ name: body.body, lon: body.lon, dec: declinations.find((row) => row.body === body.body)!.dec }));
    const want = expected(points, at, ["conjunction", "parallel"], (star) => (star.magnitude !== null && star.magnitude <= 6 ? 3 : null));
    expect(byKey(brief(result.contacts)).map(({ kind, point, star }) => `${point}|${kind}|${star}`)).toEqual(
      byKey(want).map(({ kind, point, star }) => `${point}|${kind}|${star}`)
    );
    expect(() => transitFixedStarConjunctions(transit, { angles: true })).toThrow(RangeError);
    expect(() => transitFixedStarConjunctions({ at: "2026", positions: [] } as never)).toThrow(RangeError);
  });
});

describe("parans", () => {
  const EVENTS: readonly ParanEvent[] = ["rising", "culminating", "setting", "anti-culminating"];
  const eventOf = (events: { rising: number | null; culminating: number | null; setting: number | null; antiCulminating: number | null }, event: ParanEvent) =>
    event === "anti-culminating" ? events.antiCulminating : events[event];

  /** The altitude and azimuth astronomy-engine's Horizon gives an object of `ra`, `dec` (degrees) when the RAMC at `latitude` is `ramc`. */
  function horizonAt(ramc: number, ra: number, dec: number, latitude: number) {
    const time = new Date("2020-01-01T00:00:00Z");
    const longitude = wrap(ramc - 15 * SiderealTime(time));
    return Horizon(time, new Observer(latitude, longitude, 0), ra / 15, dec);
  }

  it("classify the horizon exactly at its bounds", () => {
    expect(horizonEvents(10, -40, 50).crossing).toBe("never-rises");
    expect(horizonEvents(10, -39.999, 50).crossing).toBe("rises-and-sets");
    expect(horizonEvents(10, 40, 50).crossing).toBe("circumpolar");
    expect(horizonEvents(10, 39.999, 50).crossing).toBe("rises-and-sets");
    expect(horizonEvents(10, 40, -50).crossing).toBe("never-rises");
    expect(horizonEvents(10, -40, -50).crossing).toBe("circumpolar");
    expect(horizonEvents(10, 89.9, 0).crossing).toBe("rises-and-sets");
    expect(horizonEvents(10, -40, 50).events).toEqual({ rising: null, culminating: null, setting: null, antiCulminating: null });
    expect(horizonEvents(10, 40, 50).events).toEqual({ rising: null, culminating: 10, setting: null, antiCulminating: 190 });
    // On the equator every object is up for half a day; on the celestial equator, everywhere.
    expect(horizonEvents(100, 23, 0).events).toMatchObject({ rising: 10, setting: 190 });
    expect(horizonEvents(100, 0, 63).events).toMatchObject({ rising: 10, setting: 190 });
  });

  it("put each event where astronomy-engine's Horizon puts the object on the horizon or the meridian", () => {
    let checked = 0;
    for (const latitude of [-66.5, -33.9, 0, 12.5, 41.25, 59.9, 69.6]) {
      for (const star of fixedStars()) {
        const { ra, dec } = fixedStarPosition(star, "2020-01-01T00:00:00Z");
        const { crossing, events } = horizonEvents(ra, dec, latitude);
        // The extremes of altitude over a day, from Horizon every half degree of RAMC.
        let high = -90;
        let low = 90;
        for (let ramc = 0; ramc < 360; ramc += 0.5) {
          const altitude = horizonAt(ramc, ra, dec, latitude).altitude;
          high = Math.max(high, altitude);
          low = Math.min(low, altitude);
        }
        if (crossing === "never-rises") expect(high).toBeLessThanOrEqual(1e-9);
        if (crossing === "circumpolar") expect(low).toBeGreaterThanOrEqual(-1e-9);
        if (crossing === "rises-and-sets") expect(high > 0 && low < 0).toBe(true);
        if (events.rising !== null && events.setting !== null) {
          const rising = horizonAt(events.rising, ra, dec, latitude);
          const setting = horizonAt(events.setting, ra, dec, latitude);
          expect(Math.abs(rising.altitude)).toBeLessThan(1e-7);
          expect(Math.abs(setting.altitude)).toBeLessThan(1e-7);
          // Rising in the east, setting in the west (azimuth from north through east).
          expect(Math.sin(rising.azimuth * DEG)).toBeGreaterThan(0);
          expect(Math.sin(setting.azimuth * DEG)).toBeLessThan(0);
          // And on the way up and on the way down.
          expect(horizonAt(events.rising + 0.1, ra, dec, latitude).altitude).toBeGreaterThan(0);
          expect(horizonAt(events.setting + 0.1, ra, dec, latitude).altitude).toBeLessThan(0);
        }
        if (events.culminating !== null && events.antiCulminating !== null) {
          const upper = horizonAt(events.culminating, ra, dec, latitude);
          const lower = horizonAt(events.antiCulminating, ra, dec, latitude);
          expect(upper.altitude).toBeCloseTo(90 - Math.abs(latitude - dec), 7);
          expect(lower.altitude).toBeCloseTo(Math.abs(latitude + dec) - 90, 7);
          // No sampled altitude is above the upper culmination or below the lower.
          expect(upper.altitude).toBeGreaterThanOrEqual(high - 1e-9);
          expect(lower.altitude).toBeLessThanOrEqual(low + 1e-9);
        }
        checked++;
      }
    }
    expect(checked).toBe(7 * 411);
  });

  const chart = natalChart(BIRTH);

  it("find every paran brute force finds from the events, with the root's declinations", () => {
    const result = fixedStarParans(chart, { orb: 2, maxMagnitude: 2.5 });
    expect(result.latitude).toBe(BIRTH.latitude);
    expect(result.bodies.map((row) => row.body)).toEqual(["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]);
    const declinations = chartDeclinations(chart).rows;
    for (const row of result.bodies) {
      const root = declinations.find((d) => d.body === row.body)!;
      expect(row.dec).toBeCloseTo(root.dec, 12);
      expect(row.ra).toBeCloseTo(root.ra!, 12);
    }
    const want: string[] = [];
    for (const body of result.bodies) {
      for (const be of EVENTS) {
        const b = eventOf(body.events, be);
        if (b === null) continue;
        for (const star of result.stars) {
          for (const se of EVENTS) {
            const s = eventOf(star.events, se);
            if (s !== null && Math.abs(wrap(s - b)) <= 2) want.push(`${body.body}|${be}|${star.star.name}|${se}`);
          }
        }
      }
    }
    const got = result.parans.map((p) => `${p.body}|${p.bodyEvent}|${p.star.name}|${p.starEvent}`);
    expect([...got].sort()).toEqual([...want].sort());
    expect(got.length).toBeGreaterThan(20);
    for (const paran of result.parans) expect(paran.separation).toBeCloseTo(wrap(paran.starRamc - paran.bodyRamc), 12);
    expect(result.stars.map((row) => row.star)).toEqual(fixedStars().filter((star) => star.magnitude !== null && star.magnitude <= 2.5));
  });

  it("sort by body, its event, |separation|, catalogue order and the star's event", () => {
    const { parans } = fixedStarParans(chart, { orb: 5, maxMagnitude: 3 });
    const order = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"];
    const key = (p: FixedStarParan) => [order.indexOf(p.body), EVENTS.indexOf(p.bodyEvent), Math.abs(p.separation), fixedStars().indexOf(p.star), EVENTS.indexOf(p.starEvent)];
    for (let i = 1; i < parans.length; i++) {
      const [a, b] = [key(parans[i - 1]!), key(parans[i]!)];
      const at = a.findIndex((value, index) => value !== b[index]);
      expect(at === -1 ? 0 : a[at]! < b[at]! ? -1 : 1).toBe(-1);
    }
  });

  it("give a never-rising star no events and no parans, and a circumpolar one its meridian events alone", () => {
    const result = fixedStarParans(chart, { latitude: 60, stars: ["Canopus", "Capella", "Regulus"], orb: 180 });
    const [capella, canopus, regulus] = ["Capella", "Canopus", "Regulus"].map((name) => result.stars.find((row) => row.star.name === name)!);
    expect(canopus!.crossing).toBe("never-rises");
    expect(canopus!.events).toEqual({ rising: null, culminating: null, setting: null, antiCulminating: null });
    expect(result.parans.some((p) => p.star.name === "Canopus")).toBe(false);
    expect(capella!.crossing).toBe("circumpolar");
    expect(result.parans.filter((p) => p.star.name === "Capella").every((p) => p.starEvent === "culminating" || p.starEvent === "anti-culminating")).toBe(true);
    expect(regulus!.crossing).toBe("rises-and-sets");
    expect(new Set(result.parans.filter((p) => p.star.name === "Regulus").map((p) => p.starEvent))).toEqual(new Set(EVENTS));
    // At 60° north the Sun of mid-September rises and sets.
    expect(result.bodies[0]!.crossing).toBe("rises-and-sets");
  });

  it("use the orb inclusively and only the events asked for", () => {
    const base = fixedStarParans(chart, { orb: 3, maxMagnitude: 2 });
    const first = base.parans[0]!;
    const exact = Math.abs(first.separation);
    const only = { bodies: [first.body], stars: [first.star], events: [first.bodyEvent, first.starEvent] } as const;
    const on = fixedStarParans(chart, { ...only, orb: exact });
    expect(on.parans.some((p) => p.bodyEvent === first.bodyEvent && p.starEvent === first.starEvent)).toBe(true);
    const off = fixedStarParans(chart, { ...only, orb: exact * (1 - 1e-12) });
    expect(off.parans.some((p) => p.bodyEvent === first.bodyEvent && p.starEvent === first.starEvent)).toBe(false);
    const meridian = fixedStarParans(chart, { orb: 3, maxMagnitude: 2, events: ["culminating", "anti-culminating"] });
    expect(meridian.parans.every((p) => !["rising", "setting"].includes(p.bodyEvent) && !["rising", "setting"].includes(p.starEvent))).toBe(true);
    expect(meridian.receipt.request.events).toEqual(["culminating", "anti-culminating"]);
  });

  it("refuse a latitude at or past a pole, a missing one, and malformed options", () => {
    for (const latitude of [90, -90, 91, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => fixedStarParans(chart, { latitude })).toThrow(RangeError);
    }
    const noPlace = natalChart({ utc: BIRTH.utc, timeKnown: false });
    expect(() => fixedStarParans(noPlace)).toThrow(RangeError);
    expect(fixedStarParans(noPlace, { latitude: -33.9 }).latitude).toBe(-33.9);
    for (const options of [
      { stars: ["Spica"], maxMagnitude: 2 },
      { orb: -1 },
      { orb: 181 },
      { events: [] },
      { events: ["transiting"] },
      { bodies: ["ASC"] },
      { bodies: ["Chiron"] },
      { maxMagnitude: Number.NaN },
      { place: "apparent" }
    ]) {
      expect(() => fixedStarParans(chart, options as never), JSON.stringify(options)).toThrow(RangeError);
    }
  });

  it("carry a receipt and the flags", () => {
    const result = fixedStarParans(chart);
    expect(result.receipt.schema).toBe(STARS_RECEIPT_SCHEMA);
    expect(result.receipt.request).toEqual({
      function: "fixedStarParans",
      latitude: BIRTH.latitude,
      orb: 1,
      bodies: ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"],
      stars: fixedStars().filter((star) => star.magnitude !== null && star.magnitude <= 2).map((star) => star.name),
      maxMagnitude: 2,
      events: EVENTS
    });
    expect(result.receipt.conventions).toContain("horizon:geometric-0deg-geocentric");
    expect(result.receipt.conventions).toContain("parans:instantaneous-positions");
    expect(result.receipt.points).toEqual({ from: "natalChart", ephemeris: chart.ephemeris, flags: chart.flags });
    expect(result.flags).toEqual([]);
    expect(JSON.parse(JSON.stringify(result.receipt))).toEqual(result.receipt);
    const named = fixedStarParans(chart, { stars: ["Sirius"] });
    expect(named.receipt.request.maxMagnitude).toBeNull();
    expect(named.receipt.request.stars).toEqual(["Sirius"]);
  });
});

describe("the stars entry's graph", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const bundled = async (contents: string) => {
    const result = await build({
      stdin: { contents, resolveDir: root, sourcefile: "application.js", loader: "js" },
      absWorkingDir: root,
      bundle: true,
      format: "esm",
      platform: "browser",
      minify: true,
      write: false,
      metafile: true,
      logLevel: "silent"
    });
    expect([...result.errors, ...result.warnings]).toEqual([]);
    return { text: result.outputFiles[0]!.text, inputs: Object.keys(result.metafile.inputs) };
  };

  it("loads neither the root's ephemeris nor the DE440 files nor another opt-in entry", async () => {
    const stars = await bundled('import * as stars from "./src/stars.ts";\nglobalThis.stars = stars;\n');
    const sources = stars.inputs.filter((path) => path.startsWith("src/"));
    expect(sources.filter((path) => /^src\/(?:ephemeris|index|api|de440|de440-pack|minor-bodies|calc|sky|vedic|timing|techniques|window|geo|time|lite)(?:\.ts$|\/)/u.test(path))).toEqual([]);
    expect(sources).toContain("src/stars/catalogue-data.ts");
  });

  it("is in no part of the root's graph", async () => {
    const whole = await bundled('import * as engine from "./src/index.ts";\nglobalThis.engine = engine;\n');
    expect(whole.inputs.filter((path) => /^src\/stars/u.test(path))).toEqual([]);
    expect(whole.text).not.toContain(CATALOGUE_DIGEST);
  });
});
