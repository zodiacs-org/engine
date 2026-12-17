/**
 * The catalogue of `@zodiacs/engine/stars`: 410 stars of the Hipparcos new
 * reduction that the IAU Working Group on Star Names has named, and the
 * Galactic Center, 411 entries, from src/stars/catalogue-data.ts.
 */
import { CATALOGUE_DIGEST, CATALOGUE_SOURCE, STAR_ROWS } from "./catalogue-data.js";

const RAD = 180 / Math.PI;

/** One entry of the catalogue. */
export interface FixedStar {
  /** The IAU name, as the IAU Working Group on Star Names gives it: "Regulus". */
  readonly name: string;
  /** The Bayer or Flamsteed designation in the catalogue's form, "alf Leo", or "" where the star has none. */
  readonly designation: string;
  /** `"star"`, or `"galactic-center"` for Sgr A*, which has no Hipparcos number and no magnitude. */
  readonly kind: "star" | "galactic-center";
  /** The Hipparcos number; null for the Galactic Center. */
  readonly hip: number | null;
  /** The V magnitude the IAU list gives; null for the Galactic Center. */
  readonly magnitude: number | null;
  /** ICRS right ascension at epoch J2000.0, degrees. */
  readonly ra: number;
  /** ICRS declination at epoch J2000.0, degrees. */
  readonly dec: number;
  /** Proper motion in right ascension times cos(dec), mas a Julian year. */
  readonly pmRa: number;
  /** Proper motion in declination, mas a Julian year. */
  readonly pmDec: number;
  /** Parallax, mas; 0 where the catalogue has none, and the place is then taken as infinitely far. */
  readonly parallax: number;
  /** Radial velocity, km/s; used only with a parallax. */
  readonly radialVelocity: number;
}

/** Where the catalogue comes from (`FIXED_STARS_CATALOGUE`). */
export interface FixedStarsCatalogue {
  /** 411: the stars and the Galactic Center. */
  readonly entries: number;
  /** 410: the entries with a Hipparcos number. */
  readonly stars: number;
  readonly epoch: "J2000.0";
  readonly frame: "ICRS";
  /** SHA-256 of the catalogue's rows as JSON, as src/stars/catalogue-data.ts records it. */
  readonly digest: string;
  /** The file the rows were ported from, pinned by commit and SHA-256. */
  readonly source: {
    readonly repository: string;
    readonly commit: string;
    readonly file: string;
    readonly sha256: string;
    readonly license: string;
  };
  readonly astrometry: string;
  readonly radialVelocities: string;
  readonly names: string;
  readonly galacticCenter: string;
}

/** Where the catalogue comes from; NOTICE carries the acknowledgements and LICENSING.md the terms. Frozen. */
export const FIXED_STARS_CATALOGUE: FixedStarsCatalogue = /*#__PURE__*/ Object.freeze({
  entries: 411,
  stars: 410,
  epoch: "J2000.0",
  frame: "ICRS",
  digest: CATALOGUE_DIGEST,
  source: CATALOGUE_SOURCE,
  astrometry: "Hipparcos, the new reduction (ESA; F. van Leeuwen 2007, A&A 474, 653; VizieR I/311), epoch J1991.25 carried to J2000.0",
  radialVelocities: "SIMBAD (CDS, Strasbourg)",
  names: "IAU Working Group on Star Names (IAU-CSN list)",
  galacticCenter: "Sgr A*: M. J. Reid and A. Brunthaler 2004, ApJ 616, 872; proper motion 2020, ApJ 892, 39"
} as const);

let catalogue: readonly FixedStar[] | undefined;

/**
 * Every entry of the catalogue, in its order: the stars by IAU name (code
 * unit order), then the Galactic Center. Built on the first call and frozen.
 */
export function fixedStars(): readonly FixedStar[] {
  catalogue ??= Object.freeze(
    STAR_ROWS.map(([name, designation, hip, magnitude, ra, dec, pmRa, pmDec, parallax, radialVelocity]): FixedStar =>
      Object.freeze({
        name,
        designation,
        kind: hip === 0 ? "galactic-center" : "star",
        hip: hip === 0 ? null : hip,
        magnitude: hip === 0 ? null : magnitude,
        ra: ra * RAD,
        dec: dec * RAD,
        pmRa,
        pmDec,
        parallax,
        radialVelocity
      })
    )
  );
  return catalogue;
}

/** The index of each entry in `fixedStars()`, by the entry itself. */
let indexes: WeakMap<FixedStar, number> | undefined;

/** An entry's index in `fixedStars()`, or -1 for an object that is not one of them. */
export function catalogueIndex(star: FixedStar): number {
  if (indexes === undefined) {
    indexes = new WeakMap();
    fixedStars().forEach((entry, index) => indexes!.set(entry, index));
  }
  return indexes.get(star) ?? -1;
}

const GREEK: Readonly<Record<string, string>> = {
  alpha: "alf", beta: "bet", gamma: "gam", delta: "del", epsilon: "eps", zeta: "zet", eta: "eta", theta: "tet",
  iota: "iot", kappa: "kap", lambda: "lam", mu: "mu", nu: "nu", xi: "ksi", omicron: "omi", pi: "pi", rho: "rho",
  sigma: "sig", tau: "tau", upsilon: "ups", phi: "phi", chi: "chi", psi: "psi", omega: "ome"
};

const fold = (text: string): string => text.trim().replace(/\s+/gu, " ").toLowerCase();

/**
 * An entry by its IAU name ("Regulus"), its designation ("alf Leo", or with
 * the Greek letter spelt out, "alpha Leo"), or its Hipparcos number
 * ("HIP 49669"). Case and runs of spaces are ignored. Undefined where none
 * matches, and for anything but a string.
 */
export function findFixedStar(query: string): FixedStar | undefined {
  if (typeof query !== "string") return undefined;
  const wanted = fold(query);
  const hip = /^hip ?(\d+)$/u.exec(wanted);
  if (hip) {
    const number = Number(hip[1]);
    return number > 0 ? fixedStars().find((star) => star.hip === number) : undefined;
  }
  const byName = fixedStars().find((star) => fold(star.name) === wanted);
  if (byName) return byName;
  const words = wanted.split(" ");
  const letter = GREEK[words[0]!];
  const abbreviated = letter === undefined ? wanted : [letter, ...words.slice(1)].join(" ");
  return fixedStars().find((star) => star.designation !== "" && (fold(star.designation) === wanted || fold(star.designation) === abbreviated));
}

/** The entry `star` names or is, or a RangeError naming `label`. */
export function starOf(star: unknown, label: string): FixedStar {
  if (typeof star === "string") {
    const found = findFixedStar(star);
    if (found === undefined) throw new RangeError(`${label}: no fixed star in the catalogue is named ${JSON.stringify(star)}`);
    return found;
  }
  if (star !== null && typeof star === "object" && catalogueIndex(star as FixedStar) >= 0) return star as FixedStar;
  throw new RangeError(`${label} must be a name findFixedStar accepts or an entry of fixedStars()`);
}

/** The entries a list names, each once, in catalogue order; a RangeError for an unknown one, a hole or a list that is not an array. */
export function starsOf(list: unknown, label: string): FixedStar[] {
  if (!Array.isArray(list)) throw new RangeError(`${label} must be an array of names or entries of fixedStars()`);
  // Array.from visits every index, holes among them, where map() would skip a hole.
  const found = new Set(Array.from(list as unknown[], (star, index) => starOf(star, `${label}[${index}]`)));
  return fixedStars().filter((star) => found.has(star));
}
