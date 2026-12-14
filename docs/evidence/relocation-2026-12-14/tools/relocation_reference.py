#!/usr/bin/env python3
"""Independent reference values for @zodiacs/engine/relocation; writes src/fixtures/relocation-reference.json.

  python3 relocation_reference.py [--check]      (needs pyerfa 2.0.1.5, mpmath and numpy)

Nothing here imports or runs the engine, and no Swiss Ephemeris code or value
is used. `src/relocation/sphere.test.ts` and `src/relocation.test.ts` check
the engine against the file this writes, with the tolerances written here;
`--check` rebuilds the file in memory and fails if the committed one differs.

Every input is synthetic: declinations, longitudes, places and paths come from
the golden-ratio sequence below, and the instants are those of the
conformance suite's L1 vectors, which name no person.

What is computed, and by which route
------------------------------------
A body at declination d is at the zenith of the place at latitude d and at
longitude L0 = right ascension - Greenwich apparent sidereal time. The
geometry sections take the body as that pair (d, L0), in degrees, and work in
mpmath at 40 digits:

* lines. Where the body is rising (ASC), setting (DSC), on the upper meridian
  (MC) and on the lower (IC), on a grid of parallels and meridians. On a
  parallel at latitude p inside +-(90 - |d|) the hour angle of rising and
  setting is H with cos H = -tan p tan d, the formula of the Explanatory
  Supplement to the Astronomical Almanac for the geometric horizon: ASC at
  longitude L0 - H, DSC at L0 + H. On a meridian at hour angle H the latitude
  of zero altitude is atan(-cos H / tan d), rising where H is negative. Each
  vertex is then checked with ERFA's hd2ae (hour angle and declination to
  azimuth and altitude): the altitude is zero and the azimuth is east for
  ASC and west for DSC. The MC and IC lines are meridians.
* angleLongitudes. The same rising and setting longitudes at single
  latitudes, with null beyond 90 - |d| and at the poles.
* sights. The azimuth and altitude of the body from a place, from ERFA's
  hd2ae, and again from the textbook formulas in mpmath; the two must agree.
* circles. The great circle that leaves a place at an azimuth, by the direct
  formulas of spherical trigonometry (latitude and longitude as functions of
  the distance travelled). Its crossings of the grid are found numerically:
  bracketed on a 0.001 degree sampling and refined by bisection in mpmath.
  The engine finds them in closed form from plane intersections, a different
  route. The count of crossings is checked against Clairaut's relation.
* paths. The shortest path between two places: its length and initial azimuth
  from the inverse formulas, its grid crossings as for circles, and its
  crossings of the four lines of several bodies, found by bracketing the hour
  angle and the altitude along the path and refining by bisection.

The sky section ties the geometry to positions that are not this engine's:

* sky. At the 240 L1 vectors of the conformance suite
  (conformance/vectors/L1-positions.json: JPL Horizons, DE441, apparent
  geocentric ecliptic longitude and latitude of date at 24 TT instants from
  1851 to 2149 for ten bodies), ERFA gives the true obliquity (obl06 plus the
  nutation in obliquity of nut06a) and Greenwich apparent sidereal time
  (gst06a, IAU 2006/2000A). The place the body is over follows: latitude d,
  longitude L0 = RA - GAST. UT1 is TT less a synthetic Delta T,
  -20 + 32 u^2 seconds with u = (year - 1820) / 100, rounded to the
  millisecond (plausible values only: the engine is given the same number as
  a pinned Delta T, so no Delta T model enters). Each instant is the vector's
  jd_tt rounded to the nearest millisecond, as the conformance adapter rounds
  it. From (d, L0) the section also records one rising and one setting
  longitude and the azimuth and altitude from a synthetic place.

Tolerances are fixed here, before the engine is run against the file, and
the reasons are recorded with them (TOLERANCES).
"""
import argparse
import json
import math
import sys
from pathlib import Path

import erfa
import numpy as np
from mpmath import mp, mpf

mp.dps = 40

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
OUTPUT = ROOT / "src/fixtures/relocation-reference.json"
L1_VECTORS = ROOT / "conformance/vectors/L1-positions.json"

GOLDEN = (math.sqrt(5) - 1) / 2
UNIX_EPOCH_JD = 2440587.5
DAY_MS = 86_400_000
# Digits kept in the file: 1e-12 degree is 3.6e-9 arcsecond.
DIGITS = 12
# A grid parallel this close (degrees) to the highest latitude of a line would
# make its crossing ill-conditioned in double precision; no case may have one.
TOUCH_GUARD = 1e-3

TOLERANCES = {
    "geometryDegrees": {
        "value": 1e-9,
        "reason": "Lines, circles, paths, sights and angle longitudes are closed-form double arithmetic on "
                  "both routes' common inputs. Rounding of about 1e-16 is amplified by at most 1 / sqrt(1 - q^2) "
                  "where a parallel is crossed near a line's highest latitude; no case has a grid parallel within "
                  "0.001 degree of one (TOUCH_GUARD), which keeps the amplification under 1000 and the error under "
                  "1e-12 degree. 1e-9 degree is 3.6e-6 arcsecond, about 0.1 millimetre on the Earth."
    },
    "skyZenithArcsec": {
        "value": 0.05,
        "reason": "On the shipped DE440 pack. The pack's places are within 0.02 arcsecond of the L1 vectors in "
                  "longitude and in latitude (the ceiling budgets.json holds; 0.0126 and 0.0010 in the committed "
                  "conformance results), so within 0.0283 on the sky, and 0.0283 / cos d in right ascension: 0.0321 at "
                  "the largest |d| of these cases, 28.0 degrees. The engine's sidereal time is IAU 2006 with the IAU 2000B "
                  "nutation, within 0.0036 arcsecond of gst06a from 1800 to 2200 "
                  "(docs/evidence/nutation-2026-09-29/README.md; modelDifferences below has it at these instants); its "
                  "obliquity differs from ERFA's by the two nutations' difference in obliquity, under 0.002 "
                  "(skyObliquityArcsec); the millisecond rounding of the instant moves the Moon by 0.0003. Sum 0.0380 in "
                  "longitude, 0.0306 in latitude; 0.05 for both."
    },
    "skyDerivedArcsec": {
        "value": 0.2,
        "reason": "The rising and setting longitudes at the recorded latitude move by the zenith longitude's error plus "
                  "dH/dd = tan p sec^2 d / sin H times the declination's; every case has |p| <= 35, sin H >= 0.5 and "
                  "|d| < 28.5, so the factor is under 1.82 and the sum under 0.05 + 1.82 * 0.05 = 0.141. The azimuth moves "
                  "by at most 1 / cos(altitude) times the body's error on the sky; every case has |altitude| <= 60, so "
                  "under 2 * 0.04 = 0.08. 0.2 for all three; the altitude itself is held to twice skyZenithArcsec."
    },
    "skySiderealTimeArcsec": {
        "value": 0.004,
        "reason": "The label's Greenwich apparent sidereal time against gst06a: the IAU 2000B nutation in place of "
                  "IAU 2000A's, within 0.0036 arcsecond from 1800 to 2200 (above). modelDifferences records the largest "
                  "difference between ERFA's own two models at these instants, which this exceeds."
    },
    "skyObliquityArcsec": {
        "value": 0.002,
        "reason": "The label's true obliquity against obl06 plus nut06a's nutation in obliquity: IAU 2000B in place of "
                  "IAU 2000A. modelDifferences records the largest difference between ERFA's nut00b and nut06a at these "
                  "instants, which this exceeds."
    },
    "skyAstronomyEngineArcsec": {
        "value": 60,
        "reason": "On astronomy-engine, the package's default source: the distance on the sky between the place the "
                  "engine puts the body over and the reference's is held to one arcminute, the accuracy astronomy-engine "
                  "states for its positions. The committed conformance run on astronomy-engine has these same vectors "
                  "within 18.8 arcseconds in longitude and 19.1 in latitude."
    }
}


def frac(k, salt):
    """The k-th term of the golden-ratio sequence, shifted by salt: in [0, 1)."""
    return (0.5 + salt * 0.137 + k * GOLDEN) % 1.0


def rnd(value):
    """A number for the file: DIGITS decimals, and never -0."""
    out = round(float(value), DIGITS)
    return 0.0 if out == 0 else out


def rad(x):
    return mp.radians(x)


def deg(x):
    return mp.degrees(x)


def wrap180(x):
    """x in [-180, 180)."""
    x = mpf(x)
    return x - 360 * mp.floor((x + 180) / 360)


def clamp(x):
    return max(mpf(-1), min(mpf(1), x))


def grid(step):
    """The grid's parallels (-90 + i step, up to 90) and meridians (-180 + j step, below 180)."""
    rows = [mpf(-90) + i * mpf(step) for i in range(int(math.floor(180 / step + 1e-9)) + 1)]
    columns = [mpf(-180) + j * mpf(step) for j in range(int(math.ceil(360 / step - 1e-9)))]
    return rows, columns


def altitude_azimuth(lat, lon, dec, zenith_lon):
    """The body's altitude and azimuth (north through east) from a place, degrees, by the textbook formulas."""
    h = rad(mpf(lon) - mpf(zenith_lon))
    p, d = rad(lat), rad(dec)
    alt = mp.asin(clamp(mp.sin(p) * mp.sin(d) + mp.cos(p) * mp.cos(d) * mp.cos(h)))
    az = mp.atan2(-mp.cos(d) * mp.sin(h), mp.cos(p) * mp.sin(d) - mp.sin(p) * mp.cos(d) * mp.cos(h))
    return deg(alt), deg(az) % 360


def erfa_altitude_azimuth(lat, lon, dec, zenith_lon):
    """The same from ERFA's hd2ae, in double precision."""
    az, el = erfa.hd2ae(math.radians(float(lon) - float(zenith_lon)), math.radians(float(dec)), math.radians(float(lat)))
    return math.degrees(el), math.degrees(az) % 360


def hour_angle_of_rising(lat, dec):
    """H in [0, 180] degrees with cos H = -tan(lat) tan(dec); None where the body does not rise or set."""
    if abs(mpf(lat)) > 90 - abs(mpf(dec)):
        return None
    return deg(mp.acos(clamp(-mp.tan(rad(lat)) * mp.tan(rad(dec)))))


def tangents(dec, zenith_lon):
    """Where the ASC and DSC lines meet, south then north: the body grazes the horizon on its meridian or the opposite one."""
    limit = 90 - abs(mpf(dec))
    out = []
    for lat in (-limit, limit):
        # cos H = -tan(lat) tan(dec) is +1 or -1 at the limit: the body's meridian, or the opposite one.
        cos_h = -mp.sign(lat) * mp.sign(dec) if dec != 0 else mpf(1)
        out.append((lat, wrap180(mpf(zenith_lon) + (0 if cos_h > 0 else 180))))
    return out


def horizon_line(dec, zenith_lon, angle, step):
    """The ASC or DSC line's vertices on the grid, south to north, each checked with ERFA."""
    rows, columns = grid(step)
    limit = 90 - abs(mpf(dec))
    south, north = tangents(dec, zenith_lon)
    rising = angle == "ASC"
    vertices = []
    for lat in rows:
        if abs(lat) >= limit:
            continue
        assert limit - abs(lat) > TOUCH_GUARD, "a grid parallel is too close to the line's end"
        h = hour_angle_of_rising(lat, dec)
        vertices.append((lat, wrap180(mpf(zenith_lon) - h if rising else mpf(zenith_lon) + h)))
    for lon in columns:
        h = wrap180(lon - mpf(zenith_lon))
        if h == 0 or h == -180 or (h < 0) != rising:
            continue
        vertices.append((deg(mp.atan(-mp.cos(rad(h)) / mp.tan(rad(dec)))), lon))
    for lat, lon in vertices:
        el, az = erfa_altitude_azimuth(lat, lon, dec, zenith_lon)
        assert abs(el) < 1e-10, f"ERFA puts a vertex of the {angle} line {el} degrees off the horizon"
        assert (math.sin(math.radians(az)) > 0) == rising, f"ERFA puts a vertex of the {angle} line on the other side"
    vertices.sort(key=lambda vertex: vertex[0])
    for (a, _), (b, _) in zip(vertices, vertices[1:]):
        assert b - a > 1e-7, "two vertices of a line coincide"
    return [south, *vertices, north]


def meridian_line(lon, step):
    """A meridian from pole to pole on the grid."""
    rows, _ = grid(step)
    return [(mpf(-90), lon), *[(lat, lon) for lat in rows if abs(lat) < 90], (mpf(90), lon)]


def direct(lat0, lon0, azimuth):
    """Latitude and longitude, degrees, at s degrees along the great circle that leaves a place at an azimuth."""
    p0, a = rad(lat0), rad(azimuth)

    def at(s):
        s = rad(s)
        sin_lat = clamp(mp.sin(p0) * mp.cos(s) + mp.cos(p0) * mp.sin(s) * mp.cos(a))
        lat = mp.asin(sin_lat)
        lon = mpf(lon0) + deg(mp.atan2(mp.sin(a) * mp.sin(s) * mp.cos(p0), mp.cos(s) - mp.sin(p0) * sin_lat))
        return deg(lat), wrap180(lon)

    return at


def direct_numpy(lat0, lon0, azimuth, s):
    """`direct` in double precision on an array of distances, for bracketing."""
    p0, a, s = math.radians(lat0), math.radians(azimuth), np.radians(s)
    sin_lat = np.clip(math.sin(p0) * np.cos(s) + math.cos(p0) * np.sin(s) * math.cos(a), -1, 1)
    lon = lon0 + np.degrees(np.arctan2(math.sin(a) * np.sin(s) * math.cos(p0), np.cos(s) - math.sin(p0) * sin_lat))
    return np.degrees(np.arcsin(sin_lat)), lon


def bisect(f, low, high):
    """The root of f between low and high, where it changes sign, to 1e-30."""
    low, high = mpf(low), mpf(high)
    f_low = f(low)
    assert f_low * f(high) < 0
    for _ in range(120):
        mid = (low + high) / 2
        f_mid = f(mid)
        if f_mid == 0:
            return mid
        if (f_mid < 0) == (f_low < 0):
            low = mid
        else:
            high = mid
    return (low + high) / 2


def sign_changes(values):
    """Indices k where values[k] and values[k + 1] differ in sign."""
    assert not np.any(values == 0), "a sample falls exactly on a crossing"
    return np.nonzero(np.signbit(values[:-1]) != np.signbit(values[1:]))[0]


def arc_vertices(lat0, lon0, azimuth, length, step):
    """The vertices of an arc on the grid, in the order travelled: its ends and each crossing of a parallel or a meridian."""
    rows, columns = grid(step)
    at = direct(lat0, lon0, azimuth)
    samples = np.linspace(0, length, int(math.ceil(length / 0.001)) + 1)
    lat, lon = direct_numpy(lat0, lon0, azimuth, samples)
    top = math.degrees(math.acos(abs(math.sin(math.radians(azimuth)) * math.cos(math.radians(lat0)))))
    assert top < 90 - 1e-6, "arc_vertices is not for an arc through a pole"
    found = []
    for row in rows:
        if abs(row) >= top:
            continue
        assert top - abs(float(row)) > TOUCH_GUARD, "a grid parallel is too close to the arc's highest latitude"
        for k in sign_changes(lat - float(row)):
            s = bisect(lambda x, row=row: at(x)[0] - row, samples[k], samples[k + 1])
            found.append((s, row, at(s)[1]))
    for column in columns:
        offset = np.radians(lon - float(column))
        for k in sign_changes(np.sin(offset)):
            if math.cos(offset[k]) < 0:
                continue
            s = bisect(lambda x, column=column: mp.sin(rad(at(x)[1] - column)), samples[k], samples[k + 1])
            found.append((s, at(s)[0], column))
    if length == 360:
        # Clairaut: a whole circle meets each parallel below its highest latitude twice and each meridian once.
        expected = 2 * sum(1 for row in rows if abs(row) < top) + len(columns)
        assert len(found) == expected, f"{len(found)} crossings of the grid, not the {expected} a whole circle has"
    found.sort(key=lambda item: item[0])
    for (a, _, _), (b, _, _) in zip(found, found[1:]):
        assert b - a > 1e-7, "two crossings of the grid coincide"
    assert found[0][0] > 1e-7 and length - found[-1][0] > 1e-7, "a crossing of the grid is at an end of the arc"
    start, end = at(0), at(length)
    return [(mpf(lat0), mpf(lon0)), *[(lat, lon) for _, lat, lon in found], (end[0], end[1]) if length != 360 else start]


def inverse(lat1, lon1, lat2, lon2):
    """The length of the shortest path between two places and its azimuth at the first, degrees."""
    p1, p2, dl = rad(lat1), rad(lat2), rad(mpf(lon2) - mpf(lon1))
    y = mp.sin(dl) * mp.cos(p2)
    x = mp.cos(p1) * mp.sin(p2) - mp.sin(p1) * mp.cos(p2) * mp.cos(dl)
    length = mp.atan2(mp.sqrt(x * x + y * y), mp.sin(p1) * mp.sin(p2) + mp.cos(p1) * mp.cos(p2) * mp.cos(dl))
    return deg(length), deg(mp.atan2(y, x)) % 360


def path_crossings(lat0, lon0, azimuth, length, bodies):
    """Where a path meets the four lines of each body: (distance, body index, angle, latitude, longitude), nearest first."""
    at = direct(lat0, lon0, azimuth)
    samples = np.linspace(0, length, int(math.ceil(length / 0.001)) + 1)
    lat, lon = direct_numpy(lat0, lon0, azimuth, samples)
    found = []
    for index, (dec, zenith_lon) in enumerate(bodies):
        hour = np.radians(lon - zenith_lon)
        for k in sign_changes(np.sin(hour)):
            s = bisect(lambda x, z=zenith_lon: mp.sin(rad(at(x)[1] - z)), samples[k], samples[k + 1])
            place = at(s)
            found.append((s, index, "MC" if mp.cos(rad(place[1] - zenith_lon)) > 0 else "IC", place))
        d = math.radians(dec)
        sin_alt = np.sin(np.radians(lat)) * math.sin(d) + np.cos(np.radians(lat)) * math.cos(d) * np.cos(hour)
        for k in sign_changes(sin_alt):
            s = bisect(lambda x, dec=dec, z=zenith_lon: mp.sin(rad(altitude_azimuth(*at(x), dec, z)[0])), samples[k], samples[k + 1])
            place = at(s)
            el, az = erfa_altitude_azimuth(place[0], place[1], dec, zenith_lon)
            assert abs(el) < 1e-10, "ERFA puts a crossing off the horizon"
            found.append((s, index, "ASC" if math.sin(math.radians(az)) > 0 else "DSC", place))
    found.sort(key=lambda item: item[0])
    for (a, *_), (b, *_) in zip(found, found[1:]):
        assert b - a > 1e-6, "two crossings of a path coincide"
    return found


def places(vertices):
    return [[rnd(lat), rnd(lon)] for lat, lon in vertices]


def build_lines():
    """Twelve synthetic bodies on two grids, and one on the equator, whose rising and setting lines are meridians."""
    cases = []
    for k in range(12):
        dec = round(-66 + 132 * frac(k, 1), 6)
        zenith_lon = round(-180 + 360 * frac(k, 2), 6)
        step = 10 if k % 2 == 0 else 15
        south, north = tangents(dec, zenith_lon)
        cases.append({
            "dec": dec, "longitude": zenith_lon, "step": step,
            "limit": rnd(90 - abs(mpf(dec))),
            "tangents": places([south, north]),
            "lines": {
                "ASC": places(horizon_line(dec, zenith_lon, "ASC", step)),
                "DSC": places(horizon_line(dec, zenith_lon, "DSC", step)),
                "MC": places(meridian_line(mpf(zenith_lon), step)),
                "IC": places(meridian_line(wrap180(mpf(zenith_lon) + 180), step))
            }
        })
    # A body on the equator rises along the meridian a quarter turn west of its own and sets along the one a quarter
    # turn east, from pole to pole; a step that does not divide 180 leaves the last parallel short of the pole.
    zenith_lon, step = 33.25, 7
    cases.append({
        "dec": 0, "longitude": zenith_lon, "step": step, "limit": 90.0,
        "tangents": [[-90.0, zenith_lon], [90.0, zenith_lon]],
        "lines": {
            "ASC": places(meridian_line(wrap180(mpf(zenith_lon) - 90), step)),
            "DSC": places(meridian_line(wrap180(mpf(zenith_lon) + 90), step)),
            "MC": places(meridian_line(mpf(zenith_lon), step)),
            "IC": places(meridian_line(wrap180(mpf(zenith_lon) + 180), step))
        }
    })
    return cases


def build_angle_longitudes():
    cases = []
    for k in range(48):
        dec = round(-70 + 140 * frac(k, 3), 6)
        zenith_lon = round(-180 + 360 * frac(k, 4), 6)
        # Two in three inside the band where the body rises and sets, the rest beyond it.
        limit = 90 - abs(dec)
        lat = round((2 * frac(k, 5) - 1) * (limit - 0.5), 6) if k % 3 else round(math.copysign(limit + (89.5 - limit) * frac(k, 5), 0.5 - frac(k, 6)), 6)
        h = hour_angle_of_rising(lat, dec)
        if h is not None:
            assert mp.sin(rad(h)) > 1e-3
            for sign in (-1, 1):
                el, _ = erfa_altitude_azimuth(lat, wrap180(mpf(zenith_lon) + sign * h), dec, zenith_lon)
                assert abs(el) < 1e-10
        cases.append({
            "dec": dec, "longitude": zenith_lon, "latitude": lat,
            "ASC": None if h is None else rnd(wrap180(mpf(zenith_lon) - h)),
            "DSC": None if h is None else rnd(wrap180(mpf(zenith_lon) + h)),
            "MC": rnd(mpf(zenith_lon)),
            "IC": rnd(wrap180(mpf(zenith_lon) + 180))
        })
    return cases


def build_sights():
    cases = []
    for k in range(48):
        lat = round(-85 + 170 * frac(k, 7), 6)
        lon = round(-180 + 360 * frac(k, 8), 6)
        dec = round(-66 + 132 * frac(k, 9), 6)
        zenith_lon = round(-180 + 360 * frac(k, 10), 6)
        alt, az = altitude_azimuth(lat, lon, dec, zenith_lon)
        erfa_alt, erfa_az = erfa_altitude_azimuth(lat, lon, dec, zenith_lon)
        assert abs(float(alt) - erfa_alt) < 1e-10, "ERFA's altitude differs from the formula's"
        assert abs((float(az) - erfa_az + 180) % 360 - 180) < 1e-9, "ERFA's azimuth differs from the formula's"
        assert abs(alt) < 89, "a sight too near the zenith for its azimuth to be compared"
        cases.append({"origin": [lat, lon], "dec": dec, "longitude": zenith_lon, "altitude": rnd(alt), "azimuth": rnd(az)})
    return cases


def build_circles():
    cases = []
    for k in range(10):
        lat = round(-70 + 140 * frac(k, 11), 6)
        lon = round(-180 + 360 * frac(k, 12), 6)
        azimuth = round(360 * frac(k, 13), 6)
        length = 360 if k % 2 == 0 else round(20 + 300 * frac(k, 14), 6)
        step = 10 if k % 3 else 15
        cases.append({"origin": [lat, lon], "azimuth": azimuth, "length": length, "step": step,
                      "vertices": places(arc_vertices(lat, lon, azimuth, length, step))})
    return cases


def build_paths():
    cases = []
    for k in range(8):
        start = [round(-65 + 130 * frac(k, 15), 6), round(-180 + 360 * frac(k, 16), 6)]
        end = [round(-65 + 130 * frac(k, 17), 6), round(-180 + 360 * frac(k, 18), 6)]
        length, azimuth = inverse(*start, *end)
        assert 5 < length < 175
        bodies = [(round(-28 + 56 * frac(5 * k + j, 19), 6), round(-180 + 360 * frac(5 * k + j, 20), 6)) for j in range(5)]
        step = 10
        vertices = arc_vertices(start[0], start[1], float(azimuth), float(length), step)
        # The last vertex is the destination itself, which the path was aimed at.
        assert abs(vertices[-1][0] - end[0]) < 1e-9 and abs(wrap180(vertices[-1][1] - end[1])) < 1e-9
        vertices[-1] = (mpf(end[0]), mpf(end[1]))
        crossings = path_crossings(start[0], start[1], float(azimuth), float(length), bodies)
        cases.append({
            "from": start, "to": end, "step": step, "length": rnd(length), "azimuth": rnd(azimuth),
            "bodies": [{"dec": dec, "longitude": zenith_lon} for dec, zenith_lon in bodies],
            "vertices": places(vertices),
            "crossings": [{"body": index, "angle": angle, "distance": rnd(s), "place": [rnd(place[0]), rnd(place[1])]}
                          for s, index, angle, place in crossings]
        })
    return cases


def build_sky():
    vectors = json.loads(L1_VECTORS.read_text())["vectors"]
    cases = []
    differences = {"siderealTimeArcsec": 0.0, "obliquityArcsec": 0.0}
    for k, vector in enumerate(vectors):
        jd_tt = vector["input"]["jd_tt"]
        # As JavaScript's Math.round((jd - 2440587.5) * 86400000): the instant the engine is given.
        ms = math.floor((jd_tt - UNIX_EPOCH_JD) * DAY_MS + 0.5)
        year = 2000 + (jd_tt - 2451545.0) / 365.25
        delta_t = round(-20 + 32 * ((year - 1820) / 100) ** 2, 3)
        tt1, tt2 = UNIX_EPOCH_JD, ms / DAY_MS
        ut1, ut2 = UNIX_EPOCH_JD, (ms - delta_t * 1000) / DAY_MS
        _, deps = erfa.nut06a(tt1, tt2)
        obliquity = mpf(erfa.obl06(tt1, tt2)) + mpf(deps)
        gast = deg(mpf(erfa.gst06a(ut1, ut2, tt1, tt2)))
        lon, lat = rad(mpf(vector["expected"]["lon"])), rad(mpf(vector["expected"]["lat"]))
        dec = deg(mp.asin(clamp(mp.sin(lat) * mp.cos(obliquity) + mp.cos(lat) * mp.sin(obliquity) * mp.sin(lon))))
        ra = deg(mp.atan2(mp.sin(lon) * mp.cos(obliquity) - mp.tan(lat) * mp.sin(obliquity), mp.cos(lon))) % 360
        zenith_lon = wrap180(ra - gast)
        assert abs(dec) < 18 + 23.5
        # One latitude where the body rises and sets well away from its meridian, and one place it is not overhead of.
        parallel = round(-35 + 70 * frac(k, 21), 3)
        h = hour_angle_of_rising(parallel, dec)
        assert mp.sin(rad(h)) >= 0.5
        origin = None
        for attempt in range(50):
            origin = [round(-60 + 120 * frac(k + 240 * attempt, 22), 3), round(-180 + 360 * frac(k + 240 * attempt, 23), 3)]
            alt, az = altitude_azimuth(origin[0], origin[1], dec, zenith_lon)
            if abs(alt) <= 60:
                break
        assert abs(alt) <= 60
        # The engine's own models, from ERFA: IAU 2000B nutation, and sidereal time with its equation of the equinoxes.
        dpsi_b, deps_b = erfa.nut00b(tt1, tt2)
        gast_b = erfa.gmst06(ut1, ut2, tt1, tt2) + erfa.ee00(tt1, tt2, erfa.obl06(tt1, tt2), dpsi_b)
        differences["siderealTimeArcsec"] = max(differences["siderealTimeArcsec"], abs(math.remainder(gast_b - erfa.gst06a(ut1, ut2, tt1, tt2), 2 * math.pi)) * 206264.80624709636)
        differences["obliquityArcsec"] = max(differences["obliquityArcsec"], abs(deps_b - deps) * 206264.80624709636)
        cases.append({
            "id": vector["id"], "body": vector["input"]["body"], "ms": ms, "deltaT": delta_t,
            "gast": rnd(gast), "obliquity": rnd(deg(obliquity)), "ra": rnd(ra), "dec": rnd(dec), "longitude": rnd(zenith_lon),
            "parallel": parallel, "ASC": rnd(wrap180(zenith_lon - h)), "DSC": rnd(wrap180(zenith_lon + h)),
            "origin": origin, "altitude": rnd(alt), "azimuth": rnd(az)
        })
    largest = max(abs(case["dec"]) for case in cases)
    assert largest < 28.5, "the sky tolerance assumes |d| under 28.5 degrees"
    assert differences["siderealTimeArcsec"] < TOLERANCES["skySiderealTimeArcsec"]["value"] - 1e-4
    assert differences["obliquityArcsec"] < TOLERANCES["skyObliquityArcsec"]["value"] - 1e-4
    return cases, largest, {name: round(value, 6) for name, value in differences.items()}


def build():
    sky, largest, differences = build_sky()
    return {
        "about": "Independent reference values for @zodiacs/engine/relocation, written by "
                 "docs/evidence/relocation-2026-12-14/tools/relocation_reference.py from ERFA (pyerfa), mpmath and the "
                 "conformance suite's L1 vectors (JPL Horizons). No value here comes from this engine or from Swiss Ephemeris.",
        "tools": {"pyerfa": erfa.__version__, "erfa": erfa.version.erfa_version, "mpmathDigits": mp.dps},
        "units": "degrees; places are [latitude, longitude] with longitude east in [-180, 180); ms is milliseconds of TT "
                 "from 1970-01-01T00:00 TT; deltaT is seconds",
        "tolerances": TOLERANCES,
        "skyLargestDeclination": largest,
        "modelDifferences": {
            "about": "The largest difference at the sky cases' instants between ERFA's own models: gmst06 + ee00 (obl06, "
                     "nut00b) against gst06a, and nut00b's nutation in obliquity against nut06a's. Arcseconds.",
            **differences
        },
        "lines": build_lines(),
        "angleLongitudes": build_angle_longitudes(),
        "sights": build_sights(),
        "circles": build_circles(),
        "paths": build_paths(),
        "sky": sky
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--check", action="store_true", help="fail if the committed file differs from a rebuild")
    args = parser.parse_args()
    text = json.dumps(build(), indent=1, ensure_ascii=True) + "\n"
    if args.check:
        if OUTPUT.read_text() != text:
            print(f"{OUTPUT.relative_to(ROOT)} differs from a rebuild", file=sys.stderr)
            return 1
        print(f"{OUTPUT.relative_to(ROOT)} is what this script writes")
        return 0
    OUTPUT.write_text(text)
    data = json.loads(text)
    print(f"wrote {OUTPUT.relative_to(ROOT)}: {len(text)} bytes; "
          f"{len(data['lines'])} line cases, {len(data['angleLongitudes'])} angle longitudes, {len(data['sights'])} sights, "
          f"{len(data['circles'])} circles, {len(data['paths'])} paths with "
          f"{sum(len(path['crossings']) for path in data['paths'])} crossings, {len(data['sky'])} sky cases; "
          f"largest |declination| of a sky case {data['skyLargestDeclination']} degrees")
    return 0


if __name__ == "__main__":
    sys.exit(main())
