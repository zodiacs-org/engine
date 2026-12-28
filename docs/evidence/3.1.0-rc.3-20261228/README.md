# Ordered house assignments in 3.1.0-rc.3

The change is to the label returned by `houseOf` and used by
`birthWindow`. The definitions are in [House systems](../../guide.md#house-systems),
[Birth-time windows](../../guide.md#birth-time-windows) and
[House position of a body](../../houses.md#house-position-of-a-body).
A longitude lies on the ecliptic for this calculation. The separate
`housePosition` API can also take a body's latitude.

## Check the examples

Run from the repository root with Node 22.22.2 and a temporary directory
outside the checkout. The source commit can use `--build` after
`npm run build`. The command below uses the archived packages directly.

```sh
npm ci
d=docs/evidence/3.1.0-rc.3-20261228
node "$d/compare.mjs" | diff -u "$d/results/compare.json" -
```

[The comparison](compare.mjs) places the Sun at the start of a synthetic
one-minute window on the Greenwich meridian at midnight UTC on 21 June
2021. It projects the Sun's ecliptic longitude onto local east and down,
using the sidereal time and obliquity supplied by the calculation. This
checks the assignment independently of the cusp lookup. It does not
measure the error in the position, the clock or the cusps.

In [the results](results/compare.json), the labels are in archive order.
At 70 degrees north the cusps run in descending order and the Sun moves
from house 1 to house 9. At 40 degrees north it stays in house 4. Both
the default ephemeris and the opt-in DE440 pack give these labels. The
reader checks the bytes and writer identity of both sets of envelopes.
Natal envelopes store positions and cusps, not the window's house labels.

The boundary tests in `src/house-of.test.ts` and
`src/house-boundary.test.ts` include adjacent representable values,
a full turn and a half turn. Mixed and coincident lists have a
first-forward compatibility rule. The tests do not assign a unique
geometric answer to overlapping sectors. The conformance suite scores
angles and cusps separately and awards no credit for these examples.

The two engine result files in `conformance/results/` were regenerated
with the harness on Linux x64, Node 22.22.2. Some residuals differ in
the last digits from the earlier committed results. Both archives give
the same residuals on the same host. The verdicts did not change.

## Compare the ordered sectors

[The plane test](planes.mjs) uses the definitions in
[House position of a body](../../houses.md#house-position-of-a-body).
For each division of the prime vertical or equator, the north direction
and that division span a plane. The side of each plane containing the
test longitude gives its sector without using the computed cusps.
This synthetic grid fixes the obliquity at 23.44 degrees, tries every
integer degree of meridian right ascension at the latitudes listed in
the script and checks 24 longitudes per circle. The program fails if
a point is too close to a plane for this test. It checks no ambiguous
Topocentric sector, clock, ephemeris or switch time. The two columns of
[differences](results/planes.json) follow the listed archive order.

## Verify the archived packages

The [archive measurement](results/archive.json) comes from the Node 22.22.2
Pack output. [Package contents](results/package-contents.txt) lists each
import graph, its existing limit and the package total. The carried
tarball is the file used for the packed consumer checks. The [writer
evidence](../records-2.0.0-20261120/README.md) preserves earlier fixtures.

The suite checks verdicts. To compare the actual residuals as well,
[the separate run](residuals.mjs) feeds both archived builds to the
same adapter on the same machine. It requires complete equality of the
result documents except for the engine version. The [saved comparison](results/residuals.json)
records the two archive hashes and the counts for both ephemerides.

```sh
node "$d/planes.mjs" | diff -u "$d/results/planes.json" -
node "$d/residuals.mjs" | diff -u "$d/results/residuals.json" -
node docs/evidence/3.0.0-20261127/measure-archive.mjs artifacts/zodiacs-engine-3.1.0-rc.3.tgz | diff -u "$d/results/archive.json" -
npm run build
node scripts/verify-package-contents.mjs | diff -u "$d/results/package-contents.txt" -
```

Before the new archive was present, the root comparison failed in setup
and the ratchet rejected the failed test report. The history check
skipped the rebuild of HEAD. None of those outcomes is a passing gate.
Use the commit containing the archive for the full checks in
[CONTRIBUTING.md](../../../CONTRIBUTING.md).
