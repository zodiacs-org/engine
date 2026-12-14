// The fixed-star places of the built package (dist/stars.js) against ERFA's,
// src/fixtures/stars-erfa.json (ecliptic of date) and
// src/fixtures/stars-erfa-equatorial.json (equator of date): every entry of
// the catalogue at 1900.0, J2000.0, 2027-01-01 and 2100.0 TT, 1,644 cases
// each. The great-circle separation of each case, in arcseconds, on
// astronomy-engine (the default) and after useDe440(): the worst with its
// case, the median and the count over 0.001″. Run after `npm run build`,
// from the repository root:
//
//   node docs/evidence/stars-20261214/measure-erfa.mjs > docs/evidence/stars-20261214/results/erfa.json
import { readFileSync } from "node:fs";

const at = (path) => new URL(`../../../${path}`, import.meta.url);
const stars = await import(at("dist/stars.js").href);
const engine = await import(at("dist/index.js").href);
const pack = await import(at("dist/de440-pack.js").href);

const DEG = Math.PI / 180;
const separation = (l1, b1, l2, b2) => {
  const a = Math.sin(((b2 - b1) * DEG) / 2) ** 2 + Math.cos(b1 * DEG) * Math.cos(b2 * DEG) * Math.sin(((l2 - l1) * DEG) / 2) ** 2;
  return ((2 * Math.asin(Math.min(1, Math.sqrt(a)))) / DEG) * 3600;
};
const tables = {
  ecliptic: JSON.parse(readFileSync(at("src/fixtures/stars-erfa.json"), "utf8")),
  equatorial: JSON.parse(readFileSync(at("src/fixtures/stars-erfa-equatorial.json"), "utf8"))
};

function measure(source) {
  const out = {};
  for (const [name, table] of Object.entries(tables)) {
    const offs = table.cases.map(([star, jd, a, b]) => {
      const place = stars.fixedStarPosition(star, (jd - 2440587.5) * 86_400_000, { timeScale: "tt" });
      if (place.ephemeris.name !== source) throw new Error(`${star} at ${jd} was computed on ${place.ephemeris.name}, not ${source}`);
      const off = name === "ecliptic" ? separation(place.lon, place.lat, a, b) : separation(place.ra, place.dec, a, b);
      return { star, jd, off };
    });
    const sorted = offs.map((row) => row.off).sort((x, y) => x - y);
    const worst = offs.reduce((w, row) => (row.off > w.off ? row : w));
    out[name] = {
      reference: table.source,
      cases: offs.length,
      worstArcsec: Number(worst.off.toFixed(6)),
      worstCase: `${worst.star} at JD ${worst.jd} TT`,
      medianArcsec: Number(sorted[Math.floor(sorted.length / 2)].toFixed(6)),
      over0001Arcsec: offs.filter((row) => row.off > 0.001).length
    };
  }
  return out;
}

engine.setDefaultEphemeris("astronomy-engine");
const astronomyEngine = measure("astronomy-engine");
pack.useDe440();
const de440 = measure("jpl-de440");
engine.setDefaultEphemeris("astronomy-engine");
console.log(JSON.stringify({ engineVersion: engine.ENGINE_VERSION, node: process.version, astronomyEngine, de440 }, null, 2));
