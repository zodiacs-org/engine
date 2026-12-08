# The σ band constants of zodiacs-deltat/1, derived without IERS C04

The ΔT model `zodiacs-deltat/1` (`src/deltat.ts`) has two constants in its
1-σ band that were first derived with IERS EOP 20 C04 data, which candidate
3.1.0-rc.1 removes from the repository:

- the floor before 1956, F = 0.46 s (the pairs `1840, 0.46, 1956, 0.46` of
  `SIG`);
- the slope beyond ten years after the last observed day, 0.61 s/yr
  (`0.61 * h - 2.3052668` in `sigma()`).

The two scripts here derive both again from sources the repository carries,
and read no C04 file. Both constants come out unchanged: 0.46 s and
0.61 s/yr. `src/deltat.ts` is not changed.

The scripts are ports of the site repository's
`docs/platform/evidence/deltat-2026-09-25/tools/derive_sigma.py` (the floor)
and `hindcast.py` (the slope), with C04 replaced as described below.

## Commands

From the repository root (run with Node v24.13.0):

```sh
node docs/evidence/3.1.0-rc.1-20261207/sigma/derive-floor.mjs   # writes floor.json
node docs/evidence/3.1.0-rc.1-20261207/sigma/derive-slope.mjs   # writes slope.json
```

Each script checks the SHA-256 and size of every input before it reads it,
writes its JSON beside itself (aggregate numbers only), and exits with code 1
if its result is not the engine's constant. `lib.mjs` holds the readers they
share. No dependencies.

## Inputs

| file | SHA-256 | bytes | source |
| --- | --- | ---: | --- |
| `docs/evidence/3.1.0-rc.1-20261207/sigma/Table-S15.txt` | `b972e922e6a2b666c7fb4baa4014b84818066458a3c3d300d630d991621cd037` | 5,194 | Table S15 of Stephenson, Morrison & Hohenkerk 2016, CC BY 4.0 (below) |
| `scripts/time-scale-sources/historic_deltat.data` | `9f43514119060601a00624a5d9287a91b0b1f5e12bec5209bbabda90b392b70b` | 30,345 | USNO, https://maia.usno.navy.mil/ser7/historic_deltat.data, Last-Modified 2026-06-18T17:26:25Z; US Government work |
| `scripts/time-scale-sources/finals2000A-20260924-ut1.csv.gz` | `b741c4e051866897a60c54f870ef08f329b7f177655f46baa7c92a0a5badb6e1` | 215,916 | UT1 - UTC (Bulletin A columns) of IERS finals2000A.all of 2026-09-24 (slope only) |
| `scripts/time-scale-sources/leap-seconds.list` | `db5a895f16853b03bfc865e8d68f9fc8710ef1740e3400c701cd46a5bbbc3433` | 5,065 | IERS leap-seconds.list, TAI - UTC from 1972 (slope only) |

### Table S15

`Table-S15.txt` is Table S15, "The Polynomial Coefficients for DT -720.0 to
2016.0", of F. R. Stephenson, L. V. Morrison and C. Y. Hohenkerk, 2016,
"Measurement of the Earth's rotation: 720 BC to AD 2015", Proc. R. Soc. A
472: 20160404, doi:10.1098/rspa.2016.0404, published under CC BY 4.0
(https://creativecommons.org/licenses/by/4.0/). It is copied unchanged,
SHA-256 `b972e922e6a2b666c7fb4baa4014b84818066458a3c3d300d630d991621cd037`,
including its CRLF line ends; `.gitattributes` here marks it `-text` so that
git keeps those bytes. The repository's `src/fixtures/table-s15-2016.json`
holds only rows 1 to 31 (to 1945); both derivations need the rows to 2016.

Both scripts evaluate it as its piecewise cubics: for year y, the row with
K_i <= y < K_i+1 (the last row also at y = 2016.0), t = (y - K_i) /
(K_i+1 - K_i), ΔT = a0 + a1 t + a2 t^2 + a3 t^3 s, as the original tools did.

## 1. The floor F before 1956 (`derive-floor.mjs`, `floor.json`)

F is the RMS of Table S15 minus USNO's TT - UT1 over every day at 0h UTC from
1962-01-01 to 1971-12-31 (3,652 days), rounded up to 0.01 s as
ceil(100 RMS - 1e-9) / 100. The original took the same residual against
IERS 20 C04 daily values; this one takes it against USNO
`historic_deltat.data` (its `TDT-UT1` column), over the same span.

- A day's decimal year is y = 2000 + (MJD - 51544.5) / 365.25 at 0h UTC, the
  model's argument. The original tool used the same mapping (`year_of_mjd`
  in its `lib.py`). 1962-01-01 is y = 1962.0 exactly.
- The USNO value at y is linear in y between the two half-year rows around
  it (a row's own value at a row's year).
- The residual is S15(y) - USNO(y), in seconds; the maximum is of its
  absolute value.

| grid | n | RMS (s) | max (s) | RMS rounded up (s) |
| --- | ---: | ---: | ---: | ---: |
| binding: every day, 1962-01-01 to 1971-12-31 | 3,652 | 0.457233 | 0.659857 | 0.46 |
| the half-year USNO rows 1962.0 to 1971.5 | 20 | 0.458395 | 0.65856 | 0.46 |
| the whole-year USNO rows 1962.0 to 1971.0 | 10 | 0.452704 | 0.645 | 0.46 |
| every day, 1962-01-01 to 1971-12-29 | 3,650 | 0.457336 | 0.659857 | 0.46 |
| every day, 1962-01-01 to 1972-01-01 | 3,653 | 0.457182 | 0.659857 | 0.46 |

The last four rows are sensitivity checks; each rounds up to the same 0.46 s.
On the half-year and whole-year rows S15 is evaluated at the row's year. The
3,650-day grid is ten 365-day years from 1962-01-01; the 3,653-day grid adds
1972-01-01, and is also every 0h UTC day with 1962.0 <= y < 1972.0.

## 2. The slope beyond ten years (`derive-slope.mjs`, `slope.json`)

Beyond h = 10 years after the last observed day, σ = σ(10) + slope (h - 10)
with σ(10) = 0.12 10^1.5 = 3.7947332 s. The slope is the smallest value,
rounded up to 0.01 s/yr, for which that line is at least the model rule's
p68 error at every whole-year horizon h from 20 to 100 years in every launch
window of a hindcast.

**Record.** One ΔT for each whole year y from 1620 to 2026, at the start of
the year:

- 1620 to 1940: Table S15 at y;
- 1941 to 1973: the whole-year row y of USNO `historic_deltat.data` (the
  original used these rows to 1961 and C04 from 1962 to 1973);
- 1974 to 2026: IERS finals2000A rows flagged I (observed), ΔT = 32.184 +
  (TAI - UTC) - (UT1 - UTC) at 0h UTC of each MJD, TAI - UTC from
  `leap-seconds.list`, linear between days at MJD = 51544.5 + (y - 2000)
  365.25, the model's y.0, as in the original. That instant is 1 January at
  0h, 6h or 12h UTC, or 31 December of the year before at 18h UTC in years
  after a leap year.

**Rule.** Launched at year L, seeing only the record to L, the model's rule
predicts year L + h as ΔT_L + s τ (1 - e^(-h/τ)) + LT(L + h) - LT(L) -
LT'(L) h, with s = ΔT_L - ΔT_(L-1), τ = 15 years, and LT the integral of
SMH 2016 eq. (5.1), lod = 1.78 t - 4.0 sin(2π t / 15) ms with t in centuries
from 1825: LT(y) = 36.525 (0.89 t^2 + (30/π) cos(2π t / 15)) s and LT'(y) =
0.36525 (1.78 t - 4.0 sin(2π t / 15)) s/yr. The error is prediction minus
record.

**p68.** In each launch window (launch years 1851 to 2025, 1955 to 2025 and
1700 to 2025, each launch counted where L + h <= 2026), p68 at horizon h is
the floor(0.68 (n - 1))-th, counting from 0, of the n sorted absolute errors.
The requirement at (window, h) is (p68 - σ(10)) / (h - 10); the slope is the
largest requirement over every window and every h from 20 to 100, rounded up
as ceil(100 x - 1e-9) / 100.

| launch window | horizons reached (years) | largest requirement at h (years) | launches | p68 (s) | requirement (s/yr) | rounded up (s/yr) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1851 to 2025 (binding) | 1 to 100 | 42 | 134 | 23.083092 | 0.602761 | 0.61 |
| 1955 to 2025 | 1 to 71 | 46 | 26 | 22.83246 | 0.528826 | 0.53 |
| 1700 to 2025 | 1 to 100 | 62 | 265 | 20.230316 | 0.316069 | 0.32 |

The slope is 0.61 s/yr, and 0.61 x 10 - σ(10) rounded to seven decimals is
2.3052668 s, the engine's constant.

The script also compares the engine's σ(h) (0.03 + 0.09 h^0.75 to one year,
0.12 h^1.5 to ten, 0.61 h - 2.3052668 beyond) with p68 at every whole-year
horizon from 1 to 100 that each window reaches. No horizon has σ below p68.
The smallest ratio σ / p68 is 1.01 at 42 years (1851 to 2025), 1.128 at 46
years (1955 to 2025) and 1.6274 at 30 years (1700 to 2025).

## What was interpreted in porting

- Only the model's rule (τ = 15 with the long-term curvature) is ported. The
  original hindcast also scored other rules and τ = 10, 20 and 30 for
  comparison; none of them enters the slope.
- USNO's whole-year rows are taken as 1 January of that year, as the original
  took its rows for 1941 to 1961.
- For the floor, USNO's half-year rows are interpolated linearly in the
  model's decimal year, the same year at which S15 is evaluated.
- The original read TAI - UTC from `tai-utc.dat`; the slope's record reads
  ΔT from observed rows only from 1974, where `leap-seconds.list` gives
  TAI - UTC.
- On a tie in the largest requirement, the first in window order and then
  horizon order is reported, as Python's `max` in the original does.
