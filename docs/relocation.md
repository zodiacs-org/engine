# Relocation: astrocartography, relocated charts, local space

`@zodiacs/engine/relocation` answers four questions about a birth whose time
is known:

- what the chart is at another place (`relocatedChart`);
- where on the Earth each body was rising, setting, or on the meridian at the
  birth instant, as lines on a latitude and longitude grid
  (`astrocartography`, and `angleLongitude` for one point of one line);
- in which compass direction each body stood from a place, and the great
  circle that leaves the place in that direction (`localSpace`);
- where a journey between two places crosses those lines (`pathCrossings`).

It is opt-in: the root entry does not import it, and a program that does not
import it carries none of it. It is not in a release yet. The measurements
behind the figures below are in
[`evidence/relocation-2026-12-14/`](evidence/relocation-2026-12-14/README.md).

```ts
import { angleLongitude, astrocartography, localSpace, pathCrossings, relocatedChart } from "@zodiacs/engine/relocation";

// A synthetic birth.
const birth = { utc: "1987-03-14T09:26:00Z", latitude: 44.43, longitude: 26.1, houseSystem: "placidus" };
const tokyo = { latitude: 35.68, longitude: 139.69 };

relocatedChart(birth, tokyo);               // the same instant and bodies, Tokyo's angles and houses
const map = astrocartography(birth, { step: 2 });
map.lines[0];                               // { body: "Sun", angle: "ASC", segments: [[{ latitude, longitude }, ...], ...] }
map.bodies[0].zenith;                       // where the Sun was overhead
angleLongitude(birth, "Venus", "MC", 35.68); // the longitude of Venus's MC line (the same at every latitude)
localSpace(birth, { origin: tokyo }).lines[0].azimuth; // the Sun's compass direction from Tokyo, degrees
pathCrossings(birth, birth, tokyo).crossings; // each line the shortest path from the birthplace to Tokyo crosses
```

Every function takes a birth (`BirthInput`) or a chart `natalChart` returned,
as the root's functions do, and refuses one without a known birth time with a
`RangeError`: the lines and the angles turn a degree in four minutes.

## What the lines are computed on

`RELOCATION_CONVENTIONS` (id `zodiacs-relocation/1`) is on every result:

- **The sky.** A body's place is its apparent geocentric right ascension and
  declination on the true equator and equinox of date, turned from the
  engine's ecliptic longitude and latitude with the true obliquity of date.
  The Earth's turn is Greenwich apparent sidereal time at the birth's UT1.
  Both are on every result (`gast`, `obliquity`, degrees).
- **The Earth.** A sphere. A place's latitude is used as given, with no
  conversion between geodetic and geocentric latitude, as in a chart's angles.
- **The horizon.** The plane through the Earth's centre at a right angle to
  the place's vertical, and a body is on it when its centre is: no
  refraction, no parallax, no semidiameter, no height. This is the horizon a
  chart's ascendant is defined on. It is not the observed one:
  [`@zodiacs/engine/sky`](sky.md) gives the times a body is seen to rise and
  set, with refraction and the body's radius.

`projection` chooses the point a line is drawn for. `"mundo"`, the default,
is the body itself, with its ecliptic latitude. `"zodiacal"` is the body's
ecliptic longitude at latitude 0, the degree a chart's angles are compared
with: on a body's zodiacal ASC line the relocated chart's ascendant is the
body's longitude. The two agree for the Sun and differ most for a body far
from the ecliptic.

## `relocatedChart(natal, place)`

Returns the chart of the natal instant at `place` (`{ latitude, longitude }`,
degrees, east positive), computed as `natalChart` computes any chart.

- **Kept from the natal chart:** the instant, its time scale, a pinned ΔT, the
  house system asked for, and the time flags the caller gave (`"lmt"`,
  `"dst-fold"` and the others).
- **Computed again:** the bodies, on the source in force at the call, which
  the chart names (`ephemeris`, and a fallback flag where it applies). At one
  instant on one source they are the natal chart's bodies exactly.
- **The place's own:** the angles and the houses. Inside the polar circle a
  Placidus or Koch chart has no cusps, so the chart falls back to whole-sign
  houses and says so (`"polar-fallback"`, `"polar-angles"`), whatever the
  natal chart did at its own latitude. A chart born inside the polar circle
  and relocated outside it gets the Placidus or Koch cusps it asked for.

A place is refused with a `RangeError` unless its latitude is from −90 to 90
and its longitude from −180 to 180.

## `astrocartography(natal, options?)`

For each body, the places where it is on each of four angles:

| Line | The body is | Shape |
| --- | --- | --- |
| `MC` | on the upper meridian | the meridian of the place it is overhead |
| `IC` | on the lower meridian | the meridian opposite |
| `ASC` | rising, its centre on the horizon | half a great circle |
| `DSC` | setting, its centre on the horizon | the other half of that circle |

Options: `bodies` (the Sun, the Moon and the planets to Pluto when absent;
`"North Node"` and `"South Node"` can be named), `lines` (all four when
absent), `projection`, `step` and `maxVertices` (see *Work budgets*).

The result has `bodies`, `lines`, `vertices` (how many vertices the lines
hold), `step`, `projection` and the label described under *What each result
says about itself*.

**Each line** is `{ body, angle, segments }`. A segment is a list of
`{ latitude, longitude }` vertices from south to north. The vertices are the
points where the line meets the parallels and meridians of a grid of `step`
degrees (parallels at −90 + i·step, meridians at −180 + j·step), each computed
in closed form, plus the line's two ends. Between two vertices the line is an
arc of a great circle, so drawing straight segments on a map at a small `step`
follows it closely.

**The antimeridian.** A line that crosses longitude 180 is cut there into two
segments: one ends at longitude 180 and the next begins at −180 at the same
latitude, or the reverse. No segment jumps across the map.

**The poles.** An MC or IC line runs from pole to pole, so its first vertex
has latitude −90 and its last 90. Every meridian meets at a pole and no body
is on an angle there: `angleLongitude` returns null at latitude 90 and −90.

**Where a body never rises or never sets.** Each entry of `bodies` gives the
body's `ra` and `dec`, the place it is overhead (`zenith`), and:

- `horizonLimit`: 90 − |dec| degrees. Between this latitude south and north
  the body rises and sets, and its ASC and DSC lines run. Beyond it they do
  not exist, and the lines end there rather than being drawn wrongly.
- `circumpolar`: what happens beyond the limit, `{ north, south }`, each
  `"above"` (the body never sets) or `"below"` (it never rises). Null when
  `dec` is exactly 0.
- `tangents`: the two places, south then north, where the ASC and DSC lines
  meet at latitudes ∓`horizonLimit`. There the body touches the horizon
  without crossing it: on the MC line at its highest or on the IC line at its
  lowest. The ASC and DSC lines begin and end at these two places.

## `angleLongitude(natal, body, angle, latitude, options?)`

The longitude, degrees east in [−180, 180), at which `body` is on `angle` at
`latitude`: the point of its line on that parallel. Null at a pole, and for
`ASC` and `DSC` at a latitude beyond `horizonLimit`.
`angleLongitudeDetailed` returns `{ value, ephemeris, flags }`, the same
number with what computed it.

## `localSpace(natal, options?)`

For each body, its `azimuth` at an origin (degrees from north through east, in
[0, 360)), its `altitude` there (degrees, negative below the horizon), and the
great circle that leaves the origin in that direction, as `segments` on the
grid.

Options: `origin` (the natal chart's own place when absent), `length` (how far
each line runs, degrees of arc in (0, 360]; the whole circle when absent),
and `bodies`, `projection`, `step` and `maxVertices`.

A line passes under its body after 90 − `altitude` degrees, reaches the
origin's antipode after 180, and returns to the origin from the opposite
direction. With the body exactly overhead or underfoot no direction points to
it: `azimuth` is null and `segments` is empty. An origin at a pole is refused
with a `RangeError`, since no direction there is north or east, and so is a
birth with no place when no `origin` is given.

## `pathCrossings(natal, from, to, options?)`

The shortest great-circle path from `from` to `to`, and where it crosses the
astrocartography lines.

- `path`: the path on the grid, as a line's `segments`; `length`: its length,
  degrees of arc.
- `crossings`: each `{ body, angle, place, distance }`, nearest the start
  first, `distance` in degrees of arc from `from`. Each is the meeting of two
  great circles in closed form, so a path has at most four for a body.
- `coincident`: the lines the path runs along (it lies on a body's meridian or
  on its horizon circle). Such a line is met at no one point and has no entry
  in `crossings`.

Two places that are the same or antipodal are refused with a `RangeError`: no
one shortest path joins them. A meeting at a pole is not a crossing.

## Work budgets

The work of a call is known before anything is read. Each function reads each
body once at the natal instant, whatever the grid: everything after that is
arithmetic on the sphere. What grows is the number of vertices, and that is
bounded from the options alone:

| Call | Most vertices it can give |
| --- | --- |
| `astrocartography` | bodies × lines × (P + M ÷ 2, rounded up, + 6) |
| `localSpace` | bodies × (2 × P + M + 6) |
| `pathCrossings` | 2 × P + M + 6 |

P is the number of parallels of the grid and M the number of meridians: at
`step` 1, 181 and 360. So the default call, ten bodies and four lines at
`step` 1, can give at most 14,680 vertices, and a default `localSpace` at most
7,280.

- `step`: the grid's step in degrees, above 0 and at most `MAX_STEP` (30); 1
  when absent.
- `maxVertices`: the most vertices the call may give, a whole number from 1 to
  `MAX_VERTICES` (200,000); `DEFAULT_MAX_VERTICES` (20,000) when absent.

A call whose bound is over `maxVertices` throws a `RelocationBudgetError`
before the birth is looked at and before the ephemeris is read. Its `required`
is the bound and its `maxVertices` what the call allowed. A coarser `step`,
fewer bodies or lines, or a larger `maxVertices` fits it. It is an `Error`,
not a `RangeError`, as the window entry's `WindowBudgetError` is; an option
that is not valid (a `step` of 0, a `maxVertices` over the limit, an unknown
option name) is a `RangeError`.

At the 24 instants of the accuracy cases below, the default `astrocartography`
call gave at most 10,562 vertices and the default `localSpace` call at most
6,518.

## What each result says about itself

Never a silent fallback. Every result of `astrocartography`, `localSpace` and
`pathCrossings` carries:

- `ephemeris`: what the bodies were read from at this call: `"jpl-de440"` with
  the pack's SHA-256 after `useDe440()`, astronomy-engine's name and version
  otherwise, or the source `withEphemeris` ran the call with;
- `flags`: the flags of a chart at the natal instant: the caller's time flags,
  `"outside-reference-span"`, `"delta-t-extrapolated"` (every line turns with
  UT1), and `"de440-unavailable"` or `"outside-de440-span"` where the bodies
  are astronomy-engine's as a fallback from the shipped DE440 pack
  ([de440.md](de440.md), *The default source*);
- `engineVersion`, `deltaT`, `timeScale`, `gast`, `obliquity`, `conventions`.

`angleLongitude` returns a bare number, so `angleLongitudeDetailed` is its
labelled form. `relocatedChart` returns a chart, which labels itself as every
chart does. Results are frozen.

A chart passed in is used for its instant and settings. Its bodies are read
again, so a result always names the source that computed it.

## Accuracy

What was measured against what. The references are not this engine and not
Swiss Ephemeris. `src/relocation/sphere.test.ts` and `src/relocation.test.ts`
hold every limit below on each run of the tests.

**The geometry.** Given a declination and a longitude, the lines, the
tangents, the rising and setting longitudes, the altitudes and azimuths, the
local space circles and the path crossings are within 1e-9 degree of a
separate implementation in Python with mpmath at 40 digits
(`evidence/relocation-2026-12-14/tools/relocation_reference.py`), at 13 sets
of lines, 48 angle longitudes, 48 altitude and azimuth pairs, 10 circles and
8 paths with 42 crossings. The altitudes and azimuths are also checked there
against ERFA's `hd2ae`.

**The sky.** At the 240 places of the conformance suite's L1 vectors (JPL
Horizons, apparent geocentric, DE441; ten bodies at 24 TT instants from 1851
to 2149), the reference turns each place to right ascension and declination
with ERFA's obliquity (`obl06` with `nut06a`), finds where the body is
overhead with ERFA's sidereal time (`gst06a`), and computes its rising and
setting longitudes on a recorded parallel and its altitude and azimuth at a
recorded origin. Against it:

| Quantity | Limit held, on the DE440 pack | Largest measured, pack | Largest measured, astronomy-engine |
| --- | --- | --- | --- |
| Sidereal time (`gast`) | 0.004″ | 0.001185″ | 0.001185″ |
| Obliquity | 0.002″ | 0.00148″ | 0.00148″ |
| Right ascension | 0.05″ | 0.012884″ | 18.871418″ |
| Declination | 0.05″ | 0.003593″ | 18.887244″ |
| Longitude of the MC line | 0.05″ | 0.012928″ | 18.871918″ |
| Longitude of the ASC line on a parallel | 0.2″ | 0.015621″ | 21.889082″ |
| Longitude of the DSC line on a parallel | 0.2″ | 0.010234″ | 18.818759″ |
| Altitude at an origin | 0.1″ | 0.008502″ | 18.234737″ |
| Azimuth at an origin | 0.2″ | 0.010816″ | 36.224012″ |

On astronomy-engine, the package's default source, the tests hold one limit:
the place a body is overhead is within 60″ on the sphere of the reference's
(largest measured 19.038548″). The differences there are astronomy-engine's
own from JPL Horizons at these dates, which the conformance suite records;
the sidereal time and the obliquity are the same on either source. For a
sense of scale: with the equatorial radius 6,378,137 m an arcsecond of
longitude is 30.93 metres on the equator, so there the pack's MC lines are
within 0.4 metre of the reference's and astronomy-engine's within 583.56
metres. The parallels of the rising and setting cases are within 35° of the
equator and the altitudes of the azimuth cases within 60° of the horizon;
near a line's highest latitude a small change in declination moves a rising
longitude by much more.

**A relocated chart.** Against the conformance suite's L2 vectors, whose
arbiters are built on ERFA, for a birth at one place relocated to each
vector's place: the ascendant and the MC at 60 vectors, the Vertex and the
East Point at 10, and the twelve cusps of thirteen house systems at 70, are
each within 1″ (largest measured: ascendant 0.018961″, MC 0.008146″, Vertex
0.013371″, East Point 0.006794″, a cusp 0.071158″). At the 10 vectors where
the arbiter finds no Placidus or Koch cusps, the relocated chart falls back
and says so.

**Not covered.** The Moon's nodes have no vector in the reference: their
lines are computed by the same code from the chart's node, which is not
compared with an independent source here. No instant outside 1851 to 2149
was compared. The Earth's flattening, refraction and parallax are left out
by definition (see *What the lines are computed on*), not measured.

## Size

`dist/relocation.js` is 18,018 bytes. Its import graph, the root's own files
with one more, is held under 126,600 bytes by `npm run package:contents`.
Adding the entry leaves the code of every file of the 3.0.0 archive as it
was: `evidence/relocation-2026-12-14/dist-against-3.0.0.txt` compares them
file by file.
