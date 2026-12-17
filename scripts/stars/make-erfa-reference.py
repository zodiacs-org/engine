#!/usr/bin/env python3
"""Write the fixed-star test references (development only).

    python3 -m venv /tmp/erfa && /tmp/erfa/bin/pip install pyerfa numpy
    /tmp/erfa/bin/python -I scripts/stars/make-erfa-reference.py

Run from the repository's root. Both files are computed by ERFA (pyerfa),
independently of the engine and of Ephemera's code, for every entry of
src/stars/catalogue-data.ts at four instants, JD 2415020.0, 2451545.0,
2461406.5 and 2488070.0 TT (1900.0, J2000.0, 2027-01-01 and 2100.0), TDB
taken equal to TT: eraAtci13 (IAU 2006/2000A, ERFA's own Earth ephemeris
eraEpv00) gives the apparent CIRS place and the equation of the origins.

- src/fixtures/stars-erfa.json: the place on the true ecliptic and equinox of
  date, [name, jd, lon, lat] in degrees rounded to 1e-9, the true equator of
  date turned by the true obliquity (eraObl06 plus eraNut06a's deps).
- src/fixtures/stars-erfa-equatorial.json: the place on the true equator and
  equinox of date, [name, jd, ra, dec] in degrees rounded to 1e-9, the CIRS
  right ascension less the equation of the origins.

No Swiss Ephemeris code, file or output is used.
"""
import json
import math
import re

import erfa

DATES = [2415020.0, 2451545.0, 2461406.5, 2488070.0]  # TT: 1900.0, J2000.0, 2027-01-01, 2100.0
text = open("src/stars/catalogue-data.ts", encoding="utf-8").read()
rows = re.findall(r"^  (\[.*\]),?$", text, re.M)
assert len(rows) == 411, len(rows)
ecliptic = []
equatorial = []
for line in rows:
    name, _, _, _, ra, dec, pmra, pmdec, px, rv = json.loads(line)
    pr = pmra / 1000 / 3600 * math.pi / 180 / math.cos(dec)
    pd = pmdec / 1000 / 3600 * math.pi / 180
    for jd in DATES:
        ri, di, eo = erfa.atci13(ra, dec, pr, pd, px / 1000, rv if px > 0 else 0.0, jd, 0.0)
        a = erfa.anp(ri - eo)
        dpsi, deps = erfa.nut06a(jd, 0.0)
        eps = erfa.obl06(jd, 0.0) + deps
        x, y, z = math.cos(di) * math.cos(a), math.cos(di) * math.sin(a), math.sin(di)
        ye = math.cos(eps) * y + math.sin(eps) * z
        ze = -math.sin(eps) * y + math.cos(eps) * z
        lon = math.degrees(math.atan2(ye, x)) % 360.0
        lat = math.degrees(math.atan2(ze, math.hypot(x, ye)))
        ecliptic.append([name, jd, round(lon, 9), round(lat, 9)])
        equatorial.append([name, jd, round(math.degrees(a) % 360.0, 9), round(math.degrees(di), 9)])
json.dump({"source": "ERFA " + erfa.version.erfa_version + " via pyerfa " + erfa.__version__ + ": atci13, nut06a, obl06; apparent, true ecliptic of date; dates are JD TT (TDB taken equal to TT)",
           "cases": ecliptic}, open("src/fixtures/stars-erfa.json", "w"), separators=(",", ":"))
json.dump({"source": "ERFA " + erfa.version.erfa_version + " via pyerfa " + erfa.__version__ + ": atci13 less the equation of the origins; apparent, true equator and equinox of date; dates are JD TT (TDB taken equal to TT)",
           "cases": equatorial}, open("src/fixtures/stars-erfa-equatorial.json", "w"), separators=(",", ":"))
print(len(ecliptic), len(equatorial))
