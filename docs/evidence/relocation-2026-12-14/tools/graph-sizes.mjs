#!/usr/bin/env node
// Prints the bytes of each package entry's static import graph in dist/, from
// the build's module list (dist/metafile-esm.json), as JSON. It only reads:
//
//   npm run build
//   node docs/evidence/relocation-2026-12-14/tools/graph-sizes.mjs \
//     > docs/evidence/relocation-2026-12-14/logs/graph-sizes.json
//
// scripts/verify-package-contents.mjs holds each graph to its budget and
// stops at the first one over; this lists them all, beside those budgets.
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const manifest = JSON.parse(readFileSync(`${ROOT}package.json`, "utf8"));
const meta = JSON.parse(readFileSync(`${ROOT}dist/metafile-esm.json`, "utf8"));
const check = readFileSync(`${ROOT}scripts/verify-package-contents.mjs`, "utf8");
const budgets = check.slice(check.indexOf("const ENTRY_BUDGETS = {"), check.indexOf("/** The dist/ files an entry loads statically"));

const entries = {};
for (const [name, target] of Object.entries(manifest.exports)) {
  const file = target.default.replace(/^\.\//u, "");
  // The lite entry is built apart, by scripts/build-lite.mjs, and is not in this list.
  if (!meta.outputs[file]) continue;
  const seen = new Set([file]);
  const queue = [file];
  while (queue.length) {
    for (const imported of meta.outputs[queue.pop()].imports) {
      if (imported.kind !== "import-statement" || imported.external || seen.has(imported.path)) continue;
      seen.add(imported.path);
      queue.push(imported.path);
    }
  }
  const bytes = [...seen].reduce((sum, path) => sum + statSync(ROOT + path).size, 0);
  const budget = Number(new RegExp(`"${name.replace(/[./]/gu, "\\$&")}": ([\\d_]+)`, "u").exec(budgets)?.[1].replaceAll("_", ""));
  // These two graphs hold data (the DE440 pack, the minor-body tables), and their budgets are for the code beside it,
  // which this tool does not separate: no budget is shown for them.
  if (name === "./de440/pack" || name === "./minor-bodies") entries[name] = { bytes, files: seen.size, withData: true };
  else entries[name] = { bytes, files: seen.size, budget, over: bytes > budget ? bytes - budget : 0 };
}
console.log(JSON.stringify({ version: manifest.version, entries }, null, 2));
