# Licensing gate

Status: **GO for a package licensed `MIT AND CC-BY-4.0`**. Through 3.0.0
this status was subject to the repository operator having authority to
publish the Zodiacs.org-authored TypeScript under the MIT license; the owner
confirmed that authority in writing on 7 December 2026 (*Owner
confirmations, 7 December 2026*). The package ships a pack of series refitted
from JPL's DE440, which the owner holds to be public data (2026-11-13);
NAIF's rules permit redistributing its kernels unmodified but do not speak of
data refitted from one, so shipping the pack rests on the owner's reading and
not on a statement of JPL's or NAIF's. On 2026-11-16 the owner answered, in
writing, the question "Do you accept shipping the NASA DE440 data in 1.1.0?"
with "Yes. I delegate these decisions to you." (*DE440 pack*). From 3.0.0
it also ships tables fitted to vectors from NASA JPL's Horizons system for
five minor bodies (*Minor-body tables*). On 7 December 2026 the owner
accepted in writing shipping both, in 3.0.0 and in 3.1.0-rc.1. Three
questions are left open for the owner: the CDS's terms leave commercial use
of the 20 star values it supplies unresolved, no terms were read for the two
values from Reid and Brunthaler, and it is open whether ESA's
non-commercial terms reach the 15 values from the Hipparcos new reduction
through VizieR (*Timing and Vedic values*). A fourth, open from 0.1.1-rc.15
to 3.0.0, the terms of IERS EOP 20 C04 for the 367 rows the repository
carried and the values the package derived from them, is closed from
3.1.0-rc.1, whose package holds no value of that series or derived from it
(*IERS data*). On 2026-11-20 at 10:37 Asia/Bangkok, the owner
answered "Re-accept the licence questions and add Hipparcos as a 4th."
The decision record gives the superseding answer at 11:16 Asia/Bangkok:
"ship 2.0.0 with the open licence questions NOTED, not settled and NOT
recorded as re-accepted: IERS, CDS, Reid and Brunthaler, plus ESA's
non-commercial Hipparcos terms noted as a fourth."

SPDX licence expression: `MIT AND CC-BY-4.0`. The code is MIT (`LICENSE`). The
package's ΔT module, exported as `@zodiacs/engine/deltat`, carries 32 values
of Table S15 of Stephenson, Morrison & Hohenkerk 2016, which are CC BY 4.0
(see *ΔT data* below), with their attribution in `NOTICE`. The build places
that module in a shared chunk under `dist/`, which `dist/deltat.js`
re-exports. Both licences apply to the package as distributed. From
0.1.1-rc.8, which added those values, to 0.1.1-rc.13, `package.json` declared
`MIT` alone; 0.1.1-rc.14 corrected it.

## Provenance chain

The package implementation was adapted from these Zodiacs.org TypeScript
modules:

- `src/lib/engine/full.ts`: planetary positions and chart assembly
- `src/lib/engine/houses.ts`: independently implemented spherical
  trigonometry for angles, whole-sign houses, and Placidus houses
- `src/lib/engine/aspects.ts`: aspect matching
- `src/lib/engine/synastry.ts`: inter-chart aspect and balance summaries
- `src/lib/engine/returns.ts`: longitude crossing and Saturn-return scans
- `src/lib/engine/progressions.ts`: elapsed-time secondary-progression mapping
- `src/lib/time/localToUtc.ts`: timezone conversion, with its birthplace
  local mean time, pinned tzdb history and Julian-calendar handling
- `src/lib/geo/search.ts`: client for the separately hosted GeoNames index

The techniques entry, added in 0.1.1-rc.16 (`src/techniques/`, built into
`dist/techniques.js`, and from 1.1.0-rc.2 its composite and dignity modules
also into `dist/lite-composite.js` and `dist/lite-dignities.js`, which
`@zodiacs/engine/lite` re-exports), was adapted from these Zodiacs.org
TypeScript modules, read at the site repository's commit
`67cccac5a19a7779a07f85b09218c1ffbe2300cd` (2026-09-29), whose files'
SHA-256 the entry's preregistration records
(`docs/evidence/techniques-2026-09-29/PREREGISTRATION.md`):

- `src/lib/engine/solar-return.ts` and `src/lib/engine/lunar-return.ts`:
  solar and lunar returns (`src/techniques/returns.ts`)
- `src/lib/composite.ts`: composite midpoints and their aspects
  (`src/techniques/composite.ts`; `src/techniques/relationship.ts` until
  1.1.0-rc.2)
- `src/lib/engine/void-of-course.ts`: the void-of-course Moon
  (`src/techniques/void-of-course.ts`)
- `src/lib/engine/aspect-patterns.ts` and `src/lib/aspect-pattern-model.ts`:
  aspect patterns and their containment (`src/techniques/aspect-patterns.ts`)
- `src/lib/dignities.ts`: `dignityFor`, `dignitiesFor` and
  `hasClassicalDignities` (`src/techniques/dignities.ts`)
- `src/lib/moon-certainty.ts`, `src/lib/chart-date-certainty.ts` and
  `untimedMoonSign` in `src/lib/share-card.ts`: the Moon signs possible over
  a date (`src/techniques/moon-sign.ts`)

The lite entry's sect part, added in 1.1.0-rc.2 (`src/sect.ts`, built into
`dist/lite-sect.js`), ports from the Zodiacs.org module `src/lib/sect.ts`,
read at the site repository's commit
`9a67f761bc231741c6571af2dfae65b798954e11` (2026-11-01): the sect by the
Sun's altitude (`sectReading`'s `"altitude"` convention), `orientality`, the
diurnal and nocturnal planet lists (`DIURNAL_PLANETS`, `NOCTURNAL_PLANETS`),
the sect light, and Mercury's side of the Sun with the lists of the planets
in and out of sect.

The DE440 entry, added in 1.1.0-rc.3 (`src/de440.ts` and `src/de440/`,
built into `dist/de440.js` and the chunks it imports), ports the pack reader,
the reduction, the IAU 2006 frames and the nutation sum of zodiacs.org's
research runtime, `examples/precision-alpha/src/core/` (`container.mjs`,
`ephemeris.mjs`, `errors.mjs`, `reduce.mjs`, `frames.mjs`, `nutation.mjs`
and, for the digest helpers, `source.mjs`), read at the
site repository's commit `4fa9ffbf87e78948f2187a603a596cfb47d3c530`
(2026-11-09), with the geocentric Moon as the site's preregistration of P4.1
(commit `5305fc74`) specifies it. That directory declares the MIT license
(its `package.json` and `NOTICE.md`), so the port comes in under the MIT
license as it is. The runtime's own nutation table, which its `NOTICE.md`
gives as ERFA's (BSD 3-Clause), was not taken: the port sums the engine's
table, arguments and offsets (*Nutation* below), which equal the runtime's
term for term and double for double. `src/de440/kernel.testkit.ts`, a reader
of `de440.bsp` for the tests, is not packed. `src/de440-pack.ts`, added in
1.1.0-rc.9 and built into `dist/de440-pack.js` from 3.0.0, and
`src/de440/sha256.ts`, a SHA-256 written for this package from FIPS 180-4,
are this package's own code;
the pack it carries is the subject of *DE440 pack* below.

The site repository's `LICENSE` at both commits reserves all rights in its
contents but the parts it names (the engine, whose code it states is MIT, its
shared sky data and the GeoNames data), and grants no licence to this code.
These modules therefore come into the package on the same condition as the
ones above: that the repository operator has authority to publish the
Zodiacs.org-authored TypeScript under the MIT license (the status at the
top of this file). The owner confirmed that authority in writing on
7 December 2026 (next section).

## Owner confirmations, 7 December 2026

Dias, the sole owner and operator of Zodiacs.org, confirmed in writing on
7 December 2026 (Asia/Bangkok), for the unreleased candidate 3.1.0-rc.1:

1. **Ported code.** Every commit to the Zodiacs.org TypeScript modules this
   package ports from `zodiacs-org/site`, at the site commits named in
   *Provenance chain* above, was made by Dias or under the site repository's
   Zodiacs Admin account, with no contractor or outside contributor (checked
   with `git log` on those files at those commits). As sole owner and
   operator of Zodiacs.org, Dias has the authority to publish that code under
   the MIT License, and publishes it so.
2. **DE440 refit and minor-body tables.** Dias accepts shipping the refit of
   JPL DE440 (`de440-1790-2210.v2.zeph`, *DE440 pack*) and the five
   minor-body tables fitted to NASA JPL Horizons output (*Minor-body
   tables*), in 3.0.0 (recorded here retroactively: 3.0.0 shipped before this
   entry was written) and in 3.1.0-rc.1.
3. **IERS EOP C04.** From 3.1.0-rc.1 the package holds no value of the C04
   series or derived from it, and the repository no longer carries its rows.
   UT1 from 2 January 1973 comes from `finals2000A.all` (USNO Bulletin A,
   columns 58, 59 to 68 and 69 to 78; Distribution Statement A). From
   1 January 1972 to 1 January 1973 the engine takes TT from the
   public-domain leap-second list and solves UT1 from `zodiacs-deltat/1`
   (`basis: "leap-utc-model-ut1"`, `sigma: 0.03 s`). The whole-year ΔT knots
   for 1941.0 to 1973.0 are rounded from USNO `historic_deltat.data`, a work
   of the US Government. The 0.46 s floor before 1956 and the 0.61 s a year
   slope of the ΔT band were derived again without C04 and did not change
   (`docs/evidence/3.1.0-rc.1-20261207/sigma/`). The 367-row extract
   (`scripts/time-scale-sources/eopc04-1972.txt`) and the two C04 rows of a
   test fixture are removed from the tree. C04 remains a comparison only,
   read from a copy kept outside the repository and pinned by SHA-256; the
   repository holds the comparison script and its aggregate statistics
   (`docs/evidence/3.1.0-rc.1-20261207/c04/`). Earlier commits and the
   carried archives through 3.0.0 in `artifacts/` stay unchanged (*IERS
   data*).

`src/exact.ts`, added in 0.1.1-rc.13, is this package's own implementation of
exact sums of binary64 values for the configured-aspect and declination
decisions. It follows published algorithms: the nonoverlapping expansions of
J. R. Shewchuk, "Adaptive Precision Floating-Point Arithmetic and Fast Robust
Geometric Predicates" (1997), in the partial-sums form documented for Python's
`math.fsum`, with one round-to-nearest-even at the end. It adds no dependency.

The computational dependency is `astronomy-engine@2.1.19`. Its installed npm
metadata declares MIT, names Donald Cross as author, and links to
`https://github.com/cosinekitty/astronomy`. Its distributed
`esm/astronomy.js` begins with a preserved MIT notice and a 2019-2023 Don Cross
copyright line. The package uses its geocentric vectors (the Moon's
included), Moon state, heliocentric and barycentric vectors, and date
helpers. It no longer calls its nutation, its rotations to the ecliptic or
equator of date, its sidereal time or its observer functions (`ObserverVector`,
`ObserverState`): `src/frame.ts` reproduces its precession function
(`precession_rot`, from J2000.0) line for line, and `src/calc-reduce.ts` its
observer on the ellipsoid (`terra`), under the same MIT notice, which `NOTICE`
carries, and the nutation is the engine's own (*Nutation* below).

Repository and dependency searches found no Swiss Ephemeris runtime import,
package dependency, vendored source, or generated lookup table in this npm
package.

## Swiss Ephemeris exclusion

The website test suite contains Placidus reference constants generated with
`pyswisseph`. Those constants and their surrounding test block were
deliberately **not copied**, and no test takes an expected value from Swiss
Ephemeris; where a comment cites Swiss, it cites a statistic of a comparison.
The tests and their fixtures, none of which is packed, contain:

- geometric and astronomical invariants, synthetic fixtures, and behavior
  computed directly by this package (the calc round-trip fixture and the
  receipts of earlier versions among them);
- public JPL Horizons responses (apparent longitudes and vectors, DE441),
  such as `src/timing/fixtures/planetary-returns-horizons.json`;
- values computed with ERFA (BSD 3-Clause) through pyerfa 2.0.1.5, such as
  `src/fixtures/nutation-erfa.json`, the ayanamsas and rates of
  `src/fixtures/ayanamsa-rates.json`, `src/fixtures/ayanamsa-rates-dense.json`
  and `src/fixtures/ayanamsa-epochs.json`, the DE440 entry's oracles
  (`docs/evidence/de440-20261110/oracles/`, an ERFA chain over NAIF's
  `de440.bsp`), and the Vedic and angle references:
  numbers ERFA returned, not its code or tables, none of which is copied;
- US Naval Observatory tables from its Astronomical Applications API, the
  Earth's Seasons times of `src/techniques/fixtures/usno-seasons.json` and the
  rise, set and transit times of `src/sky/fixtures/usno-rstt.json`: works of
  the US Government, served by an official US Navy site whose pages state no
  other terms (read 2026-09-30);
- the NOVAS C 3.1 excerpt `src/fixtures/novas-c3.1-iau2000b.txt`, a work of
  the US Government that its distribution states "is not suseptible to
  copyright" (*Nutation* below);
- the Zodiacs.org site's outputs (`src/techniques/fixtures/site-parity/`):
  what the site's code at commit `67cccac5` returned on a seeded synthetic
  corpus, run on this package. They are Zodiacs.org's, under the site
  repository's `LICENSE` above, and are carried on the same condition as its
  code; and
- published values that *ΔT data*, *IERS data*, *Gregorian adoption dates*
  and *Timing and Vedic values* below name, under the terms stated there.

The Placidus implementation is the site's own formula-based TypeScript, not a
port or translation of Swiss Ephemeris code. This licensing decision must be
revisited before accepting any Swiss Ephemeris source, binary, table, or
generated fixture into the package.

## DE440 pack

From 1.1.0-rc.9 the package carries a sealed DE440 pack. Its root entry
computed on it by default from 1.1.0-rc.9 to 2.1.0, and from 3.0.0 does so
after `useDe440()` from `@zodiacs/engine/de440/pack` (`docs/de440.md`,
*The default source*). `scripts/build-de440-pack.mjs` writes it, as base64
text, into `src/de440/pack-data.ts`, which the build places in
`dist/de440-pack.js`, the file of `@zodiacs/engine/de440/pack`, and in no
other file (`scripts/verify-package-contents.mjs` checks that, and the pack's
digest).
The withdrawn draft 1.1.0-rc.8 carried the same pack behind that entry
alone.
The pack is `de440-1790-2210.v2.zeph`, 2,489,664 bytes, SHA-256
`51428874d9a47213abc0ff42cbcec65f338624eaa2d8831f0e6ddc3654bf1fa7`: Chebyshev
series for the Sun, the Moon, the Earth-Moon barycentre, Mercury, Venus and
the barycentres of the systems of Mars to Pluto, from 1790 to 2210, which
zodiacs.org's pack compiler 2.0.0 (part of its research runtime, MIT, above)
refits body by body from NAIF's SPICE kernel `de440.bsp` (SHA-256
`a4ce9bf9b3282becc9f4b2ac3cebe03a2ae7599981aabd7265fd8482fff7c4b5`, 119,799,808
bytes, fetched 2026-11-13 from
https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/de440.bsp)
and quantises (`docs/de440.md`, *The pack*). The kernel is in neither the
repository nor the package. The ephemeris is the Jet Propulsion Laboratory's:
R. S. Park, W. M. Folkner, J. G. Williams and D. H. Boggs, "The JPL Planetary
and Lunar Ephemerides DE440 and DE441", The Astronomical Journal 161, 105
(2021), which `NOTICE` cites.

The pack holds values derived from DE440, not DE440's own coefficients: the
compiler fits new series on records of its own and stores their coefficients
quantised, so no record of the kernel is in it.

What the providers state, read 2026-11-13:

- **NAIF, "Rules Regarding Use of SPICE"**
  (https://naif.jpl.nasa.gov/naif/rules.html; the page as served, 23,487
  bytes, SHA-256
  `ae85f851646e7c4f0a762db852907bc090a2ab50c815eb2a6cd8639e96b7e047`):
  "Redistribution of SPICE kernels distributed by NAIF is permitted as long
  as they have not been modified. If a kernel distributed by NAIF has been
  modified in any way, any embedded or otherwise allied attribution of the
  original kernel producer must be replaced with the name and institution of
  whomever has made the last modification." And, of commercial use: "No fees
  or licensing are required. Acknowledgement of the use of NASA's SPICE
  system is encouraged."
- **JPL Solar System Dynamics, "JPL Planetary and Lunar Ephemerides"**
  (https://ssd.jpl.nasa.gov/planets/eph_export.html; the page as served,
  29,979 bytes, SHA-256
  `ce7db9fc032a395318911b6b07cb2f12717f2849dc9938cbd207cb662f4d1687`) names
  DE440 and the paper above and where the files are. It states no licence
  and no terms of redistribution.

What follows from those statements, and what does not. The package does not
redistribute a kernel, so the permission for unmodified kernels is not what
it relies on. The pack is data that Zodiacs.org made from a kernel, and the
rule for a modified kernel, read onto it, asks that the attribution name
whoever made the last modification: `NOTICE` and `docs/de440.md` say that
Zodiacs.org made the pack, name JPL's ephemeris as its source, and say that
JPL and NAIF have not reviewed it. NAIF's rules speak of SPICE kernels; they
do not speak of data refitted from one, and no statement of JPL's on
redistributing DE440 or data derived from it was found. NAIF's directory of
the planetary kernels has no readme for DE440 (its two `aareadme` files are
for DE430, DE431 and DE432s), and its `de440_tech-comments.txt`, which a
second session read in full on 2026-11-13, gives constants and the reference
above and no terms (`docs/evidence/1.1.0-rc.8-20261113/breaker/README.md`).
The owner's position, given on 2026-11-13, is that DE440 is JPL's public
data. 1.1.0-rc.3 shipped no pack while a question about redistributing one
was with NAIF (`docs/de440.md` at 1.1.0-rc.3); no answer to it is recorded in
this repository. Shipping the pack therefore rests on the owner's reading,
which this file required to be settled, or accepted by the owner in writing,
before a release carrying the pack is published. On 2026-11-16, before 1.1.0
was published, the owner answered the question "Do you accept shipping the
NASA DE440 data in 1.1.0?" in writing with "Yes. I delegate these decisions
to you."
That acceptance, recorded as given for 1.1.0, covers 2.0.0 too, which ships
the same sealed pack: it was given with "Yes. I delegate these decisions to
you.", and under that delegation it is taken to extend to 2.0.0 and its
candidates. On 7 December 2026 the owner accepted in writing shipping the
pack in 3.0.0 (recorded retroactively) and in 3.1.0-rc.1 (*Owner
confirmations, 7 December 2026*).

Data refitted or compressed from JPL's DE ephemerides has been redistributed
for decades, by commercial and open-source software alike. One public
precedent is the Swiss Ephemeris of Astrodienst AG, first released in 1997,
whose ephemeris files (the `.se1` files its users install) its own page
describes as "largely based upon the DExxx ephemerides from NASA's JPL",
data "further compressed with sophisticated compression techniques developed
by Astrodienst", and which it licenses under the GNU Affero General Public
License or its paid Swiss Ephemeris Professional License
(https://www.astro.com/swisseph/swephinfo_e.htm, read 2026-11-26). That is a
precedent of practice, not a statement of JPL's or NAIF's, and it settles
none of the questions above. `@zodiacs/engine` contains no Swiss Ephemeris
code, file, table or output (*Swiss Ephemeris exclusion* above): the pack is
refitted from NAIF's `de440.bsp` alone.

The rule behind the Sun's disc, from 1.1.0-rc.12, is NASA JPL's. The
reduction bends no light from a planet farther than the Sun whose direction
is within the Sun's apparent radius of the Sun's, with the Sun's radius
taken as 695,700 km, because NASA JPL's Horizons system does so and gives
that radius (`docs/de440.md`, *Behind the Sun's disc*). `NOTICE` credits
NASA JPL for the convention. It is a convention and a published constant,
not data: no Horizons response is in the package. The Horizons responses it
was measured against are public responses kept in the repository only
(`docs/evidence/1.1.0-rc.12-20261115/near-sun/`).

The pack does not change the SPDX expression: no licence is asserted for it
that its providers do not state, as for the IERS data below.

## Minor-body tables

From 3.0.0 the package carries tables for five minor bodies, 2060 Chiron
(1977 UB), 1 Ceres (A801 AA), 2 Pallas (A802 FA), 3 Juno (A804 RA) and
4 Vesta (A807 FA), from 1800-01-01 to 2200-01-01 TT.
`scripts/minor-bodies/build-pack-data.mjs` writes them, as base64 text, into
`src/minor-bodies/pack-data.ts`, which the build places in
`dist/minor-bodies.js`, the file of `@zodiacs/engine/minor-bodies`, and in
no other file (`scripts/verify-package-contents.mjs` checks that, each
table's size and the SHA-256 of its bytes). Each table is piecewise
Chebyshev series of the body's heliocentric position in the ICRF, which
`scripts/minor-bodies/fit.py` (with numpy 2.0.2) fitted by least squares to
vectors from NASA JPL's Horizons On-Line Ephemeris System and rounded to
whole multiples of 20 or 50 km: values derived from Horizons's vectors, not
the vectors, which are in neither the repository nor the package.

The vectors were fetched on 2026-11-26 at 12:08 UTC, one request per body,
from the Horizons API (https://ssd.jpl.nasa.gov/api/horizons.api), by
`scripts/minor-bodies/fetch-horizons.py`, with `EPHEM_TYPE` `VECTORS`,
`CENTER` `500@10` (the Sun's centre), `REF_PLANE` `FRAME`, `REF_SYSTEM`
`ICRF`, `VEC_TABLE` `1` (positions), `VEC_CORR` `NONE` (geometric),
`OUT_UNITS` `KM-S` and `CSV_FORMAT` `YES`, from JD 2378480.5 to 2524610.5
TDB, every 10 days for Chiron and every 4 days for the others. Each response
names the JPL orbit solution it computed the body from, and DE441 and the
small-body perturbers SB441-N16 as what it integrated it with.
`src/minor-bodies/provenance.json` records the query and, for each response:

| body | solution | solution date | rows | bytes | SHA-256 of the response |
| --- | --- | --- | --- | --- | --- |
| 2060 Chiron | JPL#171 | 2026-06-05 | 14,614 | 1,804,028 | `ec653cf9eaa608323bbcf900d46c4b325ec4587a2d8d21fde74979c88198aa24` |
| 1 Ceres | JPL#48 | 2021-04-13 | 36,533 | 4,500,098 | `4c56afea785549ff4888cb931c305567bebd5ca33192559995eb4af44b0d0678` |
| 2 Pallas | JPL#74 | 2026-06-05 | 36,533 | 4,500,064 | `53c268cd22067062280970cc50f25b54f1eea600ed541fec330f833994eb1f74` |
| 3 Juno | JPL#144 | 2026-06-05 | 36,533 | 4,500,063 | `8990b8117306bf1b6a0e8ea84a8028533846cb76723a07926bed0f8ec93aaf84` |
| 4 Vesta | JPL#36 | 2021-04-13 | 36,533 | 4,500,101 | `1bcc7376be2155c157561d74f0f0355f54676ab6fbf38818349c54ecb5a7021f` |

`src/minor-bodies/pack-data.ts` gives the SHA-256 of each table's own
bytes. The tables' independent check, 500 apparent places from Horizons's
OBSERVER tables at instants the fit never saw, is
`src/fixtures/minor-bodies-horizons-oos.json`, with each raw response's
SHA-256, fetched the same day by the same script; it is not packed.

What the provider states, read 2026-11-26. The Horizons API's
documentation (https://ssd-api.jpl.nasa.gov/doc/horizons.html, version 1.3),
the system's manual (https://ssd.jpl.nasa.gov/horizons/manual.html, version
4.98e) and the home page of JPL's Solar System Dynamics group
(https://ssd.jpl.nasa.gov/) state no licence, no terms of use and no
public-domain status for Horizons's output, and neither grant nor refuse
permission to redistribute it. The manual suggests a reference,
"Giorgini, JD and JPL Solar System Dynamics Group, NASA/JPL Horizons On-Line
Ephemeris System", with the date the data were retrieved, without requiring
it; `NOTICE` gives it. The pages link JPL's site-wide notice
(https://www.jpl.nasa.gov/caltechjpl-privacy-policies-and-important-notices),
which says that web sites in the domain jpl.nasa.gov "are managed by the
California Institute of Technology in support of the missions and research
programs that its Jet Propulsion Laboratory conducts for NASA", and, under
"Copyright Status", "All documents available from this server may be
protected under the U.S. and Foreign Copyright Laws. Permission to reproduce
may be required." It does not name Horizons or its output.

What follows, and what does not. 3.0.0's brief describes Horizons's output
as a work of the US Government in the public domain. The pages above do not
say so, and JPL, which computes it, is managed for NASA by the California
Institute of Technology, whose notice reserves that its documents may be
protected; whether the vectors, or tables fitted to them, are protected at
all is not settled by these sources. The package redistributes no Horizons
response: the tables are numbers Zodiacs.org computed from the responses,
and `NOTICE` credits the system and says that JPL has not reviewed them.
Shipping the tables therefore rests on the owner's position, which this file
asked the owner to confirm in writing before a release carrying them is
published, as it asked for the DE440 pack (*DE440 pack*). The owner
confirmed it in writing on 7 December 2026, for 3.0.0 (retroactively) and
3.1.0-rc.1 (*Owner confirmations, 7 December 2026*).

No competitor's code or data, and no Swiss Ephemeris code, file, table or
output, went into the tables, their fit or the code that reads them: the
vectors and the checks are Horizons's responses alone, and the scripts, the
reader (`src/minor-bodies/table.ts`) and the reduction
(`src/minor-bodies/reduce.ts`, after `src/de440/reduce.ts`) are this
package's own. The tables do not change the SPDX expression.

## ΔT data

`src/deltat.ts` ships 32 values of Table S15 of Stephenson, Morrison &
Hohenkerk 2016 (Proc. R. Soc. A 472: 20160404), rounded to 0.01 s, and
constants of its equations (4.1) and (5.1). The article and its electronic
supplement are CC BY 4.0, which permits redistribution with attribution;
`NOTICE` carries it. The 2020 addendum's revised table has no established
licence and is not shipped. From 1941 the table holds 91 values in 0.01 s.
From 3.1.0-rc.1 its whole-year values of 1941.0 to 1973.0 are rounded from
the US Naval Observatory's `historic_deltat.data`
(https://maia.usno.navy.mil/ser7/historic_deltat.data, Last-Modified
2026-06-18T17:26:25Z, 30,345 bytes, SHA-256
`9f43514119060601a00624a5d9287a91b0b1f5e12bec5209bbabda90b392b70b`), a work
of the US Government, which the repository carries unchanged
(`scripts/time-scale-sources/historic_deltat.data`); the file has no header
beyond its column names and states no other terms. The values after 1973 are
derived from IERS Bulletin A (`finals2000A.all`, *IERS data* below) with the
leap-second list. `scripts/build-deltat-table.mjs` rebuilds every value and
the table's digest from those committed files and checks that
`src/deltat.ts` holds them. Up to 3.0.0 three of the values of 1962 to 1972
were derived from another IERS series (*IERS data*). For the IERS files this
record states only what their providers' pages say. The first derivation,
every source's digest, and the measurements are in the Zodiacs site
repository, `docs/platform/evidence/deltat-2026-09-25/`, and the band's two
constants derived again from the files above in
`docs/evidence/3.1.0-rc.1-20261207/sigma/`. No Swiss Ephemeris output was
used to build the table; Swiss is used there only as a comparison
instrument, and only statistics are committed.

## Nutation (IAU 2000B)

`src/nutation.ts` carries the IAU 2000B nutation series: the multipliers
(385) and coefficients (462) of its 77 luni-solar terms, the 10 coefficients
of its five fundamental arguments and its two fixed offsets for the planetary
terms. The build places them in a shared chunk under `dist/` that the
ephemeris chunk, `dist/time.js` and the DE440 reader's chunk (which
`dist/de440.js` re-exports) import, so the graphs of
the root, `./core`, `./calc`, `./de440`, `./internal`, `./sky`,
`./techniques`, `./time`, `./timing`, `./vedic` and `./window` load them, and
so does that of `./de440/pack`, which opens its pack with `./de440`, and from
3.0.0 that of `./minor-bodies`, through the frame of date.
`@zodiacs/engine/de440` sums the same terms in the order the research
runtime of zodiacs.org sums them. The model is D. D.
McCarthy and B. J. Luzum, "An abridged model of the precession-nutation of
the celestial pole", Celestial Mechanics and Dynamical Astronomy 85, 37-49
(2003), as the IERS Conventions (2003), chapter 5, give it.

The values were transcribed from the function `iau2000b` in `Cdist/nutation.c`
of NOVAS C 3.1, the Naval Observatory Vector Astrometry Software of the US
Naval Observatory, as the package novas 3.1.1.5 on PyPI distributes it
(`novas-3.1.1.5.tar.gz`, uploaded 2020-01-25, SHA-256
`6784780f03589996c2cd0e2b7e68afbec734d953010612ed0a45ace714761935`, the digest
PyPI lists; `nutation.c` SHA-256
`49d193c9e0d6dfb14650ed0b2603e3954ef02ab51f83d66869a769e892e471bb`). Under
"License and Citation" the package states: "This software was produced by the
United States Naval Observatory at the expense of United States taxpayers, and
is therefore not suseptible to copyright [...] Since it is not copyrighted, it
cannot be licensed; it is simply free." NOVAS is a work of the US Government.
The repository carries the function unchanged, lines 3019 to 3375 of that file
(`src/fixtures/novas-c3.1-iau2000b.txt`, SHA-256
`95ba8b40a582a23b5916a5dbb7839650deb9a7f7d9743554cc222f813f56bde5`), which is
not packed, and `src/nutation.test.ts` compares every value with it. No code or
table was taken from ERFA or SOFA, or from Swiss Ephemeris; ERFA, through
pyerfa, is only the independent check (`src/fixtures/nutation-erfa.json`).

The equation of the equinoxes adds the two largest of its complementary terms,
2640.96 µas sin Ω and 63.52 µas sin 2Ω, as the IERS Conventions (2010),
table 5.2e, publish them
(https://iers-conventions.obspm.fr/content/chapter5/additional_info/tab5.2e.txt,
read 2026-09-29, SHA-256
`a5c690b277108e35d88df9cc20fea4120dfbc10a81444bb41b15cf9c6edcd6cb`).

## GeoNames and timezone data

The `./geo` entry point bundles no place records. Compatible indexes may be
derived from GeoNames `cities15000`, `admin1CodesASCII`, and `countryInfo`,
which are CC BY 4.0. Downstream users who host or redistribute that data are
instructed to retain `NOTICE`. The country names in the Gregorian adoption
table come from tzdata, not from GeoNames (next section but one).

Its zone histories before 1970 (`dist/tzdb-2026f-*.js`, from 2.0.0-rc.3;
`dist/tzdb-2025c-*.js` through 2.0.0-rc.2) are compiled by
`scripts/build-tz-shards.mjs` from tzdata 2026f with backzone, which the tz
project places in the public domain; the script checks the archive's SHA-256.
America/Yellowknife's history is compiled from tzdata 2025c's four backzone
lines that define it, held there by the owner's decision and committed in
`scripts/tzdb-held/yellowknife-2025c.zi`, whose SHA-256 the script also
checks; that release is in the public domain too.
From 1970 conversion uses the host's `Intl`/ICU data, which `./geo` checks
against a table of the spans in which tzdata 2021a or 2025c gives a different
offset from 2026f (`src/geo/host-probes-data.ts`).
`scripts/build-host-zone-probes.mjs` compiles the table from these
public-domain releases and checks their SHA-256 digests:

- `tzdata2021a.tar.gz` (SHA-256
  `39e7d2ba08c68cbaefc8de3227aab0dec2521be8042cf56855f7dc3a9fb14e08`)
- `tzdata2025c.tar.gz` (SHA-256
  `4aa79e4effee53fc4029ffe5f6ebe97937282ebcdf386d5d2da91ce84142f957`)
- `tzdata2026f.tar.gz` (SHA-256
  `01b4a91cec5167ed48c11e8ab78f2048cead78ce94b0cafcad0ae8c5a3044d3d`)

## Leap-second and UT1 data

`src/time-scale-data.ts` holds the time basis's two IERS tables, which the
import graphs of the root entry (and so of `@zodiacs/engine/core`, which
re-exports it) and of `@zodiacs/engine/time` under `dist/` carry.
`scripts/build-time-scales.mjs`
builds it from inputs committed in `scripts/time-scale-sources/` and checks
each one's SHA-256:

- **TAI − UTC**: the 28 changes of the IERS leap-second list, with its update
  and expiry dates, from `leap-seconds.list` as the IERS Earth Orientation
  Centre at Paris Observatory serves it at
  https://hpiers.obspm.fr/iers/bul/bulc/ntp/leap-seconds.list (retrieved
  2026-09-29, Last-Modified 2026-07-06T07:54:11Z, SHA-256
  `db5a895f16853b03bfc865e8d68f9fc8710ef1740e3400c701cd46a5bbbc3433`;
  updated 2026-07-06 through IERS Bulletin C 72, expires 2027-06-28). Under
  the heading "COPYRIGHT STATUS OF THIS FILE", its header states: "This file
  is in the public domain." The repository carries the file unchanged
  (`scripts/time-scale-sources/leap-seconds.list`). It replaces the copy in
  tzdata 2025c (updated 2025-07-07, expired 2026-06-28), which rc.15 as first
  cut shipped and which is also in the public domain; that copy stays in the
  repository, not packed, as a source of the conformance suite
  (`conformance/sources/l3/leap-seconds.list`), which a unit test also reads
  to check that the IERS list holds the same leap seconds.
- **UT1 − UTC from 1973-01-02**: UT1 − TAI in whole milliseconds every
  third day from 1973-01-02 and on the last day, and the formal errors,
  derived from IERS `finals2000A.all` of 2026-09-24 (Bulletin A; see *IERS
  data* below), its columns 58 (the flag), 59 to 68 (UT1 − UTC) and 69 to 78
  (its formal error). The repository carries the date, flag, UT1 − UTC and
  formal error of the 19,997 rows that give UT1 − UTC
  (`scripts/time-scale-sources/finals2000A-20260924-ut1.csv.gz`); the package
  carries only the values derived from them.
- **1972**: no table. From 3.1.0-rc.1 the engine takes TT from the
  leap-second list and UT1 from the ΔT model (*ΔT data*); up to 3.0.0 it
  carried a table for 1972 derived from another IERS series (*IERS data*).

`NOTICE` names the two sources.

## IERS data

Two IERS products reach the package from 3.1.0-rc.1: `finals2000A.all` in
the UT1 table and, from 1974, in the ΔT table (see *ΔT data* above), and the
leap-second list in the time basis. Up to 3.0.0 a third reached it, EOP 20
C04 (below). For each, this record states what its providers' pages and
files say, and asserts no licence that they do not state.

- **Bulletin A, `finals2000A.all`.** `finals2000A.all` and Bulletin A are
  products of the IERS Rapid Service/Prediction Centre. Bulletin A itself
  names its primary source as "the official IERS RS/PC website:
  https://maia.usno.navy.mil", the US Naval Observatory's, which is where the
  Zodiacs site's ΔT evidence records `finals2000A.all` of 2026-09-24 as
  downloaded (with a byte-identical copy at datacenter.iers.org). The
  Observatory's pages for these products, Bulletin A's included
  (https://maia.usno.navy.mil/products/bulletin-a, read 2026-09-29), end:
  "Distribution Statement A. Approved for public release: distribution
  unlimited." An earlier version of this file said that IERS distributes
  these data free of charge and asks users to cite them. No IERS statement to
  that effect was found on the IERS pages read on 2026-09-29 (its Terms of
  Reference, its data and publication pages, and the pages of its EOP Centre
  at Paris Observatory), so this file no longer says so. The engine reads the
  file's Bulletin A columns only (58, 59 to 68 and 69 to 78), and none of
  Bulletin B's (135 to 185).
- **EOP 20 C04, `eopc04.1962-now`, removed in 3.1.0-rc.1.** From
  3.1.0-rc.1 the package holds no value of this series or derived from it,
  and the repository no longer carries its rows: the 367-row extract that
  0.1.1-rc.15 to 3.0.0 carried (`scripts/time-scale-sources/eopc04-1972.txt`,
  the six header lines and the rows of 1972-01-01 to 1973-01-01), the two
  rows of 1962 and 1969 in a test fixture (`src/fixtures/iers-12.json`, now
  `iers-10.json` without them), and the generator's code that read it are
  removed, and the three ΔT knots of 1962, 1966 and 1968 that came from it are
  USNO's (*ΔT data*). The series remains a comparison only:
  `docs/evidence/3.1.0-rc.1-20261207/c04/compare-c04.mjs` reads a copy kept
  outside the repository, refuses any file but the extract or the whole
  `eopc04.1962-now` by SHA-256, and the repository holds its aggregate
  statistics alone. What earlier candidates recorded stays as they recorded
  it: their evidence under `docs/evidence/` (outputs of the 1972 table among
  them), the receipts and logs they wrote, a 17-character marker of 3.0.0's
  packed table that `scripts/pack-tropical-minimal.mjs` searches for, and the
  carried archives through 3.0.0 in `artifacts/`. What follows is the record
  as it stood through 3.0.0. A product of the IERS Earth Orientation
  Centre at Paris Observatory. The file's header names the Centre, the series
  ("EOP (IERS) 20 C04 TIME SERIES consistent with ITRF 2020 - sampled at 0h
  UTC"), a description and a contact, and states no terms. The description,
  https://hpiers.obspm.fr/eoppc/eop/eopc04/readme (Last-Modified 2026-02-04,
  read 2026-09-29), states none. Neither does the IERS Data Center's record of
  the series
  (https://datacenter.iers.org/versionMetadata.php?filename=latestVersionMeta/254_EOP_C04_20u24.62-NOW254.txt,
  read 2026-09-29), which names the IERS Earth Orientation Centre as its
  creator and publisher, nor the Centre's page for it
  (https://hpiers.obspm.fr/eop-pc/index.php?index=C04&lang=en, read
  2026-09-29). The IERS web site's Legal & Privacy page
  (https://www.iers.org/iers/en/service/imprint, read 2026-09-29) names the
  site's operator, the German Federal Agency for Cartography and Geodesy
  (BKG), and limits the agency's liability for the site and its content; it
  states no terms for IERS data. No statement of terms or licence was found
  for EOP 20 C04. The Centre's page for the series gives, as its technical
  note, Bizouard, Lambert, Gattano, Becker and Richard (J. Geod. 93, 621-633,
  2019, doi:10.1007/s00190-018-1186-3), which `NOTICE` cited through 3.0.0.
- **The leap-second list, `leap-seconds.list`.** In the public domain, as
  its own header states (quoted above).

`NOTICE` names the IERS centre that provides each.

## Gregorian adoption dates

`@zodiacs/engine/geo` carries a table of when 18 countries took the Gregorian
calendar (`GREGORIAN_ADOPTION`, `src/geo/calendar.ts`), in a shared chunk
under `dist/` that `dist/geo.js` and `dist/techniques.js` import. Its dates
and names come from public-domain sources only:

- the `calendars` file of tzdata 2025c (the archive whose SHA-256 the zone
  histories pinned through 2.0.0-rc.2), which says of itself "This file is in the public domain",
  and whose list quotes H. Grotefend, *Taschenbuch der Zeitrechnung des
  deutschen Mittelalters und der Neuzeit*, edited by O. Grotefend (Hannover:
  Hahnsche Buchhandlung, 1941), pp. 26-28;
- Hermann Grotefend's own tables, in the public domain because they were
  published in 1891 and 1898 and their author died in 1931: *Zeitrechnung des
  deutschen Mittelalters und der Neuzeit*, vol. 1 (Hannover: Hahn, 1891),
  pp. 133-134, and *Taschenbuch der Zeitrechnung* (Hannover and Leipzig: Hahn,
  1898), pp. 23-24, read in the Internet Archive's scans;
- for the country names, tzdata 2025c's `iso3166.tab`, which is in the public
  domain.

Each row names the sources that give its date, `GREGORIAN_ADOPTION_SOURCES`
cites them, and `src/fixtures/gregorian-adoption.json` quotes them for every
row, beside copies of the two tzdata files. `NOTICE` names them. The table as
0.1.1-rc.15 was first cut, never published, cited English Wikipedia's list of
adoption dates (CC BY-SA 4.0) and two other Wikipedia articles among its
sources and took its names from a GeoNames index; none of those rows or names
remains.

## Timing and Vedic values

`@zodiacs/engine/timing` and `@zodiacs/engine/vedic` carry the period
lengths, rulers and sequences of the techniques they implement, from the
classical texts that `docs/timing-hellenistic.md` and `docs/vedic.md` cite.
For the four star-based ayanamsas, `@zodiacs/engine/vedic` and, since
0.1.1-rc.17, `@zodiacs/engine/calc` carry single published values for four
objects: position, proper motion, parallax and radial velocity from the
Hipparcos new reduction (F. van Leeuwen 2007, VizieR I/311), SIMBAD,
Gontcharov 2006 (VizieR III/252) and Famaey et al. 2005 (VizieR
J/A+A/430/165), and for Sgr A* a SIMBAD position with Reid and Brunthaler's
(2004) proper motion. `docs/vedic.md` cites each; no catalogue file or table
is redistributed, only 22 values in `src/vedic/ayanamsa.ts`, built into a
shared chunk under `dist/` that `dist/vedic.js` and `dist/calc.js` import:
position, proper motion, parallax and radial velocity for
the three stars, and position and proper motion for Sgr A*. `NOTICE` carries
their attribution.

The 22 values are in that one chunk and nowhere else in the package: the
graphs of `./calc` and `./vedic` load it, and no other entry point's does.
The root entry (`.`), `./core`, `./minor-bodies` and every entry point but
`./calc` and `./vedic` carry none of the values from ESA's Hipparcos data or
the CDS, and so none of the questions below reaches them
(`scripts/verify-package-contents.mjs` checks which graphs load the chunk).

The terms for the 20 values that the Strasbourg astronomical Data Center
(CDS) supplies, through VizieR and SIMBAD, are the CDS's. Its General Terms and
Conditions (https://cds.unistra.fr/legals/, updated 7 January 2026, read
2026-09-29) say that datasets holding only public information are distributed
under an open licence (the French Licence Ouverte, ODbL or CC BY), or under a
contributor's own licence shown on the dataset's page, and that "The Data Sets
must be cited in any work or product that uses them", with the DOI where there
is one and the CDS service that supplied them. Its rules for VizieR data
(https://cds.unistra.fr/vizier-org/licences_vizier.html, read 2026-09-29) say
that the data "are free of usage in a scientific context" with the original
authors and publication cited, and that "The commercial usage of the data is
subject to rules depending of the origin". None of the three catalogues'
ReadMe files, nor VizieR's record of them, states a licence of its own
(read 2026-09-29). Sgr A*'s two proper-motion values come from Reid and
Brunthaler's article (ApJ 616, 872, 2004, table 2), not from CDS, and no terms
for them were read. The attribution in `NOTICE` meets the CDS citation terms;
whether a commercial use needs more than attribution is not settled by these
sources.

ESA distributes its 1997 Hipparcos and Tycho Catalogues under CC BY-NC 3.0
IGO. The package takes its Hipparcos values from F. van Leeuwen's 2007 new
reduction (VizieR I/311). ESA hosts a copy of that VizieR catalogue in its
legacy archive and distributes data hosted in its Space Science Archives
under CC BY-NC 3.0 IGO. Those archive terms call for authorisation before
commercial use and give the Hipparcos credit line as "Credit: ESA".
Whether those terms reach the 15 individual values obtained through VizieR
is open. `NOTICE` credits ESA as the origin of the mission data.
ESA pages read 2026-11-20:
<https://www.cosmos.esa.int/web/hipparcos/catalogues>,
<https://www.cosmos.esa.int/web/hipparcos/hipparcos-2> and
<https://www.cosmos.esa.int/web/esdc/terms-and-conditions#TC1>.

## Calculation entry values

`@zodiacs/engine/calc` (`dist/calc.js` and the chunks it imports) carries the
frame bias of the IAU 2000 precession-nutation model, dψ = −0.041775″,
dε = −0.0068192″ and dα₀ = −0.0146″, composed as the IERS Conventions
(2010), chapter 5, eq. 5.21, compose it (G. Petit and B. Luzum, eds., IERS
Technical Note No. 36, 2010), and the obliquity of J2000.0 of the IAU 2006
precession, 84381.406″ (N. Capitaine, P. T. Wallace and J. Chapront, A&A
412, 567-586, 2003, adopted by IAU 2006 Resolution B1;
`src/calc-frames.ts`). These are single published constants; `NOTICE`
cites them.

Its bounds (`src/calc-bounds.ts`) and its barycentre's error
(`BARYCENTRE_ERROR` in `src/calc-reduce.ts`) are measurements, not
coefficients derived from JPL data: the largest differences between this
package's own results and NASA JPL Horizons (DE441) responses at 32
preregistered instants, rounded up (for the mean node, the mean south node
and Black Moon Lilith, from the same definitions evaluated with ERFA's
fundamental arguments at those instants, which checks the implementation,
not an ephemeris; from 1.1.0-rc.7, for the geocentric Sun, Moon, planets and
true nodes, from JPL's DE440 at noon TT on each of 146,097 days from
1800-01-01 to 2199-12-31, `docs/evidence/de440-sweep-20261111/`), and the
largest distance of
astronomy-engine's barycentre from a Newtonian barycentre of the same
positions, scanned daily from 1800 to 2200 and compared with Horizons's
barycentre at 88 instants (`docs/evidence/calc-api/`). No value of a JPL
ephemeris, and no coefficient fitted to one, is in the calc entry's graph:
the package's two files of such values, the DE440 pack's (*DE440 pack*) and
from 3.0.0 the minor-body tables' (*Minor-body tables*), are files it does
not load; the Horizons responses are in that evidence directory, and the
DE440 kernel was read only in the sweep's workflow, neither of which is
packed.

Since 0.1.1-rc.17 it also carries the star values of *Timing and Vedic
values*, in the chunk it shares with `./vedic`. Its ayanamsa bounds
(`AYANAMSA_BOUNDS` in `src/calc-ayanamsa.ts`) are measurements too: the
largest differences of the engine's ayanamsas from ERFA's construction of the
same definitions (`docs/evidence/calc-sidereal-2026-10-05/` and, for a
caller's epoch outside 1800 to 2200, `docs/evidence/calc-epochs-2026-10-06/`),
not values taken from ERFA.

## Techniques tables

`@zodiacs/engine/techniques` (`dist/techniques.js`) and, from 1.1.0-rc.2,
`@zodiacs/engine/lite` (`dist/lite-dignities.js`, which `dist/lite.js`
re-exports) carry the tables of the essential dignities of the seven
classical planets, as these works give them
(`src/techniques/dignities.ts`; `docs/techniques.md` quotes each and names
the copies read):

- Ptolemy, *Tetrabiblos* I.17 to I.20, tr. F. E. Robbins (Loeb Classical
  Library, 1940): the domiciles, the exaltations and the Egyptian terms;
- Dorotheus of Sidon, *Carmen Astrologicum* I.1 to I.2, ed. and tr. David
  Pingree (Leipzig: Teubner, 1976), pp. 161-162: the domiciles, the
  exaltations and the triplicity lords;
- al-Bīrūnī, *The Book of Instruction in the Elements of the Art of
  Astrology* (1029), tr. R. Ramsay Wright (London: Luzac, 1934),
  §§440-453: the detriments, the triplicities, the terms and the Chaldean
  faces;
- William Lilly, *Christian Astrology* (London, 1647), p. 112: reception
  and the peregrine planet, and the order of the five dignities.

The package carries none of these editions' text, only the tables (which
planet rules each sign, is exalted in it or holds its triplicity, where each
term ends and which planet rules each face), their citations, and a few words
of Lilly's in its declarations. The works of Ptolemy, Dorotheus, al-Bīrūnī
and Lilly are in the public domain; this record claims no licence for the
modern editions and translations, and uses nothing of them but what they
report of those works. `NOTICE` cites them.

## Sky values

`@zodiacs/engine/sky` (`dist/sky.js`) carries these published constants
(`src/sky/riseset.ts`; `docs/sky.md` cites each):

- 34′ of refraction at the horizon, from the US Naval Observatory's *Rise,
  Set, and Twilight Definitions* (https://aa.usno.navy.mil/faq/RST_defs,
  read 2026-09-29), a work of the US Government;
- the Moon's mean radius, 1,737.4 km, from B. A. Archinal et al., "Report of
  the IAU Working Group on Cartographic Coordinates and Rotational Elements:
  2015", Celest. Mech. Dyn. Astr. 130:22 (2018);
- the Sun's radius, 696,000 km, a round value that subtends 959.64″ at 1 au,
  against the 959.63″ of the solar semi-diameter at unit distance in J. Meeus,
  *Astronomical Algorithms*, 2nd ed. (Willmann-Bell, 1998), ch. 55;
- the astronomical unit, 149,597,870.7 km, as IAU 2012 Resolution B2 defines
  it;
- the WGS84 ellipsoid, a = 6,378.137 km and 1/f = 298.257223563, from NIMA
  TR8350.2, *Department of Defense World Geodetic System 1984*, 3rd ed.
  (2000), a publication of the US Government.

Its planetary hours follow Chaucer's *Treatise on the Astrolabe* (c. 1391)
and, for the rulers of the days, Cassius Dio's *Roman History* 37.18-19,
works in the public domain, as `docs/sky.md` cites them. `NOTICE` cites the
constants' sources.

## The conformance suite

Everything under `conformance/` but the copied inputs in `conformance/sources/` is dedicated to the public domain under CC0 1.0 (`conformance/LICENSE`). Those inputs are copies of files from NASA JPL Horizons, the IANA time zone database and the IERS, which the dedication does not cover; the arbiter entries of the vector files name each one's source (`conformance/README.md`, *Licence*). None of `conformance/` is part of the npm package: the package's `files` list leaves it out.

Swiss Ephemeris is used there only as an instrument:

- `conformance/adapters/pyswisseph.py` calls a separately installed pyswisseph;
- no Swiss Ephemeris code, data file or output is committed;
- its results are published as verdicts, returned flags and summary statistics.
