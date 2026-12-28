// A carried archive of an earlier release (artifacts/archives.json), unpacked
// for a test that compares this checkout with what that release computes:
// checked against its recorded SHA-256 first, extracted under the system's
// temporary folder (outside the checkout) as node_modules/@zodiacs/engine,
// with this checkout's astronomy-engine linked beside it so nothing is
// fetched. The tests that read 1972 from an earlier release read it this way,
// at run time, so that no value those releases derived from another IERS
// series is committed here.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const at = (path) => new URL(`../${path}`, import.meta.url);

/**
 * The carried archive of `version`, unpacked: `dist` is its dist/ folder,
 * `load(file)` imports a module of it, and `remove()` deletes the folder.
 * Throws when artifacts/archives.json carries no archive of that version,
 * when the file's SHA-256 is not the recorded one, or when tar fails.
 */
export function unpackCarried(version) {
  const entry = JSON.parse(readFileSync(at("artifacts/archives.json"), "utf8")).archives.find(
    (archive) => archive.version === version && archive.status === "carried"
  );
  if (!entry) throw new Error(`artifacts/archives.json carries no archive of ${version}`);
  const file = fileURLToPath(at(`artifacts/${entry.file}`));
  const digest = createHash("sha256").update(readFileSync(file)).digest("hex");
  if (digest !== entry.sha256) throw new Error(`${entry.file} has SHA-256 ${digest}, not the recorded ${entry.sha256}`);
  const folder = mkdtempSync(join(tmpdir(), `carried-${version}-`));
  const modules = join(folder, "node_modules");
  const engine = join(modules, "@zodiacs", "engine");
  mkdirSync(engine, { recursive: true });
  const unpacked = spawnSync("tar", ["-xzf", file, "-C", engine, "--strip-components=1"], { encoding: "utf8" });
  if (unpacked.status !== 0) {
    rmSync(folder, { recursive: true, force: true });
    throw new Error(`tar could not unpack ${entry.file}: ${unpacked.stderr}`);
  }
  symlinkSync(fileURLToPath(at("node_modules/astronomy-engine")), join(modules, "astronomy-engine"), "dir");
  return {
    version,
    sha256: entry.sha256,
    dist: join(engine, "dist"),
    load: (name) => import(pathToFileURL(join(engine, "dist", name)).href),
    remove: () => rmSync(folder, { recursive: true, force: true })
  };
}
