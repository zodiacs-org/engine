# Relocation: evidence (2026-12-14)

**Not in a release.** This is the evidence for the opt-in entry point
`@zodiacs/engine/relocation` ([`docs/relocation.md`](../../relocation.md)),
built on 3.0.0 on branch `claude/engine-relocation-prod` (Linear ZOD-543).
`artifacts/` is untouched, no archive was packed into the repository, and
nothing was published. `package.json` carries the development version
`3.2.0-dev.relocation.0`, a placeholder that names no release: it is to be
replaced by the version of the candidate that first carries the entry, when
the owner cuts it, and the measurements here are to be run again on that
build.

## What was added

`src/relocation.ts` and `src/relocation/` (`sphere.ts`, the geometry, which
imports nothing; `lines.ts`, the functions, which read the bodies through the
root's own `natalChart`). The root entry does not import them:
`scripts/root-isolation.mjs` names both as opt-in source, and
`npm run exports:smoke` fails if the root's graph reaches either.

## The references, and how they were made

No expected value in the tests of this entry comes from this engine, and none
comes from Swiss Ephemeris. Births are synthetic.

**`tools/relocation_reference.py`** writes
`src/fixtures/relocation-reference.json`. It was run with Python 3,
pyerfa 2.0.1.5 (ERFA 2.0.1), mpmath 1.4.1 at 40 digits and numpy 2.5.5:

    python3 docs/evidence/relocation-2026-12-14/tools/relocation_reference.py          # writes the fixture
    python3 docs/evidence/relocation-2026-12-14/tools/relocation_reference.py --check  # rebuilds it and compares

It holds two kinds of cases:

- **Geometry** (`lines`, `angleLongitudes`, `sights`, `circles`, `paths`):
  synthetic declinations, longitudes and places. The lines and the rising and
  setting longitudes come from the textbook hour-angle formula in mpmath; each
  rising and setting place is then checked with ERFA's `hd2ae` to be on the
  horizon; the altitudes and azimuths are computed by `hd2ae` and again in
  mpmath, and the two must agree; the grid crossings of each circle and path
  are found numerically by bisection, a different route from the closed forms
  in `sphere.ts`.
- **Sky** (`sky`): the 240 places of the conformance suite's L1 vectors
  (`conformance/vectors/L1-positions.json`: JPL Horizons, apparent geocentric,
  DE441, ten bodies at 24 TT instants from 1851 to 2149), turned to right
  ascension and declination with ERFA's `obl06` and `nut06a`, to the place the
  body is overhead with `gst06a`, and from there to a rising and a setting
  longitude on a recorded parallel and an altitude and azimuth at a recorded
  origin.

Each tolerance in the fixture (`tolerances`) has its reason beside it, and was
fixed before the engine was run against the file.

**`conformance/vectors/L2-houses-angles.json`**, the conformance suite's own
ERFA-based vectors, is the reference for a relocated chart's ascendant, MC,
Vertex, East Point and house cusps.

## What was measured

`tools/measure.mjs` runs the built package (`dist/`) against both references
and writes [`measured.json`](measured.json): the largest absolute differences,
rounded up, on the shipped DE440 pack and on astronomy-engine, the vertex
counts beside their bounds, and a ground-distance figure for scale.
`docs/relocation.md` quotes it, and `src/relocation.test.ts` fails if the
guide and the file disagree, if a measurement is over its limit, or if the
file was measured on another version than the one being tested.

The tests hold the limits on every run:

- `src/relocation/sphere.test.ts` (65 tests): the geometry within 1e-9 degree
  of the fixture, and exact hand-made cases (the equator, a meridian, the
  antimeridian, the poles, tangency).
- `src/relocation.test.ts` (45 tests): the sky cases on the pack and on
  astronomy-engine; relocated charts against the L2 vectors; what a relocated
  chart keeps; budgets (the bound's arithmetic, refusal before the birth is
  looked at or the ephemeris read, one read of each body whatever the grid);
  refusals; frozen results; and the label on every result with the pack whole,
  damaged, outside its years, with astronomy-engine as the caller's choice and
  with a caller's own source. Two blocks there check one part of the engine
  against another (a zodiacal line against the chart's own angles, a crossing
  against the line it names) and say that they are not accuracy evidence.

## What the entry changes in the files 3.0.0 ships

`tools/compare-dist.mjs` compares this build's `dist/` with the `dist/` of the
carried 3.0.0 archive, which it only reads, and writes
[`dist-against-3.0.0.txt`](dist-against-3.0.0.txt). Of the archive's 99 files,
79 are byte for byte the same; 13 differ only in the name of a file they
import; 7 have another name and the same code; none is changed and none is
missing. The build adds two files, `relocation.js` and `relocation.d.ts`.

The renames have two causes, neither a change of code. The version string
lives in one shared file, and the bundler names a shared file after its
bytes, so a longer version string renames that file and every file that
imports it by name. And adding an entry to the build's list renames one more
shared file (the calendar code the geo and techniques entries share), which
`geo.js` and `techniques.js` then import under its new name.

The regression check `scripts/root-unchanged.test.mjs` still holds the root
to the carried archive, result for result: on a development version
(`x.y.z-dev.*`), which carries no archive of its own, it compares with the
newest carried one, 3.0.0.

## Not covered

- The Moon's nodes: no independent reference for their lines here.
- No instant outside 1851 to 2149 was compared.
- The conformance suite has no vectors for this entry; none was added.
- `README.md`, `CHANGELOG.md`, `LICENSING.md` and `NOTICE` are packed files
  and were left as 3.0.0 has them. They need their relocation entries when a
  candidate is cut.
