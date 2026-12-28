// Synthetic examples only. Run from the repository root after npm ci.
// With --build compare the current dist with rc.2, otherwise compare the two carried archives.
import assert from "node:assert/strict";
import { unpackCarried } from "../../../scripts/carried-archive.mjs";

const before = unpackCarried("3.1.0-rc.2");
const after = process.argv.includes("--build") ? null : unpackCarried("3.1.0-rc.3");
const entries = async (load) => ({
  root: await load("index.js"),
  window: await load("window.js"),
  calc: await load("calc.js"),
  receipt: await load("receipt.js"),
  pack: await load("de440-pack.js")
});

// Campanus in docs/houses.md. Project the ecliptic longitude (latitude zero)
// onto the local east and down axes. Neither cusp longitudes nor houseOf
// enter this calculation. The chart supplies the Sun, sidereal time and tilt.
function sector(longitude, armc, obliquity, latitude) {
  const rad = Math.PI / 180;
  const [l, t, e, p] = [longitude, armc, obliquity, latitude].map((x) => x * rad);
  const x = Math.cos(l), y = Math.sin(l) * Math.cos(e), z = Math.sin(l) * Math.sin(e);
  const east = y * Math.cos(t) - x * Math.sin(t);
  const down = -(Math.cos(p) * (x * Math.cos(t) + y * Math.sin(t)) + Math.sin(p) * z);
  const phase = ((Math.atan2(down, east) / rad + 360) % 360) / 30;
  assert(Math.hypot(east, down) > 1e-5 && Math.abs(phase - Math.round(phase)) > 1e-6);
  return 1 + Math.floor(phase);
}

try {
  const old = await entries(before.load);
  const current = await entries(after ? after.load : (file) => import("../../../dist/" + file));
  const versions = [old.root.ENGINE_VERSION, current.root.ENGINE_VERSION];
  assert.deepEqual(versions, ["3.1.0-rc.2", "3.1.0-rc.3"]);
  const cases = [];
  for (const ephemeris of ["astronomy-engine", "jpl-de440"]) {
    if (ephemeris === "jpl-de440") for (const api of [old, current]) api.pack.useDe440();
    for (const latitude of [70, 40]) {
      const start = new Date("2021-06-21T00:00:00Z");
      const place = { latitude, longitude: 0 };
      const houseSystem = "campanus";
      const charts = [old, current].map((api) => api.root.natalChart({ ...place, houseSystem, utc: start }));
      assert.deepEqual(charts[1], { ...charts[0], engineVersion: versions[1] });
      const houses = current.calc.houses({ time: start, place, houseSystem });
      assert.equal(houses.status, "ok");
      assert.deepEqual(houses.cusps, charts[0].houses.cusps);
      const sun = charts[0].bodies.find((b) => b.body === "Sun").lon;
      const expected = sector(sun, houses.armc, houses.obliquity, latitude);
      const labels = [old, current].map((api, i) => {
        const chart = charts[i];
        const window = api.window.birthWindow({ ...place, houseSystem, start, end: new Date(+start + 60000) });
        assert.equal(window.engineVersion, versions[i]);
        assert.equal(window.ephemeris.name, ephemeris);
        const label = api.root.houseOf(sun, houses.cusps);
        assert.equal(window.cells[0].features.houses.Sun, label);
        const bytes = api.receipt.serializeNatalEnvelope(api.receipt.createNatalEnvelope(chart));
        const decoded = current.receipt.parseNatalEnvelope(bytes);
        assert(decoded.ok);
        assert.equal(current.receipt.serializeNatalEnvelope(decoded.envelope), bytes);
        assert.equal(decoded.envelope.receipt.engine.version, versions[i]);
        assert.equal(decoded.envelope.receipt.engine.ephemeris.name, ephemeris);
        return label;
      });
      assert.equal(labels[1], expected);
      assert.deepEqual(labels, latitude === 70 ? [1, 9] : [4, 4]);
      cases.push({ ephemeris, latitude, labels, expected, preservedBytesAndAttribution: true });
    }
  }
  console.log(JSON.stringify({ versions, cases }, null, 2));
} finally {
  before.remove();
  after?.remove();
}
