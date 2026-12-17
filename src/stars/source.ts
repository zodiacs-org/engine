/**
 * The Earth's and the Sun's barycentric states a star's apparent place is
 * reduced with, chosen by the root's rule as `@zodiacs/engine/minor-bodies`
 * chooses them (src/minor-bodies.ts): the source `withEphemeris` installed,
 * which must give those states (every DE440 source does); the shipped DE440
 * pack where the default is "de440", the pack opened and the instant a day
 * inside it; astronomy-engine otherwise, flagged `"de440-unavailable"` or
 * `"outside-de440-span"` where it stands in for the pack. Never silently.
 *
 * Nothing here imports the DE440 files or the root's ephemeris: the setting
 * is src/ephemeris-default.ts, which every entry that follows the default
 * shares from one chunk.
 */
import { AstroTime, BaryState, Body } from "astronomy-engine";

import type { De440Source } from "../de440.js";
import { defaultEphemerisName, installedSource, registeredDe440Source } from "../ephemeris-default.js";
import { EPHEMERIS } from "../types.js";
import type { EphemerisFallback } from "../types.js";

type Vec3 = readonly [number, number, number];

/** The Earth's and the Sun's states from the solar-system barycentre, in the ICRF: km and km/s. */
export interface EarthAndSun {
  readonly earth: { readonly position: Vec3; readonly velocity: Vec3 };
  readonly sun: { readonly position: Vec3; readonly velocity: Vec3 };
}

/** The source chosen for an instant: its states, its name and version, and why it is astronomy-engine where that is a fallback. */
export interface ChosenSource {
  readonly statesAt: (ttDays: number) => EarthAndSun;
  readonly ephemeris: { readonly name: string; readonly version: string };
  readonly fallback: EphemerisFallback | null;
}

const AU_KM = 149597870.7;
const AU_PER_DAY_KM_S = AU_KM / 86400;
/** The default source keeps a day inside each end of the shipped pack, as the root's does. */
const PACK_MARGIN_DAYS = 1;

/** The Earth's and the Sun's barycentric states from astronomy-engine (BaryState, EQJ, au and au a day), km and km/s. */
function astronomyEngineStates(ttDays: number): EarthAndSun {
  const time = AstroTime.FromTerrestrialTime(ttDays);
  const state = (body: Body) => {
    const s = BaryState(body, time);
    return {
      position: [s.x * AU_KM, s.y * AU_KM, s.z * AU_KM] as const,
      velocity: [s.vx * AU_PER_DAY_KM_S, s.vy * AU_PER_DAY_KM_S, s.vz * AU_PER_DAY_KM_S] as const
    };
  };
  return { earth: state(Body.Earth), sun: state(Body.Sun) };
}

const ON_ASTRONOMY_ENGINE: ChosenSource = { statesAt: astronomyEngineStates, ephemeris: EPHEMERIS, fallback: null };

/** The source of the Earth and the Sun at `ttDays` (TT days past J2000.0), by the root's rule. */
export function chosenAt(ttDays: number): ChosenSource {
  const installed = installedSource();
  if (installed) {
    const states = (installed as Partial<De440Source>).earthAndSunState;
    if (typeof states !== "function") {
      throw new TypeError(
        "a fixed star's place inside withEphemeris needs a source that gives the Earth's and the Sun's states (earthAndSunState), as every DE440 source does"
      );
    }
    return { statesAt: (tt) => states.call(installed, tt), ephemeris: installed.ephemeris, fallback: null };
  }
  if (defaultEphemerisName() !== "de440") return ON_ASTRONOMY_ENGINE;
  const loader = registeredDe440Source();
  let source: De440Source | null = null;
  try {
    source = loader === null ? null : loader();
  } catch {
    source = null;
  }
  if (source === null || typeof source.earthAndSunState !== "function") return { ...ON_ASTRONOMY_ENGINE, fallback: "de440-unavailable" };
  const from = source.pack.startEtSecTdb / 86400 + PACK_MARGIN_DAYS;
  const to = source.pack.stopEtSecTdb / 86400 - PACK_MARGIN_DAYS;
  if (!(ttDays >= from && ttDays <= to)) return { ...ON_ASTRONOMY_ENGINE, fallback: "outside-de440-span" };
  const opened = source;
  return { statesAt: (tt) => opened.earthAndSunState(tt), ephemeris: opened.ephemeris, fallback: null };
}
