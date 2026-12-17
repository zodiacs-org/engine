// The conformance adapter's handshake describes the time basis of the engine
// it loaded (conformance/adapters/zodiacs-engine.mjs, timeBasisText): from
// 3.1.0-rc.1 UT1 in 1972 comes from the ΔT model, and up to 3.0.0 it came
// from IERS. Run on the carried 3.0.0 archive the adapter must say what 3.0.0
// did, not what this tree does. Neither half needs this tree's build.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { timeBasisText } from "../conformance/adapters/zodiacs-engine.mjs";
import * as root from "../src/index.ts";
import { unpackCarried } from "./carried-archive.mjs";

const ADAPTER = fileURLToPath(new URL("../conformance/adapters/zodiacs-engine.mjs", import.meta.url));
const BRIDGE = "from 1972 to 2027-10-02, TT from the leap seconds, with UT1 from the ΔT model in 1972 and from IERS UT1 − UTC from 1973-01-02; the ΔT model otherwise";
const IERS_FROM_1972 = "from 1972 to 2027-10-02, TT from the leap seconds and UT1 from IERS UT1 − UTC; the ΔT model otherwise";

/** The adapter's handshake, its first line, run on the build in `dist`. */
function handshake(dist) {
  return new Promise((done, failed) => {
    const child = spawn(process.execPath, [ADAPTER], { env: { ...process.env, ZODIACS_ENGINE_DIST: dist }, stdio: ["pipe", "pipe", "inherit"] });
    let text = "";
    child.stdout.on("data", (chunk) => {
      text += chunk;
      const end = text.indexOf("\n");
      if (end !== -1) {
        child.stdin.end();
        done(JSON.parse(text.slice(0, end)));
      }
    });
    child.on("error", failed);
    child.on("exit", (code) => {
      if (!text.includes("\n")) failed(new Error(`the adapter exited with ${code} before its handshake`));
    });
  });
}

describe("the conformance adapter's time basis", () => {
  let archive;
  beforeAll(() => {
    archive = unpackCarried("3.0.0");
  }, 120_000);
  afterAll(() => archive?.remove());

  it("names the 1972 bridge for this tree's engine", () => {
    expect(root.natalChart({ utc: "1972-06-01T00:00:00Z", timeKnown: false }).timeScale.basis).toBe("leap-utc-model-ut1");
    expect(timeBasisText(root)).toBe(BRIDGE);
  });

  it("names IERS from 1972 for the carried 3.0.0 archive, in its function and in the adapter's handshake run on it", async () => {
    const then = await archive.load("index.js");
    expect(timeBasisText(then)).toBe(IERS_FROM_1972);
    const opened = await handshake(archive.dist);
    expect(opened.adapter.engineVersion).toBe("3.0.0");
    expect(opened.adapter.configuration.timeBasis).toBe(IERS_FROM_1972);
  }, 120_000);
});
