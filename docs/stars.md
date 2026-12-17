# Fixed stars: `@zodiacs/engine/stars`

An opt-in entry point, from `3.2.0-dev.stars.0`: a catalogue of fixed stars,
their places at an instant, their contacts with a chart's points, and their
parans with a chart's bodies at a latitude. The root imports nothing of it
(`npm run exports:smoke` checks that), and it imports neither the DE440 files
nor the root's ephemeris.

```ts
import { natalChart, transits } from "@zodiacs/engine";
import {
  fixedStarPosition,
  fixedStarParans,
  natalFixedStarConjunctions,
  transitFixedStarConjunctions
} from "@zodiacs/engine/stars";

// A synthetic birth.
const chart = natalChart({ utc: "1987-09-14T06:42:00Z", latitude: 41.25, longitude: 12.5 });

fixedStarPosition("Regulus", "2026-12-14T00:00:00Z"); // { lon, lat, ra, dec, sign, degree, ephemeris, flags, ... }
natalFixedStarConjunctions(chart).contacts; // conjunctions and parallels with the chart's bodies and angles
transitFixedStarConjunctions(transits(chart, "2026-12-14T00:00:00Z")).contacts; // the moving bodies at that instant
fixedStarParans(chart).parans; // at the chart's latitude
```

## The catalogue

`fixedStars()` gives 411 entries: the 410 stars of the Hipparcos new
reduction (F. van Leeuwen 2007, VizieR I/311) that the IAU Working Group on
Star Names has named, in code-unit order of name, then the Galactic Center
(Sgr A*). Each has its IAU name, its Bayer or Flamsteed designation in the
catalogue's form (`"alf Leo"`), its Hipparcos number and V magnitude (null
for the Galactic Center), and its ICRS position at epoch J2000.0 with its
proper motion, parallax and radial velocity. `findFixedStar` finds an entry by
name (`"Regulus"`), designation (`"alf Leo"`, or `"alpha Leo"`) or Hipparcos
number (`"HIP 49669"`), case and runs of spaces ignored.

The rows are ported by `scripts/stars/port-catalogue.mjs` from Ephemera's
`data/stars_data.cpp` (MIT), which built them from the Hipparcos new
reduction, SIMBAD's radial velocities and the IAU names; the Galactic
Center's position is M. J. Reid and A. Brunthaler's (2004) and its proper
motion theirs of 2020. `FIXED_STARS_CATALOGUE` names the sources, the file the
rows came from with its commit and SHA-256, and `digest`, the SHA-256 of the
rows, which every receipt records. `NOTICE` carries the acknowledgements and
`LICENSING.md`, *Fixed stars*, the terms and the questions they leave open.

## Places

`fixedStarPosition(star, date, { timeScale, place })` gives a star's place:
`date` read on UTC by default, or on UT1 or TT as `timeScale` says;
`place` `"apparent"` (the default) or `"astrometric"`. `fixedStarPositions`
gives several at one instant, every entry by default, and
`fixedStarPositionsDetailed` the same list as `value` with its source, flags
and a receipt.

The apparent place is reduced from the catalogue's J2000.0 astrometry
(`src/stars/place.ts`):

1. space motion along a straight line from J2000.0 to the instant, proper
   motion and, where there is a parallax, radial velocity, with TT taken as
   TDB;
2. annual parallax, from the Earth's barycentric position;
3. the Sun's light deflection (ERFA's `eraLdsun`);
4. annual aberration, relativistic, with the Earth's barycentric velocity
   (ERFA's `eraAb`);
5. the frame bias from the ICRS to the mean equator and equinox of J2000.0,
   to first order, then the engine's IAU 2006 precession and IAU 2000B
   nutation to the true ecliptic and equator of date.

The astrometric place stops after step 2 and turns to the mean ecliptic and
equator of date, without nutation. A star without a parallax (the Galactic
Center) is taken as infinitely far: no parallax and no radial motion, and
`distanceParsecs` is null.

The Earth's and the Sun's states come from the source a position at the
instant comes from, by the root's rule: the source `withEphemeris` installed,
which must give those states (every DE440 source does; another is a
TypeError); the shipped DE440 pack after `useDe440()`, a day inside its span;
astronomy-engine otherwise. A result names that source in `ephemeris`, and
carries `"de440-unavailable"` or `"outside-de440-span"` where astronomy-engine
stood in for the pack, never silently. An instant outside 1800 to 2200 carries
`"outside-reference-span"`; one outside `EPHEMERIS_SPAN` is a RangeError.

### Accuracy

Against ERFA's apparent places (ERFA 2.0.1 through pyerfa 2.0.1.5,
`atci13`) of every entry at 1900.0, J2000.0, 2027-01-01 and 2100.0 TT,
1,644 cases on the true ecliptic of date and 1,644 on the true equator and
equinox of date, every place is within 0.01″ on astronomy-engine and after
`useDe440()` (`src/stars.test.ts`). The worst measured on this build, rounded up,
is 0.0020″ on the ecliptic and 0.0023″ on the equator on astronomy-engine, and
0.0015″ and 0.0016″ after `useDe440()`
([evidence/stars-20261214](evidence/stars-20261214/)). ERFA computed from the
same catalogue, so the check is of the reduction, not of the catalogue's
values.

## Conjunctions and parallels

`natalFixedStarConjunctions(chart, options)` compares the stars' apparent
places at a chart's instant (its `input.utc` on its own time scale, with its
pinned ΔT where it has one) with the chart's bodies and, where it has them,
its angles (ASC, MC, DSC, IC). `transitFixedStarConjunctions(transit,
options)` does the same for the root's `transits(natal, date)`: its moving
bodies at `at`, read on UTC, and no angles.

A contact is one of three kinds:

- `"conjunction"`: the star's ecliptic longitude and the point's within the
  orb; `separation` is the star's less the point's, in (−180°, 180°].
- `"parallel"`: their declinations within the orb; `separation` is the
  star's less the point's.
- `"contra-parallel"`: the star's declination and the negated point's within
  the orb; `separation` is their sum.

`kinds` chooses them, conjunctions and parallels by default. A point's
declination is computed from the chart's longitude and latitude with the true
obliquity at the instant, the rotation the root's `chartDeclinations` makes;
the star's is its apparent declination of date.

Orbs are set by magnitude class, inclusive: `orbs` is an ascending list of
`{ maxMagnitude, orb }`, and a star takes the orb of the first class its V
magnitude does not exceed. `DEFAULT_FIXED_STAR_ORBS` is 1° to magnitude 1.5,
0.75° to 2.5 and 0.5° to 3.5: a convention of this engine, not a measurement.
`declinationOrbs` sets the parallels' orbs, `orbs` by default. The Galactic
Center, which has no magnitude, takes `galacticCenterOrb`, null (left out) by
default. By default the stars compared are those a class reaches; a star named
in `stars` that no class reaches is a RangeError, never left out silently.
`points` limits the points, and `angles` turns the angles off for a natal
chart (asking for angles that a chart does not have is a RangeError).

Contacts are sorted by point (the Sun, the Moon, Mercury to Pluto, the nodes,
then ASC, MC, DSC, IC), then by kind, then by |separation|, then in catalogue
order. Each result carries the source of the stars' Earth and Sun, its flags
(the instant's, the stars' fallback, and any fallback flag of the chart or
the transit rows) and a receipt.

## Parans

`fixedStarParans(chart, options)` finds a chart's bodies and the stars on the
horizon or the meridian at the same moment of a day, for an observer's
latitude (`latitude`, the chart's own by default, strictly between −90° and
90°). Each object's events are read as the right ascension of the meridian
(RAMC) at which they happen, `horizonEvents(ra, dec, latitude)`:

- culminating, on the upper meridian: RAMC = α;
- anti-culminating, on the lower meridian: RAMC = α + 180°;
- rising and setting, on the geometric horizon (altitude 0°): RAMC = α − H₀
  and α + H₀, with cos H₀ = −tan φ tan δ.

An object with |φ − δ| ≥ 90° never rises and has no events; one with
|φ + δ| ≥ 90° (and not never-rising) is circumpolar and has its two meridian
events only. The bounds are inclusive and decided on the degrees themselves,
before any trigonometry. A body and a star make a paran where an event of
each falls within `orb` of RAMC (1° by default, four minutes of sidereal
time; inclusive); `separation` is the star's RAMC less the body's, in
(−180°, 180°]. `events` limits the events read on both sides, all four by
default.

The bodies are the Sun, the Moon and the planets to Pluto that the chart
gives, or those `bodies` names; the stars are those of magnitude 2 or
brighter (`maxMagnitude`), or those `stars` names (not both). Positions are
the chart's and the stars' at the chart's instant, held through the day; the
horizon is geocentric, without refraction or parallax. The result lists each
body and star with its right ascension, declination, `crossing`
(`"rises-and-sets"`, `"circumpolar"` or `"never-rises"`) and events, then the
parans, sorted by body, its event, |separation|, catalogue order and the
star's event.

`src/stars.test.ts` checks the events with astronomy-engine's `Horizon`
(NOVAS `equ2hor`), which this entry does not use: for every entry at seven
latitudes from −66.5° to 69.6°, the altitude at rising and setting is within
10⁻⁷° of zero, rising in the east and setting in the west, the altitudes at
the two culminations are 90° − |φ − δ| and |φ + δ| − 90°, and a never-rising
object's highest sampled altitude, or a circumpolar one's lowest, is on its
side of the horizon. Brute force over the events and the root's own
declinations finds the same parans and contacts as the entry.

## Receipts

The contacts, the parans and `fixedStarPositionsDetailed` carry a receipt,
`schema` `"zodiacs.stars-receipt.v1"`: the request with every default filled
in, the instant (UTC, its scale, the Julian date on TT, ΔT and whether it was
pinned), the catalogue's digest and size, the engine's name, version and the
source of the stars' Earth and Sun, what the chart or the transit rows named
(`points`), and the conventions, each an id:

| id | meaning |
| --- | --- |
| `stars:catalogue-j2000-icrs` | the catalogue's ICRS astrometry at epoch J2000.0 |
| `stars:space-motion-linear-tt-as-tdb` | straight-line space motion from J2000.0, TT taken as TDB |
| `stars:annual-parallax` | annual parallax from the Earth's barycentric position |
| `stars:deflection-sun-eraldsun` | the Sun's light deflection, as ERFA's `eraLdsun` |
| `stars:aberration-eraab` | relativistic annual aberration, as ERFA's `eraAb` |
| `frame:bias-iers2010-first-order` | the frame bias, IERS Conventions (2010) eq. 5.21, to first order |
| `precession:iau2006` | the engine's IAU 2006 precession |
| `nutation:iau2000b` | the engine's IAU 2000B nutation |
| `frame:ecliptic-true-of-date`, `frame:equator-true-of-date` | the apparent place's frames (`-mean-of-date` for the astrometric) |
| `stars:place-apparent`, `stars:place-astrometric` | the place computed |
| `contacts:points-as-given` | the chart's points as it gives them, not recomputed |
| `contacts:point-declination-true-obliquity` | a point's declination from its longitude and latitude with the true obliquity at the instant |
| `contacts:orbs-inclusive-by-magnitude-class` | orbs by magnitude class, inclusive |
| `parans:instantaneous-positions` | positions at the chart's instant, held through the day |
| `parans:ramc-orb-inclusive` | the paran orb in degrees of RAMC, inclusive |
| `horizon:geometric-0deg-geocentric` | the horizon at altitude 0°, geocentric, no refraction |
| `parans:never-rising-no-events` | an object that never rises has no events |
| `parans:circumpolar-meridian-only` | a circumpolar object has its meridian events only |
| `ephemeris:NAME@VERSION` | the source of the stars' Earth and Sun |

The astrometric place's receipt leaves out the deflection, the aberration and
the nutation.

## Size

The entry's import graph is held to a budget in
`scripts/verify-package-contents.mjs`; the catalogue is in `dist/stars.js`
and no other file, and no other entry point's graph loads it.
