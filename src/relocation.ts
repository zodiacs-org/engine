/**
 * Relocation, an opt-in entry: the chart of a birth at another place, its
 * astrocartography lines (where each body is rising, setting, and on the upper
 * and lower meridian), its local space lines, and where a great-circle path
 * crosses those lines. The root entry does not load it.
 *
 * Every function reads the bodies once, at the natal instant, on the source in
 * force at the call, and every result names that source and carries the flags
 * of a chart at that instant, a fallback from the shipped DE440 pack among
 * them. What follows the read is spherical geometry in closed form, and a call
 * that draws lines knows the most vertices it can give before it reads
 * anything: `maxVertices` bounds it, and a call over it throws a
 * `RelocationBudgetError`.
 *
 * `RELOCATION_CONVENTIONS` states what the lines are computed on: apparent
 * geocentric places on the true equator and equinox of date, a spherical
 * Earth, and a geocentric horizon with no refraction and no parallax.
 * `docs/relocation.md` is the guide.
 *
 * @packageDocumentation
 */
export {
  ACG_ANGLES,
  DEFAULT_MAX_VERTICES,
  MAX_STEP,
  MAX_VERTICES,
  RELOCATION_BODIES,
  RELOCATION_CONVENTIONS,
  RelocationBudgetError,
  angleLongitude,
  angleLongitudeDetailed,
  astrocartography,
  localSpace,
  pathCrossings,
  relocatedChart
} from "./relocation/lines.js";
export type {
  AcgAngle,
  AcgBody,
  AcgLine,
  Astrocartography,
  AstrocartographyOptions,
  LineOptions,
  LocalSpace,
  LocalSpaceLine,
  LocalSpaceOptions,
  PathCrossing,
  PathCrossings,
  PathCrossingsOptions,
  RelocationLabel,
  RelocationOptions,
  RelocationProjection
} from "./relocation/lines.js";
export type { GeoPlace } from "./relocation/sphere.js";
/** What `angleLongitudeDetailed` returns: a value with the ephemeris it came from and its flags. */
export type { DetailedResult } from "./types.js";
