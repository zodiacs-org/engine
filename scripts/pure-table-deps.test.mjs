import { describe, expect, it } from "vitest";
import { tables, unmarkedTables } from "./pure-tables.mjs";

describe("table functions discovered after their callers", () => {
  for (const [kind, body] of [
    ["alias", "const alias = b; function a() { return alias(); }"],
    ["callback", "function a() { return [1].map(b); }"],
    ["cycle", "function a() { return b(); }"]
  ]) {
    it(`follows a late table through a ${kind}`, () => {
      const code = `${body}
function b() { return flag ? a() : c(); }
function c() { return Object.freeze({}); }
export const X = a();`;
      expect(tables(code).map(({ name }) => name)).toEqual(["X"]);
      expect(unmarkedTables(code)).toEqual([{ line: 4, name: "X", call: "unmarked: a()" }]);
    });
  }

  it("leaves a separate cycle alone as new names are found", () => {
    const code = `
function a() { return b(); }
function b() { return a(); }
function c() { return d(); }
function d() { return new Set([1]); }
export const X = a();
export const Y = c();`;
    expect(tables(code).map(({ name }) => name)).toEqual(["Y"]);
    expect(unmarkedTables(code)).toEqual([{ line: 7, name: "Y", call: "unmarked: c()" }]);
  });
});
