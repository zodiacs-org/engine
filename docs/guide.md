# Guide

The detail behind the [README](../README.md). Up to 2.1.0 the README carried
all of it; from 3.0.0 the README is short, and this guide keeps each of its
sections, brought up to date where 3.0.0 changed what a section says. A
figure keeps the release or build it was measured on: one measured on
3.0.0's build says so, and the output behind it is in
[evidence/3.0.0-readme-20261126/](evidence/3.0.0-readme-20261126/).

Pure TypeScript astrology calculations for browsers and Node.js. The package
computes tropical planetary positions, natal charts, transit snapshots,
synastry, secondary progressions, Moon phase, and Saturn-return seasons, and,
in separate entries, one calculation API over frames, centers and
corrections with bounds, time bands and receipts, birth-time windows, house
positions and cusp speeds, rise, set and transit times and planetary hours,
returns and relationship charts, Hellenistic timing techniques, sidereal
positions and Jyotish techniques, the places of Chiron, Ceres, Pallas, Juno
and Vesta, the time basis and the frame of date without the ephemeris, and
declination parallels, sect, composite midpoints and dignities without it.
Its calculations are synchronous; only loading a zone's history before 1970
(`prepareLocalTime`) and the GeoNames client, both in `@zodiacs/engine/geo`,
are asynchronous. It is ES modules only, which `import` and, from 3.0.0,
`require()` both load (*Runtimes and module formats*); it has no import-time
side effects, and performs no network request from its core entry point. Its
one runtime side effect is the ΔT it installs in astronomy-engine (see
*Time*).

The package follows Semantic Versioning: [versioning.md](versioning.md) says
what is public, how a number may change, which records stay readable and how
something public is deprecated, and `api/` holds each public entry point's
declarations.

## What 3.0.0 changes

- **The default ephemeris is astronomy-engine.** From 1.1.0-rc.9 to 2.1.0 the
  root loaded the shipped DE440 pack on import and computed on it by default.
  From 3.0.0 the root's graph holds none of the pack, and one call,
  `useDe440()` from `@zodiacs/engine/de440/pack`, puts the root and every
  entry point that shares its ephemeris on it ([de440.md](de440.md), *The
  default source*). This breaks 2.x code that relied on the default: until
  `useDe440()` is called, a plain call inside the pack's years gives
  astronomy-engine's positions, named and not flagged.
- **`require()` loads the package.** There is no CommonJS stub and no
  `"require"` condition: `require()` loads the ES modules `import` loads
  (Node's require(esm)), and `ERR_ZODIACS_ESM_ONLY` is gone. `engines` is
  `^20.19.0 || >=22.12.0` (*Runtimes and module formats*).
- **`@zodiacs/engine/core` is the root under its 2.x name.** It re-exports the
  root: the same functions and the same module state. Until 2.1.0 it was a
  copy of the root's code without the pack, with settings of its own.
- **True Black Moon Lilith**, the osculating lunar apogee, is the last row of
  `chartPoints()` and a body of `calc()` (*Points*).
- **`@zodiacs/engine/minor-bodies`** places Chiron, Ceres, Pallas, Juno and
  Vesta from 1800 to 2200 TT (*Minor bodies*).
- **Two documents ship in the package**: `skills/zodiacs-compute/SKILL.md`,
  for agents, and `docs/calc.md`, the calc entry's reference with the Swiss
  Ephemeris flag mapping.

## Contents

- [Examples](#natal-chart-in-10-lines) and [the API](#api), with
  [the uniform calculation API](#uniform-calculation-api),
  [secondary progressions](#secondary-progressions),
  [configurable aspects](#configurable-aspects),
  [declinations and parallels](#declinations-and-parallels),
  [house systems](#house-systems), [points](#points),
  [minor bodies](#minor-bodies), [relocation](#relocation),
  [input flag compatibility](#input-flag-compatibility),
  [longitude crossings](#longitude-crossings),
  [birth-time windows](#birth-time-windows) and
  [resolved instant inputs](#resolved-instant-inputs)
- [Time](#time), [Nutation](#nutation) and
  [Accuracy and licensing](#accuracy-and-licensing)
- [Bundle size in a web page](#bundle-size-in-a-web-page) and
  [Runtimes and module formats](#runtimes-and-module-formats)
- [Internal site entry points](#internal-site-entry-points),
  [GeoNames request recovery](#geonames-request-recovery) and
  [Draft natal receipts](#draft-natal-receipts-and-local-portability)
- [Archives and the archive-binding check](#archives-and-the-archive-binding-check)
  and [Release history before 3.0.0](#release-history-before-300)

## Natal chart in 10 lines

```ts
import { natalChart } from "@zodiacs/engine";

const chart = natalChart({
  utc: "1990-06-15T12:30:00Z",
  latitude: 40.7128,
  longitude: -74.006,
  houseSystem: "whole"
});

console.log(chart.bodies, chart.houses);
```

`utc` must be a resolved instant. If a user enters a local wall time, use the
optional geo entry point so daylight-saving and historical timezone rules are
handled before the chart is computed:

```ts
import { natalChart } from "@zodiacs/engine";
import { resolveBirth } from "@zodiacs/engine/geo";

const birth = resolveBirth({
  date: "1990-06-15",
  time: "08:30",
  timeZone: "America/New_York",
  latitude: 40.7128,
  longitude: -74.006,
  houseSystem: "placidus"
});

const chart = natalChart(birth);
```

For a date before 1970, first `await prepareLocalTime(date, timeZone)`, also
from `@zodiacs/engine/geo`: it loads the zone's history (see Time).

## Compatibility

```ts
import { natalChart, synastry } from "@zodiacs/engine";

const a = natalChart({ utc: "1990-06-15T12:30:00Z" });
const b = natalChart({ utc: "1992-11-03T07:15:00Z" });
const compatibility = synastry(a, b);

console.log(compatibility.top);
console.log(compatibility.elements);
```

## Daily transits

```ts
import { natalChart, transits } from "@zodiacs/engine";

const natal = natalChart({ utc: "1990-06-15T12:30:00Z" });
const today = transits(natal, new Date());

for (const aspect of today.aspects) {
  console.log(aspect.a, aspect.type, aspect.b, aspect.orb);
}
```

## API

- `positions(date)` returns the Sun, Moon, eight planets, and true Moon nodes.
- `natalChart(birth)` adds natal aspects and, when coordinates are present,
  angles and houses in any of thirteen systems (see *House systems*).
- `chartPoints(natal)` returns the mean node, Black Moon Lilith, from 3.0.0
  True Black Moon Lilith and, with a birth time and place, the Vertex, the
  East Point, the chart's sect and seven lots (see *Points*).
- `findConfiguredAspects(bodies, policy)` calculates aspects under an explicit
  policy from `createAspectPolicy`, including minor and custom angles.
- `chartDeclinations(natal)` derives right ascension, declination, parallel
  aspects and out-of-bounds flags on the chart's clock.
- `progressedInstant(birthUtc, target)` maps each elapsed tropical year of
  life to one day after birth.
- `progressedBodies(birthUtc, target)` returns the twelve ordinary position
  rows at that instant (see *Secondary progressions*).
- `transits(natal, date)` returns a sky snapshot and moving-to-natal aspects.
- `synastry(a, b)` returns inter-chart aspects and element/modality balances.
- `moonPhase(date)` returns elongation, illuminated fraction, and phase name.
- `saturnReturn(birth)` returns exact-pass seasons through roughly age 92. A
  birth given as a calendar date with no time, `"YYYY-MM-DD"` or
  `{ utc: "YYYY-MM-DD" }`, is refused with a `RangeError` (from 2.0.0); pass
  `{ utc: "YYYY-MM-DD", timeKnown: false }` for a birth whose time is not known.
- `findLongitudeCrossings(body, longitude, from, to)` returns the instants a
  body crosses a longitude, and `searchLongitudeCrossings` does the same under
  a sample budget. `@zodiacs/engine/crossings` provides the same solver for a
  longitude function of your own, without the ephemeris.
- `@zodiacs/engine/geo` provides IANA local-time resolution, Julian calendar
  dates, Julian Day Numbers and a longitude's local mean time
  (`julianDayNumber`, `dateOfJulianDayNumber`, `localMeanTimeOffset`, new in
  2.0.0-rc.3) and a client for a separately hosted, sharded GeoNames index.
- `@zodiacs/engine/techniques` provides solar and lunar returns, composite and
  Davison charts, the void-of-course Moon, aspect patterns, essential
  dignities and the Moon signs possible over a date (see `docs/techniques.md`).
- `@zodiacs/engine/timing` provides profections, firdaria, zodiacal releasing
  and solar arc directions (see `docs/timing-hellenistic.md`), and planetary
  returns (see `docs/houses.md`).
- `@zodiacs/engine/houses` provides the house position of a body with ecliptic
  latitude in each house system, the co-ascendants and the polar ascendant,
  and the speeds of the cusps and the angles (see `docs/houses.md`). It
  imports no ephemeris and no module of the root entry.
- `@zodiacs/engine/vedic` provides the sidereal zodiac: ayanamsas, sidereal
  charts, nakshatras, vargas, KP sub-lords and dashas, and, new in
  1.1.0-rc.2, how far the birth time can move before each varga sign changes
  (`vargaSensitivity`; see `docs/vedic.md`).
- `@zodiacs/engine/sky` provides rise, set and transit times for an observer
  and planetary hours (see `docs/sky.md`).
- `@zodiacs/engine/minor-bodies`, new in 3.0.0, places Chiron, Ceres, Pallas,
  Juno and Vesta from 1800 to 2200 TT, from tables fitted to NASA JPL
  Horizons (see *Minor bodies*).
- `@zodiacs/engine/relocation`, after 3.0.0 and in no release yet, gives the
  chart of a birth at another place, its astrocartography lines, its local
  space lines and where a path crosses the lines (see *Relocation*).
- `@zodiacs/engine/window` partitions a birth-time window into cells within
  which the chart's signs, houses and aspects are constant (see *Birth-time
  windows*).
- `@zodiacs/engine/conventions`, new in 1.1.0-rc.1, gives the ids of the
  conventions registry a natal receipt names, and each id's address (see
  *Draft natal receipts*). It imports no module of another entry point.
- `@zodiacs/engine/time`, new in 1.1.0-rc.2, gives the clock and the frame of
  date a chart is computed on, and loads no ephemeris: `timeBasis`, an
  instant's UT1 and TT with the `deltaT` and `timeScale` records a chart
  reports; `elapsedDays`; `EPHEMERIS_SPAN`; the frame that turns
  astronomy-engine's vectors to the ecliptic of date: `tilt`,
  `eclipticFrame`, `meanEcliptic` and `eclipticOfDate`; and `timeBands`, the
  1-σ bands of a recorded instant's TT and UT1 (see *Time*).
- `@zodiacs/engine/de440`, new in 1.1.0-rc.3: `openDe440Pack` opens a sealed
  pack of Chebyshev series refitted from DE440 that the caller supplies and
  checks it against the SHA-256 it is given, and the root's
  `withEphemeris(source, fn)` runs `fn` with the root's body positions taken
  from it; charts name it, and so do their receipts. The calc entry, the
  window entry, the sky entry's rising and setting and the vedic entry's
  star-anchored ayanamsas and varga timing refuse inside it. The entry fetches nothing; the pack is
  the caller's, or the one the next entry ships (see
  [de440.md](de440.md)).
- `@zodiacs/engine/de440/pack`, new in 1.1.0-rc.9, gives out the pack the
  package ships: `de440-1790-2210.v2.zeph`, 2,489,664 bytes, refitted from
  NAIF's `de440.bsp` for 1790 to 2210, as base64 text in this entry's file
  and no other (until 2.1.0, in a chunk this entry and the root shared). From
  3.0.0 `useDe440()` makes it the default source of the root and of every
  entry point that shares the root's ephemeris, and returns that source; from
  1.1.0-rc.9 to 2.1.0 the root computed on it by default.
  `shippedDe440Source()` opens it, checked against its SHA-256, and gives the
  source (`openShippedDe440Pack()` gives the same one as a promise);
  `de440PackBytes()` gives the bytes and `DE440_PACK` describes them. It
  fetches nothing. The root's `defaultEphemeris()` says what it computes on,
  and `setDefaultEphemeris("astronomy-engine")` puts it back on
  astronomy-engine. The `withEphemeris` callback must be synchronous (see
  [de440.md](de440.md)).
- `@zodiacs/engine/lite`, new in 1.1.0-rc.2, gives declination parallels and
  out-of-bounds flags, a chart's sect under a named convention
  (`sectReading`), composite midpoints and their aspects, and the essential
  dignities, and loads no ephemeris. The functions and tables of its
  declination, composite and dignity parts are copies of the root's and
  `@zodiacs/engine/techniques`', with the same results; its sect part
  (`sectReading`, `orientality` and their constants) is new (see
  [lite.md](lite.md)).
- `@zodiacs/engine/core`, new in 2.0.0-rc.3, is from 3.0.0 the root under
  its 2.x name: it re-exports the root, with the same functions and the same
  module state, and new code imports the root. Up to 2.1.0 it was a copy of
  the root's code that computed on astronomy-engine without the DE440 pack,
  with settings of its own (see *Bundle size in a web page*).

### Uniform calculation API

`@zodiacs/engine/calc` offers `calc`, `houses`, `events` and `chart` with one
vocabulary: instants as ISO strings, Dates or `{ jd, scale: "utc" | "ut1" | "tt" }`
on the engine's time basis, as `positions()` reads them, except that `chart()`
refuses a `time` given as a calendar date with no time (`"YYYY-MM-DD"`) with a
`RangeError`, as a birth's `utc` is refused (from 2.0.0);
eight frames (the ecliptic or the equator; true or mean of date, J2000.0 or
the ICRS); geocentric, heliocentric, barycentric and topocentric centers;
apparent, astrometric or geometric positions with distances and speeds; and
the tropical or the sidereal zodiac, with any ayanamsa of
`@zodiacs/engine/vedic` or a caller's own (Swiss Ephemeris's `SE_SIDM_USER`).
Results carry bounds and a receipt of convention ids, which names the
ephemeris. The apparent geocentric place of the Sun, the Moon and Mercury to
Pluto, and the true nodes, come from the default source, as `natalChart()`'s
do (to the bit, with every default): from 3.0.0 astronomy-engine, or the
shipped DE440 pack after `useDe440()` (from 1.1.0-rc.10 to 2.1.0 the pack);
every other center and correction, and the Earth, from astronomy-engine
([calc.md](calc.md), *Which ephemeris*). A measured bound is the
largest difference found, rounded up. For a position from the pack: from JPL
Horizons at the conformance suite's 240 L1 vectors (the Moon 0.013″, the Sun
and the planets under 0.004″, in the true ecliptic of date), with no bound
for its distance, its speed or the true node, which no arbiter has checked
on the pack. For a position from astronomy-engine: for the geocentric Sun,
Moon, planets and true nodes, from JPL's DE440 at noon TT on each of the 146,097 days from
1800-01-01 to 2199-12-31; for every other center and body, from JPL Horizons
on 32 instants from 1802 to 2188 (for the mean nodes and Black Moon Lilith,
from their definitions evaluated with ERFA on the same instants). Its
`basis` says which. It is a sample maximum, not a limit. In the sidereal
zodiac a bound adds the
ayanamsa's: the largest difference of its mean, and of its rate, from ERFA's
construction of the same definition, over every year from 1800 to 2199. An
estimated bound names what it rests on. Results also carry `band`, which is
not a bound on the error: to first order, how far a position, an angle, a
cusp or an event's clock label moves when the instant's TT and UT1 move by
the 1-σ bands its time basis records. An angle's or a cusp's band is its rate
on UT1 times the UT1 band plus its rate on TT (the frame's precession and
nutation, the obliquity and a sidereal zodiac's ayanamsa) times the TT band;
the true nodes' is their speed over ±0.25 day times the TT band, which
smooths their short-period motion; and a topocentric position's is an upper
bound on its first-order movement, not that movement. On UTC input from
1972-01-01 to 2027-10-02 without a pinned ΔT, TT comes from the leap seconds
(exactly to 2027-06-28, when the shipped list expires; after it the list's
last value is carried), so every geocentric, heliocentric and barycentric
position's band is 0 there, and the band falls on the angles and cusps,
topocentric positions and each event's UT1 (docs/calc.md, *Bands*). From
2.0.0-rc.3 the same holds on UTC input after 2027-10-02, where TT is
UTC + 69.184 s on the continuous-UTC rule: a result there is still flagged
`delta-t-extrapolated`, but only what turns with UT1 widens its bounds (up
to 2.0.0-rc.2 every result widened there; docs/calc.md, *Bounds*).
Root charts and natal envelopes carry none. What this version does not compute
comes back as a typed refusal, such as gravitational deflection, or an
instant whose UT1 or TT is outside 1800 to 2200: there calc has no
comparison to take a bound from, while the root entry's functions
still compute such an instant and flag it `outside-reference-span`. With
every default, `calc({ body, time })` is the position `positions()` gives, to
the bit. The root entry loads none of it. The reference, with the Swiss Ephemeris flag
mapping and the measured accuracy, is [calc.md](calc.md), which the package
ships from 3.0.0 (`docs/calc.md`).

Returned longitudes use degrees in `[0, 360)` and positions include sign and degree
annotations. Charts use the tropical ecliptic of date. Positions are
geocentric. On the shipped DE440 pack (after `useDe440()` from 3.0.0; the
default from 1.1.0-rc.9 to 2.1.0) each body's place is corrected for light
time, the Sun's light deflection (from 1.1.0-rc.12 none for a planet behind
the Sun's disc, as JPL Horizons) and aberration; on astronomy-engine, the
default from 3.0.0, planetary positions are corrected for light time and
aberration, not for the deflection, and the Moon's series carries neither
correction. The
chart functions do not calculate topocentric parallax; `@zodiacs/engine/calc`
gives topocentric positions (`center: { topocentric }`), and
`@zodiacs/engine/sky` finds rise and set for a topocentric observer.

Positions have been compared with an independent ephemeris from 1800-01-01T00:00Z
up to 2200-01-01T00:00Z, exported as `REFERENCE_SPAN`. A chart outside that span
is still computed, and carries the `outside-reference-span` flag. No instant
outside `EPHEMERIS_SPAN`, the years 1 to 3998 that astronomy-engine tabulates,
is computed at all (see *Resolved instant inputs*).

### Secondary progressions

```ts
import {
  progressedInstant, progressedBodies, PROGRESSION_DAYS_PER_YEAR
} from "@zodiacs/engine";

const birthUtc = "1990-06-15T12:30:00Z";
const target = "2026-09-28T00:00:00Z";
console.log(progressedInstant(birthUtc, target));
console.log(progressedBodies(birthUtc, target));
```

The fixed convention is one **365.2422-day tropical year of elapsed life**
for one **86,400,000-millisecond day** after birth. `PROGRESSION_DAYS_PER_YEAR`
exports that constant. Both are counted in UTC milliseconds as JavaScript
`Date` counts them, 86,400,000 to the day with no leap seconds; they are not
ephemeris (TT) days. This uses elapsed instants, not calendar anniversaries,
local-time days or daylight-saving adjustments. Both arguments accept a valid
`Date`, finite epoch-millisecond timestamp, or ISO calendar date/date-time.
Date-only strings mean UTC midnight; date-times require an explicit offset.
Invalid dates and ambiguous local date-times throw `RangeError`. Resolve local
birth times with the optional geo entry first.

Targets before birth are accepted and map backwards with the same signed
formula. That signed extension is not a converse progression, which takes a
target after birth to an instant before it; no converse technique is offered.
Results preserve the site's existing floating-point operation order
and JavaScript `Date` truncation to integer milliseconds. Neither argument is
mutated, and the returned Date and position rows are newly allocated.

`progressedBodies` returns precisely `positions(progressedInstant(...))`:
Sun, Moon, eight planets and the true north/south lunar nodes. **Speed is the
ephemeris longitude rate at the progressed instant, in degrees per day**: a
central difference over ±0.001 day (±86.4 s), and over ±0.25 day for the true
nodes, as in every position row. One progressed day stands for one tropical
year of life, so the same number is the progressed motion in degrees per
365.2422-day year of elapsed life. It is not a rate per lived day. No
progressed angles, houses, extra chart points, solar-arc direction,
progressed aspect policy or natal-receipt extension is implied.

Positions retain the existing ephemeris and its accuracy limits. Reference
coverage applies to the **progressed instant**, not to the target age or date;
call `outsideReferenceSpan(progressedInstant(...))` to check it. These APIs
return an instant or rows, without chart coverage flags. Acceptance of a valid
Date does not establish physical accuracy for that date. Validation includes a
constructed mapping to the existing JPL longitude fixture and a rounded
published date-mapping example; neither establishes predictive validity.
The year convention and published mapping are cited to Juan Estadella,
[*Predictive Astrology*, 3rd ed., pp. 84-85](https://juanestadella.com/Predictive_Astrology_Juan-Estadella_3rd_edition.pdf)
(PDF SHA-256 `bf52656b367ad7d1415a7b021a0a0db3a609bf35c7a40053ff0622e7a3325622`).
The book's own rounding allows up to 4.73 s, hence the 5 s comparison; from the
19.677 h birth time it actually used, the mapping lands within 50 ms of its
unrounded result. See `docs/evidence/rc12-20260928/sources.md`.

### Configurable aspects

```ts
import { createAspectPolicy, findConfiguredAspects, natalChart } from "@zodiacs/engine";

const chart = natalChart({ utc: "1990-06-15T12:30:00Z" });
const policy = createAspectPolicy({
  aspects: [
    { type: "conjunction", orb: 8, luminaryOrb: 10 },
    { type: "quincunx", orb: { applying: 2, separating: 1, stationary: 0.5 } },
    { type: "quintile", orb: 1 }
  ],
  bodyOrbs: { Moon: 5, Pluto: 1 }
});
const analysis = findConfiguredAspects(chart.bodies, policy);
console.log(analysis.policy, analysis.aspects);
```

`createAspectPolicy()` returns an immutable snapshot of the five existing
major-aspect defaults. `CONFIGURED_ASPECT_ANGLES` also names semisextile (30°),
semisquare (45°), quintile (72°), sesquiquadrate (135°), biquintile (144°) and
quincunx (150°). Choose their orbs explicitly; custom identifiers require an
explicit angle. Named angles cannot be redefined.

For each pair, the rule's orb applies, replaced by its `luminaryOrb` when
either body is Sun or Moon. Each selected body's `bodyOrbs` value is an upper
bound: the smallest of the rule allowance and both body caps wins. A number
sets all three motion limits; an object sets each separately. Boundaries are
inclusive. The closest eligible aspect wins, with definition order breaking
ties. Results sort by exact orb, then input-pair order.

`bodies` explicitly selects identifiers; it defaults to Sun, Moon and the
eight planets. Nodes or other points require selection. Labels, here and in
the declination analysis, are exact and case-sensitive strings of 1 to 80
UTF-16 code units (a character outside the Basic Multilingual Plane counts
two). `String.prototype.trim` must leave a label unchanged, which rules out
leading or trailing whitespace, including U+3000 and U+FEFF, and a label may
not contain a C0 control character (U+0000 to U+001F) or DEL (U+007F). C1
controls (U+0080 to U+009F), zero-width characters such as U+200B, and lone
surrogates are not rejected. Other labels throw `RangeError`.
Positions require finite longitude in `[0,360)` and a finite longitude speed
in degrees/day
on the same time basis. Missing or null speed is rejected, including on
unselected rows. A point whose speed is unknown must not be assigned zero to
make it pass. Equal speeds, or relative speed below the policy threshold,
are stationary; an exact moving aspect is separating. The one-sided motion
at coincident and antipodal longitudes is defined in the returned policy.

Policies and results are deeply frozen. Pass the factory's policy object to
`findConfiguredAspects`; a JSON-deserialized copy must have its input fields
revalidated through the factory. Its schema and conventions describe the
calculation; they are not an authenticated receipt. This analysis does not
replace `chart.aspects`, or configure `synastry` or `transits`.

#### Exact binary arithmetic

Every longitude, speed, angle, orb and threshold is taken as the exact value
of its binary64 double. The signed separation a − b is formed exactly, as an
unrounded sum of doubles, and folded into (−180°, 180°] by exactly 360°. The
orb |separation − angle|, its inclusive comparison with the limit, the choice
of the closest rule, the order of results, and the motion (the signs of the
separation, of the deviation from the angle and of the relative speed, and the
stationary threshold) are all decided on those exact values. There is no
epsilon or widened tolerance. Only the reported `orb` is rounded, once, to the
nearest double with ties to even, so a reported orb never exceeds its
`maximumOrb`. The policy records this as
`conventions.arithmetic: "exact-binary64;reported-orb-rounded-half-even"`.

Binary values are not decimals. At the default 7° square, 97.00000000000001
is not rounded into eligibility. 188.86 − 98.86 is exactly 90 + 2⁻⁴⁶, so a
zero-orb square does not match; 7.6999999999999895 and 359.7 are 8 + 2⁻⁵⁰
apart, just outside the default 8° conjunction. 6.3 and 314 are exactly 45°
plus the double 7.3 apart (6.3 carries 7.3's binary error), so a 7.3°
semisquare orb includes them. Where a decimal boundary matters, use values
that are exact in binary or allow for the difference in the orb.

The historical helper behind `chart.aspects`, `transits`, `synastry` and the
natal receipt keeps its floating-point arithmetic, so its orbs and its
boundary decisions can differ from the configured API's at roundoff scale.

### Declinations and parallels

```ts
import { chartDeclinations, findDeclinationAspects, natalChart } from "@zodiacs/engine";

const chart = natalChart({ utc: "1990-06-15T12:30:00Z" });
const equatorial = chartDeclinations(chart);
console.log(equatorial.utc, equatorial.deltaT, equatorial.trueObliquity);
console.log(equatorial.rows); // lon, lat, ra, dec, outOfBounds, boundMarginArcsec
const tightParallels = findDeclinationAspects(
  chart.bodies, equatorial.trueObliquity, { orb: 0.5, luminaryOrb: 1 }
);
```

`chartDeclinations` accepts a birth input or an existing chart. It rotates
the full ecliptic longitude **and latitude** into the true equator and equinox
of date, using the chart instant and the same pinned or model ΔT. Right
ascension is in **degrees**, not hours, and is `null` where the horizontal
unit-vector magnitude is no greater than `RA_POLE_TOLERANCE`; `raDefined`
then is false. Declination is north-positive in `[-90,90]`.

Out-of-bounds means strictly `abs(dec) > trueObliquity`, without an
uncertainty allowance. Each row also carries `boundMarginArcsec`, the signed
margin `(abs(dec) − trueObliquity) × 3600`: positive beyond the bound, negative
inside it. For every row but the exempt Sun below, `outOfBounds` is exactly
`boundMarginArcsec > 0`. In `chartDeclinations`, `trueObliquity` is the
engine's true obliquity of date at the chart instant on the chart's clock: the
IAU 2006 mean obliquity plus the IAU 2000B nutation in obliquity, all 77 terms
(see *Nutation*). It equals ERFA's `obl06` plus `nut00b` within the tests'
tolerances (1e-9″ and 1e-10″), and at 20,000 instants from 1850 to 2150 it was
within 1.63 mas of `obl06` plus `nut06a` (IAU 2000A), where astronomy-engine's
five-term value, used until this change, was up to 85.6 mas from both. The
pure functions use the obliquity they are given.

The flag describes the ephemeris's position, and it agrees with the real sky
only where the margin exceeds the ephemeris's error in declination. Against
JPL's DE440s at those 20,000 instants, the largest declination errors were,
rounded up (`docs/evidence/nutation-2026-09-29/results/declination-truth.json`):

| Body | Largest error | Body | Largest error |
| --- | ---: | --- | ---: |
| Sun | 2.7″ | Jupiter | 16.1″ |
| Moon | 3.4″ | Saturn | 21.6″ |
| Mercury | 12.2″ | Uranus | 19.3″ |
| Venus | 14.8″ | Neptune | 15.5″ |
| Mars | 14.6″ | Pluto | 4.6″ |

These are sample maxima, not bounds, and they grow outside `REFERENCE_SPAN`.
Within them the flag can be wrong either way: at 2022-10-22T08:11:10.756Z the
engine puts Mars 1.57″ inside the bound, where DE440s has it 1.05″ beyond.
Treat a flag as settled only when `abs(boundMarginArcsec)` exceeds the body's
figure.

The Sun's exemption is a convention. At a solstice the size of the Sun's
declination differs from the true obliquity by exactly its ecliptic latitude,
which stays within about 1.2″ of zero: computed with ERFA (IAU 2006/2000A), the
real Sun is beyond the bound at 402 of the 800 solstices from 1800 to 2199, by
up to 1.09″. The engine's solar declination is off by more than that, up to
2.7″ in the comparison above, and its solar latitude drifts from −1.1″ on
average in the 1800s to +1.1″ in the 2100s, so its margin at a solstice has the
real sign at only 404 of those 800. Far from J2000 the drift grows to tens of
arcseconds, −68.3″ at the June solstice of year 2 and +25.8″ at that of 3902,
while the real Sun's latitude stays within about 1.2″. So `chartDeclinations`
never flags the chart's own Sun as out of bounds, at any latitude; its margin
is still reported, and says nothing about the real Sun. (It is the Sun of the
chart given, which is not recomputed.) `declinationsForBodies` exempts a
supplied row labelled exactly `Sun` only while its ecliptic latitude is within
`SUN_BOUND_LATITUDE` (0.001°, 3.6″); a `Sun` row with a larger latitude, such
as a synthetic input, and every other row keep the strict rule.

Every supplied body is eligible, including nodes; filter the input for a
smaller set. Parallel/contraparallel matches choose the smaller of
`abs(decA-decB)` and `abs(decA+decB)`, with parallel winning an exact tie.
Orbs are inclusive, defaulting to 1° or 1.5° when Sun or Moon is involved.
As with configured aspects, each declination double is taken as exact: the
choice, the inclusive orb test and the order are decided without rounding, and
only the reported `orb` is rounded, once. The longitude `separation` is the
short way round between the two supplied longitudes, reduced exactly modulo
360 whatever their size, and rounded once: −0.1 and 0.2 are
0.30000000000000004 apart, the exact sum of the doubles 0.1 and 0.2, rounded.
13.3 and 12.3 are exactly 1° apart and match at orb 1; 8.3 and 7.3
(1 + 2⁻⁵⁰ apart), and 1.1 and 0.1 (1 + 3·2⁻⁵⁵), do not. Body labels follow
the configured-aspect rule. `eclipticToEquatorial` and `declinationsForBodies`
expose the same geometry with an explicitly supplied obliquity.
`@zodiacs/engine/lite` carries copies of these, and of `findDeclinationAspects`,
that load no ephemeris ([lite.md](lite.md)).

These are derived coordinates of the existing ephemeris, with its existing
corrections and limits. They do not establish the programme's 0.01″ physical
declination target against Swiss Ephemeris. The current natal receipt does
not include this analysis; the result states that scope explicitly.

### House systems

`houseSystem` takes one of thirteen systems. Each is the definition Swiss
Ephemeris uses, and every one agrees with Swiss's `swe_houses_armc` to within
0.0001″ given the same sidereal time, latitude and obliquity (Placidus, which
iterates, to 0.01″). End to end, from an instant read as UT1 as Swiss reads
it, every system was within 0.055″ of Swiss's `swe_houses_ex` from 1850 to
2049, on a ladder of latitudes from 55° to 66.6° and on 3,000 draws within 66°
of the equator (`docs/evidence/nutation-2026-09-29/results/ladder.json`);
outside those years Swiss uses a long-term sidereal time of its own.

| `houseSystem` | System | Cusps |
| --- | --- | --- |
| `"whole"` | Whole sign | Each sign is a house, the first the ascendant's. The default. |
| `"placidus"` | Placidus | Semi-arcs of each degree in thirds. |
| `"koch"` | Koch | Ascendants at thirds of the midheaven degree's semi-arc. |
| `"porphyry"` | Porphyry | Each quadrant between the angles in three equal arcs of longitude. |
| `"regiomontanus"` | Regiomontanus | Circles through the horizon's north and south points, every 30° of the equator. |
| `"campanus"` | Campanus | The same circles, every 30° of the prime vertical. |
| `"topocentric"` | Topocentric (Polich-Page) | Regiomontanus's ascensions, with pole heights at a third and two thirds of the latitude's tangent. |
| `"alcabitius"` | Alcabitius | The ascendant's semi-arcs in thirds on the equator, along hour circles. |
| `"equal"` | Equal | 30° each from the ascendant. |
| `"equal-mc"` | Equal from the midheaven | 30° each, the 10th from the midheaven; the same at every latitude. |
| `"vehlow"` | Vehlow | 30° each, with the ascendant in the middle of the first. |
| `"meridian"` | Meridian (axial rotation) | Right ascensions every 30° from the midheaven's; the 1st cusp is the equatorial ascendant. |
| `"morinus"` | Morinus | The equator every 30° from the midheaven's right ascension, carried to the ecliptic through its poles. |

Placidus and Koch are undefined in polar regions, where |latitude| ≥ 90° − ε,
with ε the true obliquity of date (about 66.56° today). There the engine falls
back to whole-sign houses, exported as `POLAR_FALLBACK` (and as
`PLACIDUS_POLAR_FALLBACK`, deprecated from 1.0, since Koch falls back too),
and adds `polar-fallback` to the chart flags. From 2.0.0 every chart whose
angles are inside the polar circle carries `polar-angles` too, in every house
system, since the ascendant there turns half a circle twice a day
(`docs/houses.md`). Swiss
Ephemeris falls back to Porphyry instead. Every other system is defined at
every latitude where the angles are. Inside the polar circle, where the
ascendant is taken on the eastern half of the horizon, Regiomontanus, Campanus
and Topocentric cusps turn with it, so their 10th cusp is then the lower
meridian, as in Swiss Ephemeris. When the birth time is unknown, pass a
conventional UTC instant with `timeKnown: false`; angles and houses remain
absent and the chart carries the `no-time` flag.

`@zodiacs/engine/houses` places a body with ecliptic latitude in any of these
systems, as Swiss Ephemeris's `swe_house_pos` defines the position, and gives
the co-ascendants, the polar ascendant and the speeds of the cusps and angles
(`docs/houses.md`).

### Points

`chartPoints(natal)` takes a birth or a chart and returns `{ sect, points }`.
Each point has a longitude, a latitude, a sign and a degree, like a body.

| Point | Definition |
| --- | --- |
| Mean Node, Mean South Node | The Moon's mean ascending node Ω, and its opposite. |
| Black Moon Lilith | The mean lunar apogee: the point of the mean orbit 180° from the mean perigee, with the orbit's latitude. |
| True Black Moon Lilith | From 3.0.0: the osculating lunar apogee, the apogee of the two-body orbit of the Moon's geocentric state at the instant. |
| Vertex | Where the prime vertical meets the ecliptic in the west. |
| East Point | The equatorial ascendant: the ecliptic point at right ascension RAMC + 90°. |
| Lots of Fortune, Spirit, Eros, Necessity, Courage, Victory and Nemesis | Paulus Alexandrinus's seven lots, reversed by night. |

The mean node and Black Moon Lilith come from the Moon's mean elements: the
IERS Conventions' fundamental arguments (Simon et al. 1994), with a mean
inclination of 5.1453964°. The nutation in longitude puts them on the true
equinox of date, like every other longitude here. At 2,000 instants from 1800
to 2199 they were within 0.4503″ and 0.4887″ of Swiss Ephemeris's
`SE_MEAN_NODE` and `SE_MEAN_APOG`
(`docs/evidence/nutation-2026-09-29/results/swiss.json`). Both carry a speed in
degrees per day.

Every chart gets those three, and from 3.0.0 True Black Moon Lilith, last in
the list. The Vertex, the East Point, the sect and the lots need a birth time
and place.

- The Vertex and the East Point come from the instant and the place, not from a
  supplied chart's angles. On the conformance suite's ten L2 vectors for them,
  from 1833 to 2182 at latitudes from 60° S to 60° N, whose arbiter is ERFA's
  sidereal time and obliquity with each point's published definition, they are
  within 0.014″ and 0.007″ (`conformance/RESULTS.md`, which rounds to the
  nearest 0.001″, and `conformance/results/summary.json`).
- The sect is day when the Sun is between the descendant and the ascendant
  through the midheaven. `sectReading`, in `@zodiacs/engine/lite`, reads the
  sect under the convention a caller names: this one, or the Sun's altitude
  ([lite.md](lite.md)).
- The lots use the chart's own ascendant and bodies. Each is the ascendant plus
  the arc between two points, taken as Paulus gives it by day and reversed by
  night. Ptolemy's Fortune, which does not reverse, is `asc + moon − sun`.

`antiscion`, `contraAntiscion` and `midpoint` work on any two longitudes.
`meanNodeLongitude`, `meanApogee`, `lunarMeanArguments`, `hellenisticLots` and
`sectOf` expose the calculations underneath. The first three, with
`MEAN_LUNAR_INCLINATION`, are experimental from 1.0
([versioning.md](versioning.md)): a minor release may change them,
and `chartPoints` and `@zodiacs/engine/calc` give the points themselves.

True Black Moon Lilith (from 3.0.0) is the apogee along −e, where
e = (v × h) / μ − r / |r| is the eccentricity vector of the Moon's geometric
geocentric state, h = r × v and μ = 398,600.4418 + 4,902.8001 km³/s², carried
from the J2000 equator to the true ecliptic of date as a body is. It is the
one point here that comes from an ephemeris: the Moon's state is the shipped
DE440 pack's after `useDe440()` and astronomy-engine's otherwise, and the row
carries `ephemeris`, and `fallback` where astronomy-engine stands in for the
pack, as a body's does. Its speed is a central difference over ±0.25 day, as
the true node's. Against the osculating apogee of NASA JPL Horizons's
geocentric Moon state at 12 instants from 1850 to 2150, on the pack it is
within 1.59″ on the sky in longitude (median 0.049″) and 0.077″ in
latitude; on astronomy-engine, the default, within 397″ (6.7′; median 179″),
because the eccentricity vector magnifies the small velocity errors of its
lunar series (`src/true-lilith.test.ts`, which holds the longitudes under
1.59″ and 397″ and the latitudes under 0.1″ and 30″). `calc()` gives it as the body `"True Black Moon Lilith"`
(`lilith:true-osculating`; [calc.md](calc.md)). Until 2.1.0 the osculating
Lilith was not offered, as from astronomy-engine's lunar series it would be
several arcminutes from Swiss Ephemeris's.

### Minor bodies

```ts
import { chiron, minorBodyPosition, minorBodyPositions } from "@zodiacs/engine/minor-bodies";

const one = minorBodyPosition(chiron, "2000-01-01T12:00:00Z"); // a spec: Chiron's table alone is bundled
const all = minorBodyPositions("2000-01-01T12:00:00Z", ["Chiron", "Ceres"]); // names: all five tables are bundled
console.log(one.lon, one.sign, one.retrograde, one.ephemeris, one.flags, all.length);
```

`@zodiacs/engine/minor-bodies` (from 3.0.0) gives the apparent geocentric
places of 2060 Chiron, 1 Ceres, 2 Pallas, 3 Juno and 4 Vesta on the true
ecliptic and equinox of date, from 1800-01-01 to 2200-01-01 TT
(`MINOR_BODIES_SPAN`). Outside that span a position is refused with a
`RangeError`: the tables are never extrapolated. Each body's table is
Chebyshev series of its heliocentric position, fitted to NASA JPL Horizons's
vectors (`scripts/minor-bodies/`; LICENSING.md, *Minor-body tables*), and the
place is reduced with the Earth and the Sun of the root's source: the
shipped DE440 pack after `useDe440()`, astronomy-engine otherwise, flagged
`"de440-unavailable"` or `"outside-de440-span"` where it stands in for the
pack, and the source `withEphemeris` installed inside it. `ephemeris` names
that source and the body's table, with its SHA-256 and the Horizons solution
it was fitted to, the one `MINOR_BODIES_PROVENANCE` names.
`minorBodyPosition(spec, date)` takes a body's spec, so a bundle that uses
`chiron` alone carries Chiron's table alone; `minorBodyPositions(date,
bodies)` takes specs or names, and holds all five tables. Both read the
date as UTC unless `options.timeScale` is `"ut1"` or `"tt"`, and refuse any
other scale, `null` included, with a `RangeError`, as `natalChart` does.

At 500 places from Horizons's observer tables that the fit never saw (100 a
body, at instants drawn across 1800 to 2200 with a fixed seed;
`src/fixtures/minor-bodies-horizons-oos.json`), every longitude and latitude
is within 0.54″ after `useDe440()` and within 1.7″ on astronomy-engine, the
default (largest 0.53211″ and 1.68213″; `src/minor-bodies.test.ts` holds
them under 0.54″ and 1.7″). Horizons gives those places on its own ecliptic
and equinox of date,
whose precession is not the IAU 2006 precession the engine takes, so on the
pack the longitudes' differences follow 0.020″ − 0.235″ T (T in Julian
centuries from 2000) and depart from that line by at most 0.119″. Measured on
3.0.0's build (`scripts/ratchet.mjs`, `budgets.json`; gzip level 9 with the
zlib of Node 22.22.2 from nodejs.org), an application of the root's
`natalChart` grows by 14,125 bytes gzipped with Chiron alone and by 115,981
with all five.

### Relocation

```js
import { astrocartography, relocatedChart } from "@zodiacs/engine/relocation";

const birth = { utc: "1987-03-14T09:26:00Z", latitude: 44.43, longitude: 26.1 }; // synthetic
relocatedChart(birth, { latitude: 35.68, longitude: 139.69 }); // the same instant, the new place's angles and houses
astrocartography(birth, { step: 2 }).lines; // each body's ASC, DSC, MC and IC line as polylines
```

`@zodiacs/engine/relocation` (after 3.0.0, in no release yet) computes the
chart of a birth at another place, the astrocartography lines of its bodies
on a latitude and longitude grid, its local space lines, and where a
great-circle path crosses the lines. The lines are cut at the antimeridian,
end where a body stops rising and setting, and a call knows the most vertices
it can give before it reads the ephemeris. Every result names the ephemeris
it was computed on. [`relocation.md`](relocation.md) is the guide, with what
was measured against what.

### Input flag compatibility

Public birth inputs accept all twelve `ChartFlag` values. Five are caller
assertions: `dst-gap`, `dst-fold`, `lmt`, `calendar-unknown` and
`host-zone-data-differs` (from 2.0.0-rc.3). The other
seven are derived by the calculation, and a caller may echo each only where
the calculation derives it: `no-time`, `polar-fallback`, `polar-angles`,
`outside-reference-span`, `delta-t-extrapolated` (see Time) and the two
fallback flags, `de440-unavailable` and `outside-de440-span`. Supply an array with at
most 64 entries; entries must be known string values in ordinary data slots.
Repeated values collapse in first-occurrence order. Unknown strings, sparse
slots, accessor slots, non-array iterables and simultaneous `dst-gap`/`dst-fold`
claims reject with a `RangeError` that does not include supplied flag values.

`dst-gap`, `dst-fold`, `lmt`, `calendar-unknown` and
`host-zone-data-differs` remain caller assertions: a UTC instant alone
cannot verify a historical local-time resolution. The geo resolver sets `dst-gap` or `dst-fold` for a skipped or
repeated wall time of any cause (the names are kept; its `jump.cause` gives
the cause) and `lmt` when a local mean time clock read it; it and the birth
resolvers set `calendar-unknown` on a local date, given with no country, that
a calendar changeover may have skipped ([time.md](time.md)). A
natal receipt refuses `calendar-unknown` on an instant before 1582-10-04 or
from 1918-02-28 (UTC). The geo resolver and the birth resolvers set
`host-zone-data-differs` on a wall time from 1970 on that the host's `Intl`
read where the host's time zone data differs from tzdata 2026f nearby
([time.md](time.md), *Host time zone data*); a natal receipt
refuses it on an instant before 1970-01-01T00:00Z and on a local record whose
data form names the shipped history.
`no-time`, `polar-fallback`, `polar-angles`, `outside-reference-span`,
`delta-t-extrapolated`, `de440-unavailable` and `outside-de440-span` may be
echoed for compatibility, but must agree with the calculation. Set
`timeKnown: false` for unknown time; a flag never overrides that setting. A
`polar-fallback` assertion requires the requested Placidus or Koch
calculation to produce whole-sign houses, which it does only inside the polar
circle, and a `polar-angles` assertion requires angles inside the polar
circle.

`natalChart` stores only distinct time-resolution assertions in `chart.input.flags`
and derives result flags once. This is canonical semantic input, not a lossless
record of the submitted flag array. Correct derived echoes therefore work with
the existing draft receipt creator and replay; the receipt schema is unchanged.

When `transits`, `synastry` or `saturnReturn` receive a precomputed `Chart`, they
check flag consistency with its supplied time/settings and house/angle presence.
Contradictory or missing result claims reject. They do not recompute or verify
the supplied astronomical result. An already canonical Chart retains object
identity; compatible duplicate/derived echoes produce a shallow metadata copy,
preserving numerical arrays and engine version. These checks happen at call
time and do not freeze caller-owned objects.

Ordinary Saturn-return inputs require no extra natal calculation. A raw birth
input that explicitly asserts `polar-fallback` or `polar-angles` requires one
natal calculation to check that assertion before the return scan. Its other
derived echoes are checked against the input alone: `no-time` against
`timeKnown: false` and `outside-reference-span` against the instant;
`delta-t-extrapolated`, `de440-unavailable` and `outside-de440-span` are
accepted there unchecked, since no chart is computed. A supplied Chart instead receives
the consistency check above, without natal recomputation. Public birth and
`resolveBirth` settings are validated once and the captured scalar values are
used for calculation/resolution. Explicit null settings or local time are
invalid. These boundaries do not sandbox same-realm getters, proxies or other
caller-supplied executable code. The unsupported `/internal` computation API is
unchanged.

The shared engine selects the eastern horizon intersection before assembling
houses, including in either polar hemisphere. At exact geographic poles no
point physically rises; at ecliptic/horizon coincidence an ascendant is not
unique. Those degenerate configurations are outside the verified angle scope.
Near tangencies the selected axis can change by 180 degrees. Placidus uses a
bounded iteration and, where it does not settle, bisection on each cusp's
bracket, which cannot fail outside the polar circle; it never returns the last
unconverged iterate. Near the polar limit a cusp carries the rounding of asin
near ±1: up to 6.5e-7° one unit in the last place below it.

See [CHANGELOG.md](../CHANGELOG.md) for each release's changes. Reference coverage and
known limits are recorded in the site [platform evidence ledger](https://github.com/zodiacs-org/site/blob/75ae549c6bcedba67ccce7d467e1b54af0c83070/docs/platform/EVIDENCE.md).
The date parser's representable range is not a claim of astronomical accuracy
across that range. Reference cases are finite; broader numerical scope review
remains a release gate.

### Longitude crossings

`findLongitudeCrossings(body, longitude, from, to, stepDays = 5)` returns every
instant in the half-open window (from, to] when `body` is exactly at
`longitude`, in time order, each marked `retrograde` when the body was moving
backward through it. A root exactly at `from` belongs to the window that ends
there and is not returned; a root exactly at `to` is. There is no sample
budget, and the call does not throw for the size of a search: its work grows
with (to − from) / step.

`searchLongitudeCrossings(body, longitude, from, to, { stepDays, maxSamples })`
makes the same search under a budget of ephemeris evaluations, root
refinements included. It returns `{ status: "complete", crossings, samples }`,
or `{ status: "refused", reason: "sample-budget", samples, maxSamples,
crossings: [] }`. It refuses before any sampling when the coarse scan alone
needs more than `maxSamples`, and otherwise when a refinement would pass the
budget. It never returns part of a result and never throws for the budget.
Without `maxSamples` there is no limit.

Both run the one solver, exported by `@zodiacs/engine/crossings` as
`findLongitudeCrossingsWith(longitudeAt, body, longitude, from, to, stepDays)`
and `searchLongitudeCrossingsWith(longitudeAt, body, longitude, from, to,
options)`. It takes the longitude function as its first argument and imports
no ephemeris, so that entry point carries none; the root entry point exports
the same two functions.

The solver samples `from`, every `stepDays` after it and `to`, and bisects each
sign change of the offset from the target 24 times, to the step divided by
2^24: 25.7 ms at 5 days, 1.3 ms at a quarter day. A sample exactly on the
target is returned once, at that sample, with the direction of the sample
before it; a sampled plateau on the target is returned where it begins.
Offsets of 90° or more on either side of a step are the far side of the circle,
not a crossing.

A fixed step alone can lose both crossings when a station takes the body
less than |f″|h²/8 past the target, f″ being the second derivative of its
longitude at the station and h the step, since both crossings can then fall
between two samples: at 5 days, up to 0.0056° for Saturn and 0.011° for
Jupiter at their stations from 2019 to 2024
(`docs/evidence/1.1.0-rc.2-20261102/f89/blind-band.json`).
Wherever the sampled motion turns
without the offset changing sign, and the turning sample is within reach of the
local curvature, the solver finds the extremum by golden-section search. It
bisects both crossings when the extremum passes the target, and returns one,
as direct, when it only touches. A turn in the first or last step is found by
a probe one minute inside the window, and no sample falls outside [from, to].
Crossings less than a second apart are returned once. The solver assumes
smooth motion with at most one station in two steps. That holds for the Sun,
the Moon and the planets at the steps the site scans with, from a quarter day
for the Moon to 5 days for Saturn to Pluto, but not for the wobbling true
node. It is tested on synthetic and real stations, not proven complete.

Invalid input throws `RangeError` before any sampling: an invalid `Date`,
`from` after `to`, a non-finite longitude, a step that is not positive or is
shorter than a millisecond, or a `maxSamples` that is not a positive integer or
`Infinity`. A non-finite longitude from the ephemeris throws `RangeError` too.

### Birth-time windows

```ts
import { birthWindow } from "@zodiacs/engine/window";

const result = birthWindow({
  start: "1990-06-15T12:20:00Z",
  end: "1990-06-15T12:40:00Z",
  latitude: 40.7128,
  longitude: -74.006,
  houseSystem: "placidus",
  rounding: { recorded: "1990-06-15T12:30:00Z", minutes: 5 }
});
for (const cell of result.cells) console.log(cell.start, cell.share, cell.roundedShare, cell.features.ascendant);
for (const change of result.switches) console.log(change.at, change.changes);
```

`birthWindow` divides a window of possible birth instants into cells within
which every discrete feature of the chart is constant: each body's sign and
house, the signs of the ascendant and the midheaven, the aspects in orb and,
for Placidus and Koch, whether the houses fall back to whole signs. The
features are natalChart's: houses are `houseOf` on the chart's cusps, and
aspects are its five major aspects with their orbs. Each switch gives the
first millisecond of its new cell and every change at it, from and to. Each
cell gives its share of the window under a uniform prior and, when `rounding`
is given, under that rounding model. Nothing else is partitioned: two instants
in one cell can differ in natalChart's retrograde flags, positions within a
sign, speeds, orbs and whether they apply, the degrees of angles and cusps,
declinations and chart points.

The window is `start` to `end`, excluding `end`, at most 48 hours; or `at`
and `minutes`, for `minutes` either side of `at`; or only `rounding`, whose
unit is then the window. It must lie inside `REFERENCE_SPAN` (1800-01-01 to
2200-01-01, UTC), where the search's bounds were scanned. `rounding:
{ recorded, minutes, mode }` says the recorded time was rounded to `minutes`,
to the nearest (the default) or `"down"`; the true instant is taken as
uniform over that unit, which must lie inside the window. Resolve local times
first, for example with `resolveLocalToUtc` from `@zodiacs/engine/geo`.

Every value is the engine's own at a millisecond, as natalChart computes it
on UTC and the engine's time basis (not a pinned `deltaT`). Where the search's
bounds hold, each cell holds
natalChart's features at every millisecond in it, and at each switch
natalChart's value at the millisecond before `at` differs from its value at
`at` exactly as listed, except inside an interval listed in `unresolved`.

The search halves the window until each feature is settled, dropping an
interval for a feature when enclosures of the quantities it depends on keep
clear of every threshold and the feature agrees at both ends; single
milliseconds are compared directly. The enclosures rest on bounds scanned
from 1800 to 2200: `WINDOW_RATE_BOUNDS` (about twice each body's largest
rate), the obliquity's rate, and the true node's millisecond jitter, J =
5e-5·(1 + |T|)° with T in centuries from 2000, at least 3.01 times every
departure found at 3,000 consecutive milliseconds every five days
(`docs/evidence/birth-window/rc16/node-jitter.json`). They assume TT and
UT1 run on continuously. The time basis steps at the ΔT model's seam,
1940-12-31T18:00:00Z, where ΔT steps from
24.834 s to 24.820 s; at 1972-01-01, where the leap seconds begin; at each
leap second, where TT and UT1 step by a second; and where the IERS UT1 table
ends, 2027-10-02. From 2.0.0-rc.3, on UTC input TT runs on there (the
continuous-UTC rule, see Time), and the seam is the change of basis, where
UT1 steps by about 2 ms ([time.md](time.md)). Each sample installs its own ΔT, so every position and
angle steps there together: the search finds each step inside the window
from the engine's own arithmetic, splits at its millisecond and compares
both sides. Within 1e-8° of the Placidus
or Koch polar limit, near the RAMCs where their cusps carry the rounding of
asin near ±1, the house system and the houses are compared at every
millisecond. A failed check of an enclosure adds `bound-exceeded`, and
completeness is then not established; a failure that does not show in an
interval's end-to-end change goes unseen. The method in full is in
`docs/evidence/birth-window/RESULTS.md`.

Near a sign boundary the true node's jitter makes its sign change back and
forth between milliseconds, for about 4J/|rate| days around an ingress: 1.5
minutes at the fastest from 1800 to 2200, 4.5 at the median, 2.3 hours at the
slowest. Every change is reported where the budget of two million evaluated
instants allows (299 at the ingress of March 2028,
`docs/evidence/birth-window/rc16/node-flicker.json`). Where the node
would need more, the stretch is left unresolved, found before any of the
budget is spent on it: the nodes' signs, and their houses where the houses are
whole signs, are null there, the interval is listed in `unresolved`, and the
result carries `node-unresolved`; a change to or from null is its edge, not a
crossing. 24 of the 294 ingresses from 1800 to 2200 flicker for longer than
the budget, in 1810, 1842 (two), 1848, 1865 (two), 1882 (two), 1946 (two),
1981 (two), 2007, 2032 (two), 2049 (two), 2071, 2090 (four), 2113 and 2127
(`node-ingresses.json`). A true node from the Moon's analytic velocity,
instead of astronomy-engine's 1.728 s difference, would be smooth and leave
nothing unresolved; it changes natalChart's node in its last digits and is
left for a later release.

Results carry `verification: "sampled at one-second resolution"`: checked
against natalChart at every whole second, not proven. On 1,000 preregistered
random windows (1800 to 2200, all thirteen systems, two thirds at 60° of
latitude or more), all 24,188 sampled transitions were matched, none missed
and none extra, and natalChart confirmed every switch at its millisecond
(`docs/evidence/birth-window/RESULTS.md`); on rc.16's build, after the time
basis and the nutation, again (`docs/evidence/birth-window/rc16/`).

**On the shipped DE440 pack** (from 1.1.0-rc.10). A window is computed on
the source a plain `natalChart` uses, which from 3.0.0 is astronomy-engine
unless `useDe440()` was called and the pack inside `REFERENCE_SPAN` after it
(from 1.1.0-rc.10 to 2.1.0 the pack by default), and says so: `result.ephemeris` names it, or names astronomy-engine,
with the flag `de440-unavailable` when that is a fallback. Everything this
section measures above was measured on astronomy-engine, where the search is
unchanged. On the pack three things differ. The true node comes from the
pack's own velocity and does not jitter: over 3,000 consecutive milliseconds
at each of 29,220 epochs it stays within 4.5e-12° of a quadratic, so an
ingress does not flicker. The pack's positions step where a read passes
from one of its Chebyshev records to the next: the true node by up to
1.11″, more than J, the Moon by up to 0.0011″; the search takes each such
instant, a few in 48 hours, as a seam, like a step of the time basis. And
near the Sun the pack bends a planet's light, by at most 1.7512″ outside the
Sun's disc and, from 1.1.0-rc.12, not at all behind it, so within a degree
of the Sun the search takes that deflection as a displacement of at most
1.8″, as it takes the node's jitter. The rate scan on the pack holds every
bound with its margin, bound over largest rate plus what its grid can miss
1.634 to 2.057 (`docs/evidence/1.1.0-rc.12-20261115/window/`). Through
1.1.0-rc.11 the pack bent light behind the disc too, Neptune's place moved
at 1.85 times its bound behind the Sun on 1920-08-04, and the search raised
its bounds there and compared single milliseconds within 0.01° of the Sun's
centre; from 1.1.0-rc.12 it does neither, and `src/window-de440.test.ts`
holds a window across each limb and the centre of a passage to natalChart.

In one thread, a 10-minute window takes about 2 ms, two hours about 20 ms and
a whole day about 0.23 s (medians, Node.js 22; `timing.json`). A window over a
node ingress takes from seconds to a few minutes, as the node is compared at
every millisecond of its flicker (1,950 s around the ingress of 2032-11-25:
77 s, 18,315 switches); an unresolved stretch costs a fraction of a second.
Within 1e-8° of the polar limit each passage of a sensitive RAMC adds about
20 s, and at 89.999999° a 48-hour window takes up to three minutes
(Alcabitius).

Other flags are `polar-fallback`, when a cell uses whole-sign houses in place
of Placidus or Koch, `bound-exceeded` and `node-unresolved`. Invalid input
throws `RangeError`, including a window outside `REFERENCE_SPAN` and a
latitude within 1e-6° of either pole, where the ascendant is undefined or
turns too fast for the search. A search that would evaluate more than two
million instants outside the unresolved intervals throws `WindowBudgetError`,
which is an `Error` and not a `RangeError`. The entry point carries the
ephemeris and is separate from the root entry point, so that the root does not
grow.

### Resolved instant inputs

`DateInput` values passed to the calculation APIs accept a valid `Date`, a finite
epoch-millisecond timestamp representable by JavaScript `Date`, or these ISO
string forms:

- `YYYY-MM-DD`, interpreted as midnight UTC using the proleptic Gregorian
  calendar. This convenience does not infer a birthplace's local midnight.
  As a birth (`BirthInput.utc`, `saturnReturn`'s birth in either form, and
  calc `chart()`'s `time`) a calendar date with no time is refused with a
  `RangeError` unless `timeKnown` is `false` (from 2.0.0; earlier releases
  read it as midnight UTC); elsewhere it still reads as midnight UTC. Write
  `YYYY-MM-DDT00:00:00Z` to ask for midnight UTC.
- `YYYY-MM-DDTHH:mm[:ss[.sss]]Z`, or the same date-time with an explicit
  `+HH:mm` or `-HH:mm` offset. Fractional seconds, when supplied, have one to
  three digits. ISO expanded years use a sign and six digits, such as
  `-000001-01-01T00:00:00Z`; years `0000` to `0099` are not shifted to 1900 to 1999.

Invalid calendar dates, rollovers such as February 30 or `24:00`, leap seconds,
unresolved local date-times, locale-specific strings, excessive fractional
precision, non-finite values, and other input types throw `RangeError` before
calculation. Existing `Date` values cannot reveal whether a caller previously
normalized an invalid date; pass the original string when validation is needed.
`Date` and numeric inputs retain JavaScript's millisecond resolution.

`Z`, `+00:00`, and `-00:00` identify the same UTC instant. Results normalize to
`Date` and do not retain the original offset or local-zone provenance; in
particular, [RFC 3339's `-00:00` convention](https://www.rfc-editor.org/rfc/rfc3339#section-4.3)
indicating an unknown local offset is not
preserved. Resolve daylight-saving gaps/folds and historical local-time rules
before calling these APIs. Accepted date syntax is not an accuracy guarantee
outside the documented reference coverage.

Every valid `Date` is accepted as input, but the ephemeris is evaluated only
inside `EPHEMERIS_SPAN`: Terrestrial Time from 0001-04-30T12:00 to
3998-09-03T12:00, J2000 ± 730,000 days, the years astronomy-engine tabulates.
Its source says of instants beyond them: "The target time is outside the year
range 0000..4000. Calculate it by crawling backward from 0000 or forward from
4000. FIXFIXFIX - This is super slow." rc.13 still evaluated them: a position
at year 30,000 took more than 20 s and put the Sun 29° off the ecliptic. Now
positions, and the charts, transits, synastry, progressions, declinations,
points, crossings and returns built on them, throw `RangeError` at once for
such an instant, with a message that names the span. The check is on
Terrestrial Time, and it covers the speed samples ±0.001 day around the
instant (±0.25 day for the true nodes), so an instant must lie six hours
inside. On the model ΔT clock every instant from 0001-05-01T00:00Z to
3998-09-02T00:00Z qualifies; a pinned `deltaT` moves TT and is checked as
given. On UTC input with the engine's ΔT the last instant `natalChart`
accepts is 3998-09-03T05:58:50.816Z, and the last calc computes is
2199-12-31T23:58:50.815Z (from 2.0.0-rc.3, on the continuous-UTC rule; up to
2.0.0-rc.2 they were 3998-09-03T02:01:41.309Z and
2199-12-31T23:57:53.752Z), measured to the millisecond on 2.0.0-rc.4's
build (`docs/evidence/2.0.0-rc.4-20261120/results/span-ends.json`; the same
on 2.0.0-rc.3's, `docs/evidence/2.0.0-rc.3-20261117/results/span-ends.json`);
they were not measured again for that candidate, nor for 3.0.0. astronomy-engine reports any other failure by throwing a string, which
reaches the caller as a `RangeError` whose `cause` is the original value.

Inside the span, results are computed but not verified: accuracy was compared
only within `REFERENCE_SPAN`, and it falls away from it. The Sun's ecliptic
latitude, which in reality stays within about 1.2″ of zero, comes out as
−9.9″ on 1000-06-01, +13.3″ on 3000-06-01 and −57.5″ on 3998-09-02.

Birth settings accept only a `houseSystem` from the thirteen above, a boolean
`timeKnown` and a `timeScale` (see Time). Omitting them defaults to `"whole"`,
`true` and `"utc"`; explicit `null` and other unsupported values throw
`RangeError`, including when coordinates are absent. `timeKnown: false` is
what lets a birth be given as a calendar date with no time; with the default
`true` such a date is refused (from 2.0.0). Latitude and longitude
must be supplied together as finite numbers within `[-90, 90]` and
`[-180, 180]` respectively. From 2.0.0-rc.3 a birth refuses these common
names for a field, in any letter case, with a `RangeError` that names the
field to use: `lat` (`latitude`); `lng`, `lon`, `long` (`longitude`);
`house`, `houses`, `hsys`, `housesystem` (`houseSystem`); `scale`,
`time_scale` (`timeScale`); `delta_t` (`deltaT`); `time_known`,
`unknownTime` (`timeKnown`). Up to 2.0.0-rc.2 they were ignored, so
`{ utc, lat, lng }` gave a chart with no angles and no error. Other unknown
keys, such as a database row's `id`, `name` or `timezone`, are still
ignored.

## Time

A chart reads the Earth's rotation (sidereal time, the angles) on UT1 and the
planets on Terrestrial Time (TT). `utc` is on UTC unless `timeScale` says
`"ut1"` or `"tt"`; any other value throws `RangeError`.

- From 1972 to 2027-10-02, TT = UTC + (TAI − UTC) + 32.184 s, with TAI − UTC
  from the IERS leap-second list of 2026-07-06 (it expires 2027-06-28; its
  last value is carried after that), and UT1 = UTC + (UT1 − UTC) from IERS:
  the EOP 20 C04 series in 1972, then `finals2000A.all` of 2026-09-24,
  observed then predicted. ΔT = TT − UT1 is then reported with
  `model: "iers-utc/1"`.
- Before 1972 the instant is read as UT1, and TT = UT1 +
  ΔT from the engine's model `zodiacs-deltat/1`: Stephenson, Morrison &
  Hohenkerk 2016 (CC BY 4.0) up to 1941, then USNO and IERS observations,
  Bulletin A's predictions and a damped extrapolation, with a 1-σ band.
- After that table, from 2.0.0-rc.3, UTC is read on the continuous-UTC rule:
  it runs on with no further leap second, TAI − UTC stays 37 s, so
  TT = UTC + 69.184 s exactly, and UT1 = TT − ΔT from the model; the chart
  reports `basis: "continuous-utc"` and UT1 − UTC with `source: "model"`. A
  UTC birth time after 2027-10-02 therefore gives TT = UTC + 69.184 s, and
  only UT1 rests on the extrapolated ΔT. Up to 2.0.0-rc.2 the instant was
  read there as UT1, UT1 − UTC taken as 0 within ±0.9 s, and TT = UT1 + ΔT,
  so TT − UTC drifted with the model (71.491 s in 2050; docs/time.md). A
  natal receipt of an after-table UTC birth names a conventions set that
  requires the feature `time-basis-continuous-utc`, which 1.1.0 and
  2.0.0-rc.2 refuse.
- `deltaT` (seconds) in a birth input pins ΔT; the chart reports
  `model: "pinned"`.

`chart.deltaT` is `{ seconds, sigma, model, table, tableDigest, segment }`, and
`chart.timeScale` says how the instant became UT1 and TT (`{ input, basis,
ut1MinusUtc, leapSeconds }`). `@zodiacs/engine/deltat` exports the model with
no dependencies. astronomy-engine keeps one ΔT for its whole module; every
engine call leaves the model installed, and code that calls astronomy-engine
directly should install it too: `SetDeltaTFunction(deltaT)`. Such code can
take the engine's clock and frame of date from `@zodiacs/engine/time`, which
loads no ephemeris ([time.md](time.md), *Without the ephemeris*).
Its `timeBands` turns a record's two bands, `deltaT.sigma` and
`timeScale.ut1MinusUtc.sigma`, into the 1-σ bands of the TT and the UT1 the
engine used: on UTC input from 1972-01-01 to 2027-10-02 without a pinned ΔT,
TT comes from the leap seconds (exactly to 2027-06-28, when the shipped list
expires; after it the list's last value is carried, with no band for a leap
second not yet announced), so its band is 0, and UT1 carries the band of
UT1 − UTC; after 2027-10-02, on the continuous-UTC rule (from 2.0.0-rc.3),
TT's band is still 0 and UT1 carries the ΔT model's; with a pin, TT is UT1 plus the pin and takes UT1's band
([time.md](time.md), *The time bands*).

`@zodiacs/engine/geo` reads wall times before 1970 on the tzdb 2026f history
with backzone (2025c's through 2.0.0-rc.2), shipped as 16 lazily imported
chunks: `prepareLocalTime(date, timeZone)` loads the one a zone needs, and a
wall time before 1970 throws until it has. America/Yellowknife is held at
tzdata 2025c's history by the owner's decision, because tzdata 2026f's
change to it has no NEWS entry; before 1970 its results equal 2.0.0-rc.2's,
but for the `tzdbVersion` they name, "2026f", the package's pinned release,
though the zone's data is 2025c's. From 1970 the host's Intl answers, and from
2.0.0-rc.3 (with 2025c added in 2.0.0-rc.6), near a span in which tzdata 2021a
or 2025c gives a different offset from 2026f, the engine asks the host for its
offset there and flags the result
`host-zone-data-differs` where it differs from 2026f's
([time.md](time.md), *Host time zone data*); the instant stays the
host's. A `longitude` reads a time in a
zone's local mean time era on the birthplace's own mean time; `calendar:
"julian"` takes an Old Style date, and `country` adds a note from the country's
Gregorian adoption. A wall time the clock showed twice takes its first pass,
or its second with `fold: "later"` (from 1.1.0-rc.6). Each resolution names the tzdb version (the host's where
its Intl answered, null when the runtime does not report one) and, where
there is one, the transition behind the offset with its cause (`dst`,
`legal-change` or `date-line`): the jump's in a gap or fold, or, where the
shipped history answered, the last change it records before the time. From
1970, outside a gap or fold, the transition is null.
[time.md](time.md) describes every field.

## Nutation

Longitudes, the sidereal time and the obliquity of date use the IAU 2000B
nutation (McCarthy & Luzum 2003; IERS Conventions 2003, chapter 5), all 77 of
its luni-solar terms and its two fixed planetary offsets, which the engine
evaluates itself (`src/nutation.ts`, transcribed from NOVAS C 3.1). Its Δψ and
Δε equal ERFA's `nut00b` within 1e-10″ at 101 instants from 1800 to 2200
(`src/nutation.test.ts`). astronomy-engine's vectors on the J2000 mean equator
are turned to the ecliptic of date with astronomy-engine's own IAU 2006
precession (`src/frame.ts`) and that nutation. Measured against ERFA's IAU
2006/2000A chain applied to the same vectors at 4,001 instants from 1800 to
2200, that rotation puts a longitude at most 0.003691″ off, and the ascendant
and midheaven at latitudes within 60° at most 0.006284″ and 0.003358″ off; with
astronomy-engine's five-term nutation, used until this change, they were up to
0.2520″, 0.8235″ and 0.2457″ off
(`docs/evidence/nutation-2026-09-29/results/erfa-frame.json`). The equation of
the equinoxes adds the two largest IAU 2000 complementary terms (IERS
Conventions 2010, table 5.2e). The opt-in entries use the same precession,
nutation and sidereal time: `@zodiacs/engine/calc` for its true-of-date
frames and its topocentric observer, `@zodiacs/engine/window` for the angles,
and `@zodiacs/engine/sky` for its apparent places and the observer's
sidereal angle.

## Accuracy and licensing

From 3.0.0 the positions come from the MIT-licensed `astronomy-engine` by
default, and after `useDe440()` from a sealed pack refitted from the Jet
Propulsion Laboratory's DE440 planetary and lunar ephemeris (Park, Folkner,
Williams and Boggs 2021), which [NOTICE](../NOTICE) credits and cites; the pack
is Zodiacs.org's work, and JPL has not reviewed or endorsed it. From
1.1.0-rc.9 to 2.1.0 the pack was the default. Outside the pack's years, and
for what its reduction does not give, the ephemeris is astronomy-engine.
Chiron, Ceres, Pallas, Juno and Vesta come from tables fitted to NASA JPL
Horizons (*Minor bodies*). Tests compare modern and historical positions
with public JPL Horizons vectors and exercise astronomical and geometric
invariants. See [LICENSING.md](../LICENSING.md) for the full provenance audit
and the explicit Swiss Ephemeris exclusion.

The package's licence expression is `MIT AND CC-BY-4.0`: the code is MIT
([LICENSE](../LICENSE)), and the 32 values of Stephenson, Morrison & Hohenkerk's
Table S15 in the package's ΔT module (`@zodiacs/engine/deltat`, which the build
places in a shared chunk under `dist/` that `dist/deltat.js` re-exports; up
to 2.1.0 the build also copied them into `dist/core.js`) are CC BY 4.0,
attributed in [NOTICE](../NOTICE).

The npm package contains no place database. It carries the DE440 pack
(2,489,664 bytes, from 3.0.0 in `dist/de440-pack.js` alone), the five
minor-body tables (from 3.0.0, 170,000 characters of base64 in
`dist/minor-bodies.js`), tzdb 2026f's zone histories before 1970
(America/Yellowknife's from tzdb 2025c), a table of where tzdb 2021a's and
2025c's offsets from 1970 differ from 2026f's, the IERS leap-second list, an
IERS UT1 − UTC table, a table of Gregorian adoption dates from public-domain
sources, 22
catalogue values for the stars of the Vedic ayanamsas, and the IAU 2000B
nutation series from NOVAS C 3.1, a US Government work; [NOTICE](../NOTICE)
records their sources and the GeoNames attribution, and downstream users
should retain it. [LICENSING.md](../LICENSING.md) gives the terms of each.
From 3.0.0 the package also carries two documents,
`skills/zodiacs-compute/SKILL.md` and `docs/calc.md`.

## Bundle size in a web page

**3.0.0.** Measured on 27 November 2026 on 3.0.0's build, with esbuild
0.27.7 (the version the build runs) bundling for a browser and minifying,
and gzip at level 9 with the zlib of Node 22.22.2 from nodejs.org (a Node
linked to another zlib gives other gzipped sizes: Homebrew's Node 26.4.0,
with the system's zlib 1.2.12, gives 36,213 for the first bundle), through
`scripts/dist-purity.mjs`, which
`scripts/ratchet.mjs` and `scripts/verify-dist-purity.mjs` also use
([evidence/3.0.0-readme-20261126/](evidence/3.0.0-readme-20261126/)). Only
esbuild was run on 3.0.0, and load times in a browser were not measured.

| An application that imports | Minified, bytes | Gzipped, bytes |
| --- | ---: | ---: |
| `natalChart` from `@zodiacs/engine` (astronomy-engine, the default) | 79,787 | 36,624 |
| `natalChart`, and `useDe440` from `@zodiacs/engine/de440/pack` | 3,419,715 | 2,402,512 |
| the whole of `@zodiacs/engine/de440/pack` | 3,342,559 | 2,367,563 |

`@zodiacs/engine/core` re-exports the root and bundles to the same bytes.
The first bundle holds no DE440 pack: `scripts/verify-dist-purity.mjs` checks
that it has no run of 1,000 base64 characters or more and holds it at
40,000 bytes gzipped or less, and `budgets.json` at 39,900. The pack arrives
only with `@zodiacs/engine/de440/pack`. To keep a small first script and
load the pack when it is needed, import that entry on demand:

```js
button.addEventListener("click", async () => {
  const { useDe440 } = await import("@zodiacs/engine/de440/pack");
  useDe440();
  show(natalChart(birth));
});
```

That split was not measured on 3.0.0. *Minor bodies* gives what
`@zodiacs/engine/minor-bodies` adds.

**Up to 2.1.0**, when the root carried the pack and `@zodiacs/engine/core`
was a copy of the root's code without it, as measured on 17 November 2026
with esbuild 0.28.2, Rollup 4.67.4, Vite 8.3.5 and webpack 5.112.2, each in
production mode and minified, on 2.0.0-rc.3's archive; brotli is quality 11
(Node 22.22.2's zlib). The programs and the method are in
`tools/bundle-weight/` and `docs/evidence/bundle-weight-20261117/`; every
number here is in
`docs/evidence/2.0.0-rc.3-20261117/results/bundle-weight/results.json`. Load
times in a browser were not measured.

- **The root entry.** A page that imports `natalChart` from
  `@zodiacs/engine` carries the shipped DE440 pack: 3,416,191 to 3,418,817
  bytes of script under the four bundlers (about 3.42 MB), 2,279,842 to
  2,281,947 bytes with brotli (about 2.28 MB).
  `setDefaultEphemeris("astronomy-engine")` does not make it smaller: the
  pack stays in the bundle (3,416,351 to 3,418,978 bytes).
- **`@zodiacs/engine/core`** exports the root's names and computes on
  astronomy-engine, without the pack. The same page is then 77,042 to 80,192
  bytes (about 77 to 80 KB), 28,800 to 30,554 bytes with brotli (about
  29 to 31 KB). Its positions are less exact: on the conformance suite's 240
  position tests (within 1″ of JPL's DE441), 48 pass, against 240 for the
  root on the pack. Both figures are the root's in `conformance/RESULTS.md`:
  the 48 from its run after `setDefaultEphemeris("astronomy-engine")`, which
  the package's smoke test checks the core entry matches, test for test.
  Every chart from it names astronomy-engine as its ephemeris, as the root's
  does after `setDefaultEphemeris("astronomy-engine")`, and equals that
  chart. The entry
  is a copy of the root's code with its own settings: `setDefaultEphemeris`
  in one entry does not change the other, an aspect policy made by one
  entry's `createAspectPolicy` is refused by the other's, and a page that
  imports both carries both.
  `setDefaultEphemeris("de440")` in it still computes on astronomy-engine and
  flags each result `"de440-unavailable"`; for DE440 positions, import the
  root, or supply a pack through `@zodiacs/engine/de440` and the core entry's
  `withEphemeris`.
- **Loading the root when it is needed.** To keep DE440 positions and a
  small first script, import the root on demand:

  ```js
  button.addEventListener("click", async () => {
    const { natalChart } = await import("@zodiacs/engine");
    show(natalChart(birth));
  });
  ```

  All four bundlers put the pack in a file of its own: the page's first
  script is 745 to 2,534 bytes, and the pack arrives on the click, in one
  file of 3,415,737 to 3,446,051 bytes. The first chart waits for that file.

## Runtimes and module formats

The package runs in browsers through a bundler, and in Node.js 20.19.0 or a
later 20.x, or 22.12.0 or later (`"engines": { "node": "^20.19.0 || >=22.12.0" }`;
up to 2.1.0 the lower bound of the 22 line was 22.7.0). Node.js 20 reached
its end of life on 2026-04-30: the package is still tested there, but a
minor release may drop it ([versioning.md](versioning.md), *Runtimes*).

It is ES modules only, with no CommonJS build. From 3.0.0 `require()` of
`@zodiacs/engine` or of any of its entry points loads the module `import`
loads, through Node's require(esm), which runs unflagged from 20.19.0 and
22.12.0; the package has no `"require"` condition and no stub. Up to 2.1.0
`require()` threw an `Error` with code `ERR_ZODIACS_ESM_ONLY`. On 26 November
2026 a CommonJS file that requires the root, `./de440/pack` and `./calc`
from an installed copy of 3.0.0's build ran on Node 20.19.0, 22.12.0,
24.13.0 and 26.4.0 (macOS, arm64) and got the modules `import()` gives; Node
22.12.0 printed one `ExperimentalWarning` ("Support for loading ES Module in
require() is an experimental feature and might change at any time") and the
others printed nothing
([evidence/3.0.0-readme-20261126/](evidence/3.0.0-readme-20261126/)). In CI, `scripts/verify-packed-consumer.mjs` requires every entry point of
the installed archive on Node 20.19.0, 22.12.0, 22 and 24.

In TypeScript, an ES module project type-checks the package; a CommonJS
project needs `"module": "nodenext"`, which allows `require()` of an ES
module from TypeScript 5.8, or `"node20"`, from 5.9. With `"node16"` or
`"node18"` a CommonJS file cannot import it (errors TS1471 and TS1479);
checked with TypeScript 5.9.3, the repository's
([evidence/3.0.0-readme-20261126/](evidence/3.0.0-readme-20261126/)).

Its dependency, astronomy-engine 2.1.19, ships ES modules in a package that does
not declare `"type": "module"`. Earlier Node versions load that file as
CommonJS, so a plain Node import of this package fails there with "Named export
'Body' not found"; it did on 18.20.8, 20.18.3, 21.7.3 and 22.6.0. Node 22.7.0
loads it with a harmless `MODULE_TYPELESS_PACKAGE_JSON` warning, which 22.22.2
no longer prints. Bundlers resolve the dependency's `import` condition
themselves and are not affected.

In the six-runtime conformance check on 2.0.0
(`docs/evidence/runtime-conformance-2.0.0-20261121/`, suite 0.3.0), all 569
supported verdicts on both the root and `@zodiacs/engine/core` agreed with
Node 22.22.2 in Bun 1.4.4, Deno 2.9.6, Chromium 156.0.8078.4, Firefox 157.0
and WebKit 27.2 (with 71 unsupported vectors: 1 leap-second instant, 30
stations and 40 lunations). Outputs are not identical to the last bit across
all runtimes (on the root, 458 of 569 were bit-identical to Node in Bun, Deno,
Chromium and WebKit, and 569 of 569 in Firefox; on core, 468 in Bun and
WebKit, 485 in Deno and Chromium, and 540 in Firefox), and synthetic receipt
digests differ from Node's where outputs differ. That check has not been run
on 3.0.0.

## Internal site entry points

`@zodiacs/engine/internal` and `@zodiacs/engine/internal/math` are private
compatibility boundaries for Zodiacs.org. They let the site consume the exact
package implementation while keeping its scanner-oriented functions and lazy
bundle boundary intact. They are not covered by semantic-versioning guarantees;
third-party code must use the documented entry points: the root, `/calc`,
`/geo`, `/houses`, `/sky`, `/techniques`, `/timing`, `/vedic`, `/window`,
`/receipt`, `/conventions`, `/crossings`, `/deltat`, `/time`, `/lite`,
`/core`, `/de440`, `/de440/pack`, `/minor-bodies` and `/relocation`.

## GeoNames request recovery

The optional geo client shares in-flight requests and keeps validated
index/shards. A rejected fetch, unsuccessful HTTP response or JSON parsing
failure is returned to current callers with its original rejection reason. A
later explicit preload/search call may retry the failed resource. There is no
automatic retry loop, backoff or per-caller cancellation API. A custom fetch may
bind its own abort signal; the client does not reset that signal.

Parseable JSON must match the compact v1 asset format: index string tables and
`0`/`a` to `z` shard keys, with eight-field city rows containing valid table indices,
integer coordinates in hundredths of a degree (including ±90°/±180°), and
nonnegative integer populations. An invalid index or shard rejects with
`TypeError("Invalid GeoNames index data.")` or
`TypeError("Invalid GeoNames shard data.")` and is evicted for a later explicit
retry. The entire requested shard is checked before returning any results;
other successful caches remain available. Empty region/country labels and
Unicode names are retained. Timezone identifiers are checked as nonempty strings,
without requiring support in the current host's timezone database. Validation
does not authenticate place facts, check that the advertised count equals all
shards, or refresh a previously valid index when a shard changes independently.
In-range indices in a shard from another dataset generation can silently select
the wrong cached country or timezone; this v1 format has no content or generation
identity to detect that mismatch. Serve matching index/shards together.
`preload()` returns metadata snapshots: its arrays do not expose mutable cache
state.

These checks apply to parsed JSON data. A custom fetch implementation is trusted
code, not a sandbox: accessors or iterators it supplies in non-JSON objects may
execute during validation.

## Draft natal receipts and local portability

The optional `@zodiacs/engine/receipt` entry point is a Zodiacs draft for one
natal-chart envelope. It preserves full numerical precision and separates a
requested house system from the actual computed system. It does not calculate
an ephemeris, fetch an imported URL, execute extensions, save a profile or change
account sync v1. A valid envelope is a structurally checked claim, not an
attestation that its positions or provenance are authentic.

```ts
import { natalChart } from "@zodiacs/engine";
import {
  createNatalEnvelope,
  serializeNatalEnvelope,
  parseNatalEnvelope,
  natalReplayInput,
  redactNatalEnvelope
} from "@zodiacs/engine/receipt";

const chart = natalChart({
  utc: "2001-12-21T09:00:00Z",
  latitude: 78.2232,
  longitude: 15.6267,
  houseSystem: "placidus"
});
const encoded = serializeNatalEnvelope(createNatalEnvelope(chart));
const decoded = parseNatalEnvelope(encoded);
if (decoded.ok) {
  // Replay still requests Placidus even though this result used whole-sign.
  const replay = natalChart(natalReplayInput(decoded.envelope));
  console.log(replay.houses?.system);
  console.log(redactNatalEnvelope(decoded.envelope));
}
```

Capture original time-resolution and package/runtime facts while they are
available. Unknown birth time does not establish a noon convention: an explicit
08:30 reference remains 08:30, while unavailable historical context remains
unavailable. Imported package hashes and version strings are untrusted claims.
Pass the original validated ISO string as `sourceInstant` when available;
normalization alone cannot recover its original offset spelling. Captured local
resolution is checked arithmetically, without consulting the current timezone
database or authenticating the historical claim.

Receipts from 0.1.1-rc.8 on name the ephemeris that computed them, as
`receipt.engine.ephemeris` (`{ name: "astronomy-engine", version: "2.1.19" }`,
exported as `EPHEMERIS`); the dependency is pinned to that exact version, and
a current receipt without it is refused. Their conventions say what the
positions are corrected for (`aberrated-geocentric-ecliptic-of-date;no-deflection`)
and that the Moon has neither correction. Receipts from rc.3 to rc.7 are still
read, each under the conventions its engine recorded, and a set is accepted
only from the engine versions that wrote it.

The time-basis sets, written from 0.1.1-rc.15 on, also record the instant's
scale (`receipt.timeScale`) and its time basis (`result.timeScale`), and a
local resolution records the calendar, the tzdb version and form, the clock,
the transition behind the offset and any birthplace mean time, each checked
against the offsets and flags. The set written from 0.1.1-rc.16 to 1.0.0
also names the nutation, the engine's IAU 2000B (`nutation`), and takes the
Moon from astronomy-engine's geocentric series turned by the engine's frame
(`moonPosition`); rc.15's set, which does not name the nutation, stays
readable. Receipts under the rc.8 set (rc.8 to rc.14), which read the instant
as UT1, stay readable and replay as UTC requests (see docs/time.md). A
receipt's engine, ephemeris and package versions must be SemVer 2.0.0
versions. The codec accepts an earlier set only under the versions that wrote
it, rc.15's under 0.1.1-rc.15 alone, and compares the engine's version in
SemVer order with the release that brought each set and each house system: a
receipt names the engine that computed its chart, so rc.16's set and the
current one are accepted from 0.1.1-rc.16 on, and one that names a version
before it, such as 0.1.1-rc.15.1 or 0.1.1-beta, is refused.

The current set, written from 1.1.0-rc.1 on, is rc.16's with
`conventionIds`, and its receipts list, as `receipt.conventionIds`, every id in
the syntax of the Zodiacs conventions registry
([zodiacs.org/developers/conventions](https://zodiacs.org/developers/conventions/))
that the receipt and its result name, in code-unit order, each once: each
conventions and coverage field's key and value (`zodiac:tropical`), the
requested and actual house systems (`house:placidus`), why there are no
houses, each flag, the reference, the instant's scale (`time-scale:utc`), the
ephemeris (`ephemeris:astronomy-engine@2.1.19`), and the result's ΔT model and
segment, time basis and source of UT1 − UTC (`time-basis:iers`). The codec
refuses ids that differ from those the envelope's fields name. Its envelopes
require the feature `convention-ids`, so an earlier engine refuses them as
`unsupported_feature` (docs/versioning.md). `@zodiacs/engine/conventions`
exports the rule as `natalConventionIds(envelope)`, which also names a 1.0.0
envelope's ids, with `conventionId`, `parseConventionId` (the value is
everything after the first colon) and `conventionAddress`, an id's address on
the registry's page; each throws a `RangeError` for a malformed id.

`natalReplayInput` recovers the recorded request. It does not select or install
the original engine. Recalculation with another engine, ephemeris dependency or
runtime may differ; verify trusted artifact identity and runtime provenance
before claiming reproducible results. A matching imported version label alone
is insufficient. Displaying the stored result does not require recalculation.

The redacted diagnostic uses fixed fields; it does not copy birth details,
numerical positions, arbitrary metadata, extensions, raw parser errors or
stable hashes. Redacted does not mean anonymous.

Imports are limited to one chart and 64 KiB of UTF-8 JSON, with bounded depth,
node count and data arrays. Unknown required features or schema versions are
rejected explicitly. Optional data belongs in bounded extensions and is never
executed or rendered by this codec. Keep encrypted account payloads and legacy
positions-only links in their existing formats until an explicit adapter and
safe downgrade policy are reviewed. Do not infer a legacy user's requested
house system from a stored fallback result.

## Archives and the archive-binding check

From a source checkout, run `npm ci` and `npm run build`, then
`npm pack --ignore-scripts`. Test the packed file in a clean consumer using
`npm run consumer:smoke -- /absolute/path/to/zodiacs-engine-<version>.tgz`.
The smoke check
downloads the artifact's public dependencies and TypeScript 5.9.3; its output
records the artifact hash and runtime, and it removes its temporary consumer
directory, which must have no `node_modules` above it (set `TMPDIR` if
needed). A carried archive is published only by the owner via the Release
workflow.

`artifacts/archives.json` records every carried archive: its digest, size, file
count and the commit it was packed from. On the history it is given, CI checks
from git objects alone, never the working tree, that in every commit:
`artifacts/`, where present, is a real directory holding only archives,
receipts, the manifest and its README, as regular files, and no two of its
names, nor another top-level name and `artifacts`, differ only in case; each
archive and receipt holds only its recorded bytes, the one exception, pinned in
the check, being rc.11's first packing in commit `00bdae7`; and the manifest
only ever gains entries. Every recorded version, and `package.json`'s at HEAD,
must be a strict semantic version, with no `v` prefix and no build metadata,
and no two carried versions may be equal as npm compares them. It also checks
that nothing committed under `artifacts/` has been removed; that each archive's
packed `package.json`, README, CHANGELOG and licence files match its source
commit's byte for byte, and that it was committed by that commit or a child of
it; and, once the current version's archive is carried, that a clean worktree
of HEAD rebuilds it byte for byte (`--rebuild-all` also rebuilds every archive
from its source commit). Each rebuild installs that commit's locked
dependencies afresh with `npm ci` and takes nothing from the checkout's
`node_modules`. It cannot detect history rewritten before CI sees it, and it
needs merge commits: a squash or rebase merge drops the source commits it
checks against, and the check then fails.

## Release history before 3.0.0

These paragraphs led the README up to 2.1.0. They describe the releases they
name, in the present tense those releases were written in;
[CHANGELOG.md](../CHANGELOG.md) has each release's changes.

**2.1.0-rc.1** adds `searchStations()` and `searchLunations()` to
`@zodiacs/engine/calc`. They find planetary reversals and lunar phases in TT
windows. Each event gives its ephemeris, fallback flags, timing estimate and
clock bands. Existing `events()` calls keep their signature and results.
[Search windows, budgets and measured coverage](calc.md#station-and-lunation-search)

**2.0.0**, a major release: 2.0.0-rc.6 with the version changed
(CHANGELOG.md). Callers moving from 1.1.0 should read
[migrating-to-2.md](migrating-to-2.md). Over 1.1.0 (through
candidates 2.0.0-rc.1 to 2.0.0-rc.6), it refuses a birth given as a calendar
date with no time unless `timeKnown` is `false` (*Resolved instant
inputs*); refuses common near-miss names for a birth field, such as `lat`,
`lng`, `houses` and `scale`, which were ignored (*Resolved instant inputs*);
reads UTC after the IERS UT1 table, which ends on 2027-10-02, on the
continuous-UTC rule, TT = UTC + 69.184 s (*Time*); reads wall times before
1970 on tzdata 2026f's zone histories, America/Yellowknife held at tzdata
2025c by the owner's decision; flags a wall time where the device's time zone
data differs from tzdata 2026f (`host-zone-data-differs`, probing both
tzdata 2021a and 2025c baselines across 705 spans in 77 names), flags a chart
whose angles are inside the polar circle (`polar-angles`), flags a local date
that a calendar changeover may have skipped when given with no country
(`calendar-unknown`, [time.md](time.md)), and gives each
`positions()` row the flags `natalChart()` gives at the same instant; adds
`@zodiacs/engine/core`, the root's functions without the DE440 pack (*Bundle
size in a web page*), and adds Julian Day Numbers and local mean time from a
longitude to `@zodiacs/engine/geo`; throws `ERR_ZODIACS_ESM_ONLY` on
`require()` of any entry point; and throws `RangeError` for an unknown body
name on every source including root crossing searches. Nothing deprecated is
removed.

**1.1.0**, the release before it, a minor release: 1.1.0-rc.13 with the
version changed (CHANGELOG.md). It ships a sealed
pack of JPL's DE440 for 1790 to 2210 and computes on it by default: a plain
`natalChart`, `positions`, `calc` or `birthWindow` call, with nothing opened
or supplied, takes the Sun, the Moon, the planets and the true node from the
pack, and the result names it (`chart.ephemeris`). On that default the Sun,
the Moon and the planets are within 1″ of JPL Horizons (DE441) at all 240
position vectors of the repository's conformance suite, 24 instants from 1851
to 2148, the largest difference 0.0127″ (`src/de440-default.test.ts`); on
astronomy-engine, which every release through 1.1.0-rc.7 computed on, 48 of
the 240 are. **Positions change against those releases**, by the difference
between the two ephemerides. At one instant a day (noon TT) from 1800 to
2199 the largest is 29.19″ of ecliptic longitude for the Sun, the Moon and
the planets (Pluto, on 2199-12-31) and 32.64″ for the true node
(CHANGELOG.md has each body's). That is the largest at those instants, not a
limit: near the Sun a planet moves more, because the pack bends its light by
the Sun and astronomy-engine does not (at most 1.7512″, at the Sun's limb). From
1.1.0-rc.12 the pack bends no light from a planet behind the Sun's disc, as
NASA JPL's Horizons system does not, a convention this package follows
from Horizons and credits to NASA JPL (`NOTICE`): at every passage behind the disc from 1800 to 2199
(393 passages, 3,490 instants inside the disc) the pack's place is within
0.0023″ of Horizons's, taken relative to the Sun, where the formula of
1.1.0-rc.10 and rc.11, which bent the light there too, is up to 333.48″ from it
(Mercury; reduced from `de440.bsp`)
([de440.md](de440.md), *Behind the Sun's disc*;
`docs/evidence/1.1.0-rc.12-20261115/near-sun/`).
**No fallback is silent**: outside 1790-01-02 to 2209-12-31, or if the pack
cannot be opened, the engine computes on astronomy-engine, and the result
says so with a flag (`"outside-de440-span"`, `"de440-unavailable"`) and by
naming astronomy-engine as its ephemeris. A function that returns a bare
value (a `Date`, a number, a list) cannot carry that label, so it has a
labelled form beside it: `searchLongitudeCrossings` for
`findLongitudeCrossings`, and from 1.1.0-rc.11 `solarReturnInstantDetailed`,
`mostRecentSolarReturnInstantDetailed`, `lunarReturnInstantDetailed` and
`moonSignsBetweenDetailed` in `@zodiacs/engine/techniques`, which return
`{ value, ephemeris, flags }` ([de440.md](de440.md)). From
1.1.0-rc.12 `chartPoints` and `chartDeclinations` carry their chart's
`ephemeris` and fallback `flags` too, given a birth or a chart.
`setDefaultEphemeris("astronomy-engine")` gives earlier releases' positions
everywhere, named and not flagged. From 1.1.0-rc.10 `@zodiacs/engine/calc`
(`calc`, `chart`, `events`) and `birthWindow` compute on the pack too, so
they agree with `natalChart`; what `calc()` gives beyond the apparent
geocentric place (other centers and corrections, the Earth) and the sky
entry's rising and setting still compute on astronomy-engine whatever the
default, so none is a fallback: a calc receipt names astronomy-engine, and
the sky entry's results name no ephemeris ([de440.md](de440.md)). The pack makes the package about four times larger unpacked
(4,581,449 bytes against 1.1.0-rc.7's 1,152,017), and an application
that bundles the root entry bundles the pack's 3,319,552 characters (see
[de440.md](de440.md) and CHANGELOG.md). 1.1.0-rc.9 was
1.1.0's first draft, superseded before review; 1.1.0-rc.10,
1.1.0-rc.11 and 1.1.0-rc.12 were drafts on the same pull request, reviewed
and replaced, and 1.1.0 is 1.1.0-rc.13 with
the version changed;
1.1.0-rc.8 was a draft
that shipped the pack behind `withEphemeris` only, withdrawn, and its
number is not used again. From 1.1.0-rc.7 the error limits
`@zodiacs/engine/calc` quotes for geocentric
positions come from DE440 on every day from 1800 through 2199 (CHANGELOG.md).
From 1.1.0-rc.6 a birth in an hour the clock showed twice can take the
later pass (`fold: "later"` in `@zodiacs/engine/geo`; see
[time.md](time.md)).
1.1.0-rc.4 and 1.1.0-rc.5 were drafts that were not merged (CHANGELOG.md).
1.1.0-rc.3 added
`@zodiacs/engine/de440`, positions from JPL's DE440 through a pack the caller
supplies, which the root's `withEphemeris` puts in place of the default
source; with `@zodiacs/engine/de440/pack` and 2.0.0-rc.3's
`@zodiacs/engine/core` there are eighteen public entry points (see
[de440.md](de440.md)). Over
1.0.0, natal receipts name their conventions as ids of the Zodiacs
conventions registry, which a new entry, `@zodiacs/engine/conventions`,
gives (from 1.1.0-rc.1; see *Draft natal receipts*). 1.1.0-rc.2 added two
entries that load no ephemeris, `@zodiacs/engine/time` and
`@zodiacs/engine/lite`; time bands in
`@zodiacs/engine/calc`; how far the birth time can move before each varga
sign changes; and corrections of statements that said more than their
evidence (CHANGELOG.md).

`artifacts/zodiacs-engine-2.0.0.tgz` in the repository, with its SHA-256
receipt, is this release's exact archive (`artifacts/README.md` records its
publication status). 1.1.0 is the previous release; 1.0.0, npm's `latest`
before 1.1.0, has no `./conventions`, `./time`, `./lite`, `./de440` or DE440
pack, computes on astronomy-engine and writes no ids.

The Release workflow publishes the archive carried in `artifacts/` as it is,
with provenance (CONTRIBUTING.md, *Releases*). Before 1.0.0 npm carried
0.1.1-rc.14 to 0.1.1-rc.16. 0.1.1-rc.17, 1.0.0-rc.1 and 1.0.0-rc.2 were never
published, so a caller moving from npm reads their CHANGELOG entries,
1.0.0-rc.1's *Migration* first, and a caller on 0.1.1-rc.15, npm's `latest`
until 1.0.0, reads 0.1.1-rc.16's too.

1.0.0-rc.1 settled the API for 1.0.0. Before the promise was made, three
reviews read every public declaration of the twelve entry points; it acted on
what they found, recorded the result in `api/`, which CI checks, and lists
every breaking change, deprecation and experimental part in CHANGELOG.md with
what a caller does about it. `@zodiacs/engine/calc` now computes a caller's
ayanamsa carried by precession from any epoch in `EPHEMERIS_SPAN`, where rc.17
refused one outside 1800 to 2200. Where both compute a value, it is rc.17's,
to the bit, in a comparison of 6,411 calls across the twelve entry points.
rc.17 added the sidereal zodiac to `@zodiacs/engine/calc`: its four
functions take an ayanamsa of `@zodiacs/engine/vedic`, or a caller's own,
and, with every other default, give the Vedic entry's sidereal longitudes to
the bit; their bounds add the ayanamsa's (see Uniform calculation API). rc.16
brought five opt-in entry points onto rc.15:
`@zodiacs/engine/calc`, one calculation API over eight frames, four centers
and three corrections, with speeds, bounds and receipts; `/window`, birth-time
window partitions; `/techniques`, returns, composite and Davison charts, the
void-of-course Moon, aspect patterns, dignities and Moon signs; `/houses`,
house positions of bodies with latitude, co-ascendants and cusp speeds; and
`/sky`, rise, set, transit and planetary hours. `@zodiacs/engine/timing`
gained planetary returns. The root imports none of them. rc.16 also made the
nutation the full IAU 2000B series, which the engine evaluates itself (see
Nutation): every longitude moved from rc.15's by the change in Δψ, up to
0.2701″ from 1800 to 2200, and the angles and cusps by the change in the
sidereal time and the true obliquity, up to 0.8003″ over 9,697 synthetic
charts at places up to 60.17° N, and more toward the polar circle. Receipts
gained a conventions set that names the nutation; rc.15's receipts stay
readable. As in rc.15, a chart's instant is read on a time basis: from 1972
to 2027-10-02 as UTC, with TT from the leap seconds and UT1 from IERS
UT1 − UTC, and otherwise as UT1 with the ΔT model, or on UT1 or TT when
`timeScale` says so (see Time); from 2.0.0-rc.3, a UTC instant after that
IERS table is read on the continuous-UTC rule instead, TT = UTC + 69.184 s
with UT1 from the ΔT model. From 1.1.0-rc.9 the ephemeris is the shipped
DE440 pack inside its years and astronomy-engine 2.1.19 elsewhere; where this
document speaks of the ephemeris's accuracy or of its error limits without
naming DE440, it speaks of astronomy-engine, the fallback and the ephemeris
of what the pack does not give. See CHANGELOG.md for the release history and
`docs/evidence/2.0.0-rc.4-20261120/` for 2.0.0-rc.4's checks (this candidate's package, archive-binding and packed-consumer gates run in CI)
(2.0.0-rc.3's are in `docs/evidence/2.0.0-rc.3-20261117/`, 2.0.0-rc.2's in `docs/evidence/2.0.0-rc.2-20261116/`, 2.0.0-rc.1's in `docs/evidence/2.0.0-rc.1-20261116/`, 1.1.0's in `docs/evidence/1.1.0-20261116/`, 1.1.0-rc.13's in `docs/evidence/1.1.0-rc.13-20261115/`, 1.1.0-rc.12's in
`docs/evidence/1.1.0-rc.12-20261115/`, 1.1.0-rc.11's and 1.1.0-rc.10's in
their own dated folders there, 1.1.0-rc.9's, its superseded draft's, are in
`docs/evidence/1.1.0-rc.9-20261114/`)
(1.1.0-rc.3's are in `docs/evidence/de440-20261110/`, 1.1.0-rc.2's in
`docs/evidence/1.1.0-rc.2-20261102/`, 1.1.0-rc.1's in
`docs/evidence/1.1.0-rc.1-20261026/`, 1.0.0's in
`docs/evidence/1.0.0-20261011/`, 1.0.0-rc.2's in
`docs/evidence/1.0.0-rc.2-20261006/`, 1.0.0-rc.1's in
`docs/evidence/1.0.0-rc.1-20261006/`, rc.17's in
`docs/evidence/rc17-20261005/`). Site adoption is reviewed separately.
