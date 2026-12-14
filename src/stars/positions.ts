/**
 * Places of the catalogue's stars at an instant: `fixedStarPosition`,
 * `fixedStarPositions` and `fixedStarPositionsDetailed`.
 */
import { readOptions } from "../read-options.js";
import { degreeInSign, signForLongitude } from "../signs.js";
import type { TimeScaleName } from "../time-scale.js";
import type { DateInput, DetailedResult, ZodiacSign } from "../types.js";
import { fixedStars, starOf, starsOf } from "./catalogue.js";
import type { FixedStar } from "./catalogue.js";
import { PLACE_CONVENTIONS, flagsOf, instantOf, receiptOf } from "./common.js";
import type { ReadInstant, StarFlag, StarsInstant, StarsReceipt } from "./common.js";
import { starDirection } from "./place.js";
import type { FixedStarPlace } from "./place.js";
import { chosenAt } from "./source.js";
import type { ChosenSource } from "./source.js";

/** How a place is computed. */
export interface FixedStarOptions {
  /** The scale `date` is on: "utc" (the default), "ut1" or "tt", as BirthInput's `timeScale`. */
  readonly timeScale?: TimeScaleName;
  /**
   * `"apparent"` (the default): the apparent geocentric place, on the true
   * ecliptic and equator of date, with the Sun's light deflection,
   * aberration and nutation. `"astrometric"`: space motion and parallax
   * only, on the mean ecliptic and equator of date.
   */
  readonly place?: FixedStarPlace;
}

/** A star's place at an instant. */
export interface FixedStarPosition {
  readonly star: FixedStar;
  readonly place: FixedStarPlace;
  /** Ecliptic longitude of date, degrees in [0, 360): the true ecliptic and equinox for the apparent place, the mean for the astrometric. */
  readonly lon: number;
  /** Ecliptic latitude of date, degrees. */
  readonly lat: number;
  /** Right ascension on the equator and equinox of date (true or mean, as `lon`), degrees in [0, 360). */
  readonly ra: number;
  /** Declination on the equator of date, degrees. */
  readonly dec: number;
  /** Distance from the Earth, parsecs, or null where the catalogue has no parallax (the Galactic Center). */
  readonly distanceParsecs: number | null;
  readonly sign: ZodiacSign;
  /** Longitude inside `sign`, degrees in [0, 30). */
  readonly degree: number;
  /** The source of the Earth and the Sun the place was reduced with: astronomy-engine with its version, `"jpl-de440"` with the pack's SHA-256, or the source `withEphemeris` ran the call with. */
  readonly ephemeris: { readonly name: string; readonly version: string };
  /** `"outside-reference-span"` and the fallback flags (`StarFlag`); none on the default source inside 1800 to 2200. */
  readonly flags: readonly StarFlag[];
}

/** The request a `fixedStarPositionsDetailed` receipt records. */
export interface FixedStarPositionsRequest {
  readonly function: "fixedStarPositions";
  /** The instant as given: an ISO string, or epoch milliseconds. */
  readonly date: string | number;
  readonly timeScale: TimeScaleName;
  readonly place: FixedStarPlace;
  /** The entries' names, in catalogue order. */
  readonly stars: readonly string[];
}

/** `fixedStarPositions`' list as `value`, with its label and receipt. */
export interface FixedStarPositionsDetailed extends DetailedResult<readonly FixedStarPosition[], StarFlag> {
  readonly instant: StarsInstant;
  readonly receipt: StarsReceipt<FixedStarPositionsRequest>;
}

/** Options read: the scale and the place. */
function optionsOf(options: unknown, label: string): { timeScale: unknown; place: FixedStarPlace } {
  const { timeScale, place = "apparent" } = readOptions(options, ["timeScale", "place"], `${label} options`);
  if (place !== "apparent" && place !== "astrometric") throw new RangeError(`${label} options.place must be "apparent" or "astrometric".`);
  return { timeScale, place };
}

/** A star's place on a chosen source. */
export function positionOn(star: FixedStar, instant: ReadInstant, chosen: ChosenSource, place: FixedStarPlace, flags: readonly StarFlag[]): FixedStarPosition {
  const direction = starDirection(star, instant.ttDays, chosen.statesAt(instant.ttDays), place);
  return Object.freeze({
    star,
    place,
    ...direction,
    sign: signForLongitude(direction.lon).slug,
    degree: degreeInSign(direction.lon),
    ephemeris: Object.freeze({ name: chosen.ephemeris.name, version: chosen.ephemeris.version }),
    flags
  });
}

/**
 * The place of one star at `date` (a Date, an epoch millisecond or an ISO
 * string, read as UTC unless `options.timeScale` says otherwise). `star` is
 * an entry of `fixedStars()` or a name `findFixedStar` accepts; an unknown
 * name is a RangeError.
 */
export function fixedStarPosition(star: FixedStar | string, date: DateInput, options?: FixedStarOptions): FixedStarPosition {
  const entry = starOf(star, "fixedStarPosition star");
  const { timeScale, place } = optionsOf(options, "fixedStarPosition");
  const instant = instantOf(date, timeScale, "fixedStarPosition");
  const chosen = chosenAt(instant.ttDays);
  return positionOn(entry, instant, chosen, place, flagsOf(instant, chosen));
}

function positionsOf(date: DateInput, stars: unknown, options: unknown, label: string) {
  const entries = stars === undefined ? [...fixedStars()] : starsOf(stars, `${label} stars`);
  const { timeScale, place } = optionsOf(options, label);
  const instant = instantOf(date, timeScale, label);
  const chosen = chosenAt(instant.ttDays);
  const flags = flagsOf(instant, chosen);
  return { entries, timeScale, place, instant, chosen, flags, positions: Object.freeze(entries.map((star) => positionOn(star, instant, chosen, place, flags))) };
}

/**
 * The places of several stars at one instant, on one source: `stars`,
 * entries or names, every entry of the catalogue by default, each once, in
 * catalogue order.
 */
export function fixedStarPositions(date: DateInput, stars?: readonly (FixedStar | string)[], options?: FixedStarOptions): readonly FixedStarPosition[] {
  return positionsOf(date, stars, options, "fixedStarPositions").positions;
}

/**
 * `fixedStarPositions`' list as `value`, labelled with the source of the
 * Earth and the Sun and the flags, which every place in it shares, and with
 * a receipt that names the request, the instant, the catalogue's digest and
 * the conventions.
 */
export function fixedStarPositionsDetailed(
  date: DateInput,
  stars?: readonly (FixedStar | string)[],
  options?: FixedStarOptions
): FixedStarPositionsDetailed {
  const read = positionsOf(date, stars, options, "fixedStarPositionsDetailed");
  const request: FixedStarPositionsRequest = Object.freeze({
    function: "fixedStarPositions" as const,
    date: date instanceof Date ? date.toISOString() : (date as string | number),
    timeScale: (read.timeScale ?? "utc") as TimeScaleName,
    place: read.place,
    stars: Object.freeze(read.entries.map((star) => star.name))
  });
  const frame = read.place === "apparent" ? ["frame:ecliptic-true-of-date", "frame:equator-true-of-date"] : ["frame:ecliptic-mean-of-date", "frame:equator-mean-of-date"];
  const conventions = read.place === "apparent" ? PLACE_CONVENTIONS : PLACE_CONVENTIONS.filter((id) => !/^stars:(?:deflection|aberration)-|^nutation:/u.test(id));
  return Object.freeze({
    value: read.positions,
    ephemeris: Object.freeze({ name: read.chosen.ephemeris.name, version: read.chosen.ephemeris.version }),
    flags: read.flags,
    instant: read.instant.record,
    receipt: receiptOf(request, read.instant, read.chosen, [...conventions, ...frame, `stars:place-${read.place}`], null)
  });
}
