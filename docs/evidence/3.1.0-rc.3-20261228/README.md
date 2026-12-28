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
