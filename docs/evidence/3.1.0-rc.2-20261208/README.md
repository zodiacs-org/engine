# 3.1.0-rc.2: the dates of the time-scale data

Evidence for the candidate 3.1.0-rc.2, which adds `TIME_SCALE_DATA` and its
type `TimeScaleData` to `@zodiacs/engine/time` and the root: the dates of
the IERS leap-second list and UT1 − UTC table the time basis reads, written
by `scripts/build-time-scales.mjs` beside the tables (`CHANGELOG.md`,
`docs/time.md`). No value the engine computes changes, and the candidate
makes no accuracy claim, so this directory holds sizes only. The conformance
results, regenerated with Node 22.22.2, differ from 3.1.0-rc.1's in the
engine version alone (`conformance/RESULTS.md`).

Every number below is copied from a file in `results/`. They were measured
with Node 24.13.0 on Apple silicon.

## `results/`

- `package-contents.txt`: `node scripts/verify-package-contents.mjs` on this
  build, every entry point's import graph and its budget, and the package
  beside the DE440 pack and the minor-body tables against the cap: 108
  files, the rest 1,451,925 bytes of 1,463,000.
- `dry-run-archive.json`: the archive a clean copy of this tree packs, as
  `docs/evidence/3.0.0-20261127/measure-archive.mjs` reads it, before the
  candidate's archive is packed and carried. It is a dry run: the carried
  archive is measured again when it is packed.

The clean copy was packed from this build with
`COPYFILE_DISABLE=1 npm pack --ignore-scripts` on Node 24.13.0. The dry
run's archive has SHA-256
`15faa40c3f83c5b8adb5c116a7fd6490ff9c7befd1db1209d279adf5fa76d7bc`, 2,900,642
bytes and 108 files; `node scripts/verify-packed-consumer.mjs` passed on it.

The carried archive, `artifacts/zodiacs-engine-3.1.0-rc.2.tgz`, is the dry
run's bytes: SHA-256
`15faa40c3f83c5b8adb5c116a7fd6490ff9c7befd1db1209d279adf5fa76d7bc`, 2,900,642
bytes, 108 files, 4,941,477 unpacked, as `dry-run-archive.json` records.
The Pack job of CI run 47995314384 (Linux x64, Node 22.23.5) packed the
source commit `29e3736c` to the same SHA-256, bit for bit, and that is the
file carried. In that run the engine jobs on Node 20, 22 and 24 each passed
155 test files, skipped `src/de440-kernel.test.ts`, which the tier-B job
runs, and failed only `scripts/root-unchanged.test.mjs`, which can pass only
once this archive is carried; `src/techniques/site-parity.test.ts` and
`src/time-scale-near-end.test.ts`, which differ in their last bits on Apple
silicon, passed there.

Against the carried archive of 3.1.0-rc.1
(`artifacts/zodiacs-engine-3.1.0-rc.1.tgz`, unpacked outside the checkout),
the package holds one more file, the declaration file of the new constant
(`dist/time-scale-data-*.d.ts`). Every import graph that loads the chunk
holding the time basis grows by 354 bytes, and the root's, `./core`'s and
`./time`'s by 392; the other nine keep their sizes (`CHANGELOG.md`, *Sizes
and budgets*; the budgets and their comments are in
`scripts/verify-package-contents.mjs`).
