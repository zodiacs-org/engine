#!/usr/bin/env node
// Compares this checkout's build, dist/, with the dist/ of the newest carried
// archive (artifacts/archives.json), file by file, to show what adding an
// entry point changed in the files that archive already ships:
//
//   npm run build
//   node docs/evidence/relocation-2026-12-14/tools/compare-dist.mjs \
//     > docs/evidence/relocation-2026-12-14/dist-against-3.0.0.txt
//
// The archive is read, never written. Two things differ between any two
// builds without the code differing, and both are set aside, each reported:
//
// - the version string (ENGINE_VERSION), which this checkout's files hold as
//   package.json's version: it is put back to the archive's before comparing;
// - the name of a shared file, which the bundler derives from the build's
//   list of entries as well as from the file's bytes: a reference to one
//   (`./chunk-XXXXXXXX.js`) is replaced by the digest of what it refers to,
//   itself taken with its own references replaced, so that two files are the
//   same when they hold the same code and import the same code.
//
// Each of the archive's files is then one of: identical (the same name and
// the same bytes), identical but for the version string, identical but for
// the name of a file it imports, renamed (the same bytes under another
// name), changed, or missing. The module lists the build writes beside its
// files (dist/metafile-*.json) are not packed (package.json, `files`) and
// are left out. Exits 1 on a changed or a missing file.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const version = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version;
const carried = JSON.parse(readFileSync(join(ROOT, "artifacts/archives.json"), "utf8")).archives.findLast((entry) => entry.status === "carried");

const scratch = mkdtempSync(join(tmpdir(), "relocation-compare-"));
let exit = 0;
try {
  execFileSync("tar", ["-xzf", join(ROOT, "artifacts", carried.file), "-C", scratch]);
  const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");

  /** A dist/ folder: each file's bytes, and its digest with file names and the version set aside. */
  function tree(folder, ownVersion) {
    const names = readdirSync(folder).filter((name) => !/^metafile-.*\.json$/u.test(name)).sort();
    const bytes = new Map(names.map((name) => [name, readFileSync(join(folder, name))]));
    const digests = new Map();
    const visiting = new Set();
    const normal = (name) => {
      if (digests.has(name)) return digests.get(name);
      if (visiting.has(name)) throw new Error(`${name} imports itself through other files`);
      visiting.add(name);
      const declarations = name.endsWith(".d.ts");
      let text = bytes.get(name).toString("utf8");
      if (ownVersion !== carried.version) text = text.replaceAll(ownVersion, carried.version);
      // A declaration file names another by the .js it stands for.
      text = text.replace(/(["'])\.\/([A-Za-z0-9._-]+)\.js\1/gu, (whole, quote, stem) => {
        const target = declarations ? `${stem}.d.ts` : `${stem}.js`;
        return bytes.has(target) ? `${quote}<${normal(target)}>${quote}` : whole;
      });
      visiting.delete(name);
      digests.set(name, sha(text));
      return digests.get(name);
    };
    for (const name of names) normal(name);
    return { names, bytes, digests };
  }

  const before = tree(join(scratch, "package", "dist"), carried.version);
  const after = tree(join(ROOT, "dist"), version);
  const versioned = (name) => after.bytes.get(name).toString("utf8").replaceAll(version, carried.version);
  const byDigest = new Map([...after.digests].map(([name, digest]) => [digest, name]));

  const rows = [];
  for (const name of before.names) {
    const old = before.bytes.get(name);
    let status;
    if (!after.bytes.has(name)) {
      const twin = byDigest.get(before.digests.get(name));
      status = twin ? `renamed to ${twin}: the same bytes${sha(old) === sha(after.bytes.get(twin)) ? "" : " but for the version string or the name of a file it imports"}` : "MISSING";
    } else if (old.equals(after.bytes.get(name))) status = "identical";
    else if (old.toString("utf8") === versioned(name)) status = "identical but for the version string";
    else if (before.digests.get(name) === after.digests.get(name)) status = "identical but for the name of a file it imports";
    else status = "CHANGED";
    rows.push([name, status]);
  }
  const known = new Set(before.digests.values());
  const added = after.names.filter((name) => !before.bytes.has(name) && !known.has(after.digests.get(name)));

  const count = (test) => rows.filter(([, status]) => test(status)).length;
  const summary = [
    `this checkout: version ${version}, ${after.names.length} files in dist/ that are packed`,
    `the archive: ${carried.file} (version ${carried.version}, sha256 ${carried.sha256}), ${before.names.length} files in dist/`,
    "",
    `of the archive's ${before.names.length} files:`,
    `  ${count((status) => status === "identical")} identical (the same name and the same bytes)`,
    `  ${count((status) => status === "identical but for the version string")} identical but for the version string`,
    `  ${count((status) => status === "identical but for the name of a file it imports")} identical but for the name of a file it imports`,
    `  ${count((status) => status.startsWith("renamed"))} renamed, with the same bytes`,
    `  ${count((status) => status === "CHANGED")} changed`,
    `  ${count((status) => status === "MISSING")} missing`,
    `files this checkout adds: ${added.length} (${added.join(", ") || "none"})`,
    ""
  ];
  console.log(summary.join("\n"));
  for (const [name, status] of rows) if (status !== "identical") console.log(`${name}: ${status}`);
  console.log("");
  for (const name of added) console.log(`${name}: new, ${after.bytes.get(name).length} bytes`);
  if (count((status) => status === "CHANGED" || status === "MISSING") > 0) exit = 1;
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
process.exit(exit);
