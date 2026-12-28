# 3.1.0-rc.1: IERS EOP 20 C04 removed, the 1972 bridge

Evidence for the candidate 3.1.0-rc.1, which removes the IERS EOP 20 C04
series from the package and the repository. From 1972-01-01 to 1973-01-01
the engine takes TT from the leap-second list and UT1 from the ΔT model
`zodiacs-deltat/1` (basis `"leap-utc-model-ut1"`); the UT1 table begins on
1973-01-02 with IERS `finals2000A.all` alone; and the ΔT model's whole-year
knots of 1941.0 to 1973.0 are rounded from USNO's `historic_deltat.data`
(`docs/time.md`, `LICENSING.md`, `CHANGELOG.md`).

Every number below is copied from the JSON or text a script here wrote. The
scripts read this checkout's build (`npm run build` first), the files
committed in `scripts/time-scale-sources/`, and, where they compare with
3.0.0, the carried archive `artifacts/zodiacs-engine-3.0.0.tgz`, checked
against its SHA-256 and unpacked under `TMPDIR`, outside the checkout
(`scripts/carried-archive.mjs`). They ran with Node 24.13.0 on Apple silicon.
They measure this engine's own arithmetic against the references named; the
comparisons with 3.0.0 are regression records, not accuracy evidence.

## `sigma/`: the ΔT band's constants without C04

`derive-floor.mjs` and `derive-slope.mjs` (with `lib.mjs`, and
`Table-S15.txt`, CC BY 4.0, copied unchanged) derive again the two
constants of the model's band that were first derived with C04, from Table
S15 of Stephenson, Morrison & Hohenkerk 2016, USNO `historic_deltat.data` and
`finals2000A.all`. Both are unchanged (`sigma/README.md`, `floor.json`,
`slope.json`):

- the floor before 1956, 0.46 s: Table S15 against USNO over every day at
  0h UTC from 1962-01-01 to 1971-12-31 (3,652 days), RMS 0.457233 s, rounded
  up; the half-year rows (0.458395 s), the whole-year rows (0.452704 s) and
  the 3,650-day and 3,653-day grids (0.457336 s and 0.457182 s) round up to
  the same;
- the slope ten years after the last observation, 0.61 s a year: 0.602761 s
  a year required at 42 years over 134 launches from 1851 to 2025, on an
  annual record of Table S15 to 1940, USNO to 1973 and `finals2000A.all`
  after.

## `c04/`: the bridge against C04, aggregates only

`compare-c04.mjs` reads a copy of C04 kept outside the repository and
refuses any file but the 367-row extract 3.0.0 carried (SHA-256
`e85f6211d216b8dc1988fddef6da9c079c522e1e4830fda3ac9a4639fe317d55`) or the
whole `eopc04.1962-now` it was cut from (SHA-256
`e16cfbba34574b8bad3cf81e2e56a84c2b4bbfd3c822cf9ebdd860bf97d711dc`). It was
run on the extract, exported with `git show
origin/main:scripts/time-scale-sources/eopc04-1972.txt` to a folder outside
the checkout and deleted after the run:

```sh
TMPDIR=/outside node docs/evidence/3.1.0-rc.1-20261207/c04/compare-c04.mjs /outside/eopc04-1972.txt \
  > docs/evidence/3.1.0-rc.1-20261207/c04/results.json
```

`c04/results.json` holds no row, no per-day value, no date or sign of any
difference, and no full-precision extremum: every C04-derived aggregate is
rounded coarsely (seconds to 0.0001 s, angles to 0.001″) so no 7-decimal
daily C04 observation can be recovered (`scripts/evidence-c04-comparison.test.mjs`
holds the file to that). At 0h UTC on each of the 367 days from 1972-01-01 to
1973-01-01, all on the bridge:

- the bridge's UT1 − UTC differs from C04's by under 0.0388 s, 0.0177 s RMS
  and 0.0085 s on average; within the band of 0.03 s on 319 days and within
  twice it on all 367;
- its TT is the leap seconds' exactly (0 s), and differs from 3.0.0's by
  under 1.6e-7 s, one unit in the last place of TT in days, which 3.0.0
  reckoned as UT1 + ΔT;
- the Moon of a chart at a synthetic place (51.48° N, 0°) differs from
  3.0.0's by under 2.2e-7″; its midheaven by under 0.557″ and its ascendant
  by under 1.216″, from UT1 alone.

## `seams/`: the seams and the table from 1973-01-02

`measure-seams.mjs` (`seams/results.json`):

- 1972-01-01: on UTC input TT steps back 44.549 ms, as in 3.0.0, and UT1
  by the same 44.549 ms, the bridge's UT1 − UTC there; 3.0.0's UT1 stepped
  there by its 1972 table's value instead, which this record does not give,
  since it came from C04. On UT1 and TT input nothing steps (0 ms), the ΔT
  model giving TT − UT1 on both sides, and `elapsedDays` takes a UT1
  interval across it as given (`src/time-scale.test.ts`).
- 1973-01-02: on UTC input TT runs on (0 ms) and UT1 steps back 2.201 ms,
  from the bridge's UT1 − UTC, 0.8102012 s, to the table's first, 0.808 s.
  The table's first UT1, the one UTC input reckons at 1973-01-02T00:00:00Z,
  is 1973-01-02T00:00:00.808Z; on UT1 input TT steps forward 2.201 ms there,
  and on TT input UT1 steps back 2.201 ms. The UTC labels whose bridge UT1
  reaches the table's first UT1 are the last 2.201263 ms before 1973-01-02
  (bisected to 1.5e-5 ms, the spacing of doubles there).
- Inside the leap seconds of 1972-06-30 and 1972-12-31, on TT input at every
  millisecond, 32.184 s + (TAI − UTC) − (UT1 − UTC) − ΔT is 0 s at most.
- The largest |UT1 − UTC| on the bridge, at every minute of 1972, is
  0.8132402 s at 1973-01-01T00:00Z: 12.2320007″ of sidereal time.
- From 1973-01-02 the table reproduces each of the 19,997 daily
  `finals2000A.all` values within its bound of 0.79 ms (the largest
  difference is 0.7881 ms to four figures), and the time basis at 0h UTC
  of each of those days on UTC, UT1 and TT input, 59,991 records, is the
  carried 3.0.0 archive's to the bit but the table's digest
  (`064d98b4a531053a` to `e9c16e213326bfa3`); none of them is on the bridge.

## `deltat/`: the ΔT model against C04-free references

`measure-deltat.mjs` (`deltat/results.json`), the model with its table of
this candidate, digest `8b631e8e2776bd7d`:

- every observed day of `finals2000A.all` from 1973-01-02 to 2026-09-24
  (19,624): under 0.0834 s (largest on 1998-05-29), 0.023 s RMS;
- gate 1's ten values (`src/fixtures/iers-10.json`): under 0.0306 s;
- USNO's whole-year rows of 1941.0 to 1973.0, which the knots round: 0.004 s
  at most, to the rounding of binary64;
- USNO's half-year rows of 1962.5 to 1972.5, between the knots
  (`src/fixtures/usno-deltat-holdout.json`): 0.031 s at most (at 1970.5), to
  the rounding of binary64, 0.0171 s RMS.

## `site-parity/`: the site-parity fixtures

The expected values of `src/techniques/site-parity.test.ts` are the site's
code (commit `67cccac5`) run on the engine; the three ΔT knots of 1962 to
1968 move what it computes for births and targets in 1961 to 1969 by a few
milliseconds. The site's code was run here on the carried 3.0.0 archive and
on this tree's packed build (`docs/evidence/techniques-2026-09-29/site-parity.mjs`
with `docs/evidence/continuous-utc-20261117/site-parity-default.mjs`, on a
`git archive` copy of the site), and `merge-site-parity.mjs` keeps every
committed output that the candidate does not change, byte for byte, and
takes the new run's for the cases it does (`site-parity/results.json`):
21 of the 1,120 cases of `returns.json` and `void-of-course.json`, each with a
birth or a target in 1961 to 1969; `moon-sign.json`, `composite.json`,
`aspect-patterns.json` and `dignities.json` do not change. The committed
fixtures were written on Linux x64, and this machine's arithmetic already
differs from them on 24 cases of R-SC, 18 of R-LC and 3 of V-W, with 3.0.0 as
with this build and on Node 22.22.2 as on 24.13.0 (the known differences of
Apple silicon; CI runs on Linux x64). Three changed cases fall among those:
R-SC 14 and 56 and R-LC 48. They take this machine's new output, the only one
known when it was committed. Linux x64 confirmed them: in CI run 47978855415
on the source commit `7f87a65e`, `src/techniques/site-parity.test.ts` passed
all six of its tests on Node 20, 22 and 24, R-SC 14 and 56 and R-LC 48 among
the cases they check.

## `results/`

- `package-contents.txt`: `npm run package:contents` on this build, every
  entry point's import graph and its budget, and the package beside the
  DE440 pack and the minor-body tables against the cap.
- `dry-run-archive.json`: the archive a clean copy of this tree packs, as
  `docs/evidence/3.0.0-20261127/measure-archive.mjs` reads it, before the
  candidate's archive is packed and carried. It is a dry run: the carried
  archive is measured again when it is packed.

The carried archive, `artifacts/zodiacs-engine-3.1.0-rc.1.tgz`, is the dry
run's bytes: SHA-256
`39764df0471fa78001731ac2376aad9d9e7bc60c65851f65b15708a47a01b475`, 2,898,586
bytes, 107 files, as `dry-run-archive.json` records. The Pack job of CI run
47978855415 (Linux x64, Node 22.23.5) packed the source commit `7f87a65e` to
the same SHA-256, bit for bit, and that is the file carried.
