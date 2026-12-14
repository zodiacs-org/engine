// Compares two builds' dist/ directories, a baseline's and a candidate's,
// each with its esbuild module list (dist/metafile-esm.json): which output
// files hold the same source modules, and of those which are byte for byte
// the same, which differ only in the order of their import statements and
// the hashed names of the chunks they import, and which differ otherwise;
// the size of each entry point's static import graph, as
// scripts/verify-package-contents.mjs counts it; and the root's natalChart
// application, bundled and gzipped as scripts/ratchet.mjs measures it
// (scripts/dist-purity.mjs, esbuild, minified, gzip level 9). From the
// repository root, after building each:
//
//   node docs/evidence/stars-20261214/compare-root.mjs BASELINE_DIST CANDIDATE_DIST
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = fileURLToPath(new URL("../../../", import.meta.url));
const { bundleOf } = await import(new URL("../../../scripts/dist-purity.mjs", import.meta.url).href);
const [baseline, candidate] = process.argv.slice(2);
if (!baseline || !candidate) throw new Error("usage: compare-root.mjs BASELINE_DIST CANDIDATE_DIST");

/** Each JavaScript output's modules, keyed by its sorted module list and its entry point, to its file name. */
function outputs(dist) {
  const metafile = JSON.parse(readFileSync(join(dist, "metafile-esm.json"), "utf8"));
  const byKey = {};
  const modulesOf = {};
  for (const [path, output] of Object.entries(metafile.outputs)) {
    if (!path.endsWith(".js")) continue;
    const file = path.replace(/^.*?dist\//u, "");
    const modules = Object.keys(output.inputs).sort();
    byKey[`${modules.join(",")}|${output.entryPoint ?? ""}`] = file;
    modulesOf[file] = modules.join(",");
  }
  return { byKey, modulesOf };
}

/** A file's import statements, sorted, and the rest, with each imported chunk named by its modules. */
function normalised(dist, file, modulesOf) {
  const text = readFileSync(join(dist, file), "utf8").replace(/\.\/(chunk-[A-Z0-9]+\.js)/gu, (_, chunk) => `<${modulesOf[chunk] ?? chunk}>`);
  const statements = [...text.matchAll(/^import \{[^}]*\} from "[^"]+";\n|^import "[^"]+";\n|^export \{[^}]*\} from "[^"]+";\n/gmu)].map((m) => m[0]);
  let rest = text;
  for (const statement of statements) rest = rest.replace(statement, "");
  return { statements: statements.sort().join(""), rest };
}

/** An entry point's static import graph in bytes, as scripts/verify-package-contents.mjs follows it. */
function graphBytes(dist, entry) {
  const seen = new Map();
  const visit = (file) => {
    if (seen.has(file)) return;
    const code = readFileSync(join(dist, file), "utf8");
    seen.set(file, Buffer.byteLength(code));
    for (const match of code.matchAll(/^(?:import|export)\s[^;]*?\bfrom\s*["']([^"']+)["']|^import\s*["']([^"']+)["']/gmu)) {
      const specifier = match[1] ?? match[2];
      if (specifier !== "astronomy-engine") visit(specifier.slice(2));
    }
  };
  visit(entry);
  return [...seen.values()].reduce((sum, size) => sum + size, 0);
}

/** The root's natalChart application and the whole root, bundled from a copy of `dist`. */
async function rootBundles(dist) {
  const folder = mkdtempSync(join(tmpdir(), "stars-root-"));
  try {
    cpSync(dist, join(folder, "dist"), { recursive: true });
    symlinkSync(join(REPO, "node_modules"), join(folder, "node_modules"), "dir");
    // The two fields of package.json that esbuild reads for dist/, the same
    // on both branches: without "sideEffects" it would keep code that the
    // package's own folder lets it drop.
    writeFileSync(join(folder, "package.json"), JSON.stringify({ type: "module", sideEffects: false }));
    const out = {};
    for (const [name, contents] of [
      ["natalChart", 'import { natalChart } from "./dist/index.js";\nglobalThis.chart = natalChart;\n'],
      ["whole root", 'import * as engine from "./dist/index.js";\nglobalThis.engine = engine;\n']
    ]) {
      const bundle = await bundleOf({ root: folder, contents });
      if (bundle.errors.length + bundle.warnings.length > 0) throw new Error(`${name}: ${[...bundle.errors, ...bundle.warnings].join("; ")}`);
      out[name] = { bytes: bundle.bytes, gzip: bundle.gzip };
    }
    return out;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

const a = outputs(baseline);
const b = outputs(candidate);
const files = { identical: [], importOrderOnly: [], otherwise: [], onlyInBaseline: [], onlyInCandidate: [] };
for (const [key, file] of Object.entries(a.byKey)) {
  const other = b.byKey[key];
  if (!other) {
    files.onlyInBaseline.push(file);
    continue;
  }
  if (readFileSync(join(baseline, file), "utf8") === readFileSync(join(candidate, other), "utf8")) files.identical.push(file);
  else {
    const x = normalised(baseline, file, a.modulesOf);
    const y = normalised(candidate, other, b.modulesOf);
    (x.statements === y.statements && x.rest === y.rest ? files.importOrderOnly : files.otherwise).push(file === other ? file : `${file} -> ${other}`);
  }
}
for (const [key, file] of Object.entries(b.byKey)) if (!a.byKey[key]) files.onlyInCandidate.push(file);

const manifest = JSON.parse(readFileSync(join(REPO, "package.json"), "utf8"));
const graphs = {};
for (const [name, target] of Object.entries(manifest.exports)) {
  const entry = target.default.replace(/^\.\/dist\//u, "");
  graphs[name] = {
    baseline: existsSync(join(baseline, entry)) ? graphBytes(baseline, entry) : null,
    candidate: graphBytes(candidate, entry)
  };
}
console.log(JSON.stringify({
  node: process.version,
  files: Object.fromEntries(Object.entries(files).map(([key, list]) => [key, { count: list.length, files: list.sort() }])),
  graphs,
  root: { baseline: await rootBundles(baseline), candidate: await rootBundles(candidate) }
}, null, 2));
