// scripts/pack-tropical-minimal.mjs, on the carried archive of 3.0.0
// (artifacts/zodiacs-engine-3.0.0.tgz). It runs before the Build step in CI
// and needs nothing that step writes: no dist/ (it reads the archive's), no
// network, no tag of this repository (the tag mode is tested on a repository
// it makes under the temporary directory), and it skips nothing.
//
// The golden package: its 14 entry points, the 82 dist/ files of the audit's
// inventory byte for byte, 86 members, a manifest that is strict and true,
// and one tarball SHA-256, the same on every supported Node and host (the
// gzip container is stored blocks the script writes itself). Then: the same
// bytes from two command-line runs in other time zones and from the members
// in another order; every probe of every dropped notice section, and the
// DE440 pack, the five minor-body tables and the four stars, found in the
// full archive and in no byte of the package, with planted content refused;
// the kept notice sections byte for byte; C04 "present" in 3.0.0 and exit 4
// with --require-c04-free; a consumer in a temporary directory, with no
// npm install, that loads every kept subpath through import and require(),
// computes what the full archive computes, loads a zone-history shard, is
// refused the seven omitted subpaths, and type-checks under nodenext with
// skipLibCheck off; and the refusals of older archives, an uncarried
// archive, an --out inside the checkout and a missing tag.
//
// A regression test of the packager's output, not accuracy evidence: the
// parity checks hold the package to the archive it was cut from.
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  BASE64_RUN,
  C04_FREE_ARCHIVES,
  FIXED_MTIME,
  KEPT_EXPORTS,
  OMITTED_EXPORTS,
  REVIEWS,
  Refusal,
  buildMinimal,
  byBytes,
  c04Status,
  crc32,
  forbiddenFindings,
  gzipStored,
  manifestProblems,
  readArchive,
  readTar,
  reviewedSections,
  run,
  sha256,
  sourceFromTag,
  writeTar
} from "./pack-tropical-minimal.mjs";

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const ROOT = realpathSync(at(""));
const SCRIPT = at("scripts/pack-tropical-minimal.mjs");
const ARCHIVE = at("artifacts/zodiacs-engine-3.0.0.tgz");
const TIMEOUT = 120_000;
const CARRIED = JSON.parse(readFileSync(at("artifacts/archives.json"), "utf8")).archives.filter((entry) => entry.status === "carried");
const RECORD = CARRIED.find((entry) => entry.version === "3.0.0");
const archiveOf = (version) => at(`artifacts/${CARRIED.find((entry) => entry.version === version).file}`);

/** The golden package of 3.0.0: the SHA-256 and size of its tarball, the same on every host and supported Node. */
const GOLDEN_TARBALL_SHA256 = "5fa9d62b2f330aac22f6942ee3256fe5e78e6973766f3af3d5e805524e981cbe";
const GOLDEN_TARBALL_BYTES = 901_208;

/** The audit's 3.0.0 inventory (ZOD-456): 14 entry pairs, the four lite parts, 24 of the 26 chunks, ten shared declarations and 16 shards. */
const ENTRY_FILES = ["index", "conventions", "core", "crossings", "deltat", "geo", "houses-extra", "lite", "receipt", "sky", "techniques", "time", "timing", "window"];
const LITE_PARTS = ["lite-composite", "lite-declinations", "lite-dignities", "lite-sect"];
const CHUNKS = [
  "2DXLUHM5", "47ERTK5X", "4RCOOAGI", "A3U2ZS2W", "AF7WLUSL", "AS2DD5JC", "BHJXUY67", "CPALRSPC", "CV53HA7R", "EEW7746S", "ETZONQFT", "IBITS4BY", "ID5EAAFY",
  "KFTJMMG7", "LTALVVC6", "LWZS7HI3", "OUEU2NTY", "OVXQQEXL", "RMBWKZI2", "RZHTCZUW", "SCRO6HWB", "U2TDDX6E", "U5P32ZD3", "VPDIH5FF", "XO7MHH32", "YJIWPXJX"
];
const OMITTED_CHUNKS = ["ID5EAAFY", "VPDIH5FF"];
const SHARED_DECLARATIONS = [
  "api-BeFh-zKT", "ephemeris-C2shak1F", "houses-DSlr3oIq", "internal-math-CtU2ttbO", "reference-span-CILpclrz",
  "rulers-D2ojX08s", "time-bands-BCmfa8FR", "time-scale-9vmKQPCn", "types-DxpYGghi", "zone-history-UnsAqkHw"
];
const SHARDS = [
  "00-RAB4YONA", "01-SWR7EW5U", "02-SOLHCLDL", "03-LYLMCVL7", "04-XTKMZPKX", "05-EOKCMY5O", "06-O4LQW2N6", "07-2FDJ5OJ7",
  "08-OKEWSMIX", "09-5GB7FKLF", "10-GXHCIASR", "11-66EMKXFG", "12-YK3CZCIY", "13-UNZD3QIH", "14-4FQNGNZM", "15-5TA3B2WI"
];
const EXPECTED_DIST = [
  ...ENTRY_FILES.flatMap((name) => [`dist/${name}.js`, `dist/${name}.d.ts`]),
  ...LITE_PARTS.map((name) => `dist/${name}.js`),
  ...CHUNKS.filter((hash) => !OMITTED_CHUNKS.includes(hash)).map((hash) => `dist/chunk-${hash}.js`),
  ...SHARED_DECLARATIONS.map((name) => `dist/${name}.d.ts`),
  ...SHARDS.map((suffix) => `dist/tzdb-2026f-${suffix}.js`)
].sort(byBytes);
const OMITTED_DIST = [
  ...["calc", "de440", "de440-pack", "internal", "internal-math", "minor-bodies", "vedic"].flatMap((name) => [`dist/${name}.js`, `dist/${name}.d.ts`]),
  ...OMITTED_CHUNKS.map((hash) => `dist/chunk-${hash}.js`),
  "dist/ayanamsa-DZTI8P1P.d.ts"
].sort(byBytes);
const SUBPATHS = ["", "/conventions", "/core", "/crossings", "/deltat", "/geo", "/houses", "/lite", "/receipt", "/sky", "/techniques", "/time", "/timing", "/window"];
const OMITTED_SUBPATHS = ["/calc", "/de440", "/de440/pack", "/internal", "/internal/math", "/minor-bodies", "/vedic"];

/** The five minor-body tables (scripts/verify-package-contents.mjs): characters of base64 and the SHA-256 of their bytes. */
const MINOR_BODY_TABLES = [
  [17_600, "1e9f43785f36c5b67237472ecc90525918897944418b00ad47c0256d9fe4df22"],
  [28_800, "425e6aaea37d70243b96e9788c499016fb416c0bdb05145b0129c927e2e710db"],
  [44_400, "8c31b201e096f37ee6ebed8ab04e0cb4d1cb6700922fc24836b47b7d640b0ffb"],
  [45_600, "927983a58392902b9a553703cfd60e311b152a9cb82abf768c5b1c0a96dce338"],
  [33_600, "865516c3b22e73064e8c2048d64253943cd09c4d8096216e2cdd5c061a9acd2e"]
];
const PAYLOAD = /"([A-Za-z0-9+/]{1000,}={0,2})"/gu;
const STAR_RIGHT_ASCENSIONS = ["201.29835228", "18.43250842", "131.17129191", "266.416816625"];

const source = { version: "3.0.0", tag: null, commit: RECORD.sourceCommit, archiveSha256: RECORD.sha256, archiveFile: RECORD.file };
const strip = (path) => path.replace(/^package\//u, "");
const text = (files, path) => files.get(`package/${path}`).toString("utf8");
/** A copy of `files` with `path` set to `bytes` (or removed, for null). */
const withMember = (files, path, bytes) => {
  const copy = new Map(files);
  if (bytes === null) copy.delete(`package/${path}`);
  else copy.set(`package/${path}`, Buffer.from(bytes));
  return copy;
};
/** run() in this process: its exit code and what it wrote. */
async function cli(args, options = {}) {
  let stdout = "";
  let stderr = "";
  const code = await run(args, { stdout: { write: (chunk) => (stdout += chunk) }, stderr: { write: (chunk) => (stderr += chunk) }, ...options });
  return { code, stdout, stderr };
}
/** The script in a child process, as CI runs it. */
const spawnScript = (args, env = {}) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", env: { ...process.env, ...env }, timeout: TIMEOUT });
/** Writes `files` (package/... -> bytes) under `directory`, without the package/ prefix. */
function unpackInto(files, directory) {
  for (const [path, bytes] of files) {
    const target = join(directory, strip(path));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes);
  }
}

let temp;
let upstream;
let built;
let minimal;
beforeAll(() => {
  expect(RECORD, "artifacts/archives.json carries 3.0.0").toBeTruthy();
  temp = realpathSync(mkdtempSync(join(tmpdir(), "tropical-minimal-")));
  // The consumer below resolves modules from every ancestor, so none may hold a package.json or node_modules.
  expect(temp.startsWith(ROOT + sep), `the temporary directory ${temp} must be outside the checkout; set TMPDIR`).toBe(false);
  for (let directory = dirname(temp); ; directory = dirname(directory)) {
    for (const name of ["node_modules", "package.json"]) {
      expect(existsSync(join(directory, name)), `${join(directory, name)} lies above the temporary directory; set TMPDIR elsewhere`).toBe(false);
    }
    if (dirname(directory) === directory) break;
  }
  const bytes = readFileSync(ARCHIVE);
  expect(sha256(bytes)).toBe(RECORD.sha256);
  upstream = readArchive(bytes);
  built = buildMinimal({ members: upstream, source });
  minimal = readArchive(built.tarball);
}, TIMEOUT);

afterAll(() => {
  if (temp) rmSync(temp, { recursive: true, force: true });
});

describe("the golden package of 3.0.0", () => {
  it("keeps the 14 entry points and the 82 dist/ files of the inventory, byte for byte, in 86 members", () => {
    expect(RECORD.sha256).toBe("0addb2f4d39ea4d8e87f54ad82a033a16a94859c78845f055d2208e04259a9a3");
    expect(built.manifest.exports).toEqual([...KEPT_EXPORTS].sort(byBytes));
    expect(KEPT_EXPORTS).toEqual([".", ...SUBPATHS.slice(1).map((subpath) => `.${subpath}`)]);
    expect(EXPECTED_DIST).toHaveLength(82);
    const dist = [...minimal.keys()].map(strip).filter((path) => path.startsWith("dist/"));
    expect(dist).toEqual(EXPECTED_DIST);
    for (const path of dist) expect(minimal.get(`package/${path}`).equals(upstream.get(`package/${path}`)), `${path} is the archive's bytes`).toBe(true);
    expect(dist.reduce((sum, path) => sum + minimal.get(`package/${path}`).length, 0)).toBe(784_741);
    expect(minimal.get("package/LICENSE").equals(upstream.get("package/LICENSE"))).toBe(true);
    expect([...minimal.keys()].filter((path) => !path.startsWith("package/dist/"))).toEqual(["package/LICENSE", "package/LICENSING.md", "package/NOTICE", "package/package.json"]);
    expect(minimal.size).toBe(86);
    expect(built.omittedFiles).toEqual([...OMITTED_DIST, "CHANGELOG.md", "README.md", "docs/calc.md", "skills/zodiacs-compute/SKILL.md"].sort(byBytes));
    expect(built.omittedExports).toEqual([...OMITTED_EXPORTS]);
    expect(upstream.size).toBe(minimal.size + built.omittedFiles.length);
  });

  it("is the pinned tarball", () => {
    expect({ sha256: sha256(built.tarball), bytes: built.tarball.length }).toEqual({ sha256: GOLDEN_TARBALL_SHA256, bytes: GOLDEN_TARBALL_BYTES });
  });

  it("has a detached manifest that is strict, complete and true", () => {
    const { manifest } = built;
    expect(manifestProblems(manifest)).toEqual([]);
    expect(built.manifestText).toBe(`${JSON.stringify(manifest, null, 2)}\n`);
    expect(manifest.source).toEqual({ name: "@zodiacs/engine", version: "3.0.0", tag: null, commit: RECORD.sourceCommit, archiveSha256: RECORD.sha256 });
    expect(manifest.package).toEqual({ name: "@zodiacs/engine-tropical-minimal", version: "3.0.0" });
    expect(manifest.tarball).toEqual({ name: "zodiacs-engine-tropical-minimal-3.0.0.tgz", bytes: built.tarball.length, sha256: sha256(built.tarball) });
    // Every member, recounted from the unpacked tarball, and nothing else.
    expect(manifest.files).toEqual([...minimal].map(([path, bytes]) => ({
      path, bytes: bytes.length, sha256: sha256(bytes),
      origin: ["package/LICENSING.md", "package/NOTICE", "package/package.json"].includes(path) ? "generated" : "upstream"
    })));
    const broken = (change) => {
      const copy = structuredClone(manifest);
      change(copy);
      return manifestProblems(copy);
    };
    expect(broken((copy) => (copy.extra = 1))).not.toEqual([]);
    expect(broken((copy) => delete copy.c04)).not.toEqual([]);
    expect(broken((copy) => (copy.source.extra = 1))).not.toEqual([]);
    expect(broken((copy) => copy.files.reverse())).not.toEqual([]);
    expect(broken((copy) => copy.files.push(copy.files[0]))).not.toEqual([]);
    expect(broken((copy) => (copy.files[0].sha256 = copy.files[0].sha256.toUpperCase()))).not.toEqual([]);
    expect(broken((copy) => (copy.files[0].bytes = -1))).not.toEqual([]);
    expect(broken((copy) => (copy.files[0].origin = "copied"))).not.toEqual([]);
    expect(broken((copy) => (copy.files[0] = { sha256: copy.files[0].sha256, path: copy.files[0].path, bytes: copy.files[0].bytes, origin: "upstream" }))).not.toEqual([]);
    expect(broken((copy) => (copy.c04 = "absent"))).not.toEqual([]);
    expect(broken((copy) => (copy.source.tag = ""))).not.toEqual([]);
    expect(broken((copy) => (copy.exports = [...copy.exports].reverse()))).not.toEqual([]);
  });

  it("is a gzip of stored blocks around a ustar archive of regular files, written as specified", () => {
    const gz = built.tarball;
    expect([...gz.subarray(0, 10)]).toEqual([0x1f, 0x8b, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x03]);
    const tar = gunzipSync(gz);
    let offset = 10;
    const blocks = [];
    for (;;) {
      const final = gz[offset];
      const length = gz.readUInt16LE(offset + 1);
      expect(gz.readUInt16LE(offset + 3)).toBe(~length & 0xffff);
      blocks.push({ final, length });
      offset += 5 + length;
      if (final === 1) break;
      expect(final).toBe(0);
    }
    expect(blocks.slice(0, -1).every((block) => block.length === 65_535)).toBe(true);
    expect(blocks.reduce((sum, block) => sum + block.length, 0)).toBe(tar.length);
    expect(gz.readUInt32LE(offset)).toBe(crc32(tar));
    expect(gz.readUInt32LE(offset + 4)).toBe(tar.length);
    expect(offset + 8).toBe(gz.length);

    const paths = [];
    let at = 0;
    for (; !tar.subarray(at, at + 512).every((byte) => byte === 0); ) {
      const header = tar.subarray(at, at + 512);
      const field = (start, length) => header.toString("latin1", start, start + length);
      paths.push(field(0, 100).replace(/\0+$/u, ""));
      expect([field(100, 8), field(108, 8), field(116, 8)]).toEqual(["0000644\0", "0000000\0", "0000000\0"]);
      expect(Number.parseInt(field(136, 11), 8)).toBe(FIXED_MTIME);
      expect(field(156, 1)).toBe("0");
      expect(field(257, 8)).toBe("ustar\u000000");
      expect(field(265, 64)).toBe("\0".repeat(64));
      expect(field(345, 155)).toBe("\0".repeat(155));
      at += 512 + Math.ceil(Number.parseInt(field(124, 11), 8) / 512) * 512;
    }
    expect(tar.length - at).toBe(1024);
    expect(tar.subarray(at).every((byte) => byte === 0)).toBe(true);
    expect(paths).toEqual([...paths].sort(byBytes));
    expect(paths).toEqual([...minimal.keys()]);
    expect(new Date(FIXED_MTIME * 1000).toISOString()).toBe("1985-10-26T08:15:00.000Z");
  });

  it("computes the IEEE CRC-32 and writes gzip that zlib reads, empty and across block boundaries", () => {
    expect(crc32(Buffer.from("123456789"))).toBe(0xcbf43926);
    expect(crc32(Buffer.alloc(0))).toBe(0);
    for (const size of [0, 1, 65_535, 65_536, 200_000]) {
      const data = Buffer.alloc(size, 0x61);
      expect(gunzipSync(gzipStored(data)).equals(data), `${size} bytes`).toBe(true);
    }
  });

  it("reads tar strictly: refuses links, pax headers, unsafe or repeated paths, bad checksums and a missing end", () => {
    const good = writeTar([{ path: "package/a.js", bytes: Buffer.from("a") }]);
    expect([...readTar(good).keys()]).toEqual(["package/a.js"]);
    /** `tar` with the first header changed by `change` and its checksum set again. */
    const changed = (tar, change) => {
      const copy = Buffer.from(tar);
      change(copy);
      copy.write("        ", 148, "ascii");
      let sum = 0;
      for (let i = 0; i < 512; i += 1) sum += copy[i];
      copy.write(`${sum.toString(8).padStart(6, "0")}\0 `, 148, "ascii");
      return copy;
    };
    expect(() => readTar(changed(good, (copy) => copy.write("2", 156)))).toThrow(/only regular files/u);
    expect(() => readTar(changed(good, (copy) => copy.write("x", 156)))).toThrow(/only regular files/u);
    expect(() => readTar(changed(good, (copy) => copy.write("5", 156)))).toThrow(/only regular files/u);
    expect(() => readTar(changed(good, (copy) => copy.write("package/../a.js\0", 0)))).toThrow(/refusing the member path/u);
    expect(() => readTar(changed(good, (copy) => copy.write("/etc/passwd\0", 0)))).toThrow(/refusing the member path/u);
    expect(() => readTar(changed(good, (copy) => copy.write("package/._a.js\0", 0)))).toThrow(/refusing the member path/u);
    const twice = writeTar([{ path: "package/a.js", bytes: Buffer.from("a") }, { path: "package/A.js", bytes: Buffer.from("b") }]);
    expect(() => readTar(twice)).toThrow(/appears twice/u);
    const corrupt = Buffer.from(good);
    corrupt[0] ^= 1;
    expect(() => readTar(corrupt)).toThrow(/checksum/u);
    expect(() => readTar(good.subarray(0, good.length - 512))).toThrow(/two zero blocks|end/u);
    expect(() => writeTar([{ path: `package/${"a".repeat(100)}`, bytes: Buffer.alloc(0) }])).toThrow(/at most 100 bytes/u);
    expect(() => writeTar([{ path: "package/caf\u00e9.js", bytes: Buffer.alloc(0) }])).toThrow(/refusing/u);
    expect(() => readArchive(Buffer.from("not gzip"))).toThrow(Refusal);
  });
});

describe("determinism", () => {
  it("writes the same bytes from two command-line runs in other time zones and directories", () => {
    const runs = [["UTC", "a"], ["Pacific/Chatham", "b"]].map(([zone, name]) => {
      const out = join(temp, "determinism", name);
      const child = spawnScript(["--archive", ARCHIVE, "--out", out], { TZ: zone });
      expect(child.status, child.stderr).toBe(0);
      return { tarball: readFileSync(join(out, built.tarballName)), manifest: readFileSync(join(out, "MANIFEST.json"), "utf8") };
    });
    for (const result of runs) {
      expect(result.tarball.equals(built.tarball)).toBe(true);
      expect(result.manifest).toBe(built.manifestText);
    }
  }, TIMEOUT);

  it("writes the same bytes from the archive's members in another order", () => {
    const entries = [...upstream];
    let seed = 20261207;
    for (let i = entries.length - 1; i > 0; i -= 1) {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      const j = seed % (i + 1);
      [entries[i], entries[j]] = [entries[j], entries[i]];
    }
    expect(entries.map(([path]) => path)).not.toEqual([...upstream.keys()]);
    const again = buildMinimal({ members: new Map(entries), source });
    expect(again.tarball.equals(built.tarball)).toBe(true);
    expect(again.manifestText).toBe(built.manifestText);
  });
});

describe("what the package leaves out", () => {
  it("finds every probe of every dropped section in the full archive, and none in any byte of the package", () => {
    const reviews = [["NOTICE", "f17ebad07719d38fd5c8492335dc1e5a51c6ea2bab9f22cb816c8ec0f09adfad"], ["LICENSING.md", "683edeab04a404d2a82597939ff9ce5bb9c18714d09026d2a0d292e009829ca9"]];
    let probes = 0;
    for (const [document, digest] of reviews) {
      expect(sha256(upstream.get(`package/${document}`))).toBe(digest);
      for (const [title, decision, list] of REVIEWS[document][digest].sections) {
        if (decision !== "drop") continue;
        for (const probe of list) {
          expect([...upstream.values()].some((bytes) => bytes.includes(probe)), `${document} ${title}: ${probe} is in the full archive`).toBe(true);
          expect([...minimal].filter(([, bytes]) => bytes.includes(probe)).map(([path]) => path), `${document} ${title}: ${probe}`).toEqual([]);
          probes += 1;
        }
      }
    }
    expect(probes).toBeGreaterThanOrEqual(30);
  });

  it("finds the DE440 pack, the five minor-body tables and the four stars in the full archive, and no trace of them in the package", () => {
    const pack = [...text(upstream, "dist/de440-pack.js").matchAll(PAYLOAD)].map((match) => match[1]);
    expect(pack.map((payload) => payload.length)).toEqual([3_319_552]);
    const packBytes = Buffer.from(pack[0], "base64");
    expect(packBytes.length).toBe(2_489_664);
    expect(sha256(packBytes)).toBe("51428874d9a47213abc0ff42cbcec65f338624eaa2d8831f0e6ddc3654bf1fa7");
    expect(packBytes.subarray(0, 7).toString("latin1")).toBe("ZODEPH0");
    const tables = [...text(upstream, "dist/minor-bodies.js").matchAll(PAYLOAD)].map((match) => match[1]);
    expect(tables.map((table) => [table.length, sha256(Buffer.from(table, "base64"))])).toEqual(MINOR_BODY_TABLES);
    for (const ra of STAR_RIGHT_ASCENSIONS) expect(text(upstream, "dist/chunk-ID5EAAFY.js")).toContain(ra);
    // The holders, the DE440 reader's chunk (the pack's magic), and two texts the package leaves out that name the magic, ZODEPH02.
    expect(forbiddenFindings(upstream).map((finding) => finding.path).filter((path, index, all) => all.indexOf(path) === index).sort()).toEqual([
      "package/CHANGELOG.md", "package/dist/chunk-ID5EAAFY.js", "package/dist/chunk-VPDIH5FF.js", "package/dist/de440-pack.js", "package/dist/de440.d.ts", "package/dist/minor-bodies.js"
    ]);

    expect(forbiddenFindings(minimal)).toEqual([]);
    for (const [path, bytes] of minimal) {
      const latin1 = bytes.toString("latin1");
      expect(BASE64_RUN.test(latin1), `${path} holds a long base64 run`).toBe(false);
      for (const signature of ["ZODEPH", pack[0].slice(0, 64), packBytes.subarray(0, 64).toString("latin1"), ...tables.map((table) => table.slice(0, 64)), ...STAR_RIGHT_ASCENSIONS]) {
        expect(latin1.includes(signature), `${path} holds ${signature.slice(0, 16)}`).toBe(false);
      }
    }
  });

  it("finds content planted in an unrelated file, a declaration and a notice", () => {
    const planted = new Map(minimal);
    planted.set("package/dist/zz-unrelated.js", Buffer.from("export const x = 266.416816625;\n"));
    planted.set("package/dist/types-DxpYGghi.d.ts", Buffer.concat([minimal.get("package/dist/types-DxpYGghi.d.ts"), Buffer.from(`// ${"QUJD".repeat(300)}\n`)]));
    planted.set("package/NOTICE", Buffer.concat([minimal.get("package/NOTICE"), Buffer.from("// src/minor-bodies/pack-data.ts\n")]));
    expect(forbiddenFindings(planted).map(({ path, what }) => [path, what])).toEqual([
      ["package/NOTICE", "the minor-body tables"],
      ["package/dist/types-DxpYGghi.d.ts", "encoded data (a run of 1,000 or more base64 characters)"],
      ["package/dist/zz-unrelated.js", "the star values of the star-based ayanamsas"]
    ]);
  });

  it("refuses an archive whose kept graph reaches planted data, naming the path to it, or whose kept files hold a dropped section's probe", () => {
    const stars = withMember(upstream, "dist/chunk-RMBWKZI2.js", Buffer.concat([upstream.get("package/dist/chunk-RMBWKZI2.js"), Buffer.from("var planted = 131.17129191;\n")]));
    const refusal = (() => {
      try {
        buildMinimal({ members: stars, source });
      } catch (error) {
        return error;
      }
      return null;
    })();
    expect(refusal).toBeInstanceOf(Refusal);
    expect(refusal.code).toBe(3);
    expect(refusal.message).toMatch(/-> dist\/chunk-RMBWKZI2\.js: dist\/chunk-RMBWKZI2\.js holds the star values of the star-based ayanamsas \(131\.17129191\)/u);
    const nearSun = withMember(upstream, "dist/chunk-SCRO6HWB.js", Buffer.concat([upstream.get("package/dist/chunk-SCRO6HWB.js"), Buffer.from("var SUN_RADIUS_KM = 695700;\n")]));
    expect(() => buildMinimal({ members: nearSun, source })).toThrow(/chunk-SCRO6HWB\.js holds "695700", a probe of the dropped NOTICE section "DE440 pack"/u);
    const dynamic = withMember(upstream, "dist/chunk-RMBWKZI2.js", Buffer.concat([upstream.get("package/dist/chunk-RMBWKZI2.js"), Buffer.from("var load = (name) => import(name);\n")]));
    expect(() => buildMinimal({ members: dynamic, source })).toThrow(/dynamic import whose specifier is not one string literal/u);
    const bare = withMember(upstream, "dist/chunk-RMBWKZI2.js", Buffer.concat([Buffer.from('import "node:fs";\n'), upstream.get("package/dist/chunk-RMBWKZI2.js")]));
    expect(() => buildMinimal({ members: bare, source })).toThrow(/imports "node:fs"/u);
    const missing = withMember(upstream, "dist/houses-DSlr3oIq.d.ts", null);
    expect(() => buildMinimal({ members: missing, source })).toThrow(/dist\/houses-DSlr3oIq\.d\.ts is not in the archive/u);
  });
});

describe("the notices", () => {
  /** Upstream's sections, found here on their own: NOTICE's by a line of hyphens under the title, LICENSING.md's by "## ". */
  const slices = (document, body) => {
    const lines = body.split("\n");
    const starts = [];
    let offset = 0;
    for (let i = 0; i < lines.length; i += 1) {
      const heading = document === "NOTICE" ? lines[i] !== "" && /^-+$/u.test(lines[i + 1] ?? "") : i === 0 || lines[i].startsWith("## ");
      if (heading) starts.push([lines[i].replace(/^#+ /u, ""), offset]);
      offset += lines[i].length + 1;
    }
    return starts.map(([title, start], index) => [title, body.slice(start, starts[index + 1]?.[1] ?? body.length)]);
  };
  const KEPT = {
    NOTICE: ["Astronomy Engine", "IAU 2000B nutation", "Calculation entry", "Essential dignities", "Rise, set and transit", "\u0394T (TT \u2212 UT1)", "GeoNames",
      "Time zone, leap-second and UT1 data", "Gregorian adoption dates"],
    "LICENSING.md": ["Licensing gate", "Provenance chain", "Swiss Ephemeris exclusion", "\u0394T data", "Nutation (IAU 2000B)", "GeoNames and timezone data",
      "Leap-second and UT1 data", "IERS data", "Gregorian adoption dates", "Timing and Vedic values", "Calculation entry values", "Techniques tables", "Sky values",
      "The conformance suite"]
  };
  const DROPPED = { NOTICE: ["DE440 entry", "DE440 pack", "Minor-body tables", "Star positions and motions"], "LICENSING.md": ["DE440 pack", "Minor-body tables"] };

  for (const document of ["NOTICE", "LICENSING.md"]) {
    it(`${document}: a generated preamble, then upstream's kept sections byte for byte, in upstream order`, () => {
      const sections = slices(document, text(upstream, document));
      expect(sections.map(([title]) => title)).toEqual(sections.map(([title]) => title).filter((title) => KEPT[document].includes(title) || DROPPED[document].includes(title)));
      expect(sections.filter(([title]) => DROPPED[document].includes(title)).map(([title]) => title)).toEqual(DROPPED[document]);
      const tail = sections.filter(([title]) => KEPT[document].includes(title)).map(([, body]) => body).join("");
      const generated = text(minimal, document);
      expect(generated.endsWith(tail)).toBe(true);
      const preamble = generated.slice(0, generated.length - tail.length);
      const flat = preamble.replace(/\s+/gu, " ");
      expect(preamble.startsWith(document === "NOTICE" ? "@zodiacs/engine-tropical-minimal notice\n=======================================\n\n" : "# Licensing of @zodiacs/engine-tropical-minimal\n\n")).toBe(true);
      expect(preamble).toContain(RECORD.sha256);
      expect(preamble).toContain("zodiacs-engine-3.0.0.tgz");
      for (const name of OMITTED_EXPORTS) expect(flat).toContain(name);
      for (const file of built.omittedFiles) expect(flat).toContain(file);
      for (const title of DROPPED[document]) expect(flat).toContain(title);
      expect(flat).toMatch(/they mean `?@zodiacs\/engine`? 3\.0\.0/u);
      expect(preamble).not.toMatch(/[\u2013\u2014\u2212]/u);
      expect(preamble.split("\n").every((line) => line.length <= 78 || !line.includes(" "))).toBe(true);
    });
  }

  it("keeps the C04 disclosure, word for word, from the two kept sections that make it", () => {
    const notice = text(minimal, "NOTICE");
    expect(notice).toContain("International Earth Rotation and Reference Systems Service (IERS EOP 20 C04\nand Bulletin A, finals2000A.all; IERS, https://www.iers.org/)");
    expect(notice).toContain("It carries UT1 - UTC for 1972 derived from the IERS EOP 20 C04 series,");
    expect(notice).toContain("Bizouard, C., Lambert, S., Gattano, C., Becker, O. & Richard, J.-Y. 2019,");
    expect(notice).toContain("Published under Creative Commons Attribution 4.0 International (CC BY 4.0):");
  });

  it("writes a package.json for the profile from the archive's", () => {
    const upstreamPackage = JSON.parse(text(upstream, "package.json"));
    const generated = JSON.parse(text(minimal, "package.json"));
    expect(Object.keys(generated)).toEqual(["name", "version", "private", "description", "license", "homepage", "bugs", "repository", "type", "sideEffects", "main", "types", "exports", "files", "engines", "dependencies"]);
    expect(generated).toMatchObject({
      name: "@zodiacs/engine-tropical-minimal", version: "3.0.0", private: true, license: "MIT AND CC-BY-4.0", type: "module", sideEffects: false,
      main: "./dist/index.js", types: "./dist/index.d.ts", engines: upstreamPackage.engines, dependencies: { "astronomy-engine": "2.1.19" },
      homepage: upstreamPackage.homepage, bugs: upstreamPackage.bugs, repository: upstreamPackage.repository
    });
    expect(Object.keys(generated.exports)).toEqual(Object.keys(upstreamPackage.exports).filter((name) => KEPT_EXPORTS.includes(name)));
    for (const name of KEPT_EXPORTS) expect(generated.exports[name]).toEqual(upstreamPackage.exports[name]);
    expect(generated.files).toEqual([...minimal.keys()].map(strip).filter((path) => path !== "package.json"));
    expect(text(minimal, "package.json")).toBe(`${JSON.stringify(generated, null, 2)}\n`);
  });

  it("refuses an unreviewed NOTICE, LICENSING.md or LICENSE, an unknown or reordered section, and an unclassified package.json key", () => {
    const notice = upstream.get("package/NOTICE");
    const changed = Buffer.concat([notice, Buffer.from("\n")]);
    expect(() => buildMinimal({ members: withMember(upstream, "NOTICE", changed), source })).toThrow(/NOTICE of this archive \(SHA-256 [0-9a-f]{64}\) has not been reviewed/u);
    expect(() => buildMinimal({ members: withMember(upstream, "LICENSING.md", Buffer.concat([upstream.get("package/LICENSING.md"), Buffer.from(" ")])), source }))
      .toThrow(/LICENSING\.md of this archive .* has not been reviewed/u);
    expect(() => buildMinimal({ members: withMember(upstream, "LICENSE", Buffer.concat([upstream.get("package/LICENSE"), Buffer.from(" ")])), source }))
      .toThrow(/LICENSE of this archive .* has not been reviewed/u);
    const review = REVIEWS.NOTICE[sha256(notice)];
    const injected = (bytes, table = review) => ({ ...REVIEWS, NOTICE: { [sha256(bytes)]: table } });
    const extra = Buffer.concat([notice, Buffer.from("\nExtra credit\n------------\n\nA credit no review has read.\n")]);
    expect(() => reviewedSections("NOTICE", extra, injected(extra))).toThrow(/unknown sections: "Extra credit"/u);
    const reordered = { ...review, sections: [review.sections[1], review.sections[0], ...review.sections.slice(2)] };
    expect(() => reviewedSections("NOTICE", notice, injected(notice, reordered))).toThrow(/in another order/u);
    const unprobed = { ...review, sections: review.sections.map(([title, decision]) => [title, decision]) };
    expect(() => reviewedSections("NOTICE", notice, injected(notice, unprobed))).toThrow(/a dropped section needs probes/u);
    const funded = JSON.stringify({ ...JSON.parse(text(upstream, "package.json")), funding: "https://example.invalid" }, null, 2);
    expect(() => buildMinimal({ members: withMember(upstream, "package.json", funded), source })).toThrow(/keys PACKAGE_KEYS does not classify: funding/u);
  });
});

describe("C04", () => {
  it("is present in 3.0.0: the UT1 and \u0394T tables' chunks and the notices hold its markers", () => {
    expect(built.c04.status).toBe("present");
    expect(built.manifest.c04).toBe("present");
    expect(built.c04.listed).toBe(false);
    expect(Object.keys(C04_FREE_ARCHIVES)).toEqual([]);
    const found = built.c04.markers.map(({ path, marker }) => `${path} ${marker}`);
    expect(found).toEqual(expect.arrayContaining([
      "package/dist/chunk-LTALVVC6.js 064d98b4a531053a",
      "package/dist/chunk-BHJXUY67.js 6371988c510a1c6c",
      "package/NOTICE EOP 20 C04",
      "package/NOTICE C04"
    ]));
  });

  it("exits 4 under --require-c04-free, naming each marker and file and the first build that can be C04-free, and writes nothing", () => {
    const out = join(temp, "c04");
    const child = spawnScript(["--archive", ARCHIVE, "--out", out, "--require-c04-free"]);
    expect(child.status, child.stderr).toBe(4);
    expect(child.stderr).toContain('package/dist/chunk-LTALVVC6.js: "064d98b4a531053a"');
    expect(child.stderr).toContain('package/dist/chunk-BHJXUY67.js: "6371988c510a1c6c"');
    expect(child.stderr).toContain('package/NOTICE: "EOP 20 C04"');
    expect(child.stderr).toContain("no build of @zodiacs/engine 3.0.0 can be C04-free, and the first that can be is the candidate that carries ZOD-451");
    expect(existsSync(out)).toBe(false);
  }, TIMEOUT);

  it("is absent-verified only for an archive the registry lists whose files hold no marker (an injected registry; the shipped one is empty)", () => {
    const archiveSha256 = "ab".repeat(32);
    const clean = new Map([["package/dist/a.js", Buffer.from("export const a = 1;\n")], ["package/NOTICE", Buffer.from("A notice.\n")]]);
    const registry = { [archiveSha256]: { version: "0.0.0-test", evidence: "a test registry" } };
    expect(c04Status({ files: clean, archiveSha256, registry }).status).toBe("absent-verified");
    expect(c04Status({ files: clean, archiveSha256 }).status).toBe("present");
    expect(c04Status({ files: clean, archiveSha256: "cd".repeat(32), registry }).status).toBe("present");
    for (const marker of ["064d98b4a531053a", "6371988c510a1c6c", "EOP 20 C04", "DJ9UAUID[CT7iAMAB"]) {
      const marked = new Map(clean).set("package/dist/b.js", Buffer.from(`export const b = "${marker}";\n`));
      expect(c04Status({ files: marked, archiveSha256, registry }).status, marker).toBe("present");
    }
    expect(c04Status({ files: new Map(clean).set("package/NOTICE", Buffer.from("From C04.\n")), archiveSha256, registry }).status).toBe("present");
    expect(buildMinimal({ members: upstream, source, c04Registry: { [RECORD.sha256]: { version: "3.0.0" } } }).c04.status).toBe("present");
  });
});

describe("a consumer of the package, offline", () => {
  const MINIMAL = "@zodiacs/engine-tropical-minimal";
  let consumer;
  beforeAll(() => {
    consumer = join(temp, "consumer");
    const modules = join(consumer, "node_modules");
    unpackInto(minimal, join(modules, "@zodiacs", "engine-tropical-minimal"));
    unpackInto(upstream, join(modules, "@zodiacs", "engine"));
    const astronomy = at("node_modules/astronomy-engine");
    expect(JSON.parse(readFileSync(join(astronomy, "package.json"), "utf8")).version).toBe("2.1.19");
    cpSync(astronomy, join(modules, "astronomy-engine"), { recursive: true, filter: (path) => !basename(path).startsWith("._") });
    const shared = `
const KEPT = ${JSON.stringify(SUBPATHS)};
const OMITTED = ${JSON.stringify(OMITTED_SUBPATHS)};
const MINIMAL = ${JSON.stringify(MINIMAL)};
const FULL = "@zodiacs/engine";
const shape = (module) => Object.keys(module).sort().map((name) => [name, typeof module[name]]);
const birth = { utc: "2000-01-01T12:00:00Z", latitude: 51.5, longitude: -0.1, houseSystem: "placidus" };
`;
    writeFileSync(join(consumer, "esm.mjs"), `${shared}
async function computed(name) {
  const load = (subpath) => import(name + subpath);
  const [root, core, receipt, lite, geo, sky, timing, time, deltat] = await Promise.all(["", "/core", "/receipt", "/lite", "/geo", "/sky", "/timing", "/time", "/deltat"].map(load));
  const chart = root.natalChart(birth);
  const body = (which) => chart.bodies.find((row) => row.body === which);
  let before;
  try {
    geo.resolveLocalToUtc("1950-06-15", "12:00", "Europe/London");
    before = "resolved";
  } catch (error) {
    before = error.name;
  }
  await geo.prepareLocalTime("1950-06-15", "Europe/London");
  return {
    chart, core: core.natalChart(birth), moonLon: body("Moon").lon, angles: chart.angles, points: root.chartPoints(chart),
    receipt: receipt.serializeNatalEnvelope(receipt.createNatalEnvelope(chart, { reference: "supplied-instant" })),
    lite: {
      declination: lite.declinationOf(body("Moon").lon, body("Moon").lat, 23.44),
      sect: lite.sectReading({ convention: "ecliptic", ascendant: chart.angles.asc, sunLon: body("Sun").lon, mercuryLon: body("Mercury").lon }),
      composite: lite.compositeMidpoints([{ body: "Sun", lon: 10 }, { body: "Moon", lon: 200 }], [{ body: "Sun", lon: 50 }, { body: "Moon", lon: 20 }]),
      dignities: lite.dignitiesFor("Mars", "aries")
    },
    before, local: geo.resolveLocalToUtc("1950-06-15", "12:00", "Europe/London"),
    sky: sky.skyEventsOn("Sun", { latitude: 51.5, longitude: -0.1 }, "2000-01-01"),
    profection: timing.annualProfection("aries", 30), basis: time.timeBasis(Date.UTC(2000, 0, 1, 12)), deltaT: deltat.deltaT(0)
  };
}
const out = { shapes: {}, omitted: {} };
for (const subpath of KEPT) {
  const mine = shape(await import(MINIMAL + subpath));
  out.shapes[subpath || "."] = { count: mine.length, same: JSON.stringify(mine) === JSON.stringify(shape(await import(FULL + subpath))) };
}
for (const subpath of OMITTED) {
  try {
    await import(MINIMAL + subpath);
    out.omitted[subpath] = "loaded";
  } catch (error) {
    out.omitted[subpath] = error.code;
  }
}
const mine = await computed(MINIMAL);
const full = await computed(FULL);
out.parity = JSON.stringify(mine) === JSON.stringify(full);
out.sample = { moonLon: mine.moonLon, angles: mine.angles, before: mine.before, utc: mine.local.utc, offset: mine.local.offsetMinutes, source: mine.local.zone.source,
  liteKeys: Object.keys(mine.lite), receiptBytes: mine.receipt.length, engineVersion: mine.chart.engineVersion };
console.log(JSON.stringify(out));
`);
    writeFileSync(join(consumer, "cjs.cjs"), `${shared}
const out = { shapes: {}, omitted: {} };
for (const subpath of KEPT) {
  const mine = shape(require(MINIMAL + subpath));
  out.shapes[subpath || "."] = { count: mine.length, same: JSON.stringify(mine) === JSON.stringify(shape(require(FULL + subpath))) };
}
for (const subpath of OMITTED) {
  try {
    require(MINIMAL + subpath);
    out.omitted[subpath] = "loaded";
  } catch (error) {
    out.omitted[subpath] = error.code;
  }
}
const chart = require(MINIMAL).natalChart(birth);
out.parity = JSON.stringify(chart) === JSON.stringify(require(FULL).natalChart(birth));
const lite = require(MINIMAL + "/lite");
out.lite = [lite.declinationOf(10, 0, 23.44), lite.dignitiesFor("Venus", "taurus"), lite.sectReading({ convention: "altitude", sunAltitude: 10, sunLon: 100 }).sect,
  lite.compositeMidpoints([{ body: "Sun", lon: 10 }], [{ body: "Sun", lon: 50 }])[0].lon];
console.log(JSON.stringify(out));
`);
    const imports = SUBPATHS.slice(1).map((subpath, index) => `import * as entry${index} from "${MINIMAL}${subpath}";`).join("\n");
    writeFileSync(join(consumer, "types.mts"), `import { natalChart, type BirthInput, type Chart } from "${MINIMAL}";
${imports}
const birth: BirthInput = { utc: "2000-01-01T12:00:00Z", latitude: 51.5, longitude: -0.1 };
const chart: Chart = natalChart(birth);
export const used = [chart, ${SUBPATHS.slice(1).map((_, index) => `entry${index}`).join(", ")}];
`);
    // The build's own lib (tsconfig.base.json): geo.d.ts types fetch from the DOM's.
    writeFileSync(join(consumer, "tsconfig.json"), `${JSON.stringify({
      compilerOptions: { module: "nodenext", moduleResolution: "nodenext", target: "es2022", lib: ["es2022", "dom"], strict: true, skipLibCheck: false, noEmit: true, types: [] },
      files: ["types.mts"]
    }, null, 2)}\n`);
  }, TIMEOUT);

  const child = (file) => {
    const result = spawnSync(process.execPath, [file], { cwd: consumer, encoding: "utf8", timeout: TIMEOUT });
    expect(result.status, result.stderr).toBe(0);
    return JSON.parse(result.stdout.trim().split("\n").at(-1));
  };
  const expectOmitted = (omitted) => {
    expect(omitted).toEqual(Object.fromEntries(OMITTED_SUBPATHS.map((subpath) => [subpath, "ERR_PACKAGE_PATH_NOT_EXPORTED"])));
    for (const file of OMITTED_DIST) expect(existsSync(join(consumer, "node_modules", "@zodiacs", "engine-tropical-minimal", file)), file).toBe(false);
  };

  it("imports every kept subpath, computes what the full archive computes, loads a zone-history shard, and is refused the omitted subpaths", () => {
    const out = child("esm.mjs");
    expect(Object.keys(out.shapes)).toEqual(SUBPATHS.map((subpath) => subpath || "."));
    for (const [subpath, { count, same }] of Object.entries(out.shapes)) {
      expect(same, `${subpath} exports what the full archive's exports`).toBe(true);
      expect(count, subpath).toBeGreaterThan(0);
    }
    expect(out.parity, "the chart, its points, the receipt, the four lite parts, the local time, the sky, timing, time and \u0394T are the full archive's").toBe(true);
    expect(out.sample).toMatchObject({
      before: "ZoneHistoryNotLoadedError", utc: "1950-06-15T11:00:00.000Z", offset: 60, source: "tzdb", engineVersion: "3.0.0",
      liteKeys: ["declination", "sect", "composite", "dignities"]
    });
    expect(Number.isFinite(out.sample.moonLon) && Number.isFinite(out.sample.angles.asc) && Number.isFinite(out.sample.angles.mc)).toBe(true);
    expect(out.sample.receiptBytes).toBeGreaterThan(1000);
    expectOmitted(out.omitted);
  }, TIMEOUT);

  it("requires every kept subpath, computes what the full archive computes, and is refused the omitted subpaths", () => {
    const out = child("cjs.cjs");
    expect(Object.keys(out.shapes)).toEqual(SUBPATHS.map((subpath) => subpath || "."));
    for (const [subpath, { same }] of Object.entries(out.shapes)) expect(same, subpath).toBe(true);
    expect(out.parity).toBe(true);
    expect(out.lite).toEqual([expect.any(Number), ["domicile"], "day", 30]);
    expectOmitted(out.omitted);
  }, TIMEOUT);

  it("type-checks every kept subpath under nodenext with skipLibCheck off, and fails when a shared declaration is missing", () => {
    const tsc = at("node_modules/typescript/bin/tsc");
    const checked = spawnSync(process.execPath, [tsc, "-p", join(consumer, "tsconfig.json")], { cwd: consumer, encoding: "utf8", timeout: TIMEOUT });
    expect(checked.status, `${checked.stdout}${checked.stderr}`).toBe(0);
    const broken = join(temp, "consumer-broken");
    unpackInto(withMember(minimal, "dist/houses-DSlr3oIq.d.ts", null), join(broken, "node_modules", "@zodiacs", "engine-tropical-minimal"));
    cpSync(join(consumer, "node_modules", "astronomy-engine"), join(broken, "node_modules", "astronomy-engine"), { recursive: true });
    for (const file of ["types.mts", "tsconfig.json"]) cpSync(join(consumer, file), join(broken, file));
    const failed = spawnSync(process.execPath, [tsc, "-p", join(broken, "tsconfig.json")], { cwd: broken, encoding: "utf8", timeout: TIMEOUT });
    expect(failed.status).not.toBe(0);
    expect(failed.stdout).toMatch(/TS2307: Cannot find module '\.\/houses-DSlr3oIq\.js'/u);
  }, TIMEOUT);
});

describe("refusals", () => {
  it("refuses the older carried archives, naming the export each lacks or the path to the holder its root loads", async () => {
    const out = join(temp, "older");
    const expected = {
      "1.0.0": [/it exports no \.\/conventions, \.\/core, \.\/lite and \.\/time, which the profile keeps/u],
      "1.1.0": [/it exports no \.\/core/u, /\. \(default\) -> dist\/index\.js -> dist\/chunk-767FTO7O\.js: dist\/chunk-767FTO7O\.js holds the DE440 pack/u],
      "2.0.0": [/\. \(default\) -> dist\/index\.js -> dist\/chunk-UXY4RU57\.js: dist\/chunk-UXY4RU57\.js holds the DE440 pack/u, /"require":"\.\/dist\/esm-only\.cjs"/u],
      "2.1.0": [/\. \(default\) -> dist\/index\.js -> dist\/chunk-UXY4RU57\.js: dist\/chunk-UXY4RU57\.js holds the DE440 pack/u]
    };
    for (const [version, patterns] of Object.entries(expected)) {
      const result = await cli(["--archive", archiveOf(version), "--out", out]);
      expect(result.code, `${version}: ${result.stderr}`).toBe(3);
      for (const pattern of patterns) expect(result.stderr, version).toMatch(pattern);
    }
    expect(existsSync(out)).toBe(false);
  }, TIMEOUT);

  it("refuses an archive that artifacts/archives.json does not carry", async () => {
    const uncarried = join(temp, "uncarried.tgz");
    writeFileSync(uncarried, built.tarball);
    const result = await cli(["--archive", uncarried, "--out", join(temp, "uncarried")]);
    expect(result.code).toBe(1);
    expect(result.stderr).toMatch(new RegExp(`\\(SHA-256 ${sha256(built.tarball)}\\) is not an archive that .*archives\\.json carries`, "u"));
    expect((await cli(["--archive", join(temp, "no-such.tgz"), "--out", join(temp, "uncarried")])).code).toBe(1);
  });

  it("refuses an --out inside the checkout, a relative --out, and an output that exists", async () => {
    for (const out of [ROOT, join(ROOT, "zod-456-out"), join(ROOT, "scripts", "zod-456-out")]) {
      const result = await cli(["--archive", ARCHIVE, "--out", out]);
      expect(result.code, out).toBe(2);
      expect(result.stderr).toContain("is inside the checkout");
    }
    expect(existsSync(join(ROOT, "zod-456-out"))).toBe(false);
    expect(existsSync(join(ROOT, "scripts", "zod-456-out"))).toBe(false);
    expect((await cli(["--archive", ARCHIVE, "--out", "relative/out"])).code).toBe(2);
    const out = join(temp, "twice");
    expect((await cli(["--archive", ARCHIVE, "--out", out])).code).toBe(0);
    const again = await cli(["--archive", ARCHIVE, "--out", out]);
    expect(again.code).toBe(2);
    expect(again.stderr).toMatch(/exists; write to a new --out directory/u);
  });

  it("refuses usage errors with exit 2", async () => {
    const out = join(temp, "usage");
    for (const args of [[], ["--archive", ARCHIVE], ["--out", out], ["--tag", "v3.0.0", "--archive", ARCHIVE, "--out", out], ["--archive", ARCHIVE, "--out", out, "--bogus"],
      ["--archive", "--out", out], ["--archive", ARCHIVE, "--archive", ARCHIVE, "--out", out], ["--tag", "-v3", "--out", out], ["--tag", "v3..0", "--out", out]]) {
      const result = await cli(args);
      expect(result.code, JSON.stringify(args)).toBe(2);
    }
    expect(existsSync(out)).toBe(false);
  });

  it("refuses a tag this repository does not have", async () => {
    const result = await cli(["--tag", "zod-456-no-such-tag", "--out", join(temp, "no-tag")]);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("no tag zod-456-no-such-tag that names a commit");
  });
});

describe("a tag's archive, from git objects alone", () => {
  // A repository made here, not this one: its tags are commits of trees that
  // hold package.json, the notices and artifacts/, so no tag of this
  // repository, and none of its history, is needed or changed.
  let repo;
  const env = {
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_"))),
    GIT_AUTHOR_NAME: "Zodiacs Admin", GIT_AUTHOR_EMAIL: "admin@zodiacs.org", GIT_AUTHOR_DATE: "2026-12-07T00:00:00Z",
    GIT_COMMITTER_NAME: "Zodiacs Admin", GIT_COMMITTER_EMAIL: "admin@zodiacs.org", GIT_COMMITTER_DATE: "2026-12-07T00:00:00Z"
  };
  const git = (args, input) => execFileSync("git", ["-c", "commit.gpgSign=false", "-c", "tag.gpgSign=false", "-C", repo, ...args], { env, input, maxBuffer: 64 * 1024 * 1024 }).toString("utf8").trim();
  const tree = (files) => {
    const rows = Object.entries(files).map(([name, value]) => (typeof value === "string" || Buffer.isBuffer(value)
      ? `100644 blob ${git(["hash-object", "-w", "--stdin"], value)}\t${name}`
      : `040000 tree ${tree(value)}\t${name}`));
    return git(["mktree"], `${rows.join("\n")}\n`);
  };
  const tagged = (tag, files) => git(["tag", tag, git(["commit-tree", tree(files), "-m", tag])]);
  const checkoutFiles = (changes = {}) => ({
    "package.json": upstream.get("package/package.json"),
    LICENSE: upstream.get("package/LICENSE"),
    NOTICE: upstream.get("package/NOTICE"),
    "LICENSING.md": upstream.get("package/LICENSING.md"),
    artifacts: {
      "archives.json": readFileSync(at("artifacts/archives.json")),
      [RECORD.file]: readFileSync(ARCHIVE),
      [RECORD.file.replace(/\.tgz$/u, ".sha256")]: readFileSync(at(`artifacts/${RECORD.file.replace(/\.tgz$/u, ".sha256")}`))
    },
    ...changes
  });

  beforeAll(() => {
    repo = join(temp, "tag-repo");
    mkdirSync(repo);
    git(["-c", "init.defaultBranch=main", "init", "-q"]);
    tagged("v3.0.0-test", checkoutFiles());
    tagged("v3.0.0-other-notice", checkoutFiles({ NOTICE: Buffer.concat([upstream.get("package/NOTICE"), Buffer.from("\n")]) }));
    tagged("v9.9.9-test", checkoutFiles({ "package.json": JSON.stringify({ name: "@zodiacs/engine", version: "9.9.9" }) }));
    const receipt = checkoutFiles();
    receipt.artifacts[RECORD.file.replace(/\.tgz$/u, ".sha256")] = `${"0".repeat(64)}  ${RECORD.file}\n`;
    tagged("v3.0.0-bad-receipt", receipt);
  }, TIMEOUT);

  it("reads the archive, its receipt and its record at the tag, and builds the package the archive builds", async () => {
    const found = sourceFromTag("v3.0.0-test", { repo, checkout: ROOT });
    expect(found.bytes.equals(readFileSync(ARCHIVE))).toBe(true);
    expect(found.commit).toBe(RECORD.sourceCommit);
    expect(found.tag).toBe("v3.0.0-test");
    const out = join(temp, "from-tag");
    const result = await cli(["--tag", "v3.0.0-test", "--out", out], { root: repo });
    expect(result.code, result.stderr).toBe(0);
    expect(readFileSync(join(out, built.tarballName)).equals(built.tarball)).toBe(true);
    const manifest = JSON.parse(readFileSync(join(out, "MANIFEST.json"), "utf8"));
    expect(manifestProblems(manifest)).toEqual([]);
    expect(manifest).toEqual({ ...built.manifest, source: { ...built.manifest.source, tag: "v3.0.0-test" } });
  }, TIMEOUT);

  it("refuses a tag whose tree differs from its archive, carries no archive of its version, or has a receipt that names other bytes", async () => {
    const out = join(temp, "bad-tags");
    const notice = await cli(["--tag", "v3.0.0-other-notice", "--out", out], { root: repo });
    expect(notice.code).toBe(1);
    expect(notice.stderr).toMatch(/NOTICE at v3\.0\.0-other-notice \([0-9a-f]{40}\) is not the one its carried archive zodiacs-engine-3\.0\.0\.tgz packs/u);
    const version = await cli(["--tag", "v9.9.9-test", "--out", out], { root: repo });
    expect(version.code).toBe(1);
    expect(version.stderr).toContain("carries no archive of its version 9.9.9");
    const receipt = await cli(["--tag", "v3.0.0-bad-receipt", "--out", out], { root: repo });
    expect(receipt.code).toBe(1);
    expect(receipt.stderr).toMatch(/zodiacs-engine-3\.0\.0\.sha256 does not name/u);
    expect(existsSync(out)).toBe(false);
  }, TIMEOUT);
});
