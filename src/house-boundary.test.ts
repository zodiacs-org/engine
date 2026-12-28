import { describe, expect, it } from "vitest";
import { houseOf } from "./houses.js";

describe("houseOf at the cuts of the circle", () => {
  for (const direction of [1, -1]) {
    it(`keeps the representable neighbours of zero apart in direction ${direction}`, () => {
      const cusps = Array.from({ length: 12 }, (_, i) => direction * 30 * i);
      expect(houseOf(-direction * Number.MIN_VALUE, cusps)).toBe(12);
      expect(houseOf(0, cusps)).toBe(1);
      expect(houseOf(direction * Number.MIN_VALUE, cusps)).toBe(1);
      cusps[0] = -direction * Number.MIN_VALUE;
      expect(houseOf(-direction * Number.MIN_VALUE, cusps)).toBe(1);
      expect(houseOf(-direction * 2 * Number.MIN_VALUE, cusps)).toBe(12);
    });

    it(`keeps either side of a half turn in direction ${direction}`, () => {
      const cusps = Array.from({ length: 12 }, (_, i) => 180 + direction * 30 * i);
      for (const start of [-180, 180]) {
        expect(houseOf(start - direction * 2 ** -45, cusps)).toBe(12);
        expect(houseOf(start, cusps)).toBe(1);
        expect(houseOf(start + direction * 2 ** -45, cusps)).toBe(1);
      }
    });
  }

  it("reads the supplied values again after a change of order", () => {
    const cusps = Array.from({ length: 12 }, (_, i) => 30 * i);
    expect(houseOf(40, cusps)).toBe(2);
    cusps.reverse();
    expect(houseOf(40, cusps)).toBe(10);
    cusps[2] = 310;
    expect(houseOf(40, cusps)).toBe(1);
  });

  it("checks the length and rejects nonfinite points or cusps", () => {
    const cusps = Array.from({ length: 12 }, (_, i) => 30 * i);
    expect(() => houseOf(5, cusps.slice(1))).toThrow(RangeError);
    expect(() => houseOf(5, [...cusps, 360])).toThrow(RangeError);
    for (const v of [NaN, Infinity, -Infinity]) {
      expect(() => houseOf(v, cusps)).toThrow(RangeError);
      expect(() => houseOf(5, [...cusps.slice(0, 11), v])).toThrow(RangeError);
    }
  });
});
