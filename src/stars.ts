/**
 * `@zodiacs/engine/stars`: fixed stars. The catalogue (410 named stars of the
 * Hipparcos new reduction and the Galactic Center, 411 entries; NOTICE and
 * LICENSING.md, *Fixed stars*), their apparent and astrometric places at an
 * instant, their conjunctions and declination parallels with a chart's
 * points, natal or transiting, and their parans with a chart's bodies at a
 * latitude.
 *
 * A star's place is reduced from its J2000.0 ICRS astrometry with space
 * motion, annual parallax, the Sun's light deflection, annual aberration,
 * the frame bias and the engine's IAU 2006 precession and IAU 2000B nutation
 * (src/stars/place.ts), with the Earth and the Sun of the source a position
 * at the instant comes from, by the root's rule: the source `withEphemeris`
 * installed, which must give their states (every DE440 source does); the
 * shipped DE440 pack after `useDe440()`; astronomy-engine otherwise, flagged
 * `"de440-unavailable"` or `"outside-de440-span"` where it stands in for the
 * pack. Every result names that source and carries its flags; the lists
 * have a labelled form, `fixedStarPositionsDetailed`, and the contacts and
 * the parans carry a receipt.
 *
 * Nothing in this entry's graph imports the DE440 pack or the root's
 * ephemeris, and the root imports nothing of it. docs/stars.md is the guide.
 */
export { FIXED_STARS_CATALOGUE, findFixedStar, fixedStars } from "./stars/catalogue.js";
export type { FixedStar, FixedStarsCatalogue } from "./stars/catalogue.js";
export { fixedStarPosition, fixedStarPositions, fixedStarPositionsDetailed } from "./stars/positions.js";
export type { FixedStarOptions, FixedStarPosition, FixedStarPositionsDetailed, FixedStarPositionsRequest } from "./stars/positions.js";
export type { FixedStarPlace } from "./stars/place.js";
export { STARS_RECEIPT_SCHEMA } from "./stars/common.js";
export type { StarFlag, StarsInstant, StarsPointsRecord, StarsReceipt } from "./stars/common.js";
export type { FixedStarPointName } from "./stars/chart.js";
export { DEFAULT_FIXED_STAR_ORBS, natalFixedStarConjunctions, transitFixedStarConjunctions } from "./stars/conjunctions.js";
export type {
  FixedStarContact,
  FixedStarContactKind,
  FixedStarContactOptions,
  FixedStarContactsRequest,
  FixedStarContactsResult,
  MagnitudeOrb
} from "./stars/conjunctions.js";
export { fixedStarParans, horizonEvents } from "./stars/parans.js";
export type {
  FixedStarParan,
  FixedStarParanBody,
  FixedStarParanOptions,
  FixedStarParansRequest,
  FixedStarParansResult,
  FixedStarParanStar,
  HorizonCrossing,
  ParanEvent,
  ParanEvents,
  ParanHorizon
} from "./stars/parans.js";
export type { BodyName, DateInput, EphemerisFallback, ZodiacSign } from "./types.js";
export type { TimeScaleName } from "./time-scale.js";
