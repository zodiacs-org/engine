import { describe, expect, it } from "vitest";
import { computeAngles, computeHouses, houseOf } from "./houses.js";
import { birthWindow } from "./window.js";

describe("houseOf on an ordered circle of cusps", () => {
  for (const system of ["campanus", "regiomontanus"] as const) {
    it(`places an ecliptic point by its local east and zenith projections in ${system}`, () => {
      const rad = Math.PI / 180;
      for (const latitude of [-70, -40, 40, 70]) {
        const north = latitude > 0;
        const input = { latitude, longitude: 0, gastHours: north ? 18 : 6, obliquity: 23.44 };
        const { cusps } = computeHouses(system, input, computeAngles(input)).houses;
        // At RAMC 270 or 90 degrees the projections reduce to a cosine and a scaled sine.
        const scale = system === "campanus" ? 1 : Math.cos(latitude * rad);
        for (let lon = 0.5; lon < 360; lon += 1) {
          const east = (north ? 1 : -1) * Math.cos(lon * rad);
          const zenith = (north ? -1 : 1) * Math.cos((Math.abs(latitude) + input.obliquity) * rad) * Math.sin(lon * rad);
          const angle = Math.atan2(-zenith, scale * east) / rad;
          expect(houseOf(lon, cusps)).toBe(1 + Math.floor(((angle + 360) % 360) / 30));
        }
        for (const [index, cusp] of cusps.entries()) expect(houseOf(cusp, cusps)).toBe(index + 1);
      }
    });
  }

  it("includes the start and excludes the end across zero in either direction", () => {
    for (const direction of [-1, 1]) {
      const cusps = Array.from({ length: 12 }, (_, i) => (365 + direction * 30 * i) % 360);
      for (const [i, cusp] of cusps.entries()) {
        expect(houseOf(cusp, cusps)).toBe(i + 1);
        expect(houseOf(cusp - direction * 1e-7, cusps)).toBe((i + 11) % 12 + 1);
        expect(houseOf(cusp + direction * 1e-7, cusps)).toBe(i + 1);
      }
    }
  });

  it("keeps adjacent representable longitudes on their own side of a descending cusp", () => {
    const cusps = Array.from({ length: 12 }, (_, i) => (365 - 30 * i) % 360);
    expect(houseOf(5 + 2 ** -50, cusps)).toBe(12);
    expect(houseOf(5, cusps)).toBe(1);
    expect(houseOf(5 - 2 ** -50, cusps)).toBe(1);
    expect(houseOf(-10, cusps.map((c, i) => c + 360 * i))).toBe(1);
  });

  it("keeps adjacent representable longitudes on their own side of a forward cusp", () => {
    const cusps = Array.from({ length: 12 }, (_, i) => 5 + 30 * i);
    expect(houseOf(5 - 2 ** -50, cusps)).toBe(12);
    expect(houseOf(5, cusps)).toBe(1);
    expect(houseOf(5 + 2 ** -50, cusps)).toBe(1);
    expect(houseOf(35 - 2 ** -47, cusps)).toBe(1);
  });

  it("preserves the first forward match for mixed or coincident cusps", () => {
    const cusps = Array.from({ length: 12 }, (_, i) => 5 + 30 * i);
    cusps[2] = 20;
    expect(houseOf(45, cusps)).toBe(2);
    cusps[1] = 5;
    expect(houseOf(230, cusps)).toBe(1);
  });

  it("uses the descending ninth house in a polar Campanus window", () => {
    // Synthetic. The Sun is between the descending ninth and tenth cusps.
    const window = birthWindow({
      latitude: 70, longitude: 0, houseSystem: "campanus",
      start: new Date("2021-06-21T00:00:00Z"), end: new Date("2021-06-21T00:01:00Z")
    });
    expect(window.cells[0]!.features.houses.Sun).toBe(9);
  });
});
