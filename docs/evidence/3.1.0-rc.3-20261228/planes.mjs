// A geometric check of the ordered arcs at fixed sidereal times and true obliquity.
// The expected sector is selected by two oriented plane tests, independently of
// both implementations of houseOf and of the cusp longitudes returned by them.
import assert from "node:assert/strict";
import { unpackCarried } from "../../../scripts/carried-archive.mjs";

const rad = Math.PI / 180;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = ([a, b, c], [x, y, z]) => [b * z - c * y, c * x - a * z, a * y - b * x];
const obliquity = 23.44;
const tilt = obliquity * rad;
const pole = [0, -Math.sin(tilt), Math.cos(tilt)];
const latitudes = [0, ...[23.5, 45, 60, 65, 66, 66.55, 66.559, 66.559999, 66.560001,
  66.561, 66.57, 67, 70, 75, 80, 85, 89].flatMap((x) => [x, -x])];
const points = Array.from({ length: 24 }, (_, k) => {
  const lon = 6.137 + 15 * k;
  const l = lon * rad;
  return { lon, ray: [Math.cos(l), Math.sin(l) * Math.cos(tilt), Math.sin(l) * Math.sin(tilt)] };
});

function planes(system, t, p) {
  const east = [-Math.sin(t), Math.cos(t), 0];
  const up = [Math.cos(t) * Math.cos(p), Math.sin(t) * Math.cos(p), Math.sin(p)];
  const north = cross(up, east);
  return Array.from({ length: 12 }, (_, k) => {
    const a = k * 30 * rad;
    // Divide the prime vertical for Campanus, the equator for Regiomontanus.
    const point = system === "campanus"
      ? east.map((x, i) => x * Math.cos(a) - up[i] * Math.sin(a))
      : [-Math.sin(t + a), Math.cos(t + a), 0];
    const normal = cross(north, point);
    const size = Math.hypot(...normal);
    assert(size > 1e-12);
    return normal.map((x) => x / size);
  });
}

const archives = ["3.1.0-rc.2", "3.1.0-rc.3"].map(unpackCarried);
try {
  const builds = await Promise.all(archives.map((a) => a.load("index.js")));
  const groups = {};
  for (const latitude of latitudes) for (let ramc = 0; ramc < 360; ramc++) {
    const input = { latitude, longitude: 0, obliquity, gastHours: ramc / 15 };
    for (const system of ["campanus", "regiomontanus"]) {
      const normals = planes(system, ramc * rad, latitude * rad);
      const orientation = dot(cross(normals[0], normals[3]), pole);
      assert(Math.abs(orientation) > 1e-12);
      const name = system + (orientation < 0 ? "/descending" : "/ascending");
      const row = groups[name] ??= { circles: 0, labels: 0, differences: [0, 0] };
      row.circles++;
      const rings = builds.map((api) => api.computeHouses(system, input, api.computeAngles(input)).houses.cusps);
      assert.deepEqual(rings[0], rings[1]);
      for (const { lon, ray } of points) {
        const sides = normals.map((n) => dot(n, ray));
        assert(sides.every((x) => Math.abs(x) > 1e-13));
        const sectors = sides.flatMap((x, i) => x > 0 && sides[(i + 1) % 12] < 0 ? [i + 1] : []);
        assert.equal(sectors.length, 1);
        row.labels++;
        for (const [i, api] of builds.entries()) {
          if (api.houseOf(lon, rings[i]) !== sectors[0]) row.differences[i]++;
        }
      }
    }
  }
  const totals = Object.values(groups).reduce((sum, row) => ({
    labels: sum.labels + row.labels,
    differences: sum.differences.map((n, i) => n + row.differences[i])
  }), { labels: 0, differences: [0, 0] });
  assert.equal(totals.labels, latitudes.length * 360 * 2 * points.length);
  console.log(JSON.stringify({ versions: builds.map((api) => api.ENGINE_VERSION), groups, totals }, null, 2));
  assert.equal(totals.differences[1], 0);
} finally {
  for (const archive of archives) archive.remove();
}
