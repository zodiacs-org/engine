/**
 * Parans: a body and a fixed star on the horizon or the meridian at the
 * same moment of a day, for an observer's latitude. Each object's four
 * events are read as the right ascension of the meridian (RAMC) at which
 * they happen:
 *
 * - culminating (on the upper meridian): RAMC = α;
 * - anti-culminating (on the lower meridian): RAMC = α + 180°;
 * - rising and setting (on the geometric horizon, altitude 0°): RAMC = α − H₀
 *   and α + H₀, where cos H₀ = −tan φ tan δ.
 *
 * An object with |φ − δ| ≥ 90° never rises and has no events; one with
 * |φ + δ| ≥ 90° (and not never-rising) is circumpolar and has no rising or
 * setting, only its two meridian events. A body and a star make a paran
 * where one's event and the other's are within the orb in RAMC. Positions
 * are the chart's at its instant, held through the day; the horizon is the
 * geometric one, geocentric, without refraction or parallax.
 */
import { readOptions } from "../read-options.js";
import { normalizeLongitude } from "../signs.js";
import type { BodyName, Chart } from "../types.js";
import { catalogueIndex, fixedStars, starsOf } from "./catalogue.js";
import type { FixedStar } from "./catalogue.js";
import { chartInstantOf, flagsOf, PLACE_CONVENTIONS, receiptOf } from "./common.js";
import type { StarFlag, StarsInstant, StarsReceipt } from "./common.js";
import { chartRecord, pickPoints, PLANETS, pointsOf, POINT_ORDER } from "./chart.js";
import { starDirection } from "./place.js";
import { chosenAt } from "./source.js";

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

/** An event of a day: on the horizon (rising, setting) or on the meridian (culminating above, anti-culminating below). */
export type ParanEvent = "rising" | "culminating" | "setting" | "anti-culminating";

const EVENT_ORDER: readonly ParanEvent[] = ["rising", "culminating", "setting", "anti-culminating"];

/** How an object meets the horizon at a latitude. */
export type HorizonCrossing = "rises-and-sets" | "circumpolar" | "never-rises";

/** The RAMC, degrees in [0, 360), at which each event happens; null for an event the object does not have. */
export interface ParanEvents {
  readonly rising: number | null;
  readonly culminating: number | null;
  readonly setting: number | null;
  readonly antiCulminating: number | null;
}

/** An object's place on the true equator of date and its events. */
export interface ParanHorizon {
  /** Right ascension on the true equator and equinox of date, degrees in [0, 360). */
  readonly ra: number;
  /** Declination on the true equator of date, degrees. */
  readonly dec: number;
  readonly crossing: HorizonCrossing;
  readonly events: ParanEvents;
}

/** A body's events. */
export interface FixedStarParanBody extends ParanHorizon {
  readonly body: BodyName;
}

/** A star's events. */
export interface FixedStarParanStar extends ParanHorizon {
  readonly star: FixedStar;
}

/** A body and a star at their events at the same RAMC, within the orb. */
export interface FixedStarParan {
  readonly body: BodyName;
  readonly bodyEvent: ParanEvent;
  readonly star: FixedStar;
  readonly starEvent: ParanEvent;
  /** The RAMC of the body's event, degrees. */
  readonly bodyRamc: number;
  /** The RAMC of the star's event, degrees. */
  readonly starRamc: number;
  /** The star's RAMC less the body's, degrees in (−180, 180]; one degree is four minutes of sidereal time. */
  readonly separation: number;
}

/** What `fixedStarParans` looks for. */
export interface FixedStarParanOptions {
  /** The observer's geographic latitude, degrees, strictly between −90 and 90; the chart's own by default. */
  readonly latitude?: number;
  /** The largest |separation| in RAMC, degrees, inclusive; 1 (four minutes of sidereal time) by default. */
  readonly orb?: number;
  /** The bodies, by name; the Sun, the Moon and the planets to Pluto that the chart gives, by default. */
  readonly bodies?: readonly BodyName[];
  /** The stars, names or entries; the stars of magnitude `maxMagnitude` or brighter by default. Not with `maxMagnitude`. */
  readonly stars?: readonly (FixedStar | string)[];
  /** The faintest V magnitude read when `stars` is not given; 2 by default. Not with `stars`. */
  readonly maxMagnitude?: number;
  /** The events read, on both sides; all four by default. */
  readonly events?: readonly ParanEvent[];
}

/** The request a parans receipt records, every default filled in. */
export interface FixedStarParansRequest {
  readonly function: "fixedStarParans";
  readonly latitude: number;
  readonly orb: number;
  readonly bodies: readonly BodyName[];
  /** The stars read, by name, in catalogue order. */
  readonly stars: readonly string[];
  /** The faintest magnitude read, or null where `stars` named them. */
  readonly maxMagnitude: number | null;
  readonly events: readonly ParanEvent[];
}

/** `fixedStarParans`' result. */
export interface FixedStarParansResult {
  readonly latitude: number;
  readonly instant: StarsInstant;
  /** The bodies read, in POINT_ORDER, with their events. */
  readonly bodies: readonly FixedStarParanBody[];
  /** The stars read, in catalogue order, with their events; a never-rising star is listed with none. */
  readonly stars: readonly FixedStarParanStar[];
  /** In POINT_ORDER of the body, then by its event, then by |separation|, then in catalogue order, then by the star's event. */
  readonly parans: readonly FixedStarParan[];
  /** The source of the Earth and the Sun the stars' places were reduced with. */
  readonly ephemeris: { readonly name: string; readonly version: string };
  readonly flags: readonly StarFlag[];
  readonly receipt: StarsReceipt<FixedStarParansRequest>;
}

/**
 * How an object of declination `dec` meets the horizon at `latitude`, and the
 * RAMC of its events, from its right ascension `ra` (all degrees).
 * `latitude` is strictly between −90 and 90.
 */
export function horizonEvents(ra: number, dec: number, latitude: number): { crossing: HorizonCrossing; events: ParanEvents } {
  if (Math.abs(latitude - dec) >= 90) {
    return { crossing: "never-rises", events: Object.freeze({ rising: null, culminating: null, setting: null, antiCulminating: null }) };
  }
  const culminating = normalizeLongitude(ra);
  const antiCulminating = normalizeLongitude(ra + 180);
  if (Math.abs(latitude + dec) >= 90) {
    return { crossing: "circumpolar", events: Object.freeze({ rising: null, culminating, setting: null, antiCulminating }) };
  }
  const p = latitude * DEG;
  const d = dec * DEG;
  const cosH = Math.max(-1, Math.min(1, -(Math.sin(p) * Math.sin(d)) / (Math.cos(p) * Math.cos(d))));
  const h = Math.acos(cosH) * RAD;
  return {
    crossing: "rises-and-sets",
    events: Object.freeze({ rising: normalizeLongitude(ra - h), culminating, setting: normalizeLongitude(ra + h), antiCulminating })
  };
}

const eventValue = (events: ParanEvents, event: ParanEvent): number | null =>
  event === "anti-culminating" ? events.antiCulminating : events[event];

const wrap = (degrees: number): number => {
  const r = (((degrees + 180) % 360) + 360) % 360 - 180;
  return r === -180 ? 180 : r;
};

/**
 * The parans of a chart's bodies with the fixed stars, at an observer's
 * latitude: `chart` is a chart from the root's `natalChart`, read at its own
 * instant; the stars' apparent places are computed at that instant.
 */
export function fixedStarParans(
  chart: Pick<Chart, "input" | "bodies" | "flags"> & { readonly ephemeris?: { readonly name: string; readonly version: string } },
  options?: FixedStarParanOptions
): FixedStarParansResult {
  const label = "fixedStarParans";
  const read = readOptions(options, ["latitude", "orb", "bodies", "stars", "maxMagnitude", "events"], `${label} options`);
  const instant = chartInstantOf(chart, `${label} chart`);
  const latitude = read.latitude ?? (chart as { input: { latitude?: unknown } }).input.latitude;
  if (typeof latitude !== "number" || !Number.isFinite(latitude) || !(latitude > -90 && latitude < 90)) {
    throw new RangeError(`${label}: the latitude must be degrees strictly between -90 and 90 (options.latitude, or the chart's own)`);
  }
  const orb = read.orb ?? 1;
  if (typeof orb !== "number" || !Number.isFinite(orb) || orb < 0 || orb > 180) throw new RangeError(`${label} options.orb must be degrees in [0, 180]`);
  const eventsIn = read.events ?? EVENT_ORDER;
  if (!Array.isArray(eventsIn) || eventsIn.length === 0 || !eventsIn.every((event) => EVENT_ORDER.includes(event as ParanEvent))) {
    throw new RangeError(`${label} options.events must be a non-empty array of "rising", "culminating", "setting" and "anti-culminating"`);
  }
  const events = Object.freeze(EVENT_ORDER.filter((event) => (eventsIn as unknown[]).includes(event)));
  if (read.stars !== undefined && read.maxMagnitude !== undefined) throw new RangeError(`${label} options: give stars or maxMagnitude, not both`);
  const maxMagnitude = read.stars === undefined ? (read.maxMagnitude ?? 2) : null;
  if (maxMagnitude !== null && (typeof maxMagnitude !== "number" || Number.isNaN(maxMagnitude))) throw new RangeError(`${label} options.maxMagnitude must be a number`);
  const stars =
    read.stars === undefined
      ? fixedStars().filter((star) => star.magnitude !== null && star.magnitude <= (maxMagnitude as number))
      : starsOf(read.stars, `${label} options.stars`);

  const available = pointsOf((chart as { bodies?: unknown }).bodies, null, instant.ttDays, `${label} chart`);
  if (read.bodies !== undefined && (!Array.isArray(read.bodies) || read.bodies.some((name) => !(POINT_ORDER as readonly unknown[]).includes(name) || ["ASC", "MC", "DSC", "IC"].includes(name as string)))) {
    throw new RangeError(`${label} options.bodies must be an array of body names`);
  }
  const points = pickPoints(
    available,
    read.bodies ?? available.filter((point) => (PLANETS as readonly string[]).includes(point.name)).map((point) => point.name),
    `${label} options.bodies`
  );

  const chosen = chosenAt(instant.ttDays);
  const states = chosen.statesAt(instant.ttDays);
  const bodyRows: FixedStarParanBody[] = points.map((point) =>
    Object.freeze({ body: point.name as BodyName, ra: point.ra, dec: point.dec, ...horizonEvents(point.ra, point.dec, latitude) })
  );
  const starRows: FixedStarParanStar[] = stars.map((star) => {
    const place = starDirection(star, instant.ttDays, states, "apparent");
    return Object.freeze({ star, ra: place.ra, dec: place.dec, ...horizonEvents(place.ra, place.dec, latitude) });
  });

  const parans: Array<FixedStarParan & { readonly index: number }> = [];
  for (const body of bodyRows) {
    for (const bodyEvent of events) {
      const bodyRamc = eventValue(body.events, bodyEvent);
      if (bodyRamc === null) continue;
      for (const row of starRows) {
        const index = catalogueIndex(row.star);
        for (const starEvent of events) {
          const starRamc = eventValue(row.events, starEvent);
          if (starRamc === null) continue;
          const separation = wrap(starRamc - bodyRamc);
          if (Math.abs(separation) <= orb) parans.push({ body: body.body, bodyEvent, star: row.star, starEvent, bodyRamc, starRamc, separation, index });
        }
      }
    }
  }
  parans.sort(
    (a, b) =>
      POINT_ORDER.indexOf(a.body) - POINT_ORDER.indexOf(b.body) ||
      EVENT_ORDER.indexOf(a.bodyEvent) - EVENT_ORDER.indexOf(b.bodyEvent) ||
      Math.abs(a.separation) - Math.abs(b.separation) ||
      a.index - b.index ||
      EVENT_ORDER.indexOf(a.starEvent) - EVENT_ORDER.indexOf(b.starEvent)
  );

  const record = chartRecord(chart);
  const request: FixedStarParansRequest = Object.freeze({
    function: label,
    latitude,
    orb,
    bodies: Object.freeze(bodyRows.map((row) => row.body)),
    stars: Object.freeze(stars.map((star) => star.name)),
    maxMagnitude,
    events
  });
  return Object.freeze({
    latitude,
    instant: instant.record,
    bodies: Object.freeze(bodyRows),
    stars: Object.freeze(starRows),
    parans: Object.freeze(parans.map(({ index: _index, ...paran }) => Object.freeze(paran))),
    ephemeris: Object.freeze({ name: chosen.ephemeris.name, version: chosen.ephemeris.version }),
    flags: flagsOf(instant, chosen, record),
    receipt: receiptOf(
      request,
      instant,
      chosen,
      [
        ...PLACE_CONVENTIONS,
        "frame:equator-true-of-date",
        "stars:place-apparent",
        "contacts:point-declination-true-obliquity",
        "parans:instantaneous-positions",
        "parans:ramc-orb-inclusive",
        "horizon:geometric-0deg-geocentric",
        "parans:never-rising-no-events",
        "parans:circumpolar-meridian-only"
      ],
      record
    )
  });
}
