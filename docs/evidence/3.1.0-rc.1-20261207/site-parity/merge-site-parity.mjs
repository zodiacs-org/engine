// The site-parity fixtures (src/techniques/fixtures/site-parity/) for
// 3.1.0-rc.1: the committed outputs of the site's code, with only the cases
// this candidate changes replaced.
//
//   node docs/evidence/3.1.0-rc.1-20261207/site-parity/merge-site-parity.mjs OLD NEW [--write] \
//     > docs/evidence/3.1.0-rc.1-20261207/site-parity/results.json
//
// OLD and NEW are the outputs of docs/evidence/techniques-2026-09-29/site-parity.mjs
// (the site's code at 67cccac5, a `git archive` copy, with
// docs/evidence/continuous-utc-20261117/site-parity-default.mjs preloaded) run
// on one machine on the carried 3.0.0 archive (OLD) and on this tree's packed
// build (NEW). A case whose output is the same in OLD and NEW is not changed
// by the candidate and keeps its committed output, byte for byte. A changed
// case takes NEW's output where OLD's equals the committed one, so that the
// machine reproduces the committed platform's arithmetic on it. A changed case
// whose OLD output already differs from the committed one (the machine's
// arithmetic differs from the platform that wrote the fixtures, Linux x64,
// there) also takes NEW's output, the only one known, and is listed as
// unconfirmed: its value on Linux x64 needs a run there. With --write the
// merged files replace the committed ones; `meta` records the merge.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const FIXTURES = resolve(ROOT, "src/techniques/fixtures/site-parity");
const [oldDir, newDir] = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
if (!oldDir || !newDir) throw new Error("usage: merge-site-parity.mjs OLD NEW [--write]");
const write = process.argv.includes("--write");
const read = (dir, name) => JSON.parse(readFileSync(resolve(dir, `${name}.json`), "utf8"));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const summary = { committed: "src/techniques/fixtures/site-parity", files: {} };
for (const name of ["returns", "void-of-course", "moon-sign", "composite", "aspect-patterns", "dignities"]) {
  const committed = read(FIXTURES, name);
  const before = read(oldDir, name);
  const after = read(newDir, name);
  if (before.meta.engine !== "3.0.0" || after.meta.engine !== JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8")).version) {
    throw new Error(`${name}: OLD must be 3.0.0's outputs and NEW this tree's`);
  }
  if (before.meta.node !== after.meta.node || before.meta.siteCommit !== after.meta.siteCommit) throw new Error(`${name}: OLD and NEW come from different runs`);
  const merged = structuredClone(committed);
  const file = {};
  for (const key of Object.keys(committed)) {
    if (key === "meta") continue;
    if (!Array.isArray(committed[key])) {
      if (!same(before[key], after[key])) throw new Error(`${name}.${key} changed and is not a list of cases`);
      continue;
    }
    const replaced = [];
    const unconfirmed = [];
    let machineDiffers = 0;
    committed[key].forEach((output, index) => {
      if (!same(output, before[key][index])) machineDiffers += 1;
      if (same(before[key][index], after[key][index])) return;
      merged[key][index] = after[key][index];
      (same(output, before[key][index]) ? replaced : unconfirmed).push(index);
    });
    file[key] = { cases: committed[key].length, machineDiffersFromCommitted: machineDiffers, changedByCandidate: replaced.length + unconfirmed.length, replaced, unconfirmed };
  }
  const changed = Object.values(file).some((entry) => entry.changedByCandidate > 0);
  if (changed) {
    merged.meta = {
      ...committed.meta,
      mergedFor: {
        engine: after.meta.engine,
        by: "docs/evidence/3.1.0-rc.1-20261207/site-parity/merge-site-parity.mjs",
        node: after.meta.node,
        note: "the committed outputs, with the cases 3.1.0-rc.1 changes taken from the site's code run on its packed build (results.json lists them)"
      }
    };
    if (write) writeFileSync(resolve(FIXTURES, `${name}.json`), `${JSON.stringify(merged)}\n`);
  }
  summary.files[name] = { changed, ...file };
}
summary.machine = { node: read(newDir, "returns").meta.node, tz: read(newDir, "returns").meta.tz };
process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
