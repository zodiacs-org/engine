// Run from the repository root on a single Node installation.
// Compare the two archived distributions with the same adapter and vector files.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unpackCarried } from "../../../scripts/carried-archive.mjs";

const scratch = mkdtempSync(join(tmpdir(), "ordered-houses-"));
const versions = ["3.1.0-rc.2", "3.1.0-rc.3"];
const rows = [];
try {
  for (const version of versions) {
    const archive = unpackCarried(version);
    try {
      for (const ephemeris of ["jpl-de440", "astronomy-engine"]) {
        const output = join(scratch, version + "-" + ephemeris + ".json");
        const extra = ephemeris === "astronomy-engine" ? " --ephemeris astronomy-engine" : "";
        execFileSync(process.execPath, ["conformance/harness/run.mjs", "--adapter",
          "node conformance/adapters/zodiacs-engine.mjs" + extra, "--out", output],
          { env: { ...process.env, ZODIACS_ENGINE_DIST: archive.dist }, stdio: ["ignore", "ignore", "inherit"] });
        const result = JSON.parse(readFileSync(output, "utf8"));
        assert.equal(result.adapter.engineVersion, version);
        rows.push({ ephemeris, version, sha256: archive.sha256, result });
      }
    } finally {
      archive.remove();
    }
  }
  for (const row of rows.slice(0, 2)) {
    const next = rows.find((r) => r.ephemeris === row.ephemeris && r.version === versions[1]);
    const adapter = { ...row.result.adapter, engineVersion: next.version };
    assert.deepEqual({ ...row.result, adapter }, next.result);
  }
  console.log(JSON.stringify({
    runtime: process.version, platform: process.platform, arch: process.arch,
    identicalExceptEngineVersion: true,
    runs: rows.map(({ ephemeris, version, sha256, result }) => ({ ephemeris, version, sha256, ...result.summary.total }))
  }, null, 2));
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
