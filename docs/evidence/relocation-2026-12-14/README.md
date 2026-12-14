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

`tools/compare-dist.mjs` compares a build's `dist/` with the `dist/` of the
carried 3.0.0 archive, which it only reads, file by file.

**The entry alone.** On a copy of this branch's tree with the version string
put back to `3.0.0` and nothing else changed
([`logs/version-3.0.0-dist-against-3.0.0.txt`](logs/version-3.0.0-dist-against-3.0.0.txt)):
of the archive's 99 files, 96 are byte for byte the same; one shared file has
another name and the same bytes (`chunk-ETZONQFT.js`, the calendar code the
geo and techniques entries share, becomes `chunk-H5UKQTFW.js`: the bundler
derives a shared file's name from the build's list of entries as well as from
its bytes); `geo.js` and `techniques.js` differ only in importing it under
that name; none is changed and none is missing. The build adds two files,
`relocation.js` (18,018 bytes) and `relocation.d.ts` (13,348 bytes).

**This branch as committed**, on the development version
([`dist-against-3.0.0.txt`](dist-against-3.0.0.txt)): 79 files are byte for
byte the same, 13 differ only in the name of a file they import, 7 have
another name and the same code, none is changed and none is missing. The
further renames come from the version string alone: it lives in one shared
file, a shared file is named after its bytes, so another version string
renames that file and each file that imports it by name. A copy of the tree
on the version `3.2.0` gives the same counts
([`logs/release-length-version-dist-against-3.0.0.txt`](logs/release-length-version-dist-against-3.0.0.txt)).

The regression check `scripts/root-unchanged.test.mjs` still holds the root
to the carried archive, result for result: on a development version
(`x.y.z-dev.*`), which carries no archive of its own, it compares with the
newest carried one, 3.0.0.

## Checks

Run on Linux x64 with Node v22.23.5 at commit
`4fbd785` (the head of the code; the commit after it adds only this folder's
logs). [`logs/summary.txt`](logs/summary.txt) has each step's exit code, and
each step's output is beside it. `<scratch>` in a log is a temporary folder
outside the checkout.

| Step | Result |
| --- | --- |
| `npm ci` | passed |
| `npm run typecheck` | passed |
| `npm run test:report` | passed: 6,024 tests, 4 skipped by design (three kernel tests, one tzdata test), none failed |
| `npm run build` | passed |
| `npm run exports:smoke` | passed |
| `npm run api:check` | passed |
| `npm run package:contents` | **failed** (see below) |
| `node scripts/ratchet.mjs --check --tests .cache/vitest-report.json` | **failed** (see below) |
| `npm run dashes:check` | passed |
| `node tools/wheel/selftest.mjs` | passed |
| `npm run pack:dry-run` | passed |
| `node scripts/verify-archive-binding.mjs` | passed, **without rebuilding HEAD** (see below) |
| `node scripts/verify-packed-consumer.mjs` on a tarball packed outside the checkout | passed |
| conformance: harness self-test, `validate.mjs --expect-total 640`, `run.mjs --check`, `report.mjs --check` | passed (run on Node v22.23.5, not CI's 22.22.2) |
| atlas: `check.mjs`, self-test | passed |

**`package:contents` fails on the placeholder version, by its length.** The
development version string is 17 bytes longer than a release's (`3.0.0`), and
it is in a file every entry's graph loads. Three entries were within 2 bytes
of their budgets at 3.0.0, and the check stops at the first: `./internal`
79,615 of 79,600, `./sky` 107,015 of 107,000, `./techniques` 174,916 of
174,900 (`tools/graph-sizes.mjs`, [`logs/graph-sizes.json`](logs/graph-sizes.json)).
No budget was raised. On a copy
of the tree whose only difference is a five-character version, `3.2.0`, the
check passes
([`logs/release-length-version-package-contents.log`](logs/release-length-version-package-contents.log)),
with every existing graph at the size 3.0.0's comments in
`scripts/verify-package-contents.mjs` record (the root 122,049, `./internal`
79,598, `./sky` 106,998, `./techniques` 174,899) and `./relocation` at 126,494
of 126,600, and the root's `natalChart` bundles to 79,792 bytes, 36,629
gzipped
([`logs/release-length-version-dist-purity.log`](logs/release-length-version-dist-purity.log)).
The check will pass on this branch once the version is one of release length,
or it stays red until the candidate is cut.

**The ratchet fails on one line, an approval only a person can give.**
`scripts/verify-package-contents.mjs` is a guarded file. Adding the entry to
it (its two files, its budget, and its name in the list of entries that load
the nutation) needs a commit with `[guardrails-change-approved]` and an
`Approved-by:` trailer quoting a person. None was written, since an agent
does not write one. Every limit the ratchet measures is inside its bound
(`logs/08-ratchet.log`), and `budgets.json` is unchanged.

**The archive-binding check passes without rebuilding HEAD.** The development
version carries no archive, so the check verifies the 39 recorded archives
and skips the rebuild. By `AGENTS.md` that is not a pass a merge can rest on:
a candidate merges only when its head carries its archive and the check
rebuilt it.

## Not covered

- The Moon's nodes: no independent reference for their lines here.
- No instant outside 1851 to 2149 was compared.
- The conformance suite has no vectors for this entry; none was added.
- `README.md`, `CHANGELOG.md`, `LICENSING.md` and `NOTICE` are packed files
  and were left as 3.0.0 has them. They need their relocation entries when a
  candidate is cut.
