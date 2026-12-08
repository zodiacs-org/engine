# Time

How `@zodiacs/engine` turns a birth time into the two times a chart needs, and
how `@zodiacs/engine/geo` turns a local wall time into that birth time. The
evidence for everything stated here is in
[`docs/evidence/time-2026-09-28/`](evidence/time-2026-09-28/README.md), and for
what the review of rc.15 changed, in
[`docs/evidence/rc15-20260929/`](evidence/rc15-20260929/README.md).

## Two times per chart

The Earth's rotation, and so sidereal time, the angles and the houses, runs on
**UT1**. The planets' motion, and so every position, runs on **Terrestrial
Time (TT)**. Their difference is ΔT = TT − UT1, about 69 s in 2026.

A birth input's `utc` is an instant on the scale its `timeScale` names:

| `timeScale` | The instant is | Typical source |
| --- | --- | --- |
| `"utc"` (default) | Coordinated Universal Time | a clock, or `@zodiacs/engine/geo` |
| `"ut1"` | UT1 | an astronomical reduction |
| `"tt"` | TT | an ephemeris or an event table in TT |

Any other value, including `null`, throws `RangeError`. A `ChartInput` carries
`timeScale` only when it is not UTC.

### From an instant to UT1 and TT

| Instant (on UTC) | TT | UT1 | `timeScale.basis` | `deltaT.model` |
| --- | --- | --- | --- | --- |
| before 1972-01-01 | UT1 + ΔT(model) | the instant read as UT1 | `"delta-t"` | `"zodiacs-deltat/1"` |
| 1972-01-01 to 1973-01-01 (from 3.1.0-rc.1) | UTC + (TAI − UTC) + 32.184 s | TT − ΔT(model), UT1 solving UT1 = TT − ΔT(UT1) | `"leap-utc-model-ut1"` | `"zodiacs-deltat/1"` |
| 1973-01-02 to 2027-10-02 | UTC + (TAI − UTC) + 32.184 s | UTC + (UT1 − UTC) | `"iers"` | `"iers-utc/1"` |
| after 2027-10-02 | UTC + 37 s + 32.184 s, exactly UTC + 69.184 s | TT − ΔT(model), UT1 solving UT1 = TT − ΔT(UT1) | `"continuous-utc"` | `"zodiacs-deltat/1"` |
| any, with `deltaT` pinned | UT1 + the pin | as above | `"pinned"` | `"pinned"` |

- **TAI − UTC** comes from the IERS leap-second list, `leap-seconds.list` as
  IERS serves it (retrieved 2026-09-29, sha256
  `db5a895f16853b03bfc865e8d68f9fc8710ef1740e3400c701cd46a5bbbc3433`, updated
  2026-07-06 through Bulletin C 72, **expires 2027-06-28**), checked against
  its own SHA-1 line. rc.15's first cut shipped tzdata 2025c's copy, which
  expired on 2026-06-28; the two hold the same leap seconds. After the expiry the
  last value, 37 s, is carried, and the result says so
  (`leapSeconds.listed: false`): the list says nothing about later dates.
- **UT1 − UTC** comes from IERS from 1973-01-02, the first day of
  `finals2000A.all` of 2026-09-24 (sha256
  `cc80680ec05c91b65e7d02c6068fe0d44dd0998dc880551975092d2d14aa8e18`), its
  Bulletin A columns (58, the flag; 59 to 68, UT1 − UTC; 69 to 78, its formal
  error), observed through 2026-09-24 and predicted to 2027-10-02. The engine
  stores UT1 − TAI, which runs smoothly through leap seconds, in whole
  milliseconds every third day of those rows from the first, and on the last
  (table digest `e9c16e213326bfa3`), and interpolates linearly. That
  reproduces each of the 19,997 days within its bound of 0.79 ms (the largest
  difference is 0.7881 ms to four figures,
  [`evidence/3.1.0-rc.1-20261207/seams/results.json`](evidence/3.1.0-rc.1-20261207/seams/results.json)). The rows the table is
  built from are committed with its generator (`scripts/time-scale-sources/`).
  Up to 3.0.0 the table also held 1972, interpolated from the IERS EOP 20 C04
  series (table digest `064d98b4a531053a`); from 3.1.0-rc.1 neither the
  package nor the repository holds a value or a row of C04. From 1973-01-02
  every knot is 3.0.0's, and the time basis of every day of the table, at
  0h UTC on UTC, UT1 and TT input (59,991 records), is the carried 3.0.0
  archive's to the bit but the table's digest (the same file,
  `src/time-scale.test.ts`).
- **The 1972 bridge** (from 3.1.0-rc.1, basis `"leap-utc-model-ut1"`): from
  1972-01-01 to 1973-01-01 TT comes from the leap seconds as on the IERS
  basis, exactly, and UT1 from that TT through the ΔT model, UT1 = TT −
  ΔT(UT1), solved by the continuous-UTC rule's four fixed-point steps. The
  chart reports `ut1MinusUtc` as (TAI − UTC) + 32.184 s − ΔT, `source`
  `"model"`, `sigma` the model's observed band, 0.03 s, and `leapSeconds`
  `{ taiMinusUtc, listed: true }` (10, 11 or 12 s). Inside the leap seconds
  of 1972-06-30 and 1972-12-31, on TT or UT1 input, the old TAI − UTC holds
  and 32.184 s + (TAI − UTC) − (UT1 − UTC) is ΔT exactly. Against IERS EOP 20
  C04, read from a copy outside the repository, the bridge's UT1 − UTC at 0h
  UTC on each of the 367 days differs by at most 0.0388 s, 0.0177 s RMS, and
  within 0.03 s on 319 days and 0.06 s on all; TT is the
  leap seconds' exactly and the Moon within 2.2e-7″ of 3.0.0's, and the
  midheaven of a chart at 0h UTC moves from 3.0.0's by up to 0.557″, the
  ascendant at 51.48° N by up to 1.216″
  ([`evidence/3.1.0-rc.1-20261207/c04/results.json`](evidence/3.1.0-rc.1-20261207/c04/results.json); only those aggregates are
  committed). The largest |UT1 − UTC| on the bridge is 0.8132 s, at
  1973-01-01T00:00Z, after the leap second.
- **The ΔT model** `zodiacs-deltat/1` (`src/deltat.ts`,
  `@zodiacs/engine/deltat`, since 0.1.1-rc.8) is the reconstruction of
  Stephenson, Morrison & Hohenkerk 2016 up to 1941, observed values after
  that (from 3.1.0-rc.1, USNO's `historic_deltat.data` at each whole year to
  1973.0 and IERS `finals2000A.all` after, table digest `8b631e8e2776bd7d`,
  which `scripts/build-deltat-table.mjs` rebuilds from the committed files),
  then Bulletin A's predictions and a damped extrapolation. Its 1-σ band is 0.03 s where observed and grows with the
  years since the last observation (about 12 s by 2050, 42 s by 2100); before
  1620 it is an estimate rather than a calibrated band. It is within 0.031 s
  of IERS `finals2000A.all` on ten dated values from 1977 to 2026 and within
  0.084 s on each of its 19,624 observed days from 1973-01-02 to 2026-09-24
  (0.023 s RMS), and within 0.031 s, to the rounding of binary64 (0.0171 s
  RMS), of USNO's half-year values from 1962.5 to 1972.5, which lie between
  its knots
  ([`evidence/3.1.0-rc.1-20261207/deltat/results.json`](evidence/3.1.0-rc.1-20261207/deltat/results.json)). Up to 3.0.0 three
  of its knots, 1962.0, 1966.0 and 1968.0, came from IERS EOP 20 C04 and were
  0.01 s from USNO's; the floor of its band before 1956, 0.46 s, and its slope
  ten years after the last observation, 0.61 s a year, were derived again
  without C04 and did not change ([`evidence/3.1.0-rc.1-20261207/sigma/`](evidence/3.1.0-rc.1-20261207/sigma/README.md)). It is
  used where UTC as a leap-second scale is not defined (before 1972), for UT1
  in 1972, and after the UT1 table.
- **The continuous-UTC rule** (from 2.0.0-rc.3): after the
  UT1 table UTC is taken to run on with no further leap second, so TAI − UTC
  stays 37 s and TT = UTC + 69.184 s exactly, and UT1 comes from TT through
  the ΔT model. The chart reports it as `basis` `"continuous-utc"`, with
  `ut1MinusUtc` the model's UT1 − UTC (`source` `"model"`, `sigma` the
  model's ΔT band) and `leapSeconds` `{ taiMinusUtc: 37, listed: false }`.
  The sources committed for it
  ([`evidence/continuous-utc-20261117/`](evidence/continuous-utc-20261117/README.md)):
  IERS Bulletin C 72 (6 July 2026: no leap second at the end of December
  2026, UTC − TAI = −37 s until further notice); tzdb 2026f's NEWS (released
  2026-10-27: "No more leap seconds, and leap second tables no longer
  expire"); and JPL Horizons, whose TDB − UT, which it reckons on UTC after
  1962, is 69.1845 s at five instants from 2028 to 2199. The rule assumes the
  list holds no leap second after 2017-01-01, and the time-scale generator
  refuses a list that does (`scripts/build-time-scales.mjs`). Up to
  2.0.0-rc.2, and in 1.1.0, UTC after the table was read as UT1, UT1 − UTC
  taken as 0 ± 0.9 s, and TT = UT1 + ΔT(model): TT − UTC was 69.418 s at
  2028-06-15T12:00Z, 69.654 s at 2030, 71.491 s at 2050, 79.033 s at 2100
  and 125.844 s at 2199-06-19, and on the DE440 pack the Moon was 28.26″ from
  Horizons at 2199-06-19, where it is now 0.51″, compared raw on two
  different ecliptics of date (Horizons' IAU 1976/80, the engine's IAU
  2006/2000A; the share of each is not separated). Charts given on TT or UT1, and pinned charts, keep
  their TT and UT1 to the bit; their recorded UTC and time scale change.
- **A pin**, `deltaT` in seconds, fixes ΔT = TT − UT1. UT1 still comes from
  the instant (for UTC from 1973-01-02, with UT1 − UTC from the table; in 1972
  and after it, with UTC read as UT1 within 0.9 s, as before continuous UTC
  after it; up to 3.0.0 a pin read 1972 from the table too).

For `"tt"` input the steps run backwards: TT → TAI = TT − 32.184 s → UT1 =
TAI + (UT1 − TAI); UTC is TAI − (TAI − UTC) with the TAI − UTC in force at
that TAI. Before 1973-01-02 and after the table, UT1 solves TT = UT1 +
ΔT(UT1), and after the table UTC is TT − 69.184 s. For `"ut1"` input from
the table's first UT1 (below), TAI is found from UT1 − TAI, then UTC, and TT
follows; before it, TT = UT1 + ΔT(UT1), and UTC follows from TAI. Inside a
leap second, 23:59:60 on UTC, the old TAI − UTC and UT1 − UTC are still in
force; JavaScript has no timestamp for that reading, and the engine uses the
one JavaScript gives it, the next day's 00:00:00 (the UTC instant that
`@zodiacs/engine/timing` scans from). rc.15's first cut read UT1 one second
early inside a leap second on TT input (ΔT 69.593 s instead of 68.593 s at the
end of 2016), and reported a UT1 − UTC that did not add up on UT1 input.

UT1 input is on the IERS basis from the table's first UT1, the one UTC input
reckons at 1973-01-02T00:00:00Z, 1973-01-02T00:00:00.808Z, to 2027-10-02, and
on the 1972 bridge from 1972-01-01 before it. TT input is on the leap seconds
when its UTC reckoned with the ΔT model is from 1972-01-01, as up to 3.0.0,
and then on the bridge or the IERS basis as its UTC from the leap seconds
falls before or from 1973-01-02. At that seam, on UTC input, TT runs on and
UT1 steps back 2.2012 ms, from the bridge's UT1 − UTC (0.8102 s) to the
table's (0.808 s), so the last 2.2013 ms of UTC labels before 1973-01-02 have
a UT1 the table owns: UTC to UT1 and back from one of them comes back on the
IERS basis, up to 2.21 ms later. At 1972-01-01, on UTC input, TT steps back
44.549 ms, as up to 3.0.0, from UT1 + ΔT to the leap seconds, and UT1 steps
back by the same 44.549 ms, the bridge's UT1 − UTC there (up to 3.0.0 UT1
stepped there by the 1972 table's value instead); on UT1 and TT input
nothing steps there any more, the ΔT model giving TT − UT1 on both sides
([`evidence/3.1.0-rc.1-20261207/seams/results.json`](evidence/3.1.0-rc.1-20261207/seams/results.json)). The table then answers, and `ut1MinusUtc` is its value, band and source, also where the
instant's UTC falls a fraction of a second past the table's last day (up to
0.148 s; the last interval is carried on). rc.15's first cut labelled such
instants near the table's ends `"fallback"` with σ 0.9 s, and on TT input took
UT1 − UTC as 0 there.

Every sample of a calculation, including the ±0.001-day samples behind each
speed, is taken on the same scale and pin. A speed is the change of longitude
between its samples divided by the time between them: 0.002 day (the true
node's, 0.5 day) on the input's scale, or their TT interval where a leap second
or a step of the time basis lies between them: at 1972-01-01 on UTC input (on
UT1 input, from 3.1.0-rc.1, the ΔT model gives TT on both sides, and the
interval is taken as given), at 1973-01-02 on UT1 input, where UT1 moves from
the model to the table (TT by 2.2 ms), at the
table's last day, where UT1 − UTC moves from the table to the model (by under 0.01 s
on UTC input: from −0.148 s to −0.146 s; up to 2.0.0-rc.2, to its 0 ± 0.9 s
fallback), and where
the ΔT model hands over from its spline to its knots at 1941.0, where it steps
13.95 ms. rc.15's first cut divided by 0.002 day there too: its speeds were
1.005787 times this rate within 86.4 s of a leap second, 0.9997422 times it at
1972-01-01, 1.000845 times at the table's last day and 0.9999193 times at
1941.0 (`docs/evidence/rc15-20260929/time-basis-fixes.json`).

### What a chart reports

`chart.deltaT` is `{ seconds, sigma, model, table, tableDigest, segment }`:

- `model` `"iers-utc/1"`: `seconds` = 32.184 + (TAI − UTC) − (UT1 − UTC);
  `sigma` the IERS formal error of UT1 − UTC (the largest observed one of the
  year, or the prediction's) plus the table's own 0.79 ms; `table` is the `finals2000A.all` file's date,
  `tableDigest` the UT1 table's, and `segment` `"observed"` or `"predicted"`.
- `model` `"zodiacs-deltat/1"`: the model's value and band, `table`
  `DELTA_T_TABLE.version`, and its segment (`"long-term"`, `"reconstructed"`,
  `"observed"`, `"predicted"`, `"extrapolated"`).
- `model` `"pinned"`: the pin; `sigma`, `table` and `tableDigest` are null.

`chart.timeScale` is `{ input, basis, ut1MinusUtc, leapSeconds }`:
`ut1MinusUtc` is `{ seconds, sigma, source }` with `source` `"observed"`,
`"predicted"`, `"model"` on the 1972 bridge and after the table on the
continuous-UTC rule (the model's UT1 − UTC, with the ΔT band; UTC, UT1 or TT
input), or `"fallback"` (0 ± 0.9 s) for a pin on UTC input in 1972 and after
the table, and is null
before 1972 and with a pin on UT1 or TT input. Up to 2.0.0-rc.2 UTC or TT
input after the table gave `"fallback"` and UT1 input there null.
`leapSeconds` is `{ taiMinusUtc, listed }` where TT came from the leap
seconds, the 1972 bridge and the continuous-UTC rule included, and null
otherwise. Where both are
given, 32.184 s + `taiMinusUtc` − `ut1MinusUtc.seconds` is `deltaT.seconds`,
inside a leap second too; on the continuous-UTC rule within 1e-12 s on UTC,
UT1 and TT input from the table's end to the far end of `EPHEMERIS_SPAN`,
because `ut1MinusUtc.seconds` is taken as 69.184 s − ΔT there, not from the
two instants in milliseconds since 1970, which round to about 8 µs by 3998
(`src/time-scale-continuous.test.ts`).

After the table, with no pinned ΔT, the engine's ΔT is one its model
extrapolates (`basis` `"continuous-utc"`, `segment` `"extrapolated"`), and
nothing measures how far that is from the ΔT the date will have. A chart then
holds `"delta-t-extrapolated"` in its `flags`. The model's segments are read
at the instant's UT1, so on UTC input from 2027-10-02T00:00:00.001Z to
00:00:00.146Z, where UT1 (UTC − 0.146 s) is still on the table's last day,
the segment is `"predicted"` and the chart is not flagged; from
00:00:00.147Z it is `"extrapolated"` and flagged. On UT1 and TT input UT1 is
past the end from its first millisecond. On UT1 input TT carries that
ΔT, so the bodies can be off by about `deltaT.sigma` seconds times each
one's rate, on top of the ephemeris's own error. On TT input UT1 carries it
instead: the bodies stay put, but the houses and angles turn with UT1, so a
chart given on TT carries the flag where it has houses, and not without them.
On UTC input, on the continuous-UTC rule, UT1 carries it too, as on TT input,
and TT rests only on the rule's assumption of no further leap second; the
flag is still set on every such chart, as before, so that a record and a
caller that test for it keep seeing it, but it now qualifies the houses, the
angles and what else turns with UT1. Up to 2.0.0-rc.2 TT carried the ΔT on
UTC input too.
A caller may echo the flag only where the chart derives it. `calc()`,
`houses()` and `events()` flag their results and widen their bounds by the
same rule (calc.md, *Bounds*). Natal receipts of the time-basis sets carry
the flag where the record's ΔT, time scale and houses show it; one written by
an engine from 1.1.0-rc.10, the first to set it, without it there is refused,
and one written earlier is still read without it. Before 1972 the model's ΔT is reconstructed
from observations of the past, not extrapolated, so no chart is flagged
there.

astronomy-engine keeps one ΔT function for its whole module. The engine
installs a constant ΔT for each sample and restores its model,
`deltaT` from `@zodiacs/engine/deltat`, when every call returns. Code that calls
astronomy-engine directly should install that model too
(`SetDeltaTFunction(deltaT)`). The nutation is the engine's own
(`src/nutation.ts`), computed for each TT, so no calculation depends on what
was computed before it. astronomy-engine's own nutation, which the engine no
longer calls, reuses the one it computed last for any time within 1e-6 day
(86 ms), so code that calls astronomy-engine directly can see two calculations
at almost the same TT differ in the twelfth decimal of a degree.

### The time bands

Two of a chart's records are 1-σ bands: d, `deltaT.sigma`, the ΔT band (null
for a pin), and u, `timeScale.ut1MinusUtc.sigma`, the UT1 − UTC band (none
before 1972, for UT1 input after the table, or with a pin on UT1 or TT
input). From them and the instant's scale and basis, `timeBands(record)` in
`@zodiacs/engine/time` (from 1.1.0-rc.2) gives the 1-σ bands of the TT and
the UT1 the engine used, in seconds, reading d and u as 0 where there are
none:

| input | basis | `tt`, the band of TT | `ut1`, the band of UT1 |
| --- | --- | --- | --- |
| `tt` | any | 0 | d |
| `ut1` | any | d | 0 |
| `utc` | `leap-utc-model-ut1`, from 1972-01-01 to 1973-01-01 (from 3.1.0-rc.1) | 0 | d |
| `utc` | `iers`, from 1973-01-02 to 2027-10-02 | 0 | u |
| `utc` | `pinned` | u | u |
| `utc` | `continuous-utc`, after 2027-10-02 | 0 | d |
| `utc` | `delta-t`, after 2027-10-02 up to 2.0.0-rc.2 | √(u² + d²) | u |

On TT input the instant is TT, and UT1 = TT − ΔT; on UT1 input TT = UT1 +
ΔT. On UTC input on the IERS basis, which a pin replaces, TT comes from the
leap seconds: exactly up to 2027-06-28, when the shipped list expires, and
after it with the list's last value carried and no band for a leap second
not yet announced. So its band is 0, and UT1 carries the band of UT1 − UTC
(on that basis d is u). With a pin, TT = UT1 + the pin, which is exact, so a
pin on TT or UT1 input gives 0 for both, and a pin on UTC input gives both
the band of UT1 − UTC, which UT1 takes from UTC. On the 1972 bridge TT comes
from the leap seconds as on the IERS basis, so its band is 0, and UT1 = TT −
ΔT carries d, the model's observed 0.03 s (there u is d). On the ΔT model before 1972
u is 0: civil time is read as UT1 by definition, and TT carries d. After the
table, on the continuous-UTC rule, TT comes from the leap seconds as on the
IERS basis, so its band is 0, and UT1 = TT − ΔT carries d (there u is d). Up
to 2.0.0-rc.2 UT1 − UTC was 0 within ±0.9 s there, so UT1 carried the 0.9 s,
and TT both bands, combined as the root of the sum of their squares; a
record of that basis still gives those bands.

So on UTC input from 1972-01-01 on without a pinned ΔT the band of
TT, which moves the planets, is 0, and the time basis's band falls on UT1,
which turns the Earth. `@zodiacs/engine/calc` carries the two bands into its
positions, angles, cusps and events, to first order ([calc.md](calc.md),
*Bands*).
The bands step where the time basis steps, and `src/time-bands.test.ts`
checks each of these a millisecond either side: at 1956.0
(1956-01-01T12:00Z, UT1), where the model's σ falls from 0.46 s to the
observed 0.03 s; at 1972-01-01, where the band of TT falls from 0.03 s to 0
and that of UT1 rises from 0 to the model's 0.03 s (up to 3.0.0, to the 1972
table's own band); at 1973-01-02, where that of UT1 falls to 2.103 ms
(`finals2000A.all`'s largest observed formal error of 1973, 1.313 ms, plus
the table's 0.79 ms); after 2026-09-24, the last observed day, where the predictions'
formal errors take over; and after 2027-10-02, the table's last day, where
the band of UT1 becomes the model's d, 0.124 s a millisecond later, and that
of TT stays 0 (up to 2.0.0-rc.2 the band of UT1 became 0.9 s and that of TT
√(0.81 s² + d²), 0.908 s). The IERS formal error taken also changes at the start of
each year (*What a chart reports*). The step of ΔT itself at 1941.0 leaves its
σ unchanged, and no band is added for a leap second not yet announced after
the leap-second list expires on 2027-06-28.
At a step's own instant the side taken can depend on the input and the
function. 1.1.0-rc.2's formal run of the time bands (check C1b,
[`evidence/1.1.0-rc.2-20261102/time-bands/RESULTS.md`](evidence/1.1.0-rc.2-20261102/time-bands/RESULTS.md))
found, at 2026-09-24T00:00Z, `calc()` and `houses()` on TT and on UT1 input
recording the prediction's σ (source `"predicted"`), where UTC input and
`chart()` on the same TT and UT1 input record the observed one; and at
1956.0, `calc()` and `houses()` on TT input recording the model's 0.46 s,
where the other inputs and `chart()` record the observed 0.03 s. A
millisecond either side of both steps, those inputs and functions record the
same σ.

A band is not a bound and not an error. It inherits σ's nature: on the IERS
basis the IERS formal error plus 0.79 ms, which is optimistic in the
predicted segment, where the formal errors of Bulletin A's predictions are
smaller than the errors those predictions turn out to have; on the ΔT model
0.03 s where observed and a band that grows with the years since the last
observation after it, and before 1956 a band built from measured indicators,
before 1620 an estimate rather than a calibrated 1-σ (zodiacs.org's
`docs/platform/evidence/deltat-2026-09-25/`); after the table, the model's
extrapolated band (up to 2.0.0-rc.2 on UTC input, the ±0.9 s range taken as
a 1-σ). It leaves out the input time's own uncertainty and how
far a civil time before 1972 was from UT1. `timeBands` reads the two bands,
the scale and the basis only, and recomputes no σ, so a record read back
gives the bands the engine gave. Root charts and natal envelopes carry no
band of their own, and nor do the events of `@zodiacs/engine/sky`,
`@zodiacs/engine/timing` and the root's crossing search; theirs follow from
the fields they record, through `timeBands`.

## Without the ephemeris: `@zodiacs/engine/time`

`@zodiacs/engine/time` (from 1.1.0-rc.2) exports the clock and the frame of
date a chart is computed on, for code that calls astronomy-engine itself. It
loads no ephemeris: no module in its import graph imports astronomy-engine
(`npm run exports:smoke` checks the build), and the root entry does not
import it.

| Export | What it gives |
| --- | --- |
| `timeBasis(ms, scale?, pin?)` | an instant's UT1 and TT, days from 2000-01-01T12:00 on each scale (`ut1Days`, `ttDays`), with the `deltaT` and `timeScale` records a chart reports (above); `ms` is the instant on `scale` (UTC unless given) in milliseconds since 1970, and `pin` a ΔT in seconds |
| `elapsedDays(before, after, days)` | the time between two samples taken `days` apart on an input's scale: `days` where both lie in one piece of the time basis, else the TT between them (*From an instant to UT1 and TT*, on speeds) |
| `EPHEMERIS_SPAN` | the TT span over which astronomy-engine is evaluated, the root's own object |
| `tilt(tt)` | at `tt`, days of TT from J2000.0: IAU 2000B's Δψ and Δε (arcseconds), the IAU 2006 mean obliquity and the true obliquity (degrees), and the equation of the equinoxes (arcseconds) |
| `eclipticFrame(tt)` | the rotation from astronomy-engine's EQJ (the J2000 mean equator and equinox) to the mean ecliptic and equinox of date, with that instant's tilt |
| `meanEcliptic(frame, x, y, z)` | an EQJ vector on the mean ecliptic and equinox of date |
| `eclipticOfDate(x, y, z, tt)` | an EQJ vector's longitude and latitude on the true ecliptic and equinox of date, degrees |
| `DELTA_T_IERS_MODEL`, `TIME_SCALE_NAMES` | `"iers-utc/1"`, the root's own value, and the frozen list `["utc", "ut1", "tt"]` |
| `TIME_SCALE_DATA` | from 3.1.0-rc.2, the dates of the IERS data `timeBasis` reads in this build, the root's own frozen object, each a `YYYY-MM-DD` that stands for its 0h UTC: `leapSeconds.updated` and `leapSeconds.expires` (from it `leapSeconds.listed` is false); `ut1.version` and `ut1.digest`, as a chart's `deltaT.table` and `deltaT.tableDigest` name the table; `ut1.from`, the table's first day, `ut1.observedTo`, after which `ut1MinusUtc.source` is `"predicted"`, and `ut1.to`, after which the basis is `"continuous-utc"`; and `expires`, the earlier of `leapSeconds.expires` and `ut1.to`. `scripts/build-time-scales.mjs` writes it with the tables, so a refresh moves both |
| `timeBands(record)` | the 1-σ bands, in seconds, of the TT and the UT1 of a recorded instant, `{ tt, ut1 }`, from its `deltaT` and `timeScale`: a `TimeBasis`, a chart, a calc instant, or a natal envelope's result from the time-basis set on (*The time bands*, above) |

The entry also exports the types these take and give: `TimeBasis`,
`TimeScale`, `TimeScaleName`, `Ut1MinusUtc`, `LeapSeconds`, `DeltaT`,
`DeltaTSegment`, `Tilt`, `EclipticFrame`, `TimeBands` and, from 3.1.0-rc.2,
`TimeScaleData` (`api/time.api.md`).

Each function is the one the engine computes with (`src/time-scale.ts`,
`src/nutation.ts`, `src/frame.ts`), behind a check. It throws `RangeError`
for an `ms` that is not a number within the range of a `Date`, a `scale`
other than the three, a `pin` that is not a finite number of seconds at most
1e10 in size, a `days`, `tt`, `x`, `y` or `z` that is not a finite number,
and a vector with no direction, such as the zero vector. That is all it
checks. `elapsedDays`' two records and `meanEcliptic`'s frame are taken to be
ones `timeBasis` and `eclipticFrame` gave: another object can throw
`TypeError`, as `{}` does, or give NaN, as a frame with no rows does. A
finite `tt` is not refused however far it lies from the years the series are
for: at 1e300 `tilt` and `eclipticFrame` give NaN in the obliquity and the
equation of the equinoxes, and `eclipticOfDate` throws `RangeError` for the
longitude it cannot reduce. For every argument it accepts it gives what the
engine's function gives, value for value. `tilt` gives a
frozen object, and `eclipticFrame` a frozen copy of the frame, its rows and
its tilt: the engine keeps the last frame it computed for its next call at
the same TT, and a caller that changed that object would change the next
chart computed there. The entry keeps no state of its own. `timeBands`
(`src/time-bands.ts`), the function `@zodiacs/engine/calc` computes its bands
with, checks its own argument: it throws `RangeError` for a
record without a `deltaT` or a `timeScale`, such as a natal result from
before the time-basis set, and for a scale, a basis or a band it does not
know.

A chart's positions are this computation (`src/ephemeris.ts`): astronomy-engine
2.1.19's vector, taken with ΔT held at the basis's and time made at its UT1,
turned to the ecliptic of date.

```js
import { Body, GeoVector, MakeTime, SetDeltaTFunction } from "astronomy-engine";
import { deltaT } from "@zodiacs/engine/deltat";
import { eclipticOfDate, timeBasis } from "@zodiacs/engine/time";

const basis = timeBasis(Date.UTC(2017, 0, 1));
SetDeltaTFunction(() => basis.deltaT.seconds);
try {
  const time = MakeTime(basis.ut1Days);
  const sun = GeoVector(Body.Sun, time, true);
  // natalChart({ utc: "2017-01-01T00:00:00Z", timeKnown: false })'s Sun longitude, to the bit:
  const { lon } = eclipticOfDate(sun.x, sun.y, sun.z, time.tt);
} finally {
  SetDeltaTFunction(deltaT); // the engine's model, as every engine call leaves it
}
```

`src/time.test.ts` checks that this gives `natalChart`'s longitude of each of
its twelve bodies (the true node from `GeoMoonState`, through `eclipticFrame`
and `meanEcliptic`) to the bit at 192 instants between 1800 and 2200, and the
preregistered check T5 (`docs/evidence/1.1.0-rc.2-20261102/time-entry/`)
runs the comparison over a larger corpus. The values follow the release's
IERS and ΔT tables (docs/versioning.md, *Numbers*), so a caller that compares
them with stored ones runs that comparison again with each release. Their
accuracy is the chart's: see *Limits* below and the ERFA comparisons in
`src/nutation.test.ts`.

## Local wall times: `@zodiacs/engine/geo`

```ts
import { prepareLocalTime, resolveLocalBirth, resolveLocalToUtc } from "@zodiacs/engine/geo";

await prepareLocalTime("1883-11-18", "America/New_York");
const resolved = resolveLocalToUtc("1883-11-18", "12:02", "America/New_York", { longitude: -74.006 });
```

`resolveLocalToUtc(date, time, timeZone, options?)` reads `time` (HH:MM) on
`date` (YYYY-MM-DD) in the IANA zone `timeZone`. A wall time the clock showed
twice (a fold) takes the earlier instant, or the later one with the option
`fold: "later"`; one it skipped (a gap) moves forward by the jump.

- **Before 1970** the zone's history is the one this package ships: tzdata
  2026f compiled with its `backzone` file (`TZDB`: version, archive sha256,
  form `"main+backzone"`), in 16 files that only the geo entry loads, lazily,
  one per call of `prepareLocalTime(date, timeZone)`. "With its backzone file"
  means the main data files, all of `backzone`, and `backward`'s Zone and Rule
  lines without its Link lines (since tzdb 2026d `backward` holds the zones
  EST5EDT, CST6CDT, MST7MDT and PST8PDT), as the tzdb Makefile's
  `PACKRATDATA=backzone` with `PACKRATLIST` empty, not the
  `PACKRATLIST=zone.tab` form that Debian builds; each name is backzone's zone
  of that name, else the main data's, else a link, backzone's before
  `backward`'s. On tzdata 2025c, the release shipped through 2.0.0-rc.2, the
  pinned build's offsets before 1970 matched the Makefile's own build of that
  form for 584 of the 597 names. For the other 13, `ziguard.awk` kept
  `backward`'s link target and the pinned build followed backzone's, such as
  Iceland at Atlantic/Reykjavik and America/Virgin at America/St_Thomas
  ([2025c evidence](evidence/rc15-20260929/backzone-divergence.json)). This
  figure has not been measured on 2026f, because the Makefile's build runs
  the archive's `ziguard.awk`; the
  [2026f record](evidence/tzdb-2026f-20261118/REPORT.md) says so. What moved from 2025c to 2026f, interval by interval and from zdump, is in
  `docs/evidence/tzdb-2026f-20261117/`.
  One name is held back by the owner's decision: tzdata 2026f's `backzone`
  comments out America/Yellowknife's zone, with no tzdb NEWS entry or other
  official announcement behind the change, so the package compiles tzdata
  2025c's `backzone` lines for that zone
  (`scripts/tzdb-held/yellowknife-2025c.zi`, unchanged) beside 2026f, and
  America/Yellowknife answers as it did on 2025c at every instant (its
  `zone.tzdbVersion` still names the pinned release, 2026f). Every other name
  takes 2026f.
  A wall time before 1970-01-02 in a zone whose history is not loaded throws;
  `prepareLocalTime` resolves at once for a date in 1971 or later and for the
  fixed zones (`UTC`, `Etc/GMT+5` and the like), loads the history for any
  earlier date, 1970's included, and a failed load rejects and is tried again
  next time.
- **From 1970**, and in the fixed zones, the host's `Intl` answers, as it
  always has. Fourteen names whose backzone history would disagree with the
  default build after 1970 carry the default build's history instead
  (`zone.dataForm` `"main"`), so the hand-over at 1970 cannot jump:
  America/Argentina/ComodRivadavia, America/Ensenada, America/Nipigon,
  America/Rainy_River, America/Rosario, Asia/Chongqing, Asia/Chungking,
  Asia/Harbin, Asia/Kashgar, Atlantic/Jan_Mayen, EET, Europe/Tiraspol,
  Pacific/Enderbury and WET (tzdata 2026f; on 2025c also Europe/Uzhgorod and
  Europe/Zaporozhye, whose zones 2026f's backzone no longer has). Spans the
  history marks as having no local time (`-00`, the Antarctic stations before
  they were staffed) are read from `Intl`.
- **The host's data is checked, not trusted blindly.** A host that has not
  updated its time zone data gives last year's rules from 1970 on, so two
  machines can resolve the same birth an hour apart. Near a span in which
  tzdata 2021a or 2025c differs from 2026f, the engine compares the host's
  offset at a probe inside the span with 2026f's offset. A disagreement adds
  the flag `"host-zone-data-differs"`
  (*Host time zone data*, below).
- `Intl` is also the cross-check: where the shipped history answered,
  `intlOffsetMinutes` is the host's offset at the same instant. For the
  tzdata 2025c history shipped through 2.0.0-rc.2, compared at every instant
  before 1970-01-01T00:00Z with tzdata 2025c's default build,
  which is what `Intl` carries on a host with tzdb 2025c and what rc.14 read,
  122 of the 597 shipped names gave another offset at some instant. Each of
  those names also differed at an instant from 1850 onward. For example,
  Stockholm 1947-07-01 12:00 was +1:00 in the shipped history and +2:00 in
  the default build. The two builds differed for 136 names. The package
  shipped the default build's history for 15 of those names.
  America/Pangnirtung differed where the default build had no local time
  (`-00`) and backzone had one. The
  [comparison script](evidence/rc15-20260929/backzone-divergence.mjs)
  computes the lists from zic's output. The audit's list of 98 zones
  (`src/fixtures/tzdb-divergence-98.json`), which the tests and the
  conformance suite use, compared Debian's 2025b build (backzone restricted to
  zone.tab) with ICU: 28 of the 122 names are not on it, among them CET,
  EST5EDT, PST8PDT, America/Montreal, Europe/Belfast and Iceland, and 4 of its
  98 do not change (America/Tijuana, Antarctica/DumontDUrville,
  Antarctica/McMurdo and Antarctica/Syowa).
  These figures are tzdata 2025c's and have not yet been republished on
  2026f, the release the package now ships. The same comparison on 2026f,
  with America/Yellowknife held at 2025c, is recorded with its script and
  output in
  [`docs/evidence/tzdb-2026f-20261118/`](evidence/tzdb-2026f-20261118/REPORT.md).

### Options

`options` is `{ longitude?, calendar?, country?, fold? }`. Any other key, or a value
of the wrong kind, throws `RangeError`, as does any unknown key of
`resolveLocalBirth`'s and `resolveBirth`'s input (so a misspelled `calender`
is refused rather than ignored).

- `longitude` (degrees east, −180 to 180): the birthplace's own mean time. See
  below.
- `calendar`: `"gregorian"` (default) or `"julian"`. A Julian (Old Style) date
  is converted exactly, through the Julian Day Number, to the proleptic
  Gregorian date the resolution uses; the time and zone carry over unchanged.
  Petrograd's 1917-10-25 12:00 Old Style, read in Europe/Moscow, is
  1917-11-07 12:00 in the Gregorian calendar, 08:28:41 UTC. Julian dates
  before Gregorian year 0000 throw.
- `country` (an ISO 3166-1 alpha-2 code, or the country's name in tzdata's
  `iso3166.tab`): adds `calendarNote`, from the country's row of
  `GREGORIAN_ADOPTION`: `"old-style"` when a date given as Gregorian falls
  before the row's first New Style day (it was probably written Old Style),
  and `"new-style"` when a Julian date falls on or after it, a Julian date
  late in 9999 that resolves into the Gregorian year 10000 among them. The
  note never changes the resolution. A country the table does not date gets
  no note. Without a country the table dates (no `country`, or one it does
  not date, such as `"US"`), a date that one of the table's changeovers
  skipped, after a row's last Old Style day and before its first New Style
  day (1582-10-05 to 1582-10-14 in Italy, 1752-09-03 to 1752-09-13 in Great
  Britain), carries the flag `"calendar-unknown"`, in either calendar: such a
  date was not in civil use in that country and may have been elsewhere, and
  nothing given says which. The zone narrows the changeovers that can apply.
  In the zone tzdb's `zone.tab` gives a tabled country for its capital
  (`Europe/Rome` for Italy, `Europe/London` for Great Britain, 12 of the 18
  rows), only that country's changeover applies, so Gregorian 1752-09-08 in
  `Europe/Rome` is not flagged. The zone name is matched without regard to
  case, and a link is not followed: `Europe/Vatican` takes every changeover,
  as does `Europe/Bratislava`, a link to Prague whose region followed
  Hungary's change. The capital zones of Belgium, the Netherlands,
  Switzerland, Poland, Sweden and Finland are not narrowed, because their
  rows' notes date days skipped within the zone that fall in another row's
  skipped days and not in their own (Brabant on 1582-12-25 by Grotefend, the
  Catholic cantons in January 1584, Silesia on 1584-01-23, Friesland and
  Groningen on 1701-01-12; Sweden dropped Julian 1700-02-29, a day Denmark
  skipped too, and Finland went with Sweden), so Gregorian 1701-01-05 in
  `Europe/Amsterdam`, 1584-01-14 in `Europe/Zurich` or `Europe/Warsaw`, and
  Julian 1700-02-29 in `Europe/Stockholm` or `Europe/Helsinki` are flagged. Russia's changeover of 1918,
  the only one after 1800, applies only in a zone under `Europe/` or `Asia/`
  or one that names no place (`Etc/UTC`, a name with no `/`), so 1918-02-05
  in `America/New_York` is not flagged. Any other zone takes every
  changeover: Gregorian 1752-09-08 in `America/New_York` is flagged, as the
  British colonies there took Britain's change and places elsewhere in the
  zone's area followed Spain's or France's. Greece's change of 1923 is not in
  the table, so it is neither flagged nor noted. The flag never changes the
  instant either; it rides on the birth into the chart's flags and the
  receipt's `inputFlags`. A receipt refuses the flag on an instant more than
  a day outside the skipped days, from 1582-10-04T00:00Z up to
  1918-02-28T00:00Z, with or without a local record (from 2.0.0;
  tests in `src/geo/calendar-unknown.test.ts`, which count each row's
  skipped dates against the Julian calendar's lag behind the Gregorian, 10 to
  13 days).
- `fold`: `"earlier"` (default) or `"later"`: which instant a wall time the
  clock showed twice takes, its first pass or its second. `resolveLocalBirth`
  and `resolveBirth` take the same field. When clocks went back in New York
  on 2021-11-07, 01:30 happened at 05:30 UTC (daylight time, −4:00) and again
  at 06:30 UTC (standard time, −5:00): the default gives the first, and
  `fold: "later"` the second. Both carry the `dst-fold` flag and the same
  `jump` and `transition`, so a form can ask which pass a birth was in when
  it sees the flag, and resolve again with the answer. The option changes
  nothing for a wall time the clock showed once, and a skipped one moves
  forward by the jump whichever value is given. `localResolution.policy.fold`
  records the pass taken: `"later"` only where it was asked for and the clock
  showed the time twice, `"earlier"` for every other time, whichever value
  was given (tests in `src/geo/fold-choice.test.ts`, with the instants
  written out from the tz database's rules).

`julianToGregorian` and `gregorianToJulian` convert YYYY-MM-DD strings for
years 0000 to 9999 (for other years, go through `julianDayNumber` and
`dateOfJulianDayNumber`, below); `gregorianAdoption(country)` returns a row of the table;
`calendarNote(gregorianDate, calendar, country)` gives the note for a
resolved date. From 1.0 `calendarNote` throws a `RangeError` for a date that
is not a valid Gregorian YYYY-MM-DD, a calendar other than `"gregorian"` and
`"julian"`, and a country that is not a nonempty string.

**The adoption table** has 18 rows, from three public-domain sources that
`GREGORIAN_ADOPTION_SOURCES` names:

- `tzdb`: the `calendars` file of tzdata 2025c, whose list quotes
  H. Grotefend, *Taschenbuch der Zeitrechnung des deutschen Mittelalters und
  der Neuzeit*, edited by O. Grotefend (Hannover: Hahnsche Buchhandlung,
  1941), pp. 26–28;
- `grotefend-1891`: H. Grotefend, *Zeitrechnung des deutschen Mittelalters
  und der Neuzeit*, vol. 1, *Glossar und Tafeln* (Hannover: Hahn, 1891),
  pp. 133–134, s.v. "Neuer Stil";
- `grotefend-1898`: H. Grotefend, *Taschenbuch der Zeitrechnung des deutschen
  Mittelalters und der Neuzeit* (Hannover and Leipzig: Hahn, 1898), pp. 23–24.

A row is `{ code, country, region, firstGregorian, lastJulian, sources, note
}`. `country` is the name tzdata's `iso3166.tab` gives, which for three rows
differs from a GeoNames index's: `Czech Republic`, `Britain (UK)` and
`Netherlands`, where GeoNames has `Czechia`, `United Kingdom` and `The
Netherlands`. Pass the code where you have one. Many countries changed region
by region, so a row dates one region, `region`, as the sources name it (null
where they date the whole country): the region of the present capital where
the sources date it. `note` gives the other regions the sources date, by their
first New Style days, and where the sources disagree; a date in a note is
tzdb's unless another source is named. Where the sources disagree on the
row's own region, the row follows tzdb, the latest edition; for Hungary all
three give the legal change of 1587. Countries the sources do not date, which
includes every country that changed after 1753 except Russia, have no row.
`src/fixtures/gregorian-adoption.json` quotes the sources for every row and
note, and the tests check the table against it.

### Local mean time at the birthplace

Before a zone's clocks were set to a standard, tzdb records its **local mean
time** (LMT): the mean solar time of the one city the zone is named after.
A birth elsewhere in the zone kept its own mean time. With `longitude`, a wall
time inside the zone's LMT era is read on the birthplace's mean time,
`longitude × 240` seconds east of UTC (rounded to the second), placed on the
side of the date line the zone kept then. From the end of the era the zone's
legal clock applies.

- Only eras tzdb itself records as `LMT` qualify, a zone's first lines while
  they say LMT. A **legal** mean time is a standard like any other and is
  never replaced: Dublin Mean Time, Amsterdam Mean Time before 1937, Madras
  and Howrah time in Kolkata, Monrovia Mean Time and the like.
- A longitude more than three hours of time (45°) from the zone's own mean
  time is taken as a birthplace outside that zone's history and ignored.
- Where the host's default build records the end of the era later than
  backzone does, the birthplace moves straight to the later standard.
- `localMeanTime` is `{ longitude, zoneOffsetMinutes }` when the birthplace's
  mean time read the wall time, with the zone's own offset for comparison.
  It is also set when the wall time falls in the **gap** at the end of the
  era: the clock the reading came from was the birthplace's mean time, which
  the gap shift is measured from.

Buffalo, 1870-06-15 12:00 in America/New_York at 78.88° W, is 17:15:31 UTC
(−5:15:31), where New York's own LMT would give 16:56:02. Brest, Omaha, Porto,
Paris, Galway and Bergen are in the tests with their values.

### Julian Day Numbers and mean time from a longitude

```ts
import { dateOfJulianDayNumber, julianDayNumber, localMeanTimeOffset } from "@zodiacs/engine/geo";

julianDayNumber({ year: 2000, month: 1, day: 1 }); // 2451545
julianDayNumber({ year: -4712, month: 1, day: 1 }, "julian"); // 0
dateOfJulianDayNumber(2299161, "julian"); // { year: 1582, month: 10, day: 5 }
localMeanTimeOffset(-0.125); // -30
```

- `julianDayNumber(date, calendar?)` gives the Julian Day Number of a civil
  date, the integer day that begins at noon UT on it. `date` is
  `{ year, month, day }` in astronomical years (year 0 exists; -4712 is
  4713 BC); `calendar` is `"gregorian"` (the default, proleptic before
  1582-10-15) or `"julian"`. It throws a `RangeError` unless the three are
  integers, the year is between -100000 and 100000, and the date exists in
  that calendar (1900-02-29 is Julian only).
- `dateOfJulianDayNumber(jdn, calendar?)` is the inverse. It throws a
  `RangeError` unless `jdn` is an integer within those years of that
  calendar.
- `localMeanTimeOffset(longitude)` is a longitude's mean time in seconds east
  of Greenwich, `longitude × 240`, not rounded (the birthplace clock above
  rounds it to the second). It throws a `RangeError` unless the longitude is
  a finite number from -180 to 180.

Both day-number functions use the arithmetic `julianToGregorian` uses.
`src/geo/day-number.test.ts` checks them on 10,000 random dates per calendar
from year -4712 to 9999 against a second implementation written in the test
from J. Meeus, *Astronomical Algorithms* (2nd ed., 1998), chapter 7, and
`scripts/verify-jdn.py` checks the underlying arithmetic on every day from
Julian Day Number 0 to Julian 3000-12-31 against E. G. Richards's algorithm.
Over the whole span of years -100000 to 100000 the tests check only that the
two functions invert each other (5,000 random dates per calendar) and that
consecutive days differ by one in sampled years at both ends.

### Host time zone data

From 1970 on, `Intl` reads the wall time, and `Intl` gives whatever rules the
device's time zone data carries; browsers do not say which release that is.
The geo entry carries a table (`src/geo/host-probes-data.ts`, generated by
`scripts/build-host-zone-probes.mjs`) of every span from 1970-01-01 to
2029-10-27 in which tzdata 2021a or 2025c gives a different offset from
2026f. For each baseline, the generator compares the zone and link names
it shares with 2026f. It compiles each release's default build (the main data
files with `backward` and `etcetera`, as browsers and Node carry them) with
`zic -b fat`. The table has 705 spans across 77 names, each with the 2026f
offset. 2021a is a baseline because five years is the oldest device data
worth describing; 2025c is one because Node 22.22.2 carries it, and it gives
one span that 2021a does not (Asia/Tehran and its link Iran on 1979-05-26).
2029-10-27 is 2026f's release date plus three years. Nothing is compared past
it, so a span still open there ends there for the check.
[The original evidence](evidence/host-zone-probes-20261117/README.md) checks
the 703 spans that 2021a gives, each probe and each offset, against
`zdump -v -c 1970,2030` of both builds, to the second, and records what
Node 22.22.2 (tzdb 2025c) and Node 22.23.4 (tzdb 2026e) say at each of those
probes. [The updated evidence](evidence/host-zone-probes-20261118/README.md)
checks the added span for Asia/Tehran and its link Iran against `zdump` of
all three builds and records what Node 22.22.2 says there.

When the host's `Intl` answered (`zone.source` `"intl"`) and the instant,
from 1970 on, lies within 36 hours of such a span of the zone (from 36
hours before the span begins, inclusive, to 36 hours after it ends,
exclusive; in a fixed zone, never), the engine asks the host for its offset at the span's probe,
the span's midpoint rounded down to the minute (45 days in for a span with no
end), once per zone and probe for the life of the module, and records the
answer in `zone.hostCheck`:

| `status` | Meaning |
| --- | --- |
| `"unchecked"` | no table span for the zone is within 36 hours of the instant, the instant is before 1970, or the zone is fixed. Nothing else is set. |
| `"current"` | the host gave 2026f's offset at every probe near the instant |
| `"differs"` | the host gave another offset at a probe; the result and the chart carry `"host-zone-data-differs"` |
| `"newer"` | it did, but the runtime names a tzdb release later than 2026f (`process.versions.tz`; Node does, browsers do not), which may know a rule 2026f does not, so nothing is flagged |

Except for `"unchecked"`, `hostCheck` also gives `probe` (ISO 8601, the
first probe that disagreed, else the first asked), `hostOffsetMinutes`,
`tzdbOffsetMinutes` (2026f's offset there) and `tzdbVersion` (`"2026f"`). The
flag says the host's data *differs*, not that it is stale: in a browser the
engine cannot tell which side is newer.

The flag reports; it does not correct. The instant returned is still the
host's, because one probe does not carry a zone's whole rules. On a host
with 2021a's or any older data for Cuba, `resolveLocalToUtc("2026-12-15",
"12:00", "America/Havana")` gives 17:00Z, offset −5:00, flagged, where tzdata
2026f gives −4:00, 16:00Z; Node 22.23.4, whose tzdb is 2026e, is such a host
(`docs/evidence/host-zone-probes-20261117/results/node-22.23.4.json`). A
caller who sees the flag should ask the person to update the device (its
operating system or browser), or pass the UTC instant, if they know it,
instead of the wall time. The flag rides on the birth into the chart's flags
and a receipt's `inputFlags`, as `"lmt"` does, and a caller may assert it; a
receipt refuses it on an instant before 1970-01-01T00:00Z and on a local
record whose `dataForm` names the shipped history.

### The result

| Field | Meaning |
| --- | --- |
| `utc` | the instant |
| `offsetMinutes` | minutes east at that instant; may be fractional |
| `flags` | `"dst-gap"` or `"dst-fold"` for a gap or fold of any cause, `"lmt"` when a local mean time clock read the wall time, `"calendar-unknown"` for a skipped date given with no country the table dates (see Options), and `"host-zone-data-differs"` where the host's offset near the instant differs from tzdata 2026f's (*Host time zone data*) |
| `date`, `writtenDate`, `calendar` | the Gregorian date resolved, and the date as written in its calendar |
| `jump` | `{ kind: "gap" \| "fold", cause }`, or null |
| `transition` | `{ at, offsetBeforeMinutes, offsetAfterMinutes, cause }`: the jump's, or the last change before the instant where the shipped history answered; null from 1970 without a jump |
| `localMeanTime` | see above |
| `zone` | `{ source: "tzdb" \| "intl", tzdbVersion, dataForm: "main+backzone" \| "main" \| "host", abbreviation, dst, hostCheck? }`; `tzdbVersion` is the host's (Node reports it) when `Intl` answered; `hostCheck` is set only then (*Host time zone data*) |
| `intlOffsetMinutes` | the host's offset, where the shipped history answered |
| `calendarNote` | see Options |
| `localResolution` | the record for a receipt (below) |

A transition's `cause` comes from the tzdb record: `"date-line"` when the
offset moves by 12 hours or more; `"legal-change"` when the zone line's
standard offset changes (or only its abbreviation, or the birthplace's mean
time ends); `"dst"` when only daylight saving changes, double summer time
included. Before 1970 the causes are in the shipped history; from 1970 the
package carries the default build's non-daylight-saving changes
(`LATER_CAUSES`) and every other change is daylight saving. A zone line whose
end (UNTIL) is on the wall clock ends at the first instant its own clock reads
that time, as zic places it. rc.15's first cut placed 30 such ends an hour or
two late, where the line ended during daylight saving and the clock went
back, and labelled those changes of standard offset `"dst"`, in `jump.cause`
and in the receipts' `transition.cause`: Kyiv 1990-07-01, Cancún 1998,
Iqaluit 1999, Juneau and Sitka 1983, Tehran 1977, Tbilisi 2004, Paris and
Monaco 1945, Santiago 1946, eleven changes in ten Argentine zones, and nine
more
(`docs/evidence/rc15-20260929/tz-line-ends.json`, which checks each of the
1,125 such ends where the standard offset changes against the transitions
zic 2025c writes).

The six probes of the audit's time-5 finding resolve as follows (tests in
`src/geo/flags.test.ts`):

| Wall time | Flags | Jump | Clock |
| --- | --- | --- | --- |
| Guam 1890-06-01 12:00 (+9:39 LMT, whole minutes) | `lmt` | – | local mean time |
| Kolkata 1900-06-01 12:00 (+5:21:10 Madras time) | – | – | legal |
| Monrovia 1960-06-01 12:00 (−0:44:30 MMT) | – | – | legal |
| New York 1883-11-18 12:02 (end of LMT) | `dst-fold`, `lmt` | fold, legal-change | local mean time |
| Apia 2011-12-30 12:00 (the skipped day) | `dst-gap` | gap, date-line | legal |
| Kwajalein 1993-08-21 12:00 (the skipped day) | `dst-gap` | gap, date-line | legal |

### Changes and deprecations

- A wall time before 1970-01-02 needs `await prepareLocalTime(date, timeZone)`
  first; without it `resolveLocalToUtc`, `resolveLocalBirth` and
  `resolveBirth` throw an `Error` naming `prepareLocalTime`. From 1.0.0 it is a
  `ZoneHistoryNotLoadedError`, which `@zodiacs/engine/geo` exports, so that a
  caller can catch it by its class.
- `lmt` now means that a local mean time clock read the wall time. It used to
  mean an offset with seconds, which flagged legal times such as Madras time
  and missed LMT in whole minutes such as Guam's.
- The names `dst-gap` and `dst-fold` now mean a gap or fold of any cause;
  read `jump.cause` for the cause. They are permanent: stored receipts carry
  them, and no other name replaces them, so they are not deprecated (this
  note called them deprecated before 1.0.0).
- New: `LocalTimeOptions`, `prepareLocalTime`, `resolveLocalBirth` (the core
  input with its resolution and the receipt's `reference`), `zoneOffsetAt`
  (the zone's own offset, minutes; before 1970 it throws, as
  `resolveLocalToUtc` does, until `prepareLocalTime` has loaded the zone's
  history, so one question always has one answer: rc.15's first cut answered
  from `Intl` until some other call loaded the history), `TZDB`, `calendarNote`,
  `gregorianAdoption`, `GREGORIAN_ADOPTION`, `GREGORIAN_ADOPTION_SOURCES`,
  `julianToGregorian`, `gregorianToJulian`, and the types `CalendarName`,
  `CalendarNote`, `GregorianAdoption`, `GregorianAdoptionSource`,
  `LocalBirthResolution`, `TransitionCause`, `ZoneTransition`.

## Receipts

The current conventions set, `NATAL_RECEIPT_CONVENTION_SETS[0]`, first
written by 0.1.1-rc.16, is rc.15's time-basis set with the nutation named:

- `nutation: "iau2000b;equation-of-equinoxes-with-two-complementary-terms"`,
  the engine's IAU 2000B series, all 77 luni-solar terms and the two fixed
  planetary offsets, with the two largest complementary terms in the
  equation of the equinoxes ([guide.md](guide.md), *Nutation*);
- `moonPosition: "astronomy-engine-geo-moon;no-light-time;no-aberration"`:
  the Moon is astronomy-engine's geocentric series (`GeoMoon`) turned to the
  ecliptic of date by the engine's precession and nutation, where rc.15's
  set named astronomy-engine's `EclipticGeoMoon`.

rc.15's time-basis set, `NATAL_RECEIPT_CONVENTION_SETS[1]`, which rc.15 wrote
with astronomy-engine's five-term nutation and did not name it, added to the
rc.8 set:

- `deltaT: "tt-minus-ut1;value-in-result"` (the instant is no longer read as
  UT1);
- `timeScale: "tt-from-leap-seconds-and-ut1-from-iers-1972-to-table-end;delta-t-model-otherwise;in-result"`;
- `localTime: "tzdb-shards-before-1970;host-intl-from-1970;flags-from-transition-record"`.

A receipt under either carries `receipt.timeScale` (the scale of
`receipt.instant`) and `result.timeScale`, and the codec checks that they agree
with `result.deltaT`; where the ΔT names this engine's IERS or model table, it
recomputes the basis at the instant and requires the same values. Another
release's table is a claim, checked for shape. A local resolution under the
set (`localResolution` from the resolver) also carries `calendar`,
`writtenDate`, `tzdbVersion`, `dataForm`, `clock` (`"local-mean-time"` or
`"legal"`), `transition` and `localMeanTime`, each checked against the
offsets and flags without consulting any timezone database: the Julian date
must convert to the resolved date, a gap's transition must account for the
shift, a date-line cause needs a change of 12 hours or more, and a birthplace
mean time must equal `longitude × 240` seconds at the instant (or just before
a gap out of it). A local resolution requires `receipt.timeScale` `"utc"`.
Its `policy` is `{ fold: "earlier" | "later", gap: "shift-forward" }`: with
`"earlier"` a fold's instant must fall before its transition, on the offset
the clock left, and with `"later"` at or after it, within the repeated span,
on the offset the clock took. A record with `"later"` and no `dst-fold` flag
is refused as `invalid_context`: only a repeated time has a second pass, and
the resolver writes `"earlier"` for every other time. An engine from before
the choice existed refuses a record with `"later"` as `unsupported_feature`,
and this one refuses `"later"` under a conventions set older than rc.15's.

A chart on the continuous-UTC rule (`timeScale.basis` `"continuous-utc"`)
is written, from 2.0.0-rc.3, under one of two sets of its
own, `NATAL_RECEIPT_CONVENTION_SETS[7]` (astronomy-engine) and `[8]` (the
DE440 pack), each the set it follows with `timeScale`
`"tt-from-leap-seconds-and-ut1-from-iers-1972-to-table-end;tt-utc-plus-69.184s-and-ut1-from-delta-t-model-after;delta-t-model-before-1972;in-result"`,
and its envelope requires the feature `"time-basis-continuous-utc"`. 1.1.0
and 2.0.0-rc.2 refuse such a record as `unsupported_feature`
([`evidence/continuous-utc-20261117/results/new-receipt-on-earlier-engines.json`](evidence/continuous-utc-20261117/results/new-receipt-on-earlier-engines.json)).
Every other chart, inside the table, before 1972 or pinned, keeps the earlier
sets. Under the new sets the codec takes `ut1MinusUtc.source` `"model"` only
on that basis, bounds `ut1MinusUtc.seconds` to ±86,400 s and its band to
3,600 s (the model's UT1 − UTC passes −3,600 s in 2957, and its band reaches
1,200 s), and recomputes the record on this rule; it refuses one that names an
engine before the rule (the version in `CONTINUOUS_UTC_RELEASE`, set when a
candidate is cut). Under the earlier sets it recomputes a record on the rule
before it, so a record that 1.1.0 or 2.0.0-rc.2 wrote after the table, its
UTC read as UT1 with UT1 − UTC 0 ± 0.9 s, still verifies, and
`natalReplayInput` replays it as a UT1 request (`timeScale: "ut1"`): the
instant its engine read, which this engine reads to the same TT and UT1, and
so to the same chart to the bit (`src/receipt-continuous-utc.test.ts`, on
`src/fixtures/receipt-1.1.0-after-table.json` and
`receipt-2.0.0-rc.2-after-table.json`, which the carried archives wrote),
except for the speeds of a chart within six hours of the table's end.

A chart on the 1972 bridge (`timeScale.basis` `"leap-utc-model-ut1"`) is
written, from 3.1.0-rc.1, under one of two sets of its own, appended last,
`NATAL_RECEIPT_CONVENTION_SETS[9]` (astronomy-engine) and `[10]` (the DE440
pack), each the set it follows with `timeScale`
`"tt-from-leap-seconds-and-ut1-from-delta-t-model-1972-01-01-to-1973-01-01;tt-from-leap-seconds-and-ut1-from-iers-1973-01-02-to-table-end;tt-utc-plus-69.184s-and-ut1-from-delta-t-model-after;delta-t-model-before-1972;in-result"`,
and its envelope requires the feature `"time-basis-leap-utc-model-ut1"`; a
calc receipt with an instant on the bridge, or of a search (`events()`,
`searchStations()`, `searchLunations()`) whose window reaches 1972 though
neither end lies in it, names the same time basis, less `;in-result`. The carried 3.0.0 archive refuses such a record as
`unsupported_feature`, with the feature and with it taken out
(`src/receipt-leap-utc-model-ut1.test.ts`, which runs the archive). Under the
new sets the codec takes `ut1MinusUtc.source` `"model"`, refuses a
`ut1MinusUtc.seconds` of a second or more, a band other than 0.03 s, no
listed leap seconds or a TAI − UTC other than 10, 11 or 12 s, a ΔT not of
the model's observed segment, a ΔT that is not 32.184 s + (TAI − UTC) −
(UT1 − UTC), and an instant whose UTC is not in 1972 to 1973-01-01; it
recomputes the record where its ΔT names this engine's table, and refuses one
that names an engine before 3.1.0-rc.1 (`LEAP_UTC_MODEL_UT1_RELEASE`). A
pinned chart in 1972 keeps the earlier sets and needs no new feature. From
3.1.0-rc.1, under every set, the codec checks a record's TAI − UTC against
the leap-second list at the record's own instant, whatever table its ΔT
names: on UTC input at the instant, on TT input at TT − 32.184 s and on UT1
input at UT1 + ΔT − 32.184 s, the old value holding through a leap second. A
record that names another table is otherwise taken as its claim; on UT1 input
its TAI rests on its own ΔT, which only that table can check.

Both of this engine's tables have new digests from 3.1.0-rc.1: the UT1
table's (`e9c16e213326bfa3`, was `064d98b4a531053a`), which no longer holds
1972, and the ΔT model's (`8b631e8e2776bd7d`, was `6371988c510a1c6c`), three
of whose knots moved by 0.01 s. A timed record of 3.0.0 or earlier therefore
names a table this engine does not carry: the codec reads it as a claim, does
not recompute it, and keeps it byte for byte, and its replay reports the
change as a difference of `tableDigest` (from 1973-01-02 the values are the
same to the bit) and, in 1972, of the basis and UT1, not as corruption
(`src/receipt-leap-utc-model-ut1.test.ts`).

A speed is the change over samples 0.002 day apart (the true node's
0.5 day). Within six hours of 2027-10-02T00:00Z one sample can lie on the
other side of the end, where the rule changed, so a speed moves by a
second-order amount: inside the table, a record of 1.1.0 or 2.0.0-rc.2
replayed on UTC, and after it, one replayed as UT1. Longitudes, latitudes,
angles and cusps do not move. Measured every minute over the twelve hours
and every 100 ms within 100 s of the end, at 48.2° N: on the DE440 pack the
Moon's speed by up to 3.5e-7 °/day and the true node's by 8.0e-9; on
astronomy-engine the Moon's by 3.6e-7 and the true node's by 3.8e-6; every
other body's by under 7e-8
([`evidence/continuous-utc-20261117/results/near-table-end-2.0.0-rc.2.json`](evidence/continuous-utc-20261117/results/near-table-end-2.0.0-rc.2.json)
and `-astronomy-engine.json`; 1.1.0 the same).
`src/time-scale-near-end.test.ts` holds the archive's charts at 18 instants
there to 4e-7 °/day (the nodes to 4e-6) and, outside the six hours, to the
bit.

A record under the rc.8 set or an older one (0.1.1-rc.14 and earlier, whose
result has no time scale) read every instant as UT1. After the table it now
replays as a UT1 request too, so that the continuous-UTC rule does not move
it (its TT would be 0.47 s earlier at 2030 on UTC); inside the table it
replays on UTC, as below
(`src/fixtures/receipt-0.1.1-rc.14-after-table.json`, which the carried
rc.14 archive wrote).

Receipts under rc.15's set, under the rc.8 set (0.1.1-rc.8 to rc.14), which
read the instant as UT1, and under the older sets stay readable, each
accepted only from the engine versions that wrote it: the current set only
from 0.1.1-rc.16 on, in SemVer 2.0.0 order (so not under 0.1.1-rc.15.1 or
0.1.1-beta), rc.15's set only under 0.1.1-rc.15, the rc.8 set only from rc.8
to rc.14. `natalReplayInput` replays the recorded request,
`timeScale` and pinned ΔT included. A receipt promises its request, not its
values, and an rc.8-set receipt's request is a UTC instant that its engine
read as UT1 (`deltaT: "tt-minus-ut1;ut1-read-as-utc;value-in-result"`). This
engine reads a UTC instant from 1972 to 2027-10-02 as UTC, so a replay moves
the sidereal time by (UT1 − UTC) × 15.04″ per second of it, up to 12.3″ (the
largest |UT1 − UTC| it applies is 0.8132 s, the 1972 bridge's at
1973-01-01T00:00Z, [`evidence/3.1.0-rc.1-20261207/seams/results.json`](evidence/3.1.0-rc.1-20261207/seams/results.json); up to
3.0.0 it came from the table's 1972), and the positions by the change
from the ΔT model to IERS ΔT.

Every receipt written before the engine took the full IAU 2000B nutation,
rc.15's included, was computed with astronomy-engine's five-term nutation, so
a replay also moves every longitude by the change in Δψ, which reaches 0.2701″
sampled every 10 minutes from 1800 to 2200
(`docs/evidence/nutation-2026-09-29/results/nutation-change.json`), and the
angles and cusps by the change in the sidereal time and the true obliquity
(see *Nutation* in [guide.md](guide.md)). Over 16,218 receipts that the
carried rc.14 archive wrote for synthetic instants from 1972-01-01 to
2027-10-02 at latitudes from 0° to 65°, a replay on this engine moved the
midheaven by up to 12.81″; the ascendant and cusps by up to 12.9″ at the
equator, 20.15″ at 45°, 40.69″ at 60° and 129.9″ at 65°, and more toward the
polar circle; the Moon by up to 0.5981″, the other planets by up to 0.2717″
and the true nodes by up to 0.2545″
(`docs/evidence/nutation-2026-09-29/results/receipt-replay.json`; before the
nutation changed, rc.15 moved them by up to 12.85″, 12.94″, 20.07″, 40.55″,
129.1″, 0.462″, 0.0723″ and 0.0174″,
`docs/evidence/rc15-20260929/receipt-replay.json`). An ascendant that close to
a sign's edge changes sign: an rc.14 receipt of 1973-01-05T06:56:44Z at
59.33° N 18.07° E records Sagittarius 29.99765° and replays to Capricorn
(`src/replay-time-basis.test.ts`). Before 1972 and after 2027-10-02, where
both engines read the instant as UT1 on the model (after 2027-10-02, up to
2.0.0-rc.2), only the nutation moves
them: over 7,896 synthetic charts from 1850 to 2150 at four places up to
60.17° N, every longitude by up to 0.2635″, the ascendant and cusps by up to
0.8003″ and the midheaven by up to 0.2576″
(`docs/evidence/nutation-2026-09-29/results/rc14-comparison.json`).

To reproduce such a receipt as closely as this engine can, read the recorded
instant on UT1 with the recorded ΔT pinned:

```ts
const envelope = parsed.envelope; // an rc.8-set receipt, from parseNatalEnvelope
const chart = natalChart({
  ...natalReplayInput(envelope),
  timeScale: "ut1",
  deltaT: envelope.result.deltaT!.seconds
});
```

Up to rc.15 that gave, on those 16,218 receipts, the recorded angles and cusps
exactly, the Moon exactly, the other planets within 0.0000022″ and the true
nodes within 0.0095″, the speeds differing in the last digits (up to
0.000017 °/day for the nodes, 0.00000055 °/day for the Moon), because rc.14
installed its ΔT model for each speed sample and a pin is one constant
(`docs/evidence/rc15-20260929/receipt-replay.json`). This engine's nutation
differs from the one those receipts were computed with, so it gives them
within the change in Δψ: every longitude within 0.2554″, the angles and cusps
within 3.022″ and the speeds within 0.0000276 °/day
(`docs/evidence/nutation-2026-09-29/results/receipt-replay.json`). The 1973
receipt's recorded angles and cusps are exactly astronomy-engine's five-term
sidereal time and obliquity at that clock, and its longitudes differ from this
engine's by the change in Δψ alone (`src/replay-time-basis.test.ts`). The chart
then reports the pinned basis, not rc.14's model.

## Regenerating the data

```sh
# src/tzdb/: the zone histories and LATER_CAUSES (needs zic)
node scripts/build-tz-shards.mjs            # downloads tzdata2026f.tar.gz into .cache/ once
TZDATA_TARBALL=/path/tzdata2026f.tar.gz node scripts/build-tz-shards.mjs
node scripts/build-tz-shards.mjs --check

# src/geo/host-probes-data.ts and src/geo/host-probes-intervals.json (needs zic)
TZDATA_2026F_TARBALL=/path/tzdata2026f.tar.gz TZDATA_2021A_TARBALL=/path/tzdata2021a.tar.gz \
  TZDATA_2025C_TARBALL=/path/tzdata2025c.tar.gz \
  node scripts/build-host-zone-probes.mjs [--check]   # or download the archives into .cache/ once

# src/time-scale-data.ts, from the inputs committed in scripts/time-scale-sources/
node scripts/build-time-scales.mjs [--check]
# the same, also checking the committed rows against the whole IERS file
IERS_FINALS=/path/finals2000A.all node scripts/build-time-scales.mjs [--check]

# DELTA_T_TABLE in src/deltat.ts, checked against the committed USNO, IERS and leap-second files (it writes nothing)
node scripts/build-deltat-table.mjs
```

The generators refuse inputs whose SHA-256 differs from the pinned one
(tzdata2026f.tar.gz:
`01b4a91cec5167ed48c11e8ab78f2048cead78ce94b0cafcad0ae8c5a3044d3d`;
tzdata2021a.tar.gz, which only the host-probe generator reads:
`39e7d2ba08c68cbaefc8de3227aab0dec2521be8042cf56855f7dc3a9fb14e08`;
tzdata2025c.tar.gz uses the digest in the
[host probe evidence](evidence/host-zone-probes-20261118/README.md)). The
time-scale generator's inputs are committed because IERS replaces
`finals2000A.all` every day: the leap-second list as IERS serves it, and
MJD, flag, UT1 − UTC and formal error of each of the 19,997 rows of
`finals2000A.all` of 2026-09-24 that give UT1 − UTC (the whole file is
3.8 MB); the script records each whole file's name, date and SHA-256, and
pins the digest of each committed file (of the `finals2000A.all` rows, their
uncompressed text). `npm test` runs its check
(`scripts/build-time-scales.test.mjs`). Up to 3.0.0 it also read the header
and 367 rows of IERS EOP 20 C04 for 1972, which 3.1.0-rc.1 removed. The ΔT
table's check reads USNO's `historic_deltat.data` as USNO serves it
(https://maia.usno.navy.mil/ser7/historic_deltat.data, Last-Modified
2026-06-18T17:26:25Z, 30,345 bytes, sha256
`9f43514119060601a00624a5d9287a91b0b1f5e12bec5209bbabda90b392b70b`, a work of
the US Government), with the same `finals2000A.all` rows and leap-second
list (`scripts/build-deltat-table.test.mjs`). Moving to another tzdb release or IERS
file is a data change: a new file name, digest and receipt conventions where
the values change.

## Limits

- The leap-second list expires 2027-06-28 and the UT1 table ends 2027-10-02;
  predictions widen `sigma` toward the end (26.2 ms on the last day). After the
  table, TT is UTC + 69.184 s on the continuous-UTC rule, which holds only
  while no leap second is added after 2017-01-01, and UT1 comes from the
  extrapolated ΔT model, whose band reaches 1,200 s within `EPHEMERIS_SPAN`.
  UT1 − UTC then passes −3,600 s in 2957; a natal record bounds it to a day.
  From 3.1.0-rc.2 `TIME_SCALE_DATA` gives these dates for the build in use
  (`leapSeconds.expires`, `ut1.to`, and `expires`, the earlier of the two),
  so code can read from the package itself when its results begin to rest on
  the carried TAI − UTC and the ΔT model; the engine compares them with no
  clock, and computes on past them as above.
- Known limitation: the ΔT model `zodiacs-deltat/1` steps back 13.95 ms at
  1941.0 (1940-12-31T18:00 UT1), where its spline hands over to its knots
  (review finding F-47), and this candidate keeps the step. Removing it would
  change the model's values there. A receipt that rc.8 to rc.14 wrote records
  the model's ΔT, and the receipt codec recomputes it and refuses a difference
  over 1e-9 s, so valid receipts of those versions would fail validation. The
  fix needs a new model name, in a later candidate. Until then a speed whose
  samples straddle the step divides by their TT interval (above).
- The shipped history is tzdb's best reconstruction; before about 1970 many
  records are uncertain, and tzdb's own comments say so.
- From 1970 the offsets are the host's, whatever its tzdb release, but the
  causes are tzdb 2026f's: a change that only a newer host knows is resolved
  with the host's offsets and reported as `"dst"`.
- The host check (*Host time zone data*) covers spans where tzdata 2021a or
  2025c differs from 2026f, from 1970-01-01 to 2029-10-27. An instant 36
  hours or more after 2029-10-27T00:00Z is not checked, even in a span still open
  there, since the older rules may agree again later (Morocco's: 2021a and
  2025c give +00:00 in Ramadan 2030, as 2026f does, so `Africa/Casablanca`
  2030-01-20 12:00, conformance vector L3-TZ-0045, is not flagged on a host
  with tzdb 2025c). A rule changed after 2026f is not checked either,
  outside the table's spans.
- A zone name that 2021a lacks (Europe/Kyiv, America/Ciudad_Juarez,
  Pacific/Kanton, America/Coyhaique) is compared only against 2025c, which
  gives 2026f's offsets for all four from 1970 to 2029-10-27, so none of
  them has a span. The table is looked up by the name as given, not by the
  zone a link points to, so `Europe/Kyiv` does not take the spans of its old
  name `Europe/Kiev`, and a host whose release came between 2021a and 2025c
  is not checked under any of these names.
- A host using another tzdb release can disagree with 2026f outside the
  spans covered by these baselines. The check can then return `"unchecked"`
  or `"current"`.
- A browser with newer data than 2026f is flagged where the two differ,
  since it names no release. One probe stands for its span: a host that
  agrees there and not elsewhere in the span is not flagged. The table keys
  names by a 32-bit hash, unique among every name of the compared builds.
- The adoption table gives one date per present-day country, for the region
  its row names; the note gives the other regions the sources date, and some
  regions (Moravia, Zeeland, Drenthe) they do not date at all. It dates only
  the 18 countries its public-domain sources cover.
