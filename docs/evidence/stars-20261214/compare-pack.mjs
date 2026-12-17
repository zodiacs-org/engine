// Compares what npm would pack from two checkouts, a baseline's and a
// candidate's, each already built (dist/ present): the files, their sizes,
// and the unpacked total less the DE440 pack's base64 and the minor-body
// tables, the figure scripts/verify-package-contents.mjs holds under its
// TOTAL_CAP. It runs `npm pack --dry-run --json --ignore-scripts` in each
// checkout, so it builds nothing and writes no archive. From the repository
// root:
//
//   node docs/evidence/stars-20261214/compare-pack.mjs BASELINE_CHECKOUT CANDIDATE_CHECKOUT
import { execFileSync } from "node:child_process";

// The pack's base64 and the five tables, as scripts/verify-package-contents.mjs
// counts them (PACK_DATA_BYTES and MINOR_BODY_TABLES there).
const PACK_DATA_BYTES = 3_319_552;
const MINOR_BODY_DATA_BYTES = 170_000;

const [baseline, candidate] = process.argv.slice(2);
if (!baseline || !candidate) throw new Error("usage: compare-pack.mjs BASELINE_CHECKOUT CANDIDATE_CHECKOUT");

/** npm's dry-run report of a checkout: its files by path, and its unpacked size. */
function packOf(checkout) {
  const output = execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], { cwd: checkout, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const report = JSON.parse(output)[0];
  return {
    version: report.version,
    files: Object.fromEntries(report.files.map((entry) => [entry.path, entry.size])),
    unpackedSize: report.unpackedSize
  };
}

const before = packOf(baseline);
const after = packOf(candidate);
const paths = [...new Set([...Object.keys(before.files), ...Object.keys(after.files)])].sort();
const changed = [];
for (const path of paths) {
  const was = before.files[path] ?? null;
  const is = after.files[path] ?? null;
  if (was !== is) changed.push({ path, baseline: was, candidate: is, difference: (is ?? 0) - (was ?? 0) });
}
// esbuild names its shared chunks by a hash of their contents, so a chunk
// whose imports are reordered gets a new name: the totals below count it once
// on each side.
const restOf = (pack) => pack.unpackedSize - PACK_DATA_BYTES - MINOR_BODY_DATA_BYTES;
const result = {
  baseline: { version: before.version, files: Object.keys(before.files).length, unpackedSize: before.unpackedSize, rest: restOf(before) },
  candidate: { version: after.version, files: Object.keys(after.files).length, unpackedSize: after.unpackedSize, rest: restOf(after) },
  difference: after.unpackedSize - before.unpackedSize,
  changed
};
console.log(JSON.stringify(result, null, 2));
