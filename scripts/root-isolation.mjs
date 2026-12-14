// The root entry's isolation from the opt-in entry points, read from a build
// in two independent ways:
//
// - from the build's own module list, the esbuild metafile that `npm run
//   build` writes as dist/metafile-esm.json (tsup --metafile; the file is not
//   packed): the output files an entry loads through import statements,
//   transitively, with the source modules each one holds, and the source
//   modules its source file reaches through import statements, transitively;
// - from the comment esbuild writes before each module's code in an output
//   file, `// src/...`, read whatever the path's extension, spaces included.
//
// Either way, no module of an opt-in entry (timing, Vedic, geo, calc,
// window, techniques, houses, sky, time, lite, the DE440 reader, the
// shipped pack, the minor bodies and the stars) and no zone history may be in the root's static graph. The
// two readings must agree: every marked module must be one the module list
// gives for that file, and the module list must describe the files on disk
// byte for byte, so that a stale list cannot hide a module either. The lite
// entry's files are built by a second esbuild run (scripts/build-lite.mjs),
// which writes its own list, dist/metafile-lite.json; readModuleList reads
// the two as one. Until 2.1.0 the core entry's file, dist/core.js, was built
// by a third, with a list of its own; from 3.0.0 tsup builds src/core.ts
// with the other entry points, and dist/metafile-esm.json lists it.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

/**
 * Source paths of the opt-in entries' modules and of the zone histories,
 * whatever the extension: the directories and entry files of timing, Vedic,
 * geo, techniques and sky and the zone histories; the calc and window
 * entries' flat files, src/calc.ts and src/calc-*.ts, src/window.ts and
 * src/window-*.ts; the houses entry's one file, src/houses-extra.ts
 * (src/houses.ts is the root's own); src/equator.ts, the equator of date
 * that calc and sky share (the root's charts need only src/frame.ts);
 * src/first-millisecond.ts, the sky entry's search for an event's first
 * millisecond, which sits outside src/sky/; the time entry's own files,
 * src/time.ts and src/time-bands.ts, each named whole, so that the root's
 * src/time-scale.ts and src/time-scale-data.ts are not; and the lite entry's
 * file and directory, src/lite.ts and src/lite/, and src/sect.ts, whole, which
 * only its sect part imports; the core entry's file, src/core.ts, which
 * re-exports the root, and its directory, src/core/; and the DE440 files:
 * the reader, src/de440.ts and src/de440/ (the pack's data,
 * src/de440/pack-data.ts, among them), and the entry that ships the pack,
 * src/de440-pack.ts, each named whole. From 1.1.0-rc.9 to 2.1.0 the root
 * computed on the shipped pack by default and imported the DE440 files; from
 * 3.0.0 it computes on astronomy-engine, `useDe440()` in src/de440-pack.ts
 * puts it on the pack, and the root's graph holds none of them again; and,
 * from 3.0.0, the minor-bodies entry's file and directory, src/minor-bodies.ts
 * and src/minor-bodies/, the tables among them; and the stars entry's file
 * and directory, src/stars.ts and src/stars/, its catalogue among them. The
 * setting the two share, src/ephemeris-default.ts, is the root's own. The
 * root modules the lite parts are built from (src/declination.ts,
 * src/points.ts and the like) are the root's own; the export smoke test pins
 * the lite entry's modules (scripts/lite-entry.mjs).
 */
export const OPT_IN_SOURCE =
  /^src\/(?:(?:timing|vedic|geo|tzdb|techniques|sky|lite|core|de440|minor-bodies|stars)(?:\/|\.[^/]*$)|(?:calc|window)(?:-[^/]*)?\.[^/]*$|(?:houses-extra|equator|first-millisecond|time|time-bands|sect|de440-pack)\.[^/]*$)/u;

/** The source path of every module esbuild marks in an output file: `// src/...`, any extension. */
export function sourceMarkers(code) {
  return [...code.matchAll(/^\/\/ (src\/.*\S)[ \t]*$/gmu)].map((match) => match[1]);
}

/** A closure over `edges`, following import statements only (not dynamic imports) and no external module. */
function closure(start, edges, what) {
  const seen = new Set();
  const stack = [start];
  while (stack.length > 0) {
    const node = stack.pop();
    if (seen.has(node)) continue;
    const record = edges[node];
    assert(record, `${node} is not in the build's module list (${what}); rebuild with npm run build`);
    seen.add(node);
    for (const edge of record.imports ?? []) {
      if (edge.external || edge.kind !== "import-statement") continue;
      stack.push(edge.path);
    }
  }
  return seen;
}

/**
 * Module lists merged into one: their outputs, which must not overlap, and
 * their inputs, where a source two lists name must have the same record in
 * each (its bytes and its imports).
 */
export function mergeModuleLists(...lists) {
  const merged = { inputs: {}, outputs: {} };
  for (const list of lists) {
    assert(list && typeof list === "object" && list.outputs && list.inputs, "a module list is missing or not an esbuild metafile; rebuild with npm run build");
    for (const [path, output] of Object.entries(list.outputs)) {
      assert(!Object.hasOwn(merged.outputs, path), `${path} is in two of the build's module lists`);
      merged.outputs[path] = output;
    }
    for (const [path, input] of Object.entries(list.inputs)) {
      if (Object.hasOwn(merged.inputs, path)) assert.deepEqual(input, merged.inputs[path], `the build's module lists disagree on ${path}`);
      else merged.inputs[path] = input;
    }
  }
  return merged;
}

/** One of the build's module lists, dist/<name>. */
function readList(dist, name) {
  const url = new URL(name, dist);
  assert(existsSync(url), `dist/${name} is missing; rebuild with npm run build`);
  return JSON.parse(readFileSync(url, "utf8"));
}

/**
 * The build's module list: dist/metafile-esm.json, which tsup writes (and
 * scripts/build-chunk-imports.mjs writes again without the bare chunk
 * imports it takes out), and dist/metafile-lite.json, which
 * scripts/build-lite.mjs writes, merged (mergeModuleLists). `dist` is the URL
 * of the dist/ directory, with its trailing slash.
 */
export function readModuleList(dist) {
  return mergeModuleLists(readList(dist, "metafile-esm.json"), readList(dist, "metafile-lite.json"));
}

/**
 * Checks that `metafile` (esbuild's) describes the built JavaScript `files`
 * (paths as the metafile writes them, e.g. "dist/index.js"), whose text
 * `read(path)` returns: the same files with the same bytes.
 */
export function checkModuleList({ metafile, files, read }) {
  assert(metafile && typeof metafile === "object" && metafile.outputs && metafile.inputs,
    "dist/metafile-esm.json is missing or not an esbuild metafile; rebuild with npm run build");
  const listed = Object.keys(metafile.outputs).filter((path) => path.endsWith(".js")).sort();
  assert.deepEqual(listed, [...files].sort(), "the build's module list names other files than dist/ holds; rebuild with npm run build");
  for (const path of listed) {
    assert.equal(Buffer.byteLength(read(path)), metafile.outputs[path].bytes,
      `${path} differs from the build's module list; rebuild with npm run build`);
  }
}

/**
 * An entry's static graph, read both ways: `outputs`, the files it loads
 * through import statements; `sources`, the source modules its source file
 * reaches through import statements; `held`, the source modules those files
 * hold by the module list; and `marked`, the modules they mark. A marked
 * module that the module list does not give for its file fails the check.
 */
export function staticGraph({ metafile, read, entryOutput, entrySource }) {
  const outputs = closure(entryOutput, metafile.outputs, "outputs");
  const sources = closure(entrySource, metafile.inputs, "inputs");
  const held = new Set();
  const marked = new Set();
  for (const output of outputs) {
    const inputs = Object.keys(metafile.outputs[output].inputs ?? {});
    for (const input of inputs) held.add(input);
    for (const marker of sourceMarkers(read(output))) {
      marked.add(marker);
      assert(inputs.includes(marker), `${output} marks ${marker}, which the build's module list does not give for it`);
    }
  }
  const sorted = (set) => [...set].sort();
  return { outputs: sorted(outputs), sources: sorted(sources), held: sorted(held), marked: sorted(marked) };
}

/**
 * The root entry's check: its static graph, read both ways, holds no module
 * of an opt-in entry (OPT_IN_SOURCE) and no zone history. Throws an
 * AssertionError naming the first module found; returns the graph.
 */
export function checkRootIsolation({ metafile, files, read, entryOutput = "dist/index.js", entrySource = "src/index.ts" }) {
  checkModuleList({ metafile, files, read });
  const graph = staticGraph({ metafile, read, entryOutput, entrySource });
  for (const output of graph.outputs) {
    assert(!/(?:^|\/)tzdb-[^/]*$/u.test(output), `zone-history shard ${output} in the static graph of ${entryOutput}`);
  }
  for (const source of new Set([...graph.sources, ...graph.held, ...graph.marked])) {
    assert(!OPT_IN_SOURCE.test(source), `the root entry reaches ${source}`);
  }
  return graph;
}
