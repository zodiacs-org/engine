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
// Then one test or more for each finding of the review of 8363d4b7: strict
// versions before any file name, the archive registry read from HEAD, the
// source commit checked against the record and the history, --verify of a
// delivered pair, omitted entry files kept out, the exclusion bound to an
// audited archive, export targets that must be strings, import() after a
// spread, the data inventory in the manifest, a run through a symbolic link,
// the cleanup of a failed write, and a tag fixture whose receipt has LF line
// endings. The git fixtures are repositories made under the temporary
// directory that borrow this repository's objects (objects/info/alternates)
// and never write to it; they need its history, which CI's full checkout has.
//
// Last, 3.1.0-rc.1 (artifacts/zodiacs-engine-3.1.0-rc.1.tgz, ZOD-451): its
// golden package, the first that is C04 "absent-verified", with no C04
// marker or name in dist/, NOTICE, LICENSE or package.json, and the names in
// its generated LICENSING.md exempt only by that file's pinned digest; a
// changed byte, a value marker or a name planted anywhere else making it
// "present" again; --require-c04-free and --verify passing on it, from a
// fixture repository whose HEAD carries it; and any tag of it refused.
//
// Then 3.1.0-rc.2 (artifacts/zodiacs-engine-3.1.0-rc.2.tgz): 3.1.0-rc.1's
// package under this build's file names, with one more file, the declaration
// of TIME_SCALE_DATA; the same upstream notices, and generated ones that
// differ only in their preamble; "absent-verified" under a pin of its own
// LICENSING.md, which neither candidate's pin covers for the other;
// TIME_SCALE_DATA, the same object from the root and ./time, through import
// and require(), in a consumer of the package; and --require-c04-free and
// --verify passing on it from a fixture repository whose HEAD carries it.
//
// A regression test of the packager's output, not accuracy evidence: the
// parity checks hold the package to the archive it was cut from.
import { execFileSync, spawnSync } from "node:child_process";
import { closeSync, cpSync, existsSync, fstatSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync, truncateSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, delimiter, dirname, join, posix, resolve, sep, win32 } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  BASE64_RUN,
  C04_FREE_ARCHIVES,
  FIXED_MTIME,
  KEPT_EXPORTS,
  OMITTED_EXPORTS,
  GENERATED_FILES,
  MANIFEST_LIMIT,
  REVIEWED_ARCHIVES,
  REVIEWS,
  Refusal,
  C04_PATTERNS,
  buildMinimal,
  byBytes,
  directlyIn,
  gitExecutable,
  insideOf,
  isBinDirectory,
  c04Status,
  crc32,
  forbiddenFindings,
  gzipStored,
  manifestProblems,
  moduleSpecifiers,
  outputDirectory,
  planProfile,
  readRegularFileBounded,
  readArchive,
  readTar,
  retainedAudit,
  reviewedSections,
  run,
  safeGitEnv,
  sha256,
  sourceFromArchive,
  sourceFromTag,
  strictVersion,
  validTagName,
  verifyBundle,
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
/** And of its detached manifest, which carries the data inventory (from the review of 8363d4b7; the timing tables from that of 48e39ffa; the day rulers, the dasha periods and the later transitions from that of 6d410b96; the IERS terms and Yogini from that of 6a53cb01; the IAU 2006 polynomials from that of 0eda1c1c; the Delta T band, sidereal time and the declaration files from that of 1808e65d; the lunar elements and formal errors from that of a524961b; equation (5.1), the sect lists and the ayanamsa epochs from that of 1f9708a8; the vedic and timing declarations, the nakshatras, the Trimsamsa and the UT1 spans from that of cd440d3e; the frame bias in the notices and the UT1 knots from that of 1cfc78b7; the notice copies and the sweep of every file and section from that of fadd5abd; dist/receipt.js among the TT offset's holders from that of 48bcf41f). */
const GOLDEN_MANIFEST_SHA256 = "6c7935c7d6108fb196c7f8c5ec3fd547b71536533c4c57dcd57729f2b18e267e";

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
/**
 * Any part of the consumer probes' synthetic birth input: its instant, its local date and zone, its coordinates,
 * and the field names that carry them. The probes' raw stdout and stderr are tested against it before they are
 * parsed or compared, and a failure names no part of them.
 */
const BIRTH_TOKENS = /2000-01-01T12|1950-06-15|Europe\/London|"input"|"latitude"|"longitude"|(?<![0-9.])51\.5(?![0-9])|(?<![0-9.])-0\.1(?![0-9])/u;
/** The probes' synthetic birth and probe inputs, kept here far from every assertion and fixture write frame. */
const SYNTHETIC_BIRTH_SOURCE = 'const birth = { utc: "2000-01-01T12:00:00Z", latitude: 51.5, longitude: -0.1, houseSystem: "placidus" };';
const SYNTHETIC_BIRTH_TYPED_SOURCE = 'const birth: BirthInput = { utc: "2000-01-01T12:00:00Z", latitude: 51.5, longitude: -0.1 };';
const SYNTHETIC_LOCAL_SOURCE = [
  'const LOCAL_DATE = "1950-06-15";',
  'const LOCAL_TIME = "12:00";',
  'const LOCAL_ZONE = "Europe/London";',
  'const SKY_POINT = { latitude: 51.5, longitude: -0.1 };',
  'const SKY_DATE = "2000-01-01";'
].join("\n");
/**
 * Samples for the redaction test, kept here and not beside its assertions, so that a failing assertion's code
 * frame shows none of them: `leaks` each hold part of the synthetic birth input, `cleans` none.
 */
function syntheticBirthSamples() {
  return {
    leaks: ['{"input":{"utc":"x"}}', "2000-01-01T12:00:00Z", "lat 51.5,", "lon -0.1}", "1950-06-15", "Europe/London", '"latitude":1'],
    cleans: ['{"digest":"ab","summary":{"offsetMinutes":60,"houseSystem":"placidus"}}', "-0.12", "151.5", "0.15"]
  };
}
/** REVIEWED_ARCHIVES with 3.0.0's audit remade for `members`: the kept files' audit of those bytes, all else the same. */
const auditedFor = (members) => {
  const plan = planProfile(members, JSON.parse(text(members, "package.json")));
  const audit = REVIEWED_ARCHIVES[RECORD.sha256];
  return { [RECORD.sha256]: { ...audit, retained: retainedAudit(members, ["package/LICENSE", ...plan.files.map((path) => `package/${path}`)]) } };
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

  it("is the pinned tarball, with the pinned manifest", () => {
    expect({ sha256: sha256(built.tarball), bytes: built.tarball.length }).toEqual({ sha256: GOLDEN_TARBALL_SHA256, bytes: GOLDEN_TARBALL_BYTES });
    expect(sha256(Buffer.from(built.manifestText, "utf8"))).toBe(GOLDEN_MANIFEST_SHA256);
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
    // A kept file changed: the audit of the archive refuses it first; under an audit made for those bytes, the probe still does.
    const nearSun = withMember(upstream, "dist/chunk-SCRO6HWB.js", Buffer.concat([upstream.get("package/dist/chunk-SCRO6HWB.js"), Buffer.from("var SUN_RADIUS_KM = 695700;\n")]));
    expect(() => buildMinimal({ members: nearSun, source })).toThrow(/are not the audited ones/u);
    expect(() => buildMinimal({ members: nearSun, source, reviewedArchives: auditedFor(nearSun) }))
      .toThrow(/chunk-SCRO6HWB\.js holds "695700", a probe of the dropped NOTICE section "DE440 pack"/u);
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
    // The registry lists 3.1.0-rc.1 and 3.1.0-rc.2; 3.0.0, which carries C04 rows, never.
    expect(Object.keys(C04_FREE_ARCHIVES)).not.toContain(RECORD.sha256);
    expect(Object.values(C04_FREE_ARCHIVES).map((entry) => entry.version)).toEqual(["3.1.0-rc.1", "3.1.0-rc.2"]);
    const found = built.c04.markers.map(({ path, marker }) => `${path} ${marker}`);
    expect(found).toEqual(expect.arrayContaining([
      "package/dist/chunk-LTALVVC6.js 064d98b4a531053a",
      "package/dist/chunk-BHJXUY67.js 6371988c510a1c6c",
      "package/NOTICE EOP 20 C04",
      "package/NOTICE C04"
    ]));
  });

  it("exits 4 under --require-c04-free, naming each marker and file and the builds that are C04-free, and writes nothing", () => {
    const out = join(temp, "c04");
    const child = spawnScript(["--archive", ARCHIVE, "--out", out, "--require-c04-free"]);
    expect(child.status, child.stderr).toBe(4);
    expect(child.stderr).toContain('package/dist/chunk-LTALVVC6.js: "064d98b4a531053a"');
    expect(child.stderr).toContain('package/dist/chunk-BHJXUY67.js: "6371988c510a1c6c"');
    expect(child.stderr).toContain('package/NOTICE: "EOP 20 C04"');
    expect(child.stderr).toContain("no build of @zodiacs/engine 3.0.0 is established C04-free; it lists the archives of 3.1.0-rc.1 and 3.1.0-rc.2, from the candidates that carry ZOD-451");
    expect(existsSync(out)).toBe(false);
  }, TIMEOUT);

  it("lists in C04_FREE_ARCHIVES only archives that REVIEWED_ARCHIVES audits, each under its audit's version", () => {
    for (const [archiveSha256, entry] of Object.entries(C04_FREE_ARCHIVES)) expect(REVIEWED_ARCHIVES[archiveSha256]?.version, archiveSha256).toBe(entry.version);
    expect(Object.keys(C04_FREE_ARCHIVES).length).toBeGreaterThan(0);
  });

  it("is absent-verified only for an archive the registry lists whose files hold no marker (an injected registry)", () => {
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
  // Two resolution trees that share nothing (review of 1808e65d): the minimal package with its one dependency,
  // and the full archive with the same dependency as the reference. Each runs in its own child process, so a
  // reference from the minimal package back to @zodiacs/engine cannot resolve, and the outputs are compared after.
  const MINIMAL = "@zodiacs/engine-tropical-minimal";
  const FULL = "@zodiacs/engine";
  let consumer;
  let baseline;
  beforeAll(() => {
    consumer = join(temp, "consumer");
    baseline = join(temp, "baseline");
    const astronomy = at("node_modules/astronomy-engine");
    expect(JSON.parse(readFileSync(join(astronomy, "package.json"), "utf8")).version).toBe("2.1.19");
    for (const [directory, name, files] of [[consumer, MINIMAL, minimal], [baseline, FULL, upstream]]) {
      const modules = join(directory, "node_modules");
      unpackInto(files, join(modules, ...name.split("/")));
      cpSync(astronomy, join(modules, "astronomy-engine"), { recursive: true, filter: (path) => !basename(path).startsWith("._") });
      // The probes print no birth input (AGENTS.md): a SHA-256 of all their results, and fields that hold none.
      const shared = `
const NAME = ${JSON.stringify(name)};
const KEPT = ${JSON.stringify(SUBPATHS)};
const OMITTED = ${JSON.stringify(OMITTED_SUBPATHS)};
const shape = (module) => Object.keys(module).sort().map((key) => [key, typeof module[key]]);
${SYNTHETIC_BIRTH_SOURCE}
${SYNTHETIC_LOCAL_SOURCE}
`;
      writeFileSync(join(directory, "esm.mjs"), `import { createHash } from "node:crypto";
${shared}
const load = (subpath) => import(NAME + subpath);
const out = { shapes: {}, omitted: {} };
for (const subpath of KEPT) out.shapes[subpath || "."] = shape(await load(subpath));
for (const subpath of OMITTED) {
  try {
    await load(subpath);
    out.omitted[subpath] = "loaded";
  } catch (error) {
    out.omitted[subpath] = error.code;
  }
}
const [root, core, receipt, lite, geo, sky, timing, time, deltat] = await Promise.all(["", "/core", "/receipt", "/lite", "/geo", "/sky", "/timing", "/time", "/deltat"].map(load));
const chart = root.natalChart(birth);
const body = (which) => chart.bodies.find((row) => row.body === which);
let before;
try {
  geo.resolveLocalToUtc(LOCAL_DATE, LOCAL_TIME, LOCAL_ZONE);
  before = "resolved";
} catch (error) {
  before = error.name;
}
await geo.prepareLocalTime(LOCAL_DATE, LOCAL_ZONE);
const results = {
  chart, core: core.natalChart(birth), moonLon: body("Moon").lon, angles: chart.angles, points: root.chartPoints(chart),
  receipt: receipt.serializeNatalEnvelope(receipt.createNatalEnvelope(chart, { reference: "supplied-instant" })),
  lite: {
    declination: lite.declinationOf(body("Moon").lon, body("Moon").lat, 23.44),
    sect: lite.sectReading({ convention: "ecliptic", ascendant: chart.angles.asc, sunLon: body("Sun").lon, mercuryLon: body("Mercury").lon }),
    composite: lite.compositeMidpoints([{ body: "Sun", lon: 10 }, { body: "Moon", lon: 200 }], [{ body: "Sun", lon: 50 }, { body: "Moon", lon: 20 }]),
    dignities: lite.dignitiesFor("Mars", "aries")
  },
  before, local: geo.resolveLocalToUtc(LOCAL_DATE, LOCAL_TIME, LOCAL_ZONE),
  sky: sky.skyEventsOn("Sun", SKY_POINT, SKY_DATE),
  profection: timing.annualProfection("aries", 30), basis: time.timeBasis(Date.parse(birth.utc)), deltaT: deltat.deltaT(0)
};
out.digest = createHash("sha256").update(JSON.stringify(results)).digest("hex");
out.summary = {
  before, offsetMinutes: results.local.offsetMinutes, zoneSource: results.local.zone.source, engineVersion: chart.engineVersion,
  liteKeys: Object.keys(results.lite), receiptBytes: results.receipt.length, finite: [results.moonLon, chart.angles.asc, chart.angles.mc].every(Number.isFinite),
  sunSign: body("Sun").sign, houseSystem: chart.houses.system, deltaTModel: chart.deltaT.model
};
console.log(JSON.stringify(out));
`);
      writeFileSync(join(directory, "cjs.cjs"), `${shared}
const out = { shapes: {}, omitted: {} };
for (const subpath of KEPT) out.shapes[subpath || "."] = shape(require(NAME + subpath));
for (const subpath of OMITTED) {
  try {
    require(NAME + subpath);
    out.omitted[subpath] = "loaded";
  } catch (error) {
    out.omitted[subpath] = error.code;
  }
}
const lite = require(NAME + "/lite");
const chart = require(NAME).natalChart(birth);
out.lite = [lite.declinationOf(10, 0, 23.44), lite.dignitiesFor("Venus", "taurus"), lite.sectReading({ convention: "altitude", sunAltitude: 10, sunLon: 100 }).sect,
  lite.compositeMidpoints([{ body: "Sun", lon: 10 }], [{ body: "Sun", lon: 50 }])[0].lon];
out.digest = require("node:crypto").createHash("sha256").update(JSON.stringify({ chart, lite: out.lite })).digest("hex");
console.log(JSON.stringify(out));
`);
    }
    const imports = SUBPATHS.slice(1).map((subpath, index) => `import * as entry${index} from "${MINIMAL}${subpath}";`).join("\n");
    writeFileSync(join(consumer, "types.mts"), `import { natalChart, type BirthInput, type Chart } from "${MINIMAL}";
${imports}
${SYNTHETIC_BIRTH_TYPED_SOURCE}
const chart: Chart = natalChart(birth);
export const used = [chart, ${SUBPATHS.slice(1).map((_, index) => `entry${index}`).join(", ")}];
`);
    // The build's own lib (tsconfig.base.json): geo.d.ts types fetch from the DOM's.
    writeFileSync(join(consumer, "tsconfig.json"), `${JSON.stringify({
      compilerOptions: { module: "nodenext", moduleResolution: "nodenext", target: "es2022", lib: ["es2022", "dom"], strict: true, skipLibCheck: false, noEmit: true, types: [] },
      files: ["types.mts"]
    }, null, 2)}\n`);
  }, TIMEOUT);

  /**
   * A probe's one JSON document. Its whole stdout must be that document and one LF, and its stderr empty, so no
   * line it prints before or beside its result can carry a birth input; a failure says so without echoing either.
   * Node's own warnings (require of ES modules on some versions) are turned off with --no-warnings.
   */
  const child = (directory, file) => {
    const result = spawnSync(process.execPath, ["--no-warnings", file], { cwd: directory, encoding: "utf8", timeout: TIMEOUT });
    // First, before any parse or comparison: no birth input in either stream.
    const leaked = BIRTH_TOKENS.test(result.stdout ?? "") || BIRTH_TOKENS.test(result.stderr ?? "");
    expect(leaked, `${file} in ${basename(directory)} printed part of a birth input; its output is not shown`).toBe(false);
    expect(result.status, `${file} exited with ${result.status}; its output is not shown`).toBe(0);
    expect(result.stderr === "", `${file} wrote ${result.stderr.length} characters to stderr; they are not shown`).toBe(true);
    const lines = result.stdout.split("\n");
    expect(lines.length === 2 && lines[1] === "", `${file} printed ${lines.length - 1} lines, not one JSON document; they are not shown`).toBe(true);
    return JSON.parse(lines[0]);
  };
  const expectOmitted = (omitted) => {
    expect(omitted).toEqual(Object.fromEntries(OMITTED_SUBPATHS.map((subpath) => [subpath, "ERR_PACKAGE_PATH_NOT_EXPORTED"])));
    for (const file of OMITTED_DIST) expect(existsSync(join(consumer, "node_modules", "@zodiacs", "engine-tropical-minimal", file)), file).toBe(false);
  };

  it("installs the minimal package without the full one beside it, nor above it", () => {
    expect(readdirSync(join(consumer, "node_modules")).sort()).toEqual(["@zodiacs", "astronomy-engine"]);
    expect(readdirSync(join(consumer, "node_modules", "@zodiacs"))).toEqual(["engine-tropical-minimal"]);
    expect(readdirSync(join(baseline, "node_modules", "@zodiacs"))).toEqual(["engine"]);
    expect(dirname(consumer)).toBe(dirname(baseline));
    expect(existsSync(join(dirname(consumer), "node_modules"))).toBe(false);
  });

  it("imports every kept subpath, computes what the full archive computes in a tree of its own, loads a zone-history shard, and is refused the omitted subpaths", () => {
    const mine = child(consumer, "esm.mjs");
    const full = child(baseline, "esm.mjs");
    expect(Object.keys(mine.shapes)).toEqual(SUBPATHS.map((subpath) => subpath || "."));
    for (const subpath of Object.keys(mine.shapes)) {
      expect(mine.shapes[subpath], `${subpath} exports what the full archive's exports`).toEqual(full.shapes[subpath]);
      expect(mine.shapes[subpath].length, subpath).toBeGreaterThan(0);
    }
    expect(mine.digest, "the chart, its points, the receipt, the four lite parts, the local time, the sky, timing, time and Delta T are the full archive's").toBe(full.digest);
    expect(mine.digest).toMatch(/^[0-9a-f]{64}$/u);
    expect(mine.summary).toEqual(full.summary);
    expect(mine.summary).toMatchObject({
      before: "ZoneHistoryNotLoadedError", offsetMinutes: 60, zoneSource: "tzdb", engineVersion: "3.0.0", finite: true, houseSystem: "placidus",
      liteKeys: ["declination", "sect", "composite", "dignities"]
    });
    expect(mine.summary.receiptBytes).toBeGreaterThan(1000);
    // Nothing of the birth input reaches stdout.
    expect(BIRTH_TOKENS.test(JSON.stringify(mine)), "the probe's result holds part of a birth input").toBe(false);
    expectOmitted(mine.omitted);
    expect(Object.values(full.omitted).every((outcome) => outcome === "loaded")).toBe(true);
  }, TIMEOUT);

  it("requires every kept subpath, computes what the full archive computes in a tree of its own, and is refused the omitted subpaths", () => {
    const mine = child(consumer, "cjs.cjs");
    const full = child(baseline, "cjs.cjs");
    expect(mine.shapes).toEqual(full.shapes);
    expect(Object.keys(mine.shapes)).toEqual(SUBPATHS.map((subpath) => subpath || "."));
    expect(mine.digest).toBe(full.digest);
    expect(mine.lite).toEqual([expect.any(Number), ["domicile"], "day", 30]);
    expect(BIRTH_TOKENS.test(JSON.stringify(mine)), "the probe's result holds part of a birth input").toBe(false);
    expectOmitted(mine.omitted);
  }, TIMEOUT);

  it("type-checks every kept subpath under nodenext with skipLibCheck off, and fails when a shared declaration is missing", () => {
    const tsc = at("node_modules/typescript/bin/tsc");
    // tsc echoes source lines, and types.mts holds a synthetic birth: its output is checked for birth input first, and
    // a failure reports only the exit status and the TS error codes, never the output itself.
    const codesOf = (result) => [...new Set(`${result.stdout}${result.stderr}`.match(/TS\d{4}/gu) ?? [])].join(", ") || "none";
    const quiet = (result, what) => expect(BIRTH_TOKENS.test(result.stdout ?? "") || BIRTH_TOKENS.test(result.stderr ?? ""), `${what} printed part of a birth input; its output is not shown`).toBe(false);
    const checked = spawnSync(process.execPath, [tsc, "-p", join(consumer, "tsconfig.json")], { cwd: consumer, encoding: "utf8", timeout: TIMEOUT });
    quiet(checked, "tsc on the consumer");
    expect(checked.status, `tsc exited with ${checked.status}; error codes: ${codesOf(checked)}`).toBe(0);
    const broken = join(temp, "consumer-broken");
    unpackInto(withMember(minimal, "dist/houses-DSlr3oIq.d.ts", null), join(broken, "node_modules", "@zodiacs", "engine-tropical-minimal"));
    cpSync(join(consumer, "node_modules", "astronomy-engine"), join(broken, "node_modules", "astronomy-engine"), { recursive: true });
    for (const file of ["types.mts", "tsconfig.json"]) cpSync(join(consumer, file), join(broken, file));
    const failed = spawnSync(process.execPath, [tsc, "-p", join(broken, "tsconfig.json")], { cwd: broken, encoding: "utf8", timeout: TIMEOUT });
    quiet(failed, "tsc on the broken consumer");
    expect(failed.status !== 0, `tsc exited with ${failed.status}; error codes: ${codesOf(failed)}`).toBe(true);
    expect(/TS2307: Cannot find module '\.\/houses-DSlr3oIq\.js'/u.test(failed.stdout), `tsc did not report the missing declaration; error codes: ${codesOf(failed)}`).toBe(true);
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
    // 1.1.0 through the command line, for its exit code and the source checks; the others in this process, which
    // refuses them the same way without walking git history for their source commits again.
    const refusedBy = async (version) => {
      if (version === "1.1.0") return cli(["--archive", archiveOf(version), "--out", out]);
      const record = CARRIED.find((item) => item.version === version);
      try {
        buildMinimal({ members: readArchive(readFileSync(archiveOf(version))), source: { version, tag: null, commit: record.sourceCommit, archiveSha256: record.sha256, archiveFile: record.file } });
      } catch (error) {
        if (error instanceof Refusal) return { code: error.code, stderr: error.message };
        throw error;
      }
      return { code: 0, stderr: "" };
    };
    for (const [version, patterns] of Object.entries(expected)) {
      const result = await refusedBy(version);
      expect(result.code, `${version}: ${result.stderr}`).toBe(3);
      for (const pattern of patterns) expect(result.stderr, version).toMatch(pattern);
      // The profile is checked before the exclusion audit, so the refusal names what the archive lacks.
      expect(result.stderr, version).not.toContain("exclusion audit");
    }
    expect(existsSync(out)).toBe(false);
  }, TIMEOUT);

  it("refuses an archive that artifacts/archives.json does not carry", async () => {
    const uncarried = join(temp, "uncarried.tgz");
    writeFileSync(uncarried, built.tarball);
    const result = await cli(["--archive", uncarried, "--out", join(temp, "uncarried")]);
    expect(result.code).toBe(1);
    // A size no carried archive has: refused before it is read (review of 0eda1c1c).
    expect(result.stderr).toContain(`${uncarried} is ${built.tarball.length} bytes, the size of no archive artifacts/archives.json at HEAD carries; it is not read`);
    // The size of a carried archive, other bytes: read, bounded, and refused on its digest.
    const changed = Buffer.from(readFileSync(ARCHIVE));
    changed[changed.length >> 1] ^= 1;
    writeFileSync(uncarried, changed);
    const digest = await cli(["--archive", uncarried, "--out", join(temp, "uncarried")]);
    expect(digest.code).toBe(1);
    expect(digest.stderr).toMatch(new RegExp(`\\(SHA-256 ${sha256(changed)}\\) is not an archive that artifacts/archives\\.json at HEAD carries`, "u"));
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

describe("git fixtures: repositories that borrow this one's objects", () => {
  // Repositories made here, not this one: each borrows this repository's
  // objects through objects/info/alternates, so the archive's source commit
  // and its history are there, and nothing is written to this repository.
  // `repo` has a HEAD whose committed artifacts/archives.json is this
  // checkout's HEAD's, a working copy of that file, and tags made of trees
  // that hold package.json, the notices and artifacts/; `empty` has no HEAD.
  let repo;
  let empty;
  let head;
  let registry;
  let archiveBytes;
  let orphan;
  const receiptName = RECORD.file.replace(/\.tgz$/u, ".sha256");
  /** The receipt of `record`, with its one LF line ending, made here rather than read from a working tree that may have CRLF. */
  const receiptOf = (record) => `${record.sha256}  ${record.file}\n`;
  const env = {
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_"))),
    GIT_AUTHOR_NAME: "Zodiacs Admin", GIT_AUTHOR_EMAIL: "admin@zodiacs.org", GIT_AUTHOR_DATE: "2026-12-07T00:00:00Z",
    GIT_COMMITTER_NAME: "Zodiacs Admin", GIT_COMMITTER_EMAIL: "admin@zodiacs.org", GIT_COMMITTER_DATE: "2026-12-07T00:00:00Z"
  };
  const gitIn = (cwd, args, input) => execFileSync("git", ["-c", "commit.gpgSign=false", "-c", "tag.gpgSign=false", "-C", cwd, ...args], { env, input, maxBuffer: 64 * 1024 * 1024 });
  const git = (args, input) => gitIn(repo, args, input).toString("utf8").trim();
  const blobs = new Map();
  const tree = (files) => {
    const rows = Object.entries(files).map(([name, value]) => {
      if (value?.symlink !== undefined) return `120000 blob ${git(["hash-object", "-w", "--stdin"], value.symlink)}\t${name}`;
      if (value?.executable !== undefined) return `100755 blob ${git(["hash-object", "-w", "--stdin"], value.executable)}\t${name}`;
      if (typeof value === "string" || Buffer.isBuffer(value)) {
        if (!blobs.has(value)) blobs.set(value, git(["hash-object", "-w", "--stdin"], value));
        return `100644 blob ${blobs.get(value)}\t${name}`;
      }
      return `040000 tree ${tree(value)}\t${name}`;
    });
    return git(["mktree"], `${rows.join("\n")}\n`);
  };
  const commit = (files, parents = [head]) => git(["commit-tree", tree(files), ...parents.flatMap((parent) => ["-p", parent]), "-m", "fixture"]);
  const tagged = (tag, files, parents) => git(["tag", tag, commit(files, parents)]);
  /** HEAD's archives.json with `change` made to its parsed entries. */
  const registryWith = (change) => {
    const parsed = JSON.parse(registry.toString("utf8"));
    change(parsed.archives);
    return `${JSON.stringify(parsed, null, 2)}\n`;
  };
  const entry3 = (archives) => archives.find((item) => item.version === "3.0.0" && item.status === "carried");
  /** A tag's tree: the archive's own package.json and notices, and artifacts/ with the archive, its receipt and the registry. */
  const tagFiles = ({ registryText = registry, receipt = receiptOf(RECORD), notice, pkg } = {}) => ({
    "package.json": pkg ?? upstream.get("package/package.json"),
    LICENSE: upstream.get("package/LICENSE"),
    NOTICE: notice ?? upstream.get("package/NOTICE"),
    "LICENSING.md": upstream.get("package/LICENSING.md"),
    artifacts: { "archives.json": registryText, [RECORD.file]: archiveBytes, [receiptName]: receipt }
  });

  beforeAll(() => {
    repo = join(temp, "repo");
    mkdirSync(repo);
    git(["-c", "init.defaultBranch=main", "init", "-q"]);
    const common = resolve(ROOT, gitIn(ROOT, ["rev-parse", "--git-common-dir"]).toString("utf8").trim());
    writeFileSync(join(repo, ".git", "objects", "info", "alternates"), `${join(common, "objects")}\n`);
    head = gitIn(ROOT, ["rev-parse", "HEAD"]).toString("utf8").trim();
    archiveBytes = readFileSync(ARCHIVE);
    expect(sha256(archiveBytes)).toBe(RECORD.sha256);
    registry = gitIn(ROOT, ["show", "HEAD:artifacts/archives.json"]);
    git(["update-ref", "refs/heads/main", commit({ artifacts: { "archives.json": registry } })]);
    mkdirSync(join(repo, "artifacts"));
    writeFileSync(join(repo, "artifacts", "archives.json"), registry);
    empty = join(temp, "empty-repo");
    mkdirSync(empty);
    gitIn(empty, ["-c", "init.defaultBranch=main", "init", "-q"]);

    // The audited tag names the real commit (borrowed through alternates), whose tree the archive was cut from.
    git(["tag", "v3.0.0", REVIEWED_ARCHIVES[RECORD.sha256].expectedTagCommit]);
    tagged("v3.0.0-other-notice", tagFiles({ notice: Buffer.concat([upstream.get("package/NOTICE"), Buffer.from("\n")]) }));
    tagged("v9.9.9-test", tagFiles({ pkg: JSON.stringify({ name: "@zodiacs/engine", version: "9.9.9" }) }));
    tagged("v3.0.0-bad-receipt", tagFiles({ receipt: `${"0".repeat(64)}  ${RECORD.file}\n` }));
    tagged("v3.0.0-crlf-receipt", tagFiles({ receipt: `${RECORD.sha256}  ${RECORD.file}\r\n` }));
    // The right bytes under the wrong mode: a symbolic link whose target text is the receipt, or the registry.
    tagged("v3.0.0-symlink-receipt", tagFiles({ receipt: { symlink: receiptOf(RECORD) } }));
    tagged("v3.0.0-symlink-registry", tagFiles({ registryText: { symlink: registry } }));
    tagged("v3.0.0-executable-receipt", tagFiles({ receipt: { executable: receiptOf(RECORD) } }));
    // A version that is a path: its package.json and its entry agree on it.
    const escape = "3.0.0/../../escape";
    tagged("v3.0.0-escape", tagFiles({
      pkg: JSON.stringify({ name: "@zodiacs/engine", version: escape }),
      registryText: registryWith((archives) => archives.push({ ...entry3(archives), version: escape, file: `zodiacs-engine-${escape}.tgz` }))
    }));
    // Source commits that are not the record's: a real commit that names 3.0.0 and is in the tag's history,
    // one that is no commit, one outside the tag's history, and one that names another version.
    const named = commit({ "package.json": upstream.get("package/package.json") });
    tagged("v3.0.0-other-source", tagFiles({ registryText: registryWith((archives) => (entry3(archives).sourceCommit = named)) }), [named]);
    tagged("v3.0.0-no-source", tagFiles({ registryText: registryWith((archives) => (entry3(archives).sourceCommit = "0".repeat(40))) }));
    orphan = commit({ "package.json": upstream.get("package/package.json") }, []);
    tagged("v3.0.0-orphan-source", tagFiles({ registryText: registryWith((archives) => (entry3(archives).sourceCommit = orphan)) }));
    const older = CARRIED.find((item) => item.version === "2.1.0").sourceCommit;
    tagged("v3.0.0-older-source", tagFiles({ registryText: registryWith((archives) => (entry3(archives).sourceCommit = older)) }));
    // 1.1.0-rc.8, which HEAD records only as superseded (withdrawn): a tag whose own registry carries it, with a
    // source commit in its history that names it, and the receipt and archive bytes its entry records.
    const rc8 = "1.1.0-rc.8";
    const rc8Package = JSON.stringify({ name: "@zodiacs/engine", version: rc8 });
    const rc8Source = commit({ "package.json": rc8Package });
    const rc8Entry = { version: rc8, file: `zodiacs-engine-${rc8}.tgz`, sha256: RECORD.sha256, bytes: RECORD.bytes, files: RECORD.files, sourceCommit: rc8Source, status: "carried" };
    tagged("v1.1.0-rc.8-withdrawn", {
      "package.json": rc8Package,
      artifacts: {
        "archives.json": registryWith((archives) => archives.push(rc8Entry)),
        [rc8Entry.file]: archiveBytes,
        [`zodiacs-engine-${rc8}.sha256`]: receiptOf(rc8Entry)
      }
    }, [rc8Source]);
  }, TIMEOUT);

  it("reads a tag's archive, receipt and record from git objects alone, and builds the package the archive builds", async () => {
    const found = sourceFromTag("v3.0.0", { repo, checkout: repo });
    expect(found.bytes.equals(readFileSync(ARCHIVE))).toBe(true);
    expect(found.commit).toBe(RECORD.sourceCommit);
    expect(found.tag).toBe("v3.0.0");
    const out = join(temp, "from-tag");
    const result = await cli(["--tag", "v3.0.0", "--out", out], { root: repo });
    expect(result.code, result.stderr).toBe(0);
    expect(readFileSync(join(out, built.tarballName)).equals(built.tarball)).toBe(true);
    const manifest = JSON.parse(readFileSync(join(out, "MANIFEST.json"), "utf8"));
    expect(manifestProblems(manifest)).toEqual([]);
    expect(manifest).toEqual({ ...built.manifest, source: { ...built.manifest.source, tag: "v3.0.0" } });
    expect(verifyBundle(join(out, "MANIFEST.json"))).toEqual([]);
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

  it("[P3] makes the fixture's receipt with an LF line ending, the committed receipt's bytes, which the tag check compares exactly", () => {
    expect(receiptOf(RECORD)).toBe(gitIn(ROOT, ["show", `HEAD:artifacts/${receiptName}`]).toString("latin1"));
    expect(registry.equals(gitIn(ROOT, ["show", "HEAD:artifacts/archives.json"]))).toBe(true);
    expect(() => sourceFromTag("v3.0.0-crlf-receipt", { repo, checkout: repo })).toThrow(/zodiacs-engine-3\.0\.0\.sha256 does not name/u);
  });

  it("[P1] refuses a tag whose version is a path before any file name is made from it, and writes nothing", async () => {
    const out = join(temp, "escape", "out");
    const result = await cli(["--tag", "v3.0.0-escape", "--out", out], { root: repo });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain('gives the version "3.0.0/../../escape", which is not a strict semantic version');
    // The file name the version would make, out/zodiacs-engine-tropical-minimal-3.0.0/../../escape.tgz, is outside out.
    expect(existsSync(join(temp, "escape"))).toBe(false);
    expect(existsSync(join(temp, "escape.tgz"))).toBe(false);
  });

  it("[P1] trusts an --archive only from the archive registry committed at HEAD, never from a working copy that differs", async () => {
    const working = join(repo, "artifacts", "archives.json");
    expect(sourceFromArchive(ARCHIVE, { root: repo }).commit).toBe(RECORD.sourceCommit);
    expect((await cli(["--archive", ARCHIVE, "--out", join(temp, "registry", "committed")], { root: repo })).code).toBe(0);
    // An uncommitted entry for bytes no commit carries.
    const uncarried = join(temp, "registry", "uncarried.tgz");
    writeFileSync(uncarried, built.tarball);
    writeFileSync(working, registryWith((archives) => archives.push({ ...entry3(archives), version: "3.0.1", file: "zodiacs-engine-3.0.1.tgz", sha256: sha256(built.tarball), bytes: built.tarball.length })));
    for (const archive of [uncarried, ARCHIVE]) {
      const result = await cli(["--archive", archive, "--out", join(temp, "registry", "edited")], { root: repo });
      expect(result.code, archive).toBe(1);
      expect(result.stderr).toMatch(/archives\.json differs from the one committed at HEAD: an archive is trusted only from a committed entry/u);
    }
    // With no working copy, HEAD's registry alone decides.
    rmSync(working);
    const alone = await cli(["--archive", uncarried, "--out", join(temp, "registry", "alone")], { root: repo });
    expect(alone.code).toBe(1);
    expect(alone.stderr).toMatch(/the size of no archive artifacts\/archives\.json at HEAD carries; it is not read/u);
    expect((await cli(["--archive", ARCHIVE, "--out", join(temp, "registry", "head-only")], { root: repo })).code).toBe(0);
    writeFileSync(working, registry);
    expect(existsSync(join(temp, "registry", "edited"))).toBe(false);
    expect(existsSync(join(temp, "registry", "alone"))).toBe(false);
  }, TIMEOUT);

  it("[P2] checks a tag's source commit against HEAD's committed record and against the tag's history", () => {
    // A real commit that names 3.0.0 in the tag's history: only HEAD's record can say it is not the archive's source.
    expect(() => sourceFromTag("v3.0.0-other-source", { repo, checkout: repo })).toThrow(/records 3\.0\.0 as .* and artifacts\/archives\.json at HEAD of .* as /u);
    for (const checkout of [repo, empty]) {
      expect(() => sourceFromTag("v3.0.0-no-source", { repo, checkout })).toThrow(/records the source commit 0{40} for 3\.0\.0, which is not a commit of this repository/u);
      expect(() => sourceFromTag("v3.0.0-orphan-source", { repo, checkout })).toThrow(/records the source commit [0-9a-f]{40} for 3\.0\.0, which is not in the history of [0-9a-f]{40}/u);
      expect(() => sourceFromTag("v3.0.0-older-source", { repo, checkout })).toThrow(/whose package\.json names @zodiacs\/engine@2\.1\.0/u);
    }
    // And the record itself, read with no committed registry to compare with, still names its true source.
    expect(sourceFromTag("v3.0.0", { repo, checkout: empty }).commit).toBe(RECORD.sourceCommit);
  }, TIMEOUT);

  it("[P2] decides a source commit's ancestry from the commit objects, not from grafts", () => {
    const tagCommit = git(["rev-parse", "v3.0.0-orphan-source^{commit}"]);
    const grafts = join(repo, ".git", "info", "grafts");
    mkdirSync(dirname(grafts), { recursive: true });
    // A graft that gives the tag's commit the orphan as a second parent: git honours it unless told not to.
    writeFileSync(grafts, `${tagCommit} ${head} ${orphan}\n`);
    try {
      expect(() => gitIn(repo, ["-c", "advice.graftFileDeprecated=false", "merge-base", "--is-ancestor", orphan, tagCommit], undefined)).not.toThrow();
      expect(() => sourceFromTag("v3.0.0-orphan-source", { repo, checkout: empty })).toThrow(/which is not in the history of [0-9a-f]{40}/u);
    } finally {
      rmSync(grafts, { force: true });
    }
  }, TIMEOUT);

  it("[P2] refuses a checkout whose HEAD lists artifacts/archives.json but whose blob cannot be read, and skips only an absent one", async () => {
    const broken = join(temp, "broken-repo");
    mkdirSync(broken);
    gitIn(broken, ["-c", "init.defaultBranch=main", "init", "-q"]);
    const lost = "1234567890abcdef1234567890abcdef12345678";
    const artifacts = gitIn(broken, ["mktree", "--missing"], `100644 blob ${lost}\tarchives.json\n`).toString("utf8").trim();
    const top = gitIn(broken, ["mktree"], `040000 tree ${artifacts}\tartifacts\n`).toString("utf8").trim();
    gitIn(broken, ["update-ref", "refs/heads/main", gitIn(broken, ["commit-tree", top, "-m", "incomplete"]).toString("utf8").trim()]);
    const unreadable = /cannot read artifacts\/archives\.json at HEAD in .*, which HEAD's tree lists as 1234567890abcdef1234567890abcdef12345678/u;
    expect(() => sourceFromTag("v3.0.0", { repo, checkout: broken })).toThrow(unreadable);
    const result = await cli(["--archive", ARCHIVE, "--out", join(temp, "broken-out")], { root: broken });
    expect(result.code).toBe(1);
    expect(result.stderr).toMatch(unreadable);
    // An unborn HEAD, or a HEAD whose tree has no such path, has no registry to compare with.
    const bare = join(temp, "no-registry-repo");
    mkdirSync(bare);
    gitIn(bare, ["-c", "init.defaultBranch=main", "init", "-q"]);
    const readme = gitIn(bare, ["mktree"], `100644 blob ${gitIn(bare, ["hash-object", "-w", "--stdin"], "a repository without a registry\n").toString("utf8").trim()}\tREADME\n`).toString("utf8").trim();
    gitIn(bare, ["update-ref", "refs/heads/main", gitIn(bare, ["commit-tree", readme, "-m", "no registry"]).toString("utf8").trim()]);
    for (const checkout of [empty, bare]) expect(sourceFromTag("v3.0.0", { repo, checkout }).commit, checkout).toBe(RECORD.sourceCommit);
  }, TIMEOUT);

  it("[P2] refuses a HEAD that names a missing commit, on a branch or detached, and skips only an unborn one", () => {
    const lost = "1234567890abcdef1234567890abcdef12345678";
    const damaged = (name, write) => {
      const directory = join(temp, name);
      mkdirSync(directory);
      gitIn(directory, ["-c", "init.defaultBranch=main", "init", "-q"]);
      write(join(directory, ".git"));
      return directory;
    };
    const branch = damaged("damaged-branch", (dir) => writeFileSync(join(dir, "refs", "heads", "main"), `${lost}\n`));
    const detached = damaged("damaged-detached", (dir) => writeFileSync(join(dir, "HEAD"), `${lost}\n`));
    expect(() => sourceFromTag("v3.0.0", { repo, checkout: branch })).toThrow(/HEAD of .* \(refs\/heads\/main\) names no commit this repository can read/u);
    expect(() => sourceFromTag("v3.0.0", { repo, checkout: detached })).toThrow(/HEAD of .* \(detached\) names no commit this repository can read/u);
    expect(sourceFromTag("v3.0.0", { repo, checkout: empty }).commit).toBe(RECORD.sourceCommit);
  }, TIMEOUT);

  it("[P2] refuses a tag whose receipt or registry is a symbolic link in its tree, though the link's text is the right bytes", () => {
    expect(() => sourceFromTag("v3.0.0-symlink-receipt", { repo, checkout: repo }))
      .toThrow(/artifacts\/zodiacs-engine-3\.0\.0\.sha256 at v3\.0\.0-symlink-receipt \([0-9a-f]{40}\) is not a regular file of mode 100644 \(mode 120000, blob\)/u);
    expect(() => sourceFromTag("v3.0.0-symlink-registry", { repo, checkout: repo }))
      .toThrow(/artifacts\/archives\.json at v3\.0\.0-symlink-registry \([0-9a-f]{40}\) is not a regular file of mode 100644 \(mode 120000, blob\)/u);
  }, TIMEOUT);

  it("[P2] refuses an archive whose committed record gives another file count, or none", async () => {
    const counts = join(temp, "counts-repo");
    mkdirSync(counts);
    gitIn(counts, ["-c", "init.defaultBranch=main", "init", "-q"]);
    const common = resolve(ROOT, gitIn(ROOT, ["rev-parse", "--git-common-dir"]).toString("utf8").trim());
    writeFileSync(join(counts, ".git", "objects", "info", "alternates"), `${join(common, "objects")}\n${join(repo, ".git", "objects")}\n`);
    for (const [files, shown] of [[106, "106"], [undefined, "undefined"], ["107", '"107"']]) {
      const head3 = commit({ artifacts: { "archives.json": registryWith((archives) => (entry3(archives).files = files)) } });
      gitIn(counts, ["update-ref", "refs/heads/main", head3]);
      const result = await cli(["--archive", ARCHIVE, "--out", join(temp, "counts-out")], { root: counts });
      expect(result.code, shown).toBe(1);
      expect(result.stderr).toContain(`artifacts/archives.json records ${shown} files for zodiacs-engine-3.0.0.tgz, which holds 107`);
    }
    expect(existsSync(join(temp, "counts-out"))).toBe(false);
    expect(RECORD.files).toBe(107);
  }, TIMEOUT);

  it("[P3] requires mode 100644 for the tag's files under artifacts/, as the archive check does: an executable receipt is refused", () => {
    expect(() => sourceFromTag("v3.0.0-executable-receipt", { repo, checkout: repo }))
      .toThrow(/artifacts\/zodiacs-engine-3\.0\.0\.sha256 at v3\.0\.0-executable-receipt \([0-9a-f]{40}\) is not a regular file of mode 100644 \(mode 100755, blob\)/u);
    expect(readFileSync(at("scripts/verify-archive-binding.mjs"), "utf8")).toContain('"100644"');
  }, TIMEOUT);

  it("[P2] binds the audited tag to the commit it peels to: v3.0.0 moved to a descendant with other sources is refused", async () => {
    const retagged = join(temp, "retagged-repo");
    mkdirSync(retagged);
    gitIn(retagged, ["-c", "init.defaultBranch=main", "init", "-q"]);
    const common = resolve(ROOT, gitIn(ROOT, ["rev-parse", "--git-common-dir"]).toString("utf8").trim());
    writeFileSync(join(retagged, ".git", "objects", "info", "alternates"), `${join(common, "objects")}\n${join(repo, ".git", "objects")}\n`);
    // A descendant of the audited commit whose tree carries the archive and the metadata, and another src/.
    const audited = REVIEWED_ARCHIVES[RECORD.sha256].expectedTagCommit;
    const moved = commit({ ...tagFiles(), src: { "index.ts": "export const changed = true;\n" } }, [audited]);
    gitIn(retagged, ["tag", "v3.0.0", moved]);
    expect(sourceFromTag("v3.0.0", { repo: retagged, checkout: empty }).tagCommit).toBe(moved);
    const result = await cli(["--tag", "v3.0.0", "--out", join(temp, "retagged-out")], { root: retagged });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(`the tag v3.0.0 peels to ${moved}, not the commit the audit of 3.0.0 names for it, ${audited}`);
    expect(existsSync(join(temp, "retagged-out"))).toBe(false);
    expect(() => buildMinimal({ members: upstream, source: { ...source, tag: "v3.0.0", tagCommit: "f".repeat(40) } })).toThrow(/peels to f{40}, not the commit/u);
  }, TIMEOUT);

  it("[P2] takes --tag only from the exact ref refs/tags/<tag>: a branch spelled refs/tags/v3.0.0 is no tag", async () => {
    const branchOnly = join(temp, "branch-only-repo");
    mkdirSync(branchOnly);
    gitIn(branchOnly, ["-c", "init.defaultBranch=main", "init", "-q"]);
    const common = resolve(ROOT, gitIn(ROOT, ["rev-parse", "--git-common-dir"]).toString("utf8").trim());
    writeFileSync(join(branchOnly, ".git", "objects", "info", "alternates"), `${join(common, "objects")}\n`);
    const audited = REVIEWED_ARCHIVES[RECORD.sha256].expectedTagCommit;
    gitIn(branchOnly, ["update-ref", "refs/heads/refs/tags/v3.0.0", audited]);
    // Plain rev-parse would take the branch for the tag; the check does not.
    expect(gitIn(branchOnly, ["rev-parse", "--verify", "--quiet", "refs/tags/v3.0.0^{commit}"]).toString("utf8").trim()).toBe(audited);
    expect(() => sourceFromTag("v3.0.0", { repo: branchOnly, checkout: empty })).toThrow(/no tag v3\.0\.0 that names a commit/u);
    const result = await cli(["--tag", "v3.0.0", "--out", join(temp, "branch-only-out")], { root: branchOnly });
    expect(result.code).toBe(1);
    expect(existsSync(join(temp, "branch-only-out"))).toBe(false);
  }, TIMEOUT);

  it("[P2] skips a node_modules/.bin reached through an alias, by where the PATH entry and the executable resolve", () => {
    const external = join(temp, "external-tools", "node_modules", ".bin");
    mkdirSync(external, { recursive: true });
    writeFileSync(join(external, "git"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    const alias = join(temp, "alias-bin");
    symlinkSync(external, alias, "dir");
    const linked = join(temp, "linked-git");
    mkdirSync(linked);
    symlinkSync(join(external, "git"), join(linked, "git"));
    const found = gitExecutable({ path: [alias, linked, process.env.PATH].join(delimiter), checkout: join(temp, "no-checkout") });
    expect(found.git.startsWith(alias)).toBe(false);
    expect(found.git.startsWith(linked)).toBe(false);
    expect(found.path.split(delimiter)).not.toContain(alias);
    expect(() => gitExecutable({ path: [alias, linked].join(delimiter), checkout: join(temp, "no-checkout") })).toThrow(/no git was found on PATH/u);
  });

  it("[P2] reads the working artifacts/archives.json bounded and without blocking: a FIFO or an oversized one is refused", async () => {
    const working = join(repo, "artifacts", "archives.json");
    try {
      rmSync(working);
      if (process.platform === "win32") mkdirSync(working);
      else execFileSync("mkfifo", [working]);
      const fifo = await cli(["--archive", ARCHIVE, "--out", join(temp, "working-out")], { root: repo });
      expect(fifo.code).toBe(1);
      expect(fifo.stderr).toContain(`the working copy of artifacts/archives.json ${working} is not a regular file; it is not read`);
      rmSync(working, { recursive: true, force: true });
      writeFileSync(working, Buffer.alloc(MANIFEST_LIMIT + 1, 0x20));
      const big = await cli(["--archive", ARCHIVE, "--out", join(temp, "working-out")], { root: repo });
      expect(big.code).toBe(1);
      expect(big.stderr).toContain(`is ${MANIFEST_LIMIT + 1} bytes, over the ${MANIFEST_LIMIT} it may have; it is not read`);
    } finally {
      rmSync(working, { recursive: true, force: true });
      writeFileSync(working, registry);
    }
    expect(existsSync(join(temp, "working-out"))).toBe(false);
  }, TIMEOUT);

  it("[P2] runs a git found outside the checkout and outside every node_modules/.bin, whatever comes first on PATH", () => {
    const fakeBin = join(temp, "fake-tools", "node_modules", ".bin");
    const fakeCheckout = join(temp, "fake-checkout");
    for (const directory of [fakeBin, join(fakeCheckout, "tools")]) {
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, "git"), "#!/bin/sh\necho 0000000000000000000000000000000000000000\nexit 0\n", { mode: 0o755 });
    }
    const path = [fakeBin, join(fakeCheckout, "tools"), process.env.PATH].join(delimiter);
    const found = gitExecutable({ path, checkout: fakeCheckout });
    expect(found.git.startsWith(fakeBin)).toBe(false);
    expect(found.git.startsWith(fakeCheckout)).toBe(false);
    expect(found.path.split(delimiter)).not.toContain(fakeBin);
    expect(found.path.split(delimiter)).not.toContain(join(fakeCheckout, "tools"));
    expect(() => gitExecutable({ path: [fakeBin, join(fakeCheckout, "tools")].join(delimiter), checkout: fakeCheckout })).toThrow(/no git was found on PATH outside the checkout/u);
    // And the source checks still answer from the real git with the fake one first on PATH.
    const before = process.env.PATH;
    process.env.PATH = [fakeBin, before].join(delimiter);
    try {
      expect(sourceFromTag("v3.0.0", { repo, checkout: repo }).commit).toBe(RECORD.sourceCommit);
    } finally {
      process.env.PATH = before;
    }
  }, TIMEOUT);

  it("[P2] runs no git from the root, repo or checkout a source check was given, though each is first on PATH", () => {
    const ran = join(temp, "planted-git-ran");
    const plant = (directory) => {
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, "git"), `#!/bin/sh\ntouch '${ran}'\nexit 1\n`, { mode: 0o755 });
      return directory;
    };
    const inRepo = plant(join(repo, "tools"));
    const inCheckout = plant(join(empty, "tools"));
    // Excluding this checkout alone, the planted git would be the one found.
    expect(gitExecutable({ path: [inRepo, process.env.PATH].join(delimiter) }).git).toBe(join(inRepo, "git"));
    expect(gitExecutable({ path: [inRepo, process.env.PATH].join(delimiter), roots: [repo] }).git).not.toBe(join(inRepo, "git"));
    const before = process.env.PATH;
    try {
      // --archive selects its root; --tag its repo and its checkout. Each call has its own planted gits first.
      process.env.PATH = [inRepo, before].join(delimiter);
      expect(sourceFromArchive(ARCHIVE, { root: repo }).commit).toBe(RECORD.sourceCommit);
      process.env.PATH = [inCheckout, inRepo, before].join(delimiter);
      expect(sourceFromTag("v3.0.0", { repo, checkout: empty }).commit).toBe(RECORD.sourceCommit);
    } finally {
      process.env.PATH = before;
      rmSync(inRepo, { recursive: true, force: true });
      rmSync(inCheckout, { recursive: true, force: true });
    }
    expect(existsSync(ran)).toBe(false);
  }, TIMEOUT);

  it("[P2] writes to a POSIX sibling named <root>\\output, which outputDirectory and the write-time pin both take as outside the root", async () => {
    const out = `${repo}${String.fromCharCode(92)}output`;
    if (process.platform === "win32") {
      // On Windows the backslash separates, so the same spelling is inside the root, and both refuse it.
      expect((await cli(["--archive", ARCHIVE, "--out", out], { root: repo })).code).toBe(2);
      return;
    }
    expect(outputDirectory(out, { root: repo })).toBe(out);
    const result = await cli(["--archive", ARCHIVE, "--out", out], { root: repo });
    expect(result.code, result.stderr).toBe(0);
    expect(readFileSync(join(out, built.tarballName)).equals(built.tarball)).toBe(true);
    expect(existsSync(join(repo, "output"))).toBe(false);
  }, TIMEOUT);

  it("[P3] refuses a tag that carries a version HEAD records only as withdrawn", () => {
    const atHead = JSON.parse(registry.toString("utf8")).archives.filter((item) => item.version === "1.1.0-rc.8");
    expect(atHead.length).toBeGreaterThan(0);
    expect(atHead.every((item) => item.status === "superseded")).toBe(true);
    // Everything else holds: the receipt, the bytes, a source commit in the tag's history that names the version.
    expect(() => sourceFromTag("v1.1.0-rc.8-withdrawn", { repo, checkout: repo }))
      .toThrow(/records 1\.1\.0-rc\.8 as .*, and artifacts\/archives\.json at HEAD of .* records it \(superseded\) as /u);
  }, TIMEOUT);
});

describe("review findings of 8363d4b7", () => {
  it("[P1] accepts only strict versions, and refuses to make a file name or a manifest from another", () => {
    for (const version of ["3.0.0", "3.1.0-rc.1", "0.1.1-rc.17", "1.0.0-alpha-1.x", "9007199254740991.0.0"]) expect(strictVersion(version), version).toBe(true);
    for (const version of ["v3.0.0", "3.0.0+build", "03.0.0", "3.0", "3.0.0-01", "3.0.0/../../x", "../3.0.0", "3.0.0\\..\\x", "9007199254740992.0.0", "", null, 3]) {
      expect(strictVersion(version), String(version)).toBe(false);
    }
    const bad = (() => {
      try {
        buildMinimal({ members: upstream, source: { ...source, version: "3.0.0/../../escape" } });
      } catch (error) {
        return error;
      }
      return null;
    })();
    expect(bad).toBeInstanceOf(Refusal);
    expect(bad.code).toBe(1);
    expect(bad.message).toMatch(/not a strict semantic version/u);
    const escaping = structuredClone(built.manifest);
    escaping.source.version = escaping.package.version = "3.0.0/../x";
    escaping.tarball.name = "zodiacs-engine-tropical-minimal-3.0.0/../x.tgz";
    expect(manifestProblems(escaping).join("\n")).toMatch(/source\.version is a strict semantic version[\s\S]*tarball is \{ name: zodiacs-engine-tropical-minimal-<version>\.tgz, one path component/u);
    const outside = structuredClone(built.manifest);
    outside.tarball.name = `../${built.tarballName}`;
    expect(manifestProblems(outside)).toEqual(["tarball is { name: zodiacs-engine-tropical-minimal-<version>.tgz, one path component, bytes, sha256 }"]);
  });

  describe("[P2] --verify of a delivered tarball and manifest", () => {
    let good;
    beforeAll(async () => {
      const out = join(temp, "verify", "good");
      expect((await cli(["--archive", ARCHIVE, "--out", out])).code).toBe(0);
      good = { manifest: readFileSync(join(out, "MANIFEST.json"), "utf8"), tarball: readFileSync(join(out, built.tarballName)) };
    }, TIMEOUT);
    /** A copy of the good pair in a directory of its own, with `change` made to its parsed manifest or its tarball; the manifest's path. */
    let copies = 0;
    const copy = (change = () => {}) => {
      const directory = join(temp, "verify", `copy-${(copies += 1)}`);
      mkdirSync(directory, { recursive: true });
      const pair = { manifest: JSON.parse(good.manifest), tarball: Buffer.from(good.tarball), text: null };
      change(pair);
      writeFileSync(join(directory, "MANIFEST.json"), pair.text ?? `${JSON.stringify(pair.manifest, null, 2)}\n`);
      if (pair.tarball) writeFileSync(join(directory, built.tarballName), pair.tarball);
      return join(directory, "MANIFEST.json");
    };
    const problems = (change) => verifyBundle(copy(change)).join("\n");
    const entryOf = (manifest, path) => manifest.files.find((file) => file.path === path);

    it("verifies the pair the command wrote, in this process and from the command line", async () => {
      expect(good.manifest).toBe(built.manifestText);
      const path = copy();
      expect(verifyBundle(path)).toEqual([]);
      const result = await cli(["--verify", path]);
      expect(result.code, result.stderr).toBe(0);
      expect(result.stdout).toContain("verified");
      expect((await cli(["--verify", path, "--out", join(temp, "verify", "x")])).code).toBe(2);
    });

    it("refuses replaced member digests and sizes, a replaced tarball digest or size, and a tarball that was changed", async () => {
      expect(problems(({ manifest }) => (entryOf(manifest, "package/dist/chunk-RMBWKZI2.js").sha256 = "a".repeat(64)))).toMatch(/package\/dist\/chunk-RMBWKZI2\.js has SHA-256 [0-9a-f]{64}, and the manifest says a{64}/u);
      expect(problems(({ manifest }) => (entryOf(manifest, "package/NOTICE").bytes += 1))).toMatch(/package\/NOTICE is \d+ bytes, and the manifest says \d+/u);
      expect(problems(({ manifest }) => (manifest.tarball.sha256 = "b".repeat(64)))).toMatch(/names a tarball of \d+ bytes with SHA-256 b{64}, not the reviewed build/u);
      expect(problems(({ manifest }) => (manifest.tarball.bytes += 1))).toMatch(/names a tarball of \d+ bytes with SHA-256 [0-9a-f]{64}, not the reviewed build/u);
      expect(problems((pair) => (pair.tarball[pair.tarball.length >> 1] ^= 1))).toMatch(/the tarball's SHA-256 is/u);
      expect(problems((pair) => (pair.tarball = null))).toMatch(/cannot read the tarball/u);
      const exitCode = (await cli(["--verify", copy(({ manifest }) => (entryOf(manifest, "package/LICENSE").sha256 = "c".repeat(64)))])).code;
      expect(exitCode).toBe(5);
    });

    it("refuses a missing or extra member, either way round, and a manifest not in its canonical form", () => {
      const extraEntry = { path: "package/dist/zz-extra.js", bytes: 1, sha256: "d".repeat(64), origin: "upstream" };
      expect(problems(({ manifest }) => {
        manifest.files.push(extraEntry);
        manifest.files.sort((a, b) => byBytes(a.path, b.path));
      })).toMatch(/the tarball lacks members the manifest lists: package\/dist\/zz-extra\.js/u);
      expect(problems(({ manifest }) => (manifest.files = manifest.files.filter((file) => file.path !== "package/dist/chunk-RMBWKZI2.js"))))
        .toMatch(/the tarball holds members the manifest does not list: package\/dist\/chunk-RMBWKZI2\.js/u);
      const grown = problems((pair) => {
        const members = readArchive(pair.tarball);
        members.set("package/dist/zz-extra.js", Buffer.from("export {};\n"));
        pair.tarball = gzipStored(writeTar([...members].sort(([a], [b]) => byBytes(a, b)).map(([path, bytes]) => ({ path, bytes }))));
        pair.manifest.tarball.bytes = pair.tarball.length;
        pair.manifest.tarball.sha256 = sha256(pair.tarball);
      });
      // A grown tarball is not the reviewed build: refused on its digest, before it is unpacked (review of 6d410b96).
      expect(grown).toMatch(/not the reviewed build of that archive/u);
      expect(grown).not.toMatch(/holds members|does not unpack/u);
      expect(problems((pair) => (pair.text = `${JSON.stringify(pair.manifest)}\n`))).toMatch(/not in its canonical form/u);
      expect(problems((pair) => (pair.text = "{"))).toMatch(/is not JSON/u);
    });

    it("refuses a data inventory other than the audited one, and an absent-verified claim the tarball does not bear out", () => {
      expect(problems(({ manifest }) => (manifest.dataInventory.retained[0].licence = "Any terms the reader likes"))).toMatch(/the manifest's data inventory is not the audited one/u);
      expect(problems(({ manifest }) => (manifest.c04 = "absent-verified"))).toMatch(/says c04 is absent-verified, which the tarball and C04_FREE_ARCHIVES do not bear out/u);
    });
  });

  it("[P2] refuses a kept file that imports an omitted entry point's file, declaration or JS, naming the path to it", () => {
    const declaration = withMember(upstream, "dist/techniques.d.ts", Buffer.concat([upstream.get("package/dist/techniques.d.ts"), Buffer.from("export type { CalcPosition } from './calc.js';\n")]));
    expect(() => buildMinimal({ members: declaration, source }))
      .toThrow(/-> dist\/techniques\.d\.ts -> dist\/calc\.d\.ts: dist\/calc\.d\.ts is a file of the omitted entry point \.\/calc/u);
    const script = withMember(upstream, "dist/chunk-RMBWKZI2.js", Buffer.concat([Buffer.from('import "./vedic.js";\n'), upstream.get("package/dist/chunk-RMBWKZI2.js")]));
    expect(() => buildMinimal({ members: script, source })).toThrow(/-> dist\/chunk-RMBWKZI2\.js -> dist\/vedic\.js: dist\/vedic\.js is a file of the omitted entry point \.\/vedic/u);
    for (const file of OMITTED_DIST.filter((path) => !path.includes("chunk-") && !path.includes("ayanamsa"))) expect(built.plan.files, file).not.toContain(file);
  });

  it("[P2] binds the exclusion to the audited archive: a star value no probe names, put in a kept file, is refused, and another archive needs its own audit", () => {
    const audit = REVIEWED_ARCHIVES[RECORD.sha256];
    expect(Object.keys(REVIEWED_ARCHIVES)).toEqual([RECORD.sha256, ...["3.1.0-rc.1", "3.1.0-rc.2"].map((version) => CARRIED.find((entry) => entry.version === version).sha256)]);
    const listing = ["LICENSE", ...EXPECTED_DIST].map((path) => `package/${path}`).sort(byBytes).map((path) => `${sha256(upstream.get(path))}  ${path}\n`).join("");
    expect(audit.retained).toEqual({ files: 83, bytes: 785_809, digest: sha256(Buffer.from(listing, "utf8")) });
    expect(audit.omitted).toEqual(built.omittedFiles.map((path) => `package/${path}`));
    // Spica's proper motions, parallax and radial velocity: no probe names them, so the probes alone pass them.
    const motions = "var SPICA = [-42.35, -30.67, 13.06, -3.31];\n";
    expect(forbiddenFindings(new Map([["package/dist/x.js", Buffer.from(motions)]]))).toEqual([]);
    const moved = withMember(upstream, "dist/chunk-SCRO6HWB.js", Buffer.concat([upstream.get("package/dist/chunk-SCRO6HWB.js"), Buffer.from(motions)]));
    expect(() => buildMinimal({ members: moved, source })).toThrow(/the upstream files the profile keeps from zodiacs-engine-3\.0\.0\.tgz are not the audited ones/u);
    const added = withMember(upstream, "dist/zz-unaudited.js", "export const x = 1;\n");
    expect(() => buildMinimal({ members: added, source })).toThrow(/the upstream files the profile leaves out of zodiacs-engine-3\.0\.0\.tgz are not the audited ones/u);
    expect(() => buildMinimal({ members: upstream, source: { ...source, archiveSha256: "ab".repeat(32) } })).toThrow(/has no exclusion audit in REVIEWED_ARCHIVES/u);
    // The probes stay, as a second line, and now name the declinations too.
    for (const value of ["-11.16124494", "7.57548938", "18.15486373"]) {
      expect(forbiddenFindings(new Map([["package/dist/x.js", Buffer.from(`var d = ${value};\n`)]])).map((finding) => finding.what), value).toEqual(["the star values of the star-based ayanamsas"]);
    }
  });

  it("[P2] refuses an export target that is not two strings, even one a path test would coerce", () => {
    const shapes = {
      "array default": { types: "./dist/window.d.ts", default: ["./dist/window.js"] },
      "array types": { types: ["./dist/window.d.ts"], default: "./dist/window.js" },
      "nested condition": { types: "./dist/window.d.ts", default: { default: "./dist/window.js" } },
      "bare string": "./dist/window.js"
    };
    for (const [what, target] of Object.entries(shapes)) {
      const pkg = JSON.parse(text(upstream, "package.json"));
      pkg.exports["./window"] = target;
      const members = withMember(upstream, "package.json", `${JSON.stringify(pkg, null, 2)}\n`);
      expect(() => buildMinimal({ members, source }), what).toThrow(new RegExp(`its export \\./window is ${JSON.stringify(target).replace(/[.*+?^${}()|[\]\\/]/gu, "\\$&")}, not exactly`, "u"));
    }
  });

  it("[P2] follows import() after a spread or rest, and still skips a property named import", () => {
    expect(moduleSpecifiers('type Combined = [...import("./parts.js").Parts];')).toEqual({ static: [], dynamic: ["./parts.js"], problems: [] });
    expect(moduleSpecifiers('function f(...rest) { return [...rest, ...import("./y.js")]; }')).toEqual({ static: [], dynamic: ["./y.js"], problems: [] });
    expect(moduleSpecifiers('a.import("./x.js"); a?.import("./z.js"); a.b.import("./w.js");')).toEqual({ static: [], dynamic: [], problems: [] });
    const pkg = JSON.parse(text(upstream, "package.json"));
    const tuple = withMember(upstream, "dist/time.d.ts", Buffer.concat([upstream.get("package/dist/time.d.ts"), Buffer.from('export type Combined = [...import("./parts.js").Parts];\n')]));
    expect(() => planProfile(tuple, pkg)).toThrow(/dist\/time\.d\.ts -> dist\/parts\.d\.ts: dist\/parts\.d\.ts is not in the archive/u);
    expect(planProfile(withMember(tuple, "dist/parts.d.ts", "export interface Parts { a: number }\n"), pkg).files).toContain("dist/parts.d.ts");
  });

  it("[P2] reports the audited data inventory in the manifest, bound to the bytes, and validates it strictly", () => {
    const { dataInventory } = built.manifest;
    expect(dataInventory.retained.map((item) => item.id)).toEqual([
      "delta-t-table", "delta-t-equation-5-1", "delta-t-uncertainty", "time-scale-tables", "iau-2000b-nutation", "iau-2000-frame-bias-text", "iau-2006-precession", "iau-2006-mean-obliquity", "iers-equinox-complementary-terms",
      "earth-rotation-sidereal-time", "lunar-mean-elements", "tzdb-2026f-zone-histories", "tzdb-2026f-later-transitions", "host-zone-probes",
      "gregorian-adoption", "essential-dignities", "hellenistic-timing-tables", "sect-planet-lists", "planetary-day-rulers", "sky-constants",
      "meeus-sidereal-rate", "jdn-calendar-algorithm", "hellenistic-lots", "solar-year-conventions", "tt-minus-tai", "void-of-course-convention"
    ]);
    expect(dataInventory.omitted.map((item) => item.id)).toEqual(["de440-pack", "minor-body-tables", "ayanamsa-epoch-values", "ayanamsa-star-values", "vedic-dasha-periods", "nakshatra-names", "trimsamsa-divisions",
      "de440-iau2006-frames", "astrometric-reduction-constants", "tdb-tt-series", "sha256-round-constants", "ayanamsa-precession-models", "calc-frame-constants",
      "calc-observer-ellipsoid", "calc-measured-bounds", "vedic-sign-lords-and-kp", "varga-rules", "vedic-motion-rates", "jpl-near-sun-rule"]);
    for (const item of dataInventory.retained) {
      expect(item.status).toBe("retained");
      for (const file of item.files) expect(minimal.has(file), `${item.id}: ${file}`).toBe(true);
    }
    for (const item of dataInventory.omitted) {
      expect(item.status).toBe("excluded");
      for (const file of item.files) expect([minimal.has(file), upstream.has(file)], `${item.id}: ${file}`).toEqual([false, true]);
    }
    // Each dataset where the upstream checks find it, independently of the registry's markers.
    const holds = (path, needle) => upstream.get(path).includes(needle);
    expect(holds("package/dist/chunk-BHJXUY67.js", '"zodiacs-deltat/1"')).toBe(true);
    expect(holds("package/dist/chunk-LTALVVC6.js", "finals2000A.all")).toBe(true);
    expect(holds("package/dist/chunk-CV53HA7R.js", "-172064161,")).toBe(true);
    expect(holds("package/dist/chunk-ETZONQFT.js", "var GREGORIAN_ADOPTION =")).toBe(true);
    expect(SHARDS.every((suffix) => dataInventory.retained.find((item) => item.id === "tzdb-2026f-zone-histories").files.includes(`package/dist/tzdb-2026f-${suffix}.js`))).toBe(true);
    expect(holds("package/dist/de440-pack.js", "Wk9ERVBI") && holds("package/dist/minor-bodies.js", "// src/minor-bodies/pack-data.ts")).toBe(true);
    expect(STAR_RIGHT_ASCENSIONS.every((value) => holds("package/dist/chunk-ID5EAAFY.js", value))).toBe(true);
    expect(["package/dist/calc.js", "package/dist/chunk-VPDIH5FF.js", "package/dist/minor-bodies.js"].every((path) => holds(path, "695700"))).toBe(true);
    for (const item of [...dataInventory.retained, ...dataInventory.omitted]) expect(Object.keys(item)).toEqual(["id", "dataset", "scope", "licence", "status", "files"]);

    const broken = (change) => {
      const copy = structuredClone(built.manifest);
      change(copy.dataInventory, copy);
      return manifestProblems(copy).join("\n");
    };
    expect(broken((inventory) => (inventory.retained[0].status = "excluded"))).toMatch(/dataInventory\.retained\[0\] is/u);
    expect(broken((inventory) => (inventory.omitted[0].files = ["package/dist/index.js"]))).toMatch(/is left out, but files lists package\/dist\/index\.js/u);
    expect(broken((inventory) => (inventory.retained[0].files = ["package/dist/zz.js"]))).toMatch(/which files does not list/u);
    expect(broken((inventory) => inventory.omitted.push({ ...inventory.omitted[0] }))).toMatch(/the id de440-pack appears twice/u);
    expect(broken((inventory) => (inventory.retained[0].scope = "two\nlines"))).toMatch(/dataInventory\.retained\[0\] is/u);
    expect(broken((inventory) => (inventory.retained[0].extra = 1))).toMatch(/dataInventory\.retained\[0\] is/u);
    expect(broken((inventory) => (inventory.retained[1].files = [...inventory.retained[1].files].reverse().concat(["package/LICENSE"])))).toMatch(/dataInventory\.retained\[1\] is/u);
    expect(broken((_, manifest) => delete manifest.dataInventory)).toMatch(/the manifest's keys are/u);
    expect(broken((inventory) => (inventory.retained = 1))).toMatch(/dataInventory is \{ retained, omitted \}/u);
    expect(GENERATED_FILES).toEqual(["package/LICENSING.md", "package/NOTICE", "package/package.json"]);
    expect(broken((_, manifest) => (manifest.files.find((file) => file.path === "package/NOTICE").origin = "upstream"))).toMatch(/package\/NOTICE is "generated" only if the script writes it/u);
  });

  it("[P2] runs when it is invoked through a symbolic link, with usage on no arguments", () => {
    const directory = join(temp, "link");
    mkdirSync(directory);
    const link = join(directory, "pack.mjs");
    symlinkSync(SCRIPT, link);
    const bare = spawnSync(process.execPath, [link], { encoding: "utf8", timeout: TIMEOUT });
    expect(bare.status).toBe(2);
    expect(bare.stderr).toContain("usage: node scripts/pack-tropical-minimal.mjs");
    expect(bare.stderr).toContain("--verify MANIFEST");
    const out = join(directory, "out");
    const ran = spawnSync(process.execPath, [link, "--archive", ARCHIVE, "--out", out], { encoding: "utf8", timeout: TIMEOUT });
    expect(ran.status, ran.stderr).toBe(0);
    expect(readFileSync(join(out, built.tarballName)).equals(built.tarball)).toBe(true);
    const verified = spawnSync(process.execPath, [link, "--verify", join(out, "MANIFEST.json")], { encoding: "utf8", timeout: TIMEOUT });
    expect(verified.status, verified.stderr).toBe(0);
  }, TIMEOUT);

  it("[P3] removes what it wrote when the manifest cannot be written, keeps what was there, and can run again", async () => {
    const failing = (fd, bytes, path) => {
      if (basename(path) === "MANIFEST.json") throw Object.assign(new Error("simulated failure"), { code: "EIO" });
      writeFileSync(fd, bytes);
    };
    const kept = join(temp, "partial", "kept");
    mkdirSync(kept, { recursive: true });
    writeFileSync(join(kept, "keep.txt"), "here before\n");
    const result = await cli(["--archive", ARCHIVE, "--out", kept], { writeTo: failing });
    expect(result.code).toBe(1);
    expect(result.stderr).toMatch(/\(EIO\); removed what this run wrote/u);
    expect(readdirSync(kept)).toEqual(["keep.txt"]);
    const made = join(temp, "partial", "made", "deep");
    expect((await cli(["--archive", ARCHIVE, "--out", made], { writeTo: failing })).code).toBe(1);
    expect(existsSync(join(temp, "partial", "made"))).toBe(false);
    expect((await cli(["--archive", ARCHIVE, "--out", kept])).code).toBe(0);
    expect(readdirSync(kept).sort()).toEqual(["MANIFEST.json", "keep.txt", built.tarballName].sort());
  });

  it("[P3] refuses an output name held by a dangling symbolic link before it writes anything", async () => {
    const out = join(temp, "dangling");
    mkdirSync(out);
    symlinkSync(join(temp, "nowhere"), join(out, "MANIFEST.json"));
    const result = await cli(["--archive", ARCHIVE, "--out", out]);
    expect(result.code).toBe(2);
    expect(result.stderr).toMatch(/MANIFEST\.json exists; write to a new --out directory/u);
    expect(existsSync(join(out, built.tarballName))).toBe(false);
    expect(lstatSync(join(out, "MANIFEST.json")).isSymbolicLink()).toBe(true);
  });
});

describe("review findings of 48e39ffa", () => {
  /** The good pair, written by the command, read back. */
  let pair;
  beforeAll(async () => {
    const out = join(temp, "review2", "good");
    expect((await cli(["--archive", ARCHIVE, "--out", out])).code).toBe(0);
    pair = { manifest: JSON.parse(readFileSync(join(out, "MANIFEST.json"), "utf8")), tarball: readFileSync(join(out, built.tarballName)) };
  }, TIMEOUT);
  let copies = 0;
  /** `manifest` and `tarball` written as a delivered pair in a directory of their own: the manifest's path. */
  const deliver = (manifest, tarball) => {
    const directory = join(temp, "review2", `copy-${(copies += 1)}`);
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, "MANIFEST.json"), `${JSON.stringify(manifest, null, 2)}\n`);
    writeFileSync(join(directory, built.tarballName), tarball);
    return join(directory, "MANIFEST.json");
  };

  it("[P1] pins the reviewed build per archive and refuses a repack with other generated files, even under rewritten digests", () => {
    const audit = REVIEWED_ARCHIVES[RECORD.sha256];
    expect(audit.expectedTarballSha256).toBe(GOLDEN_TARBALL_SHA256);
    expect(audit.expectedCommit).toBe(RECORD.sourceCommit);
    // An empty NOTICE and another astronomy-engine, repacked, with every digest and size in the manifest rewritten to match.
    const members = readArchive(pair.tarball);
    members.set("package/NOTICE", Buffer.alloc(0));
    const inner = JSON.parse(members.get("package/package.json").toString("utf8"));
    inner.dependencies = { "astronomy-engine": "2.1.20" };
    members.set("package/package.json", Buffer.from(`${JSON.stringify(inner, null, 2)}\n`));
    const repacked = gzipStored(writeTar([...members].map(([path, bytes]) => ({ path, bytes }))));
    const manifest = structuredClone(pair.manifest);
    for (const file of manifest.files) {
      file.bytes = members.get(file.path).length;
      file.sha256 = sha256(members.get(file.path));
    }
    manifest.tarball.bytes = repacked.length;
    manifest.tarball.sha256 = sha256(repacked);
    expect(manifestProblems(manifest)).toEqual([]);
    const problems = verifyBundle(deliver(manifest, repacked));
    expect(problems).toEqual([`the manifest names a tarball of ${repacked.length} bytes with SHA-256 ${sha256(repacked)}, not the reviewed build of that archive, ${GOLDEN_TARBALL_BYTES} bytes with SHA-256 ${GOLDEN_TARBALL_SHA256}`]);
    // And the build itself refuses to produce anything but the reviewed tarball: here another archive name changes the preambles.
    expect(() => buildMinimal({ members: upstream, source: { ...source, archiveFile: "renamed.tgz" } }))
      .toThrow(new RegExp(`the package built from renamed\\.tgz \\(SHA-256 [0-9a-f]{64}\\) is not the reviewed build, ${GOLDEN_TARBALL_SHA256}`, "u"));
  });

  it("[P2] binds the manifest's source commit to the archive's record, in --verify and in the build", () => {
    const manifest = structuredClone(pair.manifest);
    manifest.source.commit = "f".repeat(40);
    expect(verifyBundle(deliver(manifest, pair.tarball))).toEqual([
      `the manifest's source.commit ${"f".repeat(40)} is not the commit artifacts/archives.json records for that archive, ${RECORD.sourceCommit}`
    ]);
    const refusal = (() => {
      try {
        buildMinimal({ members: upstream, source: { ...source, commit: "f".repeat(40) } });
      } catch (error) {
        return error;
      }
      return null;
    })();
    expect(refusal).toBeInstanceOf(Refusal);
    expect(refusal.code).toBe(1);
    expect(refusal.message).toContain(`is not the commit the audit of 3.0.0 records for zodiacs-engine-3.0.0.tgz, ${RECORD.sourceCommit}`);
  });

  it("[P2] reports the Hellenistic timing tables that dist/timing.js and its rulers chunk keep", () => {
    const timing = built.manifest.dataInventory.retained.find((item) => item.id === "hellenistic-timing-tables");
    expect(timing).toMatchObject({ dataset: "Hellenistic timing tables", status: "retained", files: ["package/dist/chunk-A3U2ZS2W.js", "package/dist/timing.d.ts", "package/dist/timing.js"] });
    expect(timing.scope).toMatch(/FIRDARIA_YEARS[\s\S]*VALENS_MINOR_YEARS/u);
    expect(timing.licence).toContain("docs/timing-hellenistic.md");
    expect(timing.licence).toContain("Timing and Vedic values");
    for (const name of ["var FIRDARIA_YEARS =", "var DAY_SEQUENCE =", "var NIGHT_SEQUENCES =", "var VALENS_MINOR_YEARS ="]) expect(text(minimal, "dist/timing.js"), name).toContain(name);
    for (const name of ["var TRADITIONAL_RULERS =", "var CHALDEAN_ORDER ="]) expect(text(minimal, "dist/chunk-A3U2ZS2W.js"), name).toContain(name);
    expect(text(upstream, "LICENSING.md")).toContain("`@zodiacs/engine/timing` and `@zodiacs/engine/vedic` carry the period\nlengths, rulers and sequences of the techniques they implement, from the\nclassical texts that `docs/timing-hellenistic.md` and `docs/vedic.md` cite.");
    expect(built.plan.files).toEqual(expect.arrayContaining(["dist/timing.js", "dist/chunk-A3U2ZS2W.js"]));
  });

  it("[P2] removes a file it created and wrote in part when the write fails, and the manifest's too, so a retry can run", async () => {
    const out = join(temp, "review2", "partial");
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, "keep.txt"), "here before\n");
    const created = [];
    /** Writes half of `target`'s bytes, then fails as a full disk would. */
    const halfThenFull = (target) => (fd, bytes, path) => {
      created.push([basename(path), lstatSync(path).isFile()]);
      if (basename(path) !== target) return writeFileSync(fd, bytes);
      writeFileSync(fd, Buffer.from(bytes).subarray(0, Buffer.byteLength(bytes) >> 1));
      throw Object.assign(new Error("simulated full disk"), { code: "ENOSPC" });
    };
    for (const target of [built.tarballName, "MANIFEST.json"]) {
      const result = await cli(["--archive", ARCHIVE, "--out", out], { writeTo: halfThenFull(target) });
      expect(result.code, target).toBe(1);
      expect(result.stderr).toMatch(/\(ENOSPC\); removed what this run wrote/u);
      expect(readdirSync(out), target).toEqual(["keep.txt"]);
    }
    // Each file existed, created by the exclusive open, when its write began.
    expect(created).toEqual([[built.tarballName, true], [built.tarballName, true], ["MANIFEST.json", true]]);
    expect((await cli(["--archive", ARCHIVE, "--out", out])).code).toBe(0);
    expect(readFileSync(join(out, built.tarballName)).equals(built.tarball)).toBe(true);
  });

  it("[P3] keeps a backslash at the start of a directory --out has yet to create as part of its name", async () => {
    const backslash = String.fromCharCode(92);
    const out = join(temp, "review2", `${backslash}new`, `${backslash}deeper`);
    const result = await cli(["--archive", ARCHIVE, "--out", out]);
    expect(result.code, result.stderr).toBe(0);
    expect(readFileSync(join(out, built.tarballName)).equals(built.tarball)).toBe(true);
    if (process.platform === "win32") {
      // On Windows a backslash is a separator, so the native components are "new" and "deeper" (review of 6d410b96).
      expect(readdirSync(join(temp, "review2")).filter((name) => name.endsWith("new"))).toEqual(["new"]);
      expect(readdirSync(join(temp, "review2", "new"))).toEqual(["deeper"]);
    } else {
      // On POSIX it is a character of the name.
      expect(readdirSync(join(temp, "review2")).filter((name) => name.endsWith("new"))).toEqual([`${backslash}new`]);
      expect(readdirSync(join(temp, "review2", `${backslash}new`))).toEqual([`${backslash}deeper`]);
    }
  });

  it("[P3] ends a // comment at LINE SEPARATOR and PARAGRAPH SEPARATOR, so the import after one is followed", () => {
    for (const code of [0x2028, 0x2029]) {
      const end = String.fromCharCode(code);
      expect(moduleSpecifiers(`// a note${end}import "./after.js";`), code.toString(16)).toEqual({ static: ["./after.js"], dynamic: [], problems: [] });
      expect(moduleSpecifiers(`var r = /a${end}b/;`).problems.join(), code.toString(16)).toMatch(/unterminated regular expression/u);
      const planted = withMember(upstream, "dist/chunk-RMBWKZI2.js", Buffer.concat([upstream.get("package/dist/chunk-RMBWKZI2.js"), Buffer.from(`// planted${end}import "./zz-after.js";\n`)]));
      expect(() => planProfile(planted, JSON.parse(text(upstream, "package.json"))), code.toString(16))
        .toThrow(/dist\/chunk-RMBWKZI2\.js -> dist\/zz-after\.js: dist\/zz-after\.js is not in the archive/u);
    }
    // In a string a separator is a character, as ECMAScript 2019 allows.
    expect(moduleSpecifiers(`var s = "a${String.fromCharCode(0x2028)}b"; import "./x.js";`)).toEqual({ static: ["./x.js"], dynamic: [], problems: [] });
  });
});

describe("review findings of 6d410b96", () => {
  let pair;
  beforeAll(async () => {
    const out = join(temp, "review3", "good");
    expect((await cli(["--archive", ARCHIVE, "--out", out])).code).toBe(0);
    pair = { manifest: JSON.parse(readFileSync(join(out, "MANIFEST.json"), "utf8")), tarball: readFileSync(join(out, built.tarballName)) };
  }, TIMEOUT);
  let copies = 0;
  /** `manifest` and `tarball` (none for null) written as a delivered pair in a directory of their own: the manifest's path. */
  const deliver = (manifest, tarball) => {
    const directory = join(temp, "review3", `copy-${(copies += 1)}`);
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, "MANIFEST.json"), `${JSON.stringify(manifest, null, 2)}\n`);
    if (tarball) writeFileSync(join(directory, built.tarballName), tarball);
    return join(directory, "MANIFEST.json");
  };
  const withTag = (tag) => {
    const manifest = structuredClone(pair.manifest);
    manifest.source.tag = tag;
    return manifest;
  };

  it("[P2] accepts only the audited tag, a valid tag name, in --verify and in the build", () => {
    expect(REVIEWED_ARCHIVES[RECORD.sha256].expectedTag).toBe("v3.0.0");
    expect(verifyBundle(deliver(withTag("v3.0.0"), pair.tarball))).toEqual([]);
    expect(verifyBundle(deliver(withTag("v2.1.0"), pair.tarball))).toEqual([
      "the manifest's source.tag v2.1.0 is not the tag the audit names for that archive, v3.0.0 (--verify does not read git, so it accepts no other)"
    ]);
    for (const tag of ["-v3.0.0", "v3..0", "v3.0.0.lock", "v3.0.0/", ""]) {
      expect(validTagName(tag), tag).toBe(false);
      expect(manifestProblems(withTag(tag)), tag).toContain("source.tag is null or a tag name --tag accepts");
    }
    expect(validTagName("v3.0.0")).toBe(true);
    const refusal = (() => {
      try {
        buildMinimal({ members: upstream, source: { ...source, tag: "v2.1.0" } });
      } catch (error) {
        return error;
      }
      return null;
    })();
    expect(refusal).toBeInstanceOf(Refusal);
    expect(refusal.code).toBe(1);
    expect(refusal.message).toContain("the tag v2.1.0 is not the tag the audit of 3.0.0 names for zodiacs-engine-3.0.0.tgz, v3.0.0");
  });

  it("[P2] refuses a delivery that is not the reviewed build before decompressing it, and an unaudited one before reading it", () => {
    // Bytes that are not gzip at all, under a manifest rewritten to match them: refused from the manifest, never read.
    const junk = Buffer.from("not gzip, and never inflated\n");
    const rewritten = structuredClone(pair.manifest);
    rewritten.tarball.bytes = junk.length;
    rewritten.tarball.sha256 = sha256(junk);
    expect(verifyBundle(deliver(rewritten, junk))).toEqual([`the manifest names a tarball of ${junk.length} bytes with SHA-256 ${sha256(junk)}, not the reviewed build of that archive, ${GOLDEN_TARBALL_BYTES} bytes with SHA-256 ${GOLDEN_TARBALL_SHA256}`]);
    // Junk of the reviewed size under the reviewed manifest: refused on its digest, never inflated.
    const sized = Buffer.alloc(GOLDEN_TARBALL_BYTES, 0x6e);
    expect(verifyBundle(deliver(pair.manifest, sized))).toEqual([
      `the tarball's SHA-256 is ${sha256(sized)}, not the reviewed build's ${GOLDEN_TARBALL_SHA256} that the manifest names: its generated files or its upstream files differ`
    ]);
    // A size other than the reviewed build's is refused from the file's size alone.
    expect(verifyBundle(deliver(pair.manifest, Buffer.concat([pair.tarball, Buffer.alloc(512)])))).toEqual([
      `the tarball is ${pair.tarball.length + 512} bytes, not the ${GOLDEN_TARBALL_BYTES} of the reviewed build the manifest names; it is not read`
    ]);
    // A source archive with no audit: refused before the tarball, which is not even there, is looked for.
    const unaudited = structuredClone(pair.manifest);
    unaudited.source.archiveSha256 = "ab".repeat(32);
    expect(verifyBundle(deliver(unaudited, null))).toEqual([`the manifest's source archive (SHA-256 ${"ab".repeat(32)}) has no exclusion audit in REVIEWED_ARCHIVES`]);
  });

  it("[P2] reports the day rulers kept in dist/sky.js, the dasha periods left out with dist/vedic.js, and the causes of transitions from 1970", () => {
    const { retained, omitted } = built.manifest.dataInventory;
    const rulers = retained.find((item) => item.id === "planetary-day-rulers");
    expect(rulers).toMatchObject({ status: "retained", files: ["package/dist/sky.d.ts", "package/dist/sky.js"] });
    expect(rulers.scope).toContain("PLANETARY_DAY_RULERS");
    expect(rulers.licence).toMatch(/Chaucer[\s\S]*Cassius Dio's Roman History 37\.18-19/u);
    expect(text(minimal, "dist/sky.js")).toContain("var PLANETARY_DAY_RULERS =");
    expect(text(upstream, "LICENSING.md")).toContain("Its planetary hours follow Chaucer's *Treatise on the Astrolabe* (c. 1391)\nand, for the rulers of the days, Cassius Dio's *Roman History* 37.18-19,");
    const dashas = omitted.find((item) => item.id === "vedic-dasha-periods");
    expect(dashas).toMatchObject({ status: "excluded", files: ["package/dist/vedic.d.ts", "package/dist/vedic.js"] });
    expect(dashas.scope).toMatch(/VIMSHOTTARI_YEARS, ASHTOTTARI_YEARS/u);
    for (const name of ["var VIMSHOTTARI_YEARS =", "var ASHTOTTARI_YEARS ="]) expect(text(upstream, "dist/vedic.js"), name).toContain(name);
    expect(minimal.has("package/dist/vedic.js")).toBe(false);
    const later = retained.find((item) => item.id === "tzdb-2026f-later-transitions");
    expect(later).toMatchObject({ status: "retained", files: ["package/dist/chunk-ETZONQFT.js"] });
    expect(later.scope).toContain("from 1970");
    expect(text(minimal, "dist/chunk-ETZONQFT.js")).toContain("var LATER_CAUSES =");
    expect(text(minimal, "dist/chunk-ETZONQFT.js")).toContain('var CAUSES = { d: "dst", l: "legal-change", x: "date-line" };');
    // Each marker is checked against the bytes: a dasha table gone from the omitted file, or the causes from the kept chunk, is refused.
    const noAshtottari = withMember(upstream, "dist/vedic.js", text(upstream, "dist/vedic.js").replace("var ASHTOTTARI_YEARS =", "var ASHTOTTARI_RENAMED ="));
    expect(() => buildMinimal({ members: noAshtottari, source })).toThrow(/package\/dist\/vedic\.js of the archive should hold the excluded dataset vedic-dasha-periods \("var ASHTOTTARI_YEARS ="\)/u);
    const noCauses = withMember(upstream, "dist/chunk-ETZONQFT.js", text(upstream, "dist/chunk-ETZONQFT.js").replace("var LATER_CAUSES =", "var LATER_RENAMED ="));
    expect(() => buildMinimal({ members: noCauses, source, reviewedArchives: auditedFor(noCauses) }))
      .toThrow(/package\/dist\/chunk-ETZONQFT\.js should hold the retained dataset tzdb-2026f-later-transitions \("var LATER_CAUSES ="\)/u);
  });

  it("[P2] reads every ECMAScript white space between import and its specifier, so the import is followed", () => {
    for (const code of [0x2003, 0x3000, 0x1680, 0x00a0, 0xfeff, 0x202f, 0x205f, 0x2000, 0x200a]) {
      const ws = String.fromCharCode(code);
      expect(moduleSpecifiers(`import${ws}"./dep.js";`), code.toString(16)).toEqual({ static: ["./dep.js"], dynamic: [], problems: [] });
      expect(moduleSpecifiers(`export${ws}*${ws}from${ws}"./re.js";`), code.toString(16)).toEqual({ static: ["./re.js"], dynamic: [], problems: [] });
    }
    const emSpace = String.fromCharCode(0x2003);
    const planted = withMember(upstream, "dist/chunk-RMBWKZI2.js", Buffer.concat([upstream.get("package/dist/chunk-RMBWKZI2.js"), Buffer.from(`import${emSpace}"./zz-dep.js";\n`)]));
    expect(() => planProfile(planted, JSON.parse(text(upstream, "package.json")))).toThrow(/dist\/chunk-RMBWKZI2\.js -> dist\/zz-dep\.js: dist\/zz-dep\.js is not in the archive/u);
    // A name may still hold a letter outside ASCII.
    expect(moduleSpecifiers(`const caf${String.fromCharCode(0xe9)} = 1; import "./x.js";`)).toEqual({ static: ["./x.js"], dynamic: [], problems: [] });
  });

  it("[P3] takes a file directly in a volume root as directly in it, by path components", () => {
    const bs = String.fromCharCode(92);
    expect(directlyIn(`D:${bs}`, `D:${bs}zodiacs-engine-tropical-minimal-3.0.0.tgz`, win32)).toBe(true);
    expect(directlyIn(`D:${bs}`, `D:${bs}MANIFEST.json`, win32)).toBe(true);
    expect(directlyIn(`D:${bs}out`, `D:${bs}out${bs}MANIFEST.json`, win32)).toBe(true);
    expect(directlyIn(`D:${bs}out`, `D:${bs}out${bs}sub${bs}MANIFEST.json`, win32)).toBe(false);
    expect(directlyIn("/", "/MANIFEST.json", posix)).toBe(true);
    expect(directlyIn("/out", "/out/MANIFEST.json", posix)).toBe(true);
    expect(directlyIn("/out", "/out/sub/MANIFEST.json", posix)).toBe(false);
    expect(directlyIn("/out", "/other/MANIFEST.json", posix)).toBe(false);
    expect(directlyIn("/out", "/out", posix)).toBe(false);
  });

  it("[P3] returns exit 1 with a refusal, not an exception, when the output directory cannot be created", async () => {
    const file = join(temp, "review3", "a-file");
    writeFileSync(file, "a file, not a directory\n");
    const out = join(file, "out");
    const result = await cli(["--archive", ARCHIVE, "--out", out]);
    expect(result.code).toBe(1);
    expect(result.stderr).toMatch(/cannot create the output directory .*a-file.out \(ENOTDIR\)/u);
    const child = spawnScript(["--archive", ARCHIVE, "--out", out]);
    expect(child.status).toBe(1);
    expect(child.stderr).toMatch(/^pack-tropical-minimal: cannot create the output directory/u);
    expect(child.stderr).not.toMatch(/\n\s+at /u);
    expect(readFileSync(file, "utf8")).toBe("a file, not a directory\n");
  }, TIMEOUT);
});

describe("review findings of 6a53cb01", () => {
  let pair;
  beforeAll(async () => {
    const out = join(temp, "review4", "good");
    expect((await cli(["--archive", ARCHIVE, "--out", out])).code).toBe(0);
    pair = { manifest: JSON.parse(readFileSync(join(out, "MANIFEST.json"), "utf8")), tarball: readFileSync(join(out, built.tarballName)) };
  }, TIMEOUT);
  let copies = 0;
  const directoryFor = () => {
    const directory = join(temp, "review4", `copy-${(copies += 1)}`);
    mkdirSync(directory, { recursive: true });
    return directory;
  };

  it("[P2] bounds what --verify reads: a manifest over its limit, and a tarball of any size but the reviewed build's, are refused unread", () => {
    expect(REVIEWED_ARCHIVES[RECORD.sha256].expectedTarballBytes).toBe(GOLDEN_TARBALL_BYTES);
    // A manifest of more than a mebibyte (sparse), never read or parsed.
    const big = join(directoryFor(), "MANIFEST.json");
    writeFileSync(big, "");
    truncateSync(big, MANIFEST_LIMIT + 1);
    expect(verifyBundle(big)).toEqual([`the manifest ${big} is ${MANIFEST_LIMIT + 1} bytes, over the ${MANIFEST_LIMIT} bytes a manifest may have; it is not read`]);
    // A pair that agrees on a size past the reviewed build's: the manifest is refused before the file is looked at.
    const huge = GOLDEN_TARBALL_BYTES + 1;
    const agreeing = structuredClone(pair.manifest);
    agreeing.tarball.bytes = huge;
    const directory = directoryFor();
    writeFileSync(join(directory, "MANIFEST.json"), `${JSON.stringify(agreeing, null, 2)}\n`);
    writeFileSync(join(directory, built.tarballName), Buffer.alloc(huge));
    expect(verifyBundle(join(directory, "MANIFEST.json"))).toEqual([
      `the manifest names a tarball of ${huge} bytes with SHA-256 ${GOLDEN_TARBALL_SHA256}, not the reviewed build of that archive, ${GOLDEN_TARBALL_BYTES} bytes with SHA-256 ${GOLDEN_TARBALL_SHA256}`
    ]);
    // The reviewed manifest beside a file one byte too large: refused from its size, never read.
    writeFileSync(join(directory, "MANIFEST.json"), `${JSON.stringify(pair.manifest, null, 2)}\n`);
    expect(verifyBundle(join(directory, "MANIFEST.json"))).toEqual([`the tarball is ${huge} bytes, not the ${GOLDEN_TARBALL_BYTES} of the reviewed build the manifest names; it is not read`]);
  });

  it("[P2] reports the IERS table 5.2e terms the nutation chunk keeps beside the NOVAS series, checked against the chunk", () => {
    const iers = built.manifest.dataInventory.retained.find((item) => item.id === "iers-equinox-complementary-terms");
    expect(iers).toMatchObject({ status: "retained", files: ["package/LICENSING.md", "package/NOTICE", "package/dist/chunk-CV53HA7R.js", "package/dist/time.d.ts"] });
    expect(iers.scope).toMatch(/2640\.96 microarcseconds sin\(Omega\) and 63\.52 microarcseconds sin\(2 Omega\)/u);
    expect(iers.licence).toContain("IERS Conventions (2010), table 5.2e");
    for (const term of ["264096e-8 * Math.sin(om)", "6352e-8 * Math.sin(2 * om)"]) expect(text(minimal, "dist/chunk-CV53HA7R.js"), term).toContain(term);
    const micro = String.fromCharCode(0xb5);
    expect(text(upstream, "LICENSING.md")).toContain(`2640.96 ${micro}as sin`);
    expect(text(upstream, "LICENSING.md")).toContain("table 5.2e, publish them");
    const without = withMember(upstream, "dist/chunk-CV53HA7R.js", text(upstream, "dist/chunk-CV53HA7R.js").replace("6352e-8 * Math.sin(2 * om)", "0 * Math.sin(2 * om)"));
    expect(() => buildMinimal({ members: without, source, reviewedArchives: auditedFor(without) }))
      .toThrow(/chunk-CV53HA7R\.js should hold the retained dataset iers-equinox-complementary-terms \("6352e-8 \* Math\.sin\(2 \* om\)"\)/u);
  });

  it("[P3] reports Yogini with the other two dasha systems left out with dist/vedic.js", () => {
    const dashas = built.manifest.dataInventory.omitted.find((item) => item.id === "vedic-dasha-periods");
    expect(dashas.dataset).toBe("Vimshottari, Ashtottari and Yogini dasha periods");
    expect(dashas.scope).toContain("(VIMSHOTTARI_YEARS, ASHTOTTARI_YEARS, YOGINIS)");
    expect(text(upstream, "dist/vedic.js")).toContain("var YOGINIS =");
    const without = withMember(upstream, "dist/vedic.js", text(upstream, "dist/vedic.js").replace("var YOGINIS =", "var YOGINIS_RENAMED ="));
    expect(() => buildMinimal({ members: without, source })).toThrow(/vedic\.js of the archive should hold the excluded dataset vedic-dasha-periods \("var YOGINIS ="\)/u);
  });

  it("[P3] keeps --out out of a checkout whose name ends in a backslash, by path components", () => {
    const bs = String.fromCharCode(92);
    const parent = join(temp, "review4", "checkouts");
    const root = join(parent, process.platform === "win32" ? "ck" : `ck${bs}`);
    mkdirSync(root, { recursive: true });
    for (const inside of [root, join(root, "out"), join(root, "a", "b")]) {
      expect(() => outputDirectory(inside, { root }), inside).toThrow(/is inside the checkout/u);
    }
    for (const outside of [join(parent, "ck2"), join(parent, `..ck`), parent]) expect(outputDirectory(outside, { root }), outside).toBe(outside);
    if (process.platform !== "win32") expect(outputDirectory(join(parent, "ck", "out"), { root })).toBe(join(parent, "ck", "out"));
  });

  it("[P3] uses an existing output directory as it is, never calling mkdir on it, as on a volume root", async () => {
    const calls = [];
    const refusing = (path) => {
      calls.push(path);
      throw Object.assign(new Error("simulated: a volume root cannot be created"), { code: "EPERM" });
    };
    const existing = directoryFor();
    const written = await cli(["--archive", ARCHIVE, "--out", existing], { mkdir: refusing });
    expect(written.code, written.stderr).toBe(0);
    expect(calls).toEqual([]);
    expect(readFileSync(join(existing, built.tarballName)).equals(built.tarball)).toBe(true);
    const missing = join(temp, "review4", "missing");
    const refused = await cli(["--archive", ARCHIVE, "--out", missing], { mkdir: refusing });
    expect(refused.code).toBe(1);
    expect(refused.stderr).toContain(`cannot create the output directory ${missing} (EPERM)`);
    expect(calls).toEqual([missing]);
    const file = join(temp, "review4", "a-file");
    writeFileSync(file, "not a directory\n");
    const notDirectory = await cli(["--archive", ARCHIVE, "--out", file]);
    expect(notDirectory.code).toBe(1);
    expect(notDirectory.stderr).toContain(`the output directory ${file} is not a directory`);
  });
});

describe("review findings of 0eda1c1c", () => {
  let pair;
  beforeAll(async () => {
    const out = join(temp, "review5", "good");
    expect((await cli(["--archive", ARCHIVE, "--out", out])).code).toBe(0);
    pair = { manifest: readFileSync(join(out, "MANIFEST.json"), "utf8"), tarball: readFileSync(join(out, built.tarballName)) };
  }, TIMEOUT);
  let copies = 0;
  const directoryFor = () => {
    const directory = join(temp, "review5", `copy-${(copies += 1)}`);
    mkdirSync(directory, { recursive: true });
    return directory;
  };
  /** A path that is not a regular file and would block a plain read: a FIFO where the platform has them, and a directory. */
  const nonRegular = (directory, name) => {
    const path = join(directory, name);
    if (process.platform === "win32") mkdirSync(path);
    else execFileSync("mkfifo", [path]);
    return path;
  };

  it("[P2] opens each --verify input once, refuses what is not a regular file without blocking, and reads no more than its limit", () => {
    const fifoManifest = nonRegular(directoryFor(), "MANIFEST.json");
    expect(verifyBundle(fifoManifest)).toEqual([`the manifest ${fifoManifest} is not a regular file; it is not read`]);
    const directory = directoryFor();
    writeFileSync(join(directory, "MANIFEST.json"), pair.manifest);
    const fifoTarball = nonRegular(directory, built.tarballName);
    expect(verifyBundle(join(directory, "MANIFEST.json"))).toEqual([`the tarball ${fifoTarball} is not a regular file; it is not read`]);
    const folder = directoryFor();
    expect(verifyBundle(folder)).toEqual([`the manifest ${folder} is not a regular file; it is not read`]);
    // The reader itself: the limit holds on what is read, and the bytes come from the one descriptor.
    const small = join(directoryFor(), "ten.bin");
    writeFileSync(small, Buffer.alloc(10, 0x61));
    expect(() => readRegularFileBounded(small, 9, { label: "the file" })).toThrow(/the file .*ten\.bin is 10 bytes, over the 9 it may have; it is not read/u);
    expect(readRegularFileBounded(small, 10).bytes.equals(Buffer.alloc(10, 0x61))).toBe(true);
    expect(() => readRegularFileBounded(join(directoryFor(), "absent"), 10, { label: "the file" })).toThrow(/cannot read the file .*absent \(ENOENT\)/u);
  });

  it("[P2] reads an --archive only after the committed registry, and only a file of a carried archive's size, from one descriptor", async () => {
    const directory = directoryFor();
    // One byte past the largest carried archive: no carried size, so refused before it is read.
    const largest = Math.max(...CARRIED.map((item) => item.bytes));
    const huge = join(directory, "huge.tgz");
    writeFileSync(huge, Buffer.alloc(largest + 1));
    const sized = await cli(["--archive", huge, "--out", join(directory, "out")]);
    expect(sized.code).toBe(1);
    expect(sized.stderr).toContain(`${huge} is ${largest + 1} bytes, the size of no archive artifacts/archives.json at HEAD carries; it is not read`);
    const fifo = nonRegular(directory, "fifo.tgz");
    const blocked = await cli(["--archive", fifo, "--out", join(directory, "out")]);
    expect(blocked.code).toBe(1);
    expect(blocked.stderr).toContain(`the archive ${fifo} is not a regular file; it is not read`);
    expect(existsSync(join(directory, "out"))).toBe(false);
  }, TIMEOUT);

  it("[P2] reports the IAU 2006 precession and mean-obliquity polynomials the package keeps, checked against their files", () => {
    const { retained } = built.manifest.dataInventory;
    const precession = retained.find((item) => item.id === "iau-2006-precession");
    expect(precession).toMatchObject({ status: "retained", files: ["package/dist/chunk-EEW7746S.js"] });
    expect(precession.scope).toContain("5038.481507");
    expect(precession.licence).toContain("Capitaine, Wallace and Chapront 2003 (A&A 412, 567-586), adopted by IAU 2006 Resolution B1");
    expect(text(minimal, "dist/chunk-EEW7746S.js")).toContain("5038.481507) * t");
    const obliquity = retained.find((item) => item.id === "iau-2006-mean-obliquity");
    expect(obliquity).toMatchObject({ status: "retained", files: ["package/LICENSING.md", "package/NOTICE", "package/dist/chunk-SCRO6HWB.js", "package/dist/receipt.js"] });
    for (const file of ["dist/chunk-SCRO6HWB.js", "dist/receipt.js"]) expect(text(minimal, file), file).toContain("84381.406 - 46.836769 * t");
    expect(text(upstream, "NOTICE")).toContain("84381.406\", from");
    const without = withMember(upstream, "dist/receipt.js", text(upstream, "dist/receipt.js").replace("84381.406 - 46.836769 * t", "84381.406 - 46.84 * t"));
    expect(() => buildMinimal({ members: without, source, reviewedArchives: auditedFor(without) }))
      .toThrow(/package\/dist\/receipt\.js should hold the retained dataset iau-2006-mean-obliquity/u);
  });

  it("[P3] names a file a failed write left behind instead of saying it removed it, and ignores only ENOENT", async () => {
    const failing = (fd, bytes, path) => {
      if (basename(path) === "MANIFEST.json") throw Object.assign(new Error("simulated failure"), { code: "EIO" });
      writeFileSync(fd, bytes);
    };
    const out = directoryFor();
    const stuck = await cli(["--archive", ARCHIVE, "--out", out], {
      writeTo: failing,
      unlink: () => {
        throw Object.assign(new Error("simulated read-only file system"), { code: "EROFS" });
      }
    });
    expect(stuck.code).toBe(1);
    // Both files were created by their exclusive opens (the manifest's write is what failed), and both are named.
    expect(stuck.stderr).toContain(`could not remove ${join(out, "MANIFEST.json")} (EROFS) and ${join(out, built.tarballName)} (EROFS), which this run wrote: remove them before a new run`);
    expect(stuck.stderr).not.toContain("removed what this run wrote");
    expect(readdirSync(out).sort()).toEqual(["MANIFEST.json", built.tarballName].sort());
    for (const name of readdirSync(out)) rmSync(join(out, name));
    const gone = await cli(["--archive", ARCHIVE, "--out", out], {
      writeTo: failing,
      unlink: (path) => {
        rmSync(path);
        throw Object.assign(new Error("already gone"), { code: "ENOENT" });
      }
    });
    expect(gone.code).toBe(1);
    expect(gone.stderr).toContain("removed what this run wrote");
    expect(readdirSync(out)).toEqual([]);
  });
});

describe("review findings of 1808e65d", () => {
  it("[P2] reports the Delta T band before 1956 and the sidereal-time constants, and the declaration files that state audited values", () => {
    const { retained } = built.manifest.dataInventory;
    const band = retained.find((item) => item.id === "delta-t-uncertainty");
    expect(band).toMatchObject({ status: "retained", files: ["package/dist/chunk-BHJXUY67.js"] });
    expect(text(minimal, "dist/chunk-BHJXUY67.js")).toContain("var SIG = [");
    const recorded = execFileSync("git", ["-C", ROOT, "show", `${RECORD.sourceCommit}:src/deltat.ts`]).toString("utf8");
    expect(recorded).toContain("// \u03c3 before 1956 in seconds");
    const sidereal = retained.find((item) => item.id === "earth-rotation-sidereal-time");
    expect(sidereal).toMatchObject({ status: "retained", files: ["package/dist/chunk-U2TDDX6E.js"] });
    for (const value of ["0.779057273264 + 0.00273781191135448 * time.ut", "4612.156534"]) expect(text(minimal, "dist/chunk-U2TDDX6E.js"), value).toContain(value);
    const sky = retained.find((item) => item.id === "sky-constants");
    expect(sky.files).toEqual(["package/LICENSING.md", "package/NOTICE", "package/dist/sky.d.ts", "package/dist/sky.js"]);
    for (const value of ["declare const STANDARD_REFRACTION_ARCMIN = 34;", "Sun: 696000;", "Moon: 1737.4;"]) expect(text(minimal, "dist/sky.d.ts"), value).toContain(value);
    for (const value of ["2640.96", "63.52"]) expect(text(minimal, "dist/time.d.ts"), value).toContain(value);
    // Each declaration marker is checked against the bytes.
    const noRadius = withMember(upstream, "dist/sky.d.ts", text(upstream, "dist/sky.d.ts").replace("Moon: 1737.4;", "Moon: 1737;"));
    expect(() => buildMinimal({ members: noRadius, source, reviewedArchives: auditedFor(noRadius) }))
      .toThrow(/package\/dist\/sky\.d\.ts should hold the retained dataset sky-constants \("Moon: 1737\.4;"\)/u);
    const noSig = withMember(upstream, "dist/chunk-BHJXUY67.js", text(upstream, "dist/chunk-BHJXUY67.js").replace("var SIG = [", "var SIGMA = ["));
    expect(() => buildMinimal({ members: noSig, source, reviewedArchives: auditedFor(noSig) })).toThrow(/should hold the retained dataset delta-t-uncertainty/u);
  });
});

describe("review findings of a524961b", () => {
  it("[P2] reports the lunar mean elements and the IERS formal errors the package keeps, and the full rate of the Earth's rotation", () => {
    const { retained } = built.manifest.dataInventory;
    const lunar = retained.find((item) => item.id === "lunar-mean-elements");
    expect(lunar).toMatchObject({ status: "retained", files: ["package/dist/chunk-U2TDDX6E.js", "package/dist/index.d.ts"] });
    expect(lunar.scope).toMatch(/Simon et al\. 1994[\s\S]*5\.1453964[\s\S]*403503\.2419/u);
    expect(lunar.licence).toContain("not the excluded DE440 pack");
    for (const value of ["485868.249036 + t *", "var MEAN_LUNAR_INCLINATION = 5.1453964;", "var EARTH_MOON_GM = 403503.2419;"]) expect(text(minimal, "dist/chunk-U2TDDX6E.js"), value).toContain(value);
    expect(text(minimal, "dist/index.d.ts")).toContain("declare const MEAN_LUNAR_INCLINATION = 5.1453964;");
    const scales = retained.find((item) => item.id === "time-scale-tables");
    expect(scales.scope).toMatch(/earlyError, the largest of C04's formal errors over those 367 rows, and observedErrors and predictedErrors from finals2000A\.all/u);
    for (const field of ["earlyError:", "observedErrors:", "predictedErrors:"]) expect(text(minimal, "dist/chunk-LTALVVC6.js"), field).toContain(field);
    const rotation = retained.find((item) => item.id === "earth-rotation-sidereal-time");
    expect(rotation.scope).toContain("1.00273781191135448 turns per day of UT1");
    expect(text(minimal, "dist/chunk-U2TDDX6E.js")).toContain("const thet3 = time.ut % 1;");
    // The markers bind: the formal errors renamed, or the GM changed, is refused.
    const noErrors = withMember(upstream, "dist/chunk-LTALVVC6.js", text(upstream, "dist/chunk-LTALVVC6.js").replace("predictedErrors:", "forecastErrors:"));
    expect(() => buildMinimal({ members: noErrors, source, reviewedArchives: auditedFor(noErrors) })).toThrow(/should hold the retained dataset time-scale-tables \("predictedErrors:"\)/u);
    const noGm = withMember(upstream, "dist/chunk-U2TDDX6E.js", text(upstream, "dist/chunk-U2TDDX6E.js").replace("var EARTH_MOON_GM = 403503.2419;", "var EARTH_MOON_GM = 403503.24;"));
    expect(() => buildMinimal({ members: noGm, source, reviewedArchives: auditedFor(noGm) })).toThrow(/should hold the retained dataset lunar-mean-elements/u);
  });
});

describe("review findings of 1f9708a8", () => {
  it("[P2] lists dist/deltat.d.ts, which restates equation (5.1), apart from the chunk that holds Table S15", () => {
    const { retained } = built.manifest.dataInventory;
    const equation = retained.find((item) => item.id === "delta-t-equation-5-1");
    expect(equation).toMatchObject({ status: "retained", files: ["package/dist/deltat.d.ts"] });
    expect(equation.licence).toContain("CC BY 4.0");
    for (const value of ["eq. (5.1),", "lod = 1.78t"]) expect(text(minimal, "dist/deltat.d.ts"), value).toContain(value);
    expect(retained.find((item) => item.id === "delta-t-table").files).toEqual(["package/dist/chunk-BHJXUY67.js"]);
    const without = withMember(upstream, "dist/deltat.d.ts", text(upstream, "dist/deltat.d.ts").replace("lod = 1.78t", "lod = 1.8t"));
    expect(() => buildMinimal({ members: without, source, reviewedArchives: auditedFor(without) })).toThrow(/should hold the retained dataset delta-t-equation-5-1 \("lod = 1\.78t"\)/u);
  });

  it("[P2] reports the sect lists kept in the lite entry's own part and its declarations", () => {
    const sect = built.manifest.dataInventory.retained.find((item) => item.id === "sect-planet-lists");
    expect(sect).toMatchObject({ status: "retained", files: ["package/dist/lite-sect.js", "package/dist/lite.d.ts"] });
    expect(text(minimal, "dist/lite-sect.js")).toContain('var NOCTURNAL_PLANETS = /* @__PURE__ */ Object.freeze(["Moon", "Venus", "Mars"]);');
    expect(text(minimal, "dist/lite.d.ts")).toContain('DIURNAL_PLANETS: readonly ["Sun", "Jupiter", "Saturn"];');
    expect(text(upstream, "LICENSING.md").replace(/\s+/gu, " ")).toContain("the diurnal and nocturnal planet lists (`DIURNAL_PLANETS`, `NOCTURNAL_PLANETS`)");
    const without = withMember(upstream, "dist/lite-sect.js", text(upstream, "dist/lite-sect.js").replace('["Moon", "Venus", "Mars"]', '["Moon", "Mars", "Venus"]'));
    expect(() => buildMinimal({ members: without, source, reviewedArchives: auditedFor(without) })).toThrow(/should hold the retained dataset sect-planet-lists/u);
  });

  it("[P2] reports the non-stellar ayanamsas' epochs and rates left out with the star chunk, as a dataset of their own", () => {
    const epochs = built.manifest.dataInventory.omitted.find((item) => item.id === "ayanamsa-epoch-values");
    expect(epochs).toMatchObject({ status: "excluded", files: ["package/dist/chunk-ID5EAAFY.js"] });
    expect(epochs.scope).toContain("Lahiri, Fagan-Bradley, Krishnamurti, Raman and Yukteswar");
    for (const name of ["lahiri", "fagan-bradley", "krishnamurti", "raman", "yukteswar"]) expect(text(upstream, "dist/chunk-ID5EAAFY.js"), name).toContain(`name: "${name}"`);
    expect(minimal.has("package/dist/chunk-ID5EAAFY.js")).toBe(false);
    const without = withMember(upstream, "dist/chunk-ID5EAAFY.js", text(upstream, "dist/chunk-ID5EAAFY.js").replace('name: "yukteswar"', 'name: "renamed"'));
    expect(() => buildMinimal({ members: without, source })).toThrow(/of the archive should hold the excluded dataset ayanamsa-epoch-values \("name: \\"yukteswar\\""\)/u);
  });

  it("[P3] turns an fstat or read failure on an open descriptor into a refusal, which --verify reports as a problem", async () => {
    const out = join(temp, "review8", "good");
    expect((await cli(["--archive", ARCHIVE, "--out", out])).code).toBe(0);
    const manifestPath = join(out, "MANIFEST.json");
    const fail = (code) => () => {
      throw Object.assign(new Error("simulated disconnected volume"), { code });
    };
    expect(verifyBundle(manifestPath, { io: { fstat: fstatSync, read: fail("EIO") } })).toEqual([`cannot read the manifest ${manifestPath} (EIO)`]);
    expect(verifyBundle(manifestPath, { io: { fstat: fail("ENXIO"), read: readSync } })).toEqual([`cannot read the manifest ${manifestPath} (ENXIO)`]);
    // The tarball's read failing, after the manifest is read: a problem, not an exception.
    // The tarball's reader is the one whose buffer is the reviewed build's size and one byte.
    const failsOnTarball = (fd, buffer, offset, length, position) => {
      if (buffer.length === GOLDEN_TARBALL_BYTES + 1) throw Object.assign(new Error("simulated"), { code: "EIO" });
      return readSync(fd, buffer, offset, length, position);
    };
    const problems = verifyBundle(manifestPath, { io: { fstat: fstatSync, read: failsOnTarball } });
    expect(problems).toEqual([`cannot read the tarball ${join(out, built.tarballName)} (EIO)`]);
    expect(verifyBundle(manifestPath)).toEqual([]);
  });
});

describe("review findings of cd440d3e", () => {
  it("[P2] compares paths and node_modules/.bin case-folded where the platform folds case, and exactly where it does not", () => {
    expect(insideOf("/Volumes/Work/Repo/tools", "/volumes/work/repo", { fold: true })).toBe(true);
    expect(insideOf("/Volumes/Work/Repo/tools", "/volumes/work/repo", { fold: false })).toBe(false);
    expect(insideOf("/volumes/work/repo2", "/Volumes/Work/Repo", { fold: true })).toBe(false);
    for (const spelling of ["/a/Node_Modules/.BIN", "/a/NODE_MODULES/.bin/", "/a/node_modules/.Bin"]) {
      expect(isBinDirectory(spelling, { fold: true }), spelling).toBe(true);
      expect(isBinDirectory(spelling, { fold: false }), spelling).toBe(false);
    }
    expect(isBinDirectory("/a/node_modules/.bin", { fold: false })).toBe(true);
    // On this file system: a node_modules/.bin spelled in other capitals, and a checkout named in other capitals.
    const root = join(temp, "case-check");
    const bin = join(root, "ext", "Node_Modules", ".BIN");
    const checkout = join(root, "CaseRepo");
    for (const directory of [bin, join(checkout, "tools")]) {
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, "git"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    }
    const otherCase = join(root, "caserepo", "tools");
    const folds = existsSync(otherCase);
    const found = gitExecutable({ path: [bin, otherCase, process.env.PATH].join(delimiter), checkout });
    if (folds) {
      // A case-folding volume (macOS's default): the same directories, so both fakes are left out.
      expect(found.git.startsWith(bin)).toBe(false);
      expect(found.git.toLowerCase().startsWith(otherCase.toLowerCase())).toBe(false);
    } else {
      // A case-sensitive volume: the other spelling of the checkout does not exist, and Node_Modules/.BIN is a
      // directory of another name, which the platform's exact comparison takes for what it is.
      expect(found.git.startsWith(otherCase)).toBe(false);
      expect(found.git.startsWith(bin)).toBe(!(process.platform === "darwin" || process.platform === "win32"));
    }
  });

  it("[P2] strips every capitalization of GIT_* from git's environment", () => {
    const env = safeGitEnv({ Git_Dir: "/elsewhere/.git", GIT_WORK_TREE: "/elsewhere", git_index_file: "/tmp/index", Git_Graft_File: "/tmp/grafts", HOME: "/home/x", Path: "/caller/bin" }, "/safe/bin");
    expect(Object.keys(env).filter((key) => key.toUpperCase().startsWith("GIT_")).sort()).toEqual(["GIT_GRAFT_FILE", "GIT_NO_REPLACE_OBJECTS"]);
    expect(env.GIT_GRAFT_FILE).not.toBe("/tmp/grafts");
    expect(env.HOME).toBe("/home/x");
    expect(Object.entries(env).filter(([key]) => key.toUpperCase() === "PATH").map(([, value]) => value)).toEqual(["/safe/bin"]);
  });

  it("[P2] states what the UT1 table stores and the exact spans of C04 and finals2000A.all", () => {
    const scales = built.manifest.dataInventory.retained.find((item) => item.id === "time-scale-tables");
    expect(scales.scope).toContain("UT1 - TAI in whole milliseconds");
    expect(scales.scope).toContain("rebuilds UT1 - UTC with the leap-second list");
    expect(scales.scope).toContain("for 1972-01-01 to 1973-01-01 inclusive (MJD 41317 to 41683, 367 daily rows)");
    expect(scales.scope).toContain("from 1973-01-02 (MJD 41684)");
    for (const field of ["from: 41317,", "finalsFrom: 41684,"]) expect(text(minimal, "dist/chunk-LTALVVC6.js"), field).toContain(field);
    const source = execFileSync("git", ["-C", ROOT, "show", `${RECORD.sourceCommit}:scripts/build-time-scales.mjs`]).toString("utf8");
    expect(source).toContain("1973-01-01 (MJD 41317 to 41683)");
    expect(source).toContain("The table holds UT1 - TAI");
    expect(source).toContain("whole milliseconds");
  });

  it("[P2] lists dist/vedic.d.ts as a holder of the excluded dasha tables, with its literal values", () => {
    const dashas = built.manifest.dataInventory.omitted.find((item) => item.id === "vedic-dasha-periods");
    expect(dashas.files).toEqual(["package/dist/vedic.d.ts", "package/dist/vedic.js"]);
    const declarations = text(upstream, "dist/vedic.d.ts");
    expect(declarations).toContain('declare const VIMSHOTTARI_LORDS: readonly ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];');
    for (const [lord, years] of [["Sun", 6], ["Moon", 15], ["Mars", 8], ["Mercury", 17], ["Saturn", 10], ["Jupiter", 19], ["Rahu", 12], ["Venus", 21]]) {
      expect(declarations, lord).toContain(`    readonly ${lord}: ${years};`);
    }
    expect(minimal.has("package/dist/vedic.d.ts")).toBe(false);
    const changed = withMember(upstream, "dist/vedic.d.ts", declarations.replace("    readonly Venus: 21;", "    readonly Venus: 20;"));
    expect(() => buildMinimal({ members: changed, source })).toThrow(/package\/dist\/vedic\.d\.ts of the archive should hold the excluded dataset vedic-dasha-periods/u);
  });

  it("[P2] reports the excluded nakshatra names and Trimsamsa divisions, with their sources and literal markers", () => {
    const { omitted } = built.manifest.dataInventory;
    const nakshatras = omitted.find((item) => item.id === "nakshatra-names");
    expect(nakshatras).toMatchObject({ status: "excluded", files: ["package/dist/vedic.d.ts", "package/dist/vedic.js"] });
    expect(nakshatras.scope).toContain("Ashwini to Revati");
    expect(text(upstream, "dist/vedic.d.ts")).toContain('declare const NAKSHATRAS: readonly ["Ashwini", "Bharani", "Krittika"');
    const trimsamsa = omitted.find((item) => item.id === "trimsamsa-divisions");
    expect(trimsamsa).toMatchObject({ status: "excluded", files: ["package/dist/vedic.d.ts", "package/dist/vedic.js"] });
    expect(trimsamsa.licence).toContain("BPHS 6.27-28");
    for (const value of ["{ ends: [5, 10, 18, 25, 30], signs: [0, 10, 8, 2, 6] }", "{ ends: [5, 12, 20, 25, 30], signs: [1, 5, 11, 9, 7] }"]) {
      expect(text(upstream, "dist/vedic.js"), value).toContain(value);
    }
    expect(execFileSync("git", ["-C", ROOT, "show", `${RECORD.sourceCommit}:src/vedic/varga.ts`]).toString("utf8")).toContain('rule("D30", "Trimsamsa", 5,');
    for (const path of ["package/dist/vedic.js", "package/dist/vedic.d.ts"]) expect(minimal.has(path), path).toBe(false);
    const renamed = withMember(upstream, "dist/vedic.js", text(upstream, "dist/vedic.js").replace('"Revati"', '"Revathi"'));
    expect(() => buildMinimal({ members: renamed, source })).toThrow(/should hold the excluded dataset nakshatra-names \("\\"Revati\\""\)/u);
    const moved = withMember(upstream, "dist/vedic.js", text(upstream, "dist/vedic.js").replace("ends: [5, 12, 20, 25, 30]", "ends: [5, 12, 20, 24, 30]"));
    expect(() => buildMinimal({ members: moved, source })).toThrow(/should hold the excluded dataset trimsamsa-divisions/u);
  });

  it("[P2] lists dist/timing.d.ts with the Hellenistic timing tables, by the values it states", () => {
    const timing = built.manifest.dataInventory.retained.find((item) => item.id === "hellenistic-timing-tables");
    expect(timing.files).toContain("package/dist/timing.d.ts");
    for (const value of ["but Capricorn 27 and Aquarius 30.", "declare const FIRDARIA_CYCLE_YEARS = 75;", "declare const RELEASING_CYCLE_UNITS = 211;"]) {
      expect(text(minimal, "dist/timing.d.ts"), value).toContain(value);
    }
    const changed = withMember(upstream, "dist/timing.d.ts", text(upstream, "dist/timing.d.ts").replace("declare const RELEASING_CYCLE_UNITS = 211;", "declare const RELEASING_CYCLE_UNITS = 210;"));
    expect(() => buildMinimal({ members: changed, source, reviewedArchives: auditedFor(changed) }))
      .toThrow(/package\/dist\/timing\.d\.ts should hold the retained dataset hellenistic-timing-tables \("declare const RELEASING_CYCLE_UNITS = 211;"\)/u);
  });
});

describe("review findings of 1cfc78b7", () => {
  it("[P2] finds C04 named in any delivered file, dist/deltat.d.ts's IERS 20 C04 among them, and nothing else", async () => {
    const named = built.c04.markers.filter((item) => C04_PATTERNS.some(({ what }) => what === item.what));
    expect([...new Set(named.map((item) => item.path))].sort()).toEqual(["package/LICENSING.md", "package/NOTICE", "package/dist/chunk-LTALVVC6.js", "package/dist/deltat.d.ts"]);
    expect(built.c04.markers).toEqual(expect.arrayContaining([{ path: "package/dist/deltat.d.ts", marker: "IERS 20 C04", what: "the IERS C04 series named as a source" }]));
    expect(text(minimal, "dist/deltat.d.ts")).toContain("IERS 20 C04");
    // The patterns, on their own: the spellings of the series, and no word that merely contains C04.
    const hits = (value) => c04Status({ files: new Map([["package/x.js", Buffer.from(value)]]), archiveSha256: "ab".repeat(32), registry: { ["ab".repeat(32)]: {} } });
    for (const value of ["IERS 20 C04", "IERS EOP 14C04", "IERS  EOP\n20 C04", "a C04 row"]) expect(hits(value).status, value).toBe("present");
    for (const value of ["chunk-C04XYZ.js", "XC04", "C040", "c04"]) expect(hits(value).status, value).toBe("absent-verified");
    const strict = await cli(["--archive", ARCHIVE, "--out", join(temp, "c04-deltat"), "--require-c04-free"]);
    expect(strict.code).toBe(4);
    expect(strict.stderr).toContain('package/dist/deltat.d.ts: "IERS 20 C04" (the IERS C04 series named as a source)');
    expect(existsSync(join(temp, "c04-deltat"))).toBe(false);
  });

  it("[P2] refuses a / it cannot classify, after }, ++, -- or of, and classifies the rest soundly", () => {
    // Division after an object literal: taken for a regular expression, the import between the slashes would vanish.
    const hidden = moduleSpecifiers("const result = {} / (await import(name)).value / 2;");
    expect(hidden.problems.join()).toMatch(/a \/ after "\}", which may begin a regular expression or divide/u);
    for (const [source, token] of [["a++ / import(name) / 2;", "++"], ["a-- / import(name) / 2;", "--"], ["const of = 4; of / import(name) / 2;", "of"]]) {
      expect(moduleSpecifiers(source).problems.join(), source).toContain(`a / after "${token}"`);
    }
    // Sound either way: after a control head a / begins a regular expression, after a value it divides.
    expect(moduleSpecifiers('if (a) /"/.test(s); import("./x.js");')).toEqual({ static: [], dynamic: ["./x.js"], problems: [] });
    expect(moduleSpecifiers('const q = (a) / import("./y.js") / 2;')).toEqual({ static: [], dynamic: ["./y.js"], problems: [] });
    expect(moduleSpecifiers('const r = x.return / import("./z.js") / 2;')).toEqual({ static: [], dynamic: ["./z.js"], problems: [] });
    expect(moduleSpecifiers('export default /"/; import "./w.js";')).toEqual({ static: ["./w.js"], dynamic: [], problems: [] });
    expect(moduleSpecifiers("const t = [a] / b; while (c) /x/.test(d);")).toEqual({ static: [], dynamic: [], problems: [] });
    expect(moduleSpecifiers("f(a));").problems.join()).toContain("an unmatched )");
    // And the planner refuses a kept file that holds one.
    const planted = withMember(upstream, "dist/chunk-RMBWKZI2.js", Buffer.concat([upstream.get("package/dist/chunk-RMBWKZI2.js"), Buffer.from("const result = {} / (await import(name)).value / 2;\n")]));
    expect(() => planProfile(planted, JSON.parse(text(upstream, "package.json")))).toThrow(/dist\/chunk-RMBWKZI2\.js: it cannot be read \(a \/ after "\}"/u);
  });

  it("[P2] reports the IAU 2000 frame-bias angles that the kept notice sections restate", () => {
    const bias = built.manifest.dataInventory.retained.find((item) => item.id === "iau-2000-frame-bias-text");
    expect(bias).toMatchObject({ status: "retained", files: ["package/LICENSING.md", "package/NOTICE"] });
    expect(bias.scope).toContain('dpsi = -0.041775", deps = -0.0068192" and dalpha0 = -0.0146"');
    for (const value of ['dpsi = -0.041775"', 'deps = -0.0068192"', 'dalpha0 = -0.0146"']) expect(text(minimal, "NOTICE"), value).toContain(value);
    for (const value of ["0.041775", "0.0068192", "0.0146", "## Calculation entry values"]) expect(text(minimal, "LICENSING.md"), value).toContain(value);
    expect(minimal.has("package/dist/calc.js")).toBe(false);
    // Bound to the kept text: a review that dropped the Calculation entry section would leave the marker unmet.
    const notice = REVIEWS.NOTICE[sha256(upstream.get("package/NOTICE"))];
    const dropping = {
      ...REVIEWS,
      NOTICE: { [sha256(upstream.get("package/NOTICE"))]: { ...notice, sections: notice.sections.map((row) => (row[0] === "Calculation entry" ? ["Calculation entry", "drop", ["dpsi = -0.041775"]] : row)) } }
    };
    expect(() => buildMinimal({ members: upstream, source, reviews: dropping })).toThrow(/package\/NOTICE should hold the retained dataset iau-2000-frame-bias-text/u);
  });

  it("[P3] describes the UT1 knots as they are: a first knot on 1972-01-01, a three-day grid from 1972-01-02, and the last day", () => {
    const scales = built.manifest.dataInventory.retained.find((item) => item.id === "time-scale-tables");
    expect(scales.scope).toContain("a separate first knot on 1972-01-01 (MJD 41317), then every third day from 1972-01-02 (MJD 41318), then the table's last day (MJD 61680) as the final knot");
    for (const field of ["from: 41317,", "finalsFrom: 41684,", "to: 61680,", "step: 3,"]) expect(text(minimal, "dist/chunk-LTALVVC6.js"), field).toContain(field);
    // The grid's start as the build computes it: finalsFrom - step * floor((finalsFrom - from - 1) / step).
    expect(41684 - 3 * Math.floor((41684 - 41317 - 1) / 3)).toBe(41318);
    const builder = execFileSync("git", ["-C", ROOT, "show", `${RECORD.sourceCommit}:scripts/build-time-scales.mjs`]).toString("utf8");
    expect(builder).toContain("const gridFrom = finalsFrom - STEP * Math.floor((finalsFrom - from - 1) / STEP);");
    expect(builder).toContain("knots.push(to);");
  });

  it("[P2] compares path roots and segments itself, so fold: false is case-sensitive on Windows paths too", () => {
    const windows = { paths: { resolve: win32.resolve, parse: win32.parse, sep: win32.sep } };
    expect(insideOf("C:\\Repo\\tools\\git.exe", "C:\\repo", { fold: false, ...windows })).toBe(false);
    expect(insideOf("C:\\Repo\\tools\\git.exe", "C:\\repo", { fold: true, ...windows })).toBe(true);
    expect(insideOf("C:\\Repo\\tools", "C:\\Repo", { fold: false, ...windows })).toBe(true);
    expect(insideOf("C:\\Repo2\\tools", "C:\\Repo", { fold: true, ...windows })).toBe(false);
    expect(insideOf("D:\\Repo\\tools", "C:\\Repo", { fold: true, ...windows })).toBe(false);
    expect(insideOf("C:\\Repo\\..\\Other", "C:\\Repo", { fold: true, ...windows })).toBe(false);
    // path.win32.relative folds case itself, which is why it is not used.
    expect(win32.relative("C:\\repo", "C:\\Repo\\tools")).toBe("tools");
    const posixPaths = { paths: { resolve: posix.resolve, parse: posix.parse, sep: posix.sep } };
    expect(insideOf("/Repo/tools", "/repo", { fold: false, ...posixPaths })).toBe(false);
    expect(insideOf("/Repo/tools", "/repo", { fold: true, ...posixPaths })).toBe(true);
    expect(insideOf("/repo", "/repo", { fold: false, ...posixPaths })).toBe(true);
    expect(insideOf("/", "/repo", { fold: false, ...posixPaths })).toBe(false);
  });
});

describe("review findings of fadd5abd, and the sweep of every file and section", () => {
  const audit = REVIEWED_ARCHIVES[RECORD.sha256];
  const inventory = () => [...built.manifest.dataInventory.retained, ...built.manifest.dataInventory.omitted];
  const byId = (id) => inventory().find((item) => item.id === id);

  it("[P2] states that the dignity tables come with two short Lilly phrases, which dist/techniques.d.ts quotes", () => {
    const dignities = byId("essential-dignities");
    expect(dignities.files).toEqual(["package/dist/lite-dignities.js", "package/dist/techniques.d.ts", "package/dist/techniques.js"]);
    expect(dignities.scope).toContain('"in each others dignity" and "if the Question or Nativity be by day", p. 112');
    expect(dignities.scope).not.toContain("without the editions' text");
    const declarations = text(minimal, "dist/techniques.d.ts");
    for (const quote of ['"in each others dignity" (Lilly, p. 112)', '("if the Question or Nativity be by day", p. 112)']) expect(declarations, quote).toContain(quote);
    expect(text(upstream, "LICENSING.md").replace(/\s+/gu, " ")).toContain("a few words of Lilly's in its declarations");
    const changed = withMember(upstream, "dist/techniques.d.ts", declarations.replace("in each others dignity", "in each other's dignity"));
    expect(() => buildMinimal({ members: changed, source, reviewedArchives: auditedFor(changed) })).toThrow(/techniques\.d\.ts should hold the retained dataset essential-dignities/u);
  });

  it("[P2] lists the generated NOTICE and LICENSING.md wherever they restate inventoried values, and only there", () => {
    const holders = inventory().filter((item) => item.files.includes("package/NOTICE") || item.files.includes("package/LICENSING.md")).map((item) => item.id);
    expect(holders).toEqual(["iau-2000-frame-bias-text", "iau-2006-mean-obliquity", "iers-equinox-complementary-terms", "sky-constants"]);
    const notice = text(minimal, "NOTICE");
    const licensing = text(minimal, "LICENSING.md");
    for (const value of ["carries 34' of refraction at the horizon", "1,737.4 km", "696,000 km", 'subtends 959.64"', "149,597,870.7 km", "a = 6,378,137 m and 1/f = 298.257223563", '84381.406", from']) {
      expect(notice, value).toContain(value);
    }
    for (const value of ["1,737.4 km", "696,000 km", "149,597,870.7 km", "a = 6,378.137 km and 1/f = 298.257223563", "2640.96", "63.52", "84381.406"]) expect(licensing, value).toContain(value);
    // The section that restates the sky constants, dropped by a review, leaves the inventory unmet.
    const reviewed = REVIEWS.NOTICE[sha256(upstream.get("package/NOTICE"))];
    const dropping = { ...REVIEWS, NOTICE: { [sha256(upstream.get("package/NOTICE"))]: { ...reviewed, sections: reviewed.sections.map((row) => (row[0] === "Rise, set and transit" ? [row[0], "drop", ["1,737.4 km"]] : row)) } } };
    expect(() => buildMinimal({ members: upstream, source, reviews: dropping })).toThrow(/package\/NOTICE should hold the retained dataset sky-constants/u);
  });

  it("[P2] accounts for the DE440 entry's IAU 2006 frame coefficients, left out with the reader's chunk", () => {
    const frames = byId("de440-iau2006-frames");
    expect(frames).toMatchObject({ status: "excluded", files: ["package/dist/chunk-VPDIH5FF.js"] });
    expect(frames.licence).toContain("Wallace and N. Capitaine 2006 (A&A 459, 981-985)");
    for (const value of ["function pfw06(", "function adjustToP03(", "84381.412819", "5038.481484"]) expect(text(upstream, "dist/chunk-VPDIH5FF.js"), value).toContain(value);
    expect(text(upstream, "NOTICE")).toContain("Fukushima-Williams angles of the IAU 2006 precession");
    expect(minimal.has("package/dist/chunk-VPDIH5FF.js")).toBe(false);
    const renamed = withMember(upstream, "dist/chunk-VPDIH5FF.js", text(upstream, "dist/chunk-VPDIH5FF.js").replace("function pfw06(", "function precessionAngles("));
    expect(() => buildMinimal({ members: renamed, source })).toThrow(/should hold the excluded dataset de440-iau2006-frames/u);
  });

  it("sweep: every file, kept or left out, that holds a long decimal constant is held by a dataset of the inventory", () => {
    const held = new Set(audit.datasets.flatMap((item) => item.files));
    // Computed values, not published ones: a turn less one unit in the last place.
    const computed = new Set(["359.99999999999994"]);
    const unheld = [];
    for (const [path, bytes] of upstream) {
      if (!/\.js$/u.test(path) || path.includes("/tzdb-")) continue;
      const code = bytes.toString("utf8").split("\n").filter((line) => !/^\s*(?:\/\/|\*)/u.test(line)).join("\n");
      const decimals = [...new Set(code.match(/(?<![\w.])-?\d+\.\d{4,}(?:e-?\d+)?/gu) ?? [])].filter((value) => !computed.has(value));
      if (decimals.length > 0 && !held.has(path)) unheld.push(`${path}: ${decimals.slice(0, 4).join(" ")}`);
    }
    expect(unheld).toEqual([]);
    // And the sweep's additions, each on its own files.
    for (const [id, files] of [
      ["meeus-sidereal-rate", ["package/dist/houses-extra.d.ts", "package/dist/houses-extra.js", "package/dist/window.js"]],
      ["jdn-calendar-algorithm", ["package/dist/chunk-KFTJMMG7.js"]],
      ["hellenistic-lots", ["package/dist/api-BeFh-zKT.d.ts", "package/dist/chunk-U2TDDX6E.js", "package/dist/index.d.ts"]],
      ["solar-year-conventions", ["package/dist/chunk-2DXLUHM5.js", "package/dist/index.d.ts", "package/dist/timing.js"]],
      ["tt-minus-tai", ["package/dist/chunk-LTALVVC6.js", "package/dist/receipt.js", "package/dist/time-bands-BCmfa8FR.d.ts", "package/dist/time-scale-9vmKQPCn.d.ts"]],
      ["void-of-course-convention", ["package/dist/techniques.d.ts", "package/dist/techniques.js"]],
      ["astrometric-reduction-constants", ["package/dist/chunk-ID5EAAFY.js", "package/dist/chunk-VPDIH5FF.js", "package/dist/minor-bodies.js"]],
      ["tdb-tt-series", ["package/dist/chunk-VPDIH5FF.js", "package/dist/minor-bodies.js"]],
      ["sha256-round-constants", ["package/dist/chunk-VPDIH5FF.js"]],
      ["ayanamsa-precession-models", ["package/dist/ayanamsa-DZTI8P1P.d.ts", "package/dist/chunk-ID5EAAFY.js"]],
      ["calc-frame-constants", ["package/dist/calc.js"]],
      ["calc-observer-ellipsoid", ["package/dist/calc.js"]],
      ["calc-measured-bounds", ["package/dist/calc.js"]],
      ["vedic-sign-lords-and-kp", ["package/dist/vedic.d.ts", "package/dist/vedic.js"]],
      ["varga-rules", ["package/dist/vedic.d.ts", "package/dist/vedic.js"]],
      ["vedic-motion-rates", ["package/dist/vedic.js"]]
    ]) expect(byId(id)?.files, id).toEqual(files);
    expect(byId("minor-body-tables").files).toEqual(["package/dist/minor-bodies.d.ts", "package/dist/minor-bodies.js"]);
    expect(byId("gregorian-adoption").files).toEqual(["package/dist/chunk-ETZONQFT.js", "package/dist/geo.d.ts"]);
    // Every dropped notice section's subject is an excluded dataset.
    const dropped = { "DE440 entry": "de440-iau2006-frames", "DE440 pack": "de440-pack", "Minor-body tables": "minor-body-tables", "Star positions and motions": "ayanamsa-star-values" };
    for (const [section, id] of Object.entries(dropped)) expect(byId(id)?.status, section).toBe("excluded");
  });

  it("[P2] checks the probes' raw output for birth input before anything else, and names no part of it", () => {
    const { leaks, cleans } = syntheticBirthSamples();
    leaks.forEach((leak, index) => expect(BIRTH_TOKENS.test(leak), `synthetic token #${index}`).toBe(true));
    cleans.forEach((clean, index) => expect(BIRTH_TOKENS.test(clean), `clean sample #${index}`).toBe(false));
    const source = readFileSync(SCRIPT.replace(/\.mjs$/u, ".test.mjs"), "utf8");
    const helper = source.slice(source.indexOf("const child = (directory, file) => {"), source.indexOf("const expectOmitted"));
    expect(helper.indexOf("BIRTH_TOKENS.test(result.stdout")).toBeGreaterThan(-1);
    expect(helper.indexOf("BIRTH_TOKENS.test(result.stdout")).toBeLessThan(helper.indexOf("JSON.parse"));
    expect(helper.indexOf("BIRTH_TOKENS.test(result.stdout")).toBeLessThan(helper.indexOf("expect(result.status"));
  });

  it("[P3] ends a hashbang comment at any ECMAScript line terminator", () => {
    for (const code of [0x0a, 0x0d, 0x2028, 0x2029]) {
      const end = String.fromCharCode(code);
      expect(moduleSpecifiers(`#!/usr/bin/env node${end}import("secret");`), code.toString(16)).toEqual({ static: [], dynamic: ["secret"], problems: [] });
    }
    expect(moduleSpecifiers('#!/usr/bin/env node import("hidden")')).toEqual({ static: [], dynamic: [], problems: [] });
  });
});

describe("review findings of 48bcf41f", () => {
  it("[P1] leaves a file that replaced one it created, removing only its own", async () => {
    const out = join(temp, "review12", "replaced");
    mkdirSync(out, { recursive: true });
    const tarball = join(out, built.tarballName);
    const replacing = (fd, bytes, path) => {
      if (basename(path) !== "MANIFEST.json") return writeFileSync(fd, bytes);
      // Another file renamed over the tarball this run created: a new inode, made while the old one still exists.
      writeFileSync(join(out, "other.tmp"), "someone else's file\n");
      renameSync(join(out, "other.tmp"), tarball);
      throw Object.assign(new Error("simulated"), { code: "EIO" });
    };
    const result = await cli(["--archive", ARCHIVE, "--out", out], { writeTo: replacing });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(`left ${tarball} (another file than the one this run created) untouched: it is no longer verifiably what this run wrote, so check it before a new run`);
    expect(result.stderr).not.toContain("could not remove");
    expect(result.stderr).not.toContain("which this run wrote: remove");
    expect(readFileSync(tarball, "utf8")).toBe("someone else's file\n");
    expect(existsSync(join(out, "MANIFEST.json"))).toBe(false);
  });

  it("[P1] stops, and removes nothing, when the output directory is moved or swapped while it is written", async () => {
    for (const [name, swap, message] of [
      ["moved", (out) => {
        renameSync(out, `${out}-moved`);
        mkdirSync(out);
      }, "was replaced while the package was written"],
      ["linked", (out) => {
        renameSync(out, `${out}-moved`);
        symlinkSync(`${out}-moved`, out, "dir");
      }, "now resolves to"]
    ]) {
      const out = join(temp, "review12", name);
      mkdirSync(out, { recursive: true });
      const swapping = (fd, bytes, path) => {
        writeFileSync(fd, bytes);
        if (basename(path) !== "MANIFEST.json") swap(out);
      };
      const result = await cli(["--archive", ARCHIVE, "--out", out], { writeTo: swapping });
      expect(result.code, name).toBe(1);
      expect(result.stderr, name).toContain(message);
      expect(result.stderr, name).toContain(`left ${join(out, built.tarballName)} (the output directory changed) untouched: it is no longer verifiably what this run wrote`);
      expect(result.stderr, name).not.toContain("could not remove");
      // The tarball written before the swap is where the directory went, untouched; no manifest was created.
      expect(readFileSync(join(`${out}-moved`, built.tarballName)).equals(built.tarball), name).toBe(true);
      expect(existsSync(join(`${out}-moved`, "MANIFEST.json")), name).toBe(false);
    }
  });

  it("[P2] returns the resolved git and looks it up afresh, so a retargeted link is judged by its new target", () => {
    const base = join(temp, "review12", "git-link");
    const [first, second, bin] = ["first", "second", "bin"].map((name) => join(base, name));
    for (const directory of [first, second, bin]) mkdirSync(directory, { recursive: true });
    writeFileSync(join(first, "git-first"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    writeFileSync(join(second, "git-second"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    symlinkSync(join(first, "git-first"), join(bin, "git"));
    const options = { path: bin, checkout: join(temp, "review12", "no-checkout") };
    expect(gitExecutable(options).git).toBe(realpathSync(join(first, "git-first")));
    unlinkSync(join(bin, "git"));
    symlinkSync(join(second, "git-second"), join(bin, "git"));
    expect(gitExecutable(options).git).toBe(realpathSync(join(second, "git-second")));
    // Retargeted into a node_modules/.bin, the same link is refused at once.
    const npmBin = join(base, "node_modules", ".bin");
    mkdirSync(npmBin, { recursive: true });
    writeFileSync(join(npmBin, "git-npm"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    unlinkSync(join(bin, "git"));
    symlinkSync(join(npmBin, "git-npm"), join(bin, "git"));
    expect(() => gitExecutable(options)).toThrow(/no git was found on PATH/u);
  });

  it("[P2] refuses a triple-slash directive in any capitalization", () => {
    for (const directive of ['/// <Reference path="./secret.d.ts" />', '/// <REFERENCE types="node" />', '/// <reference path="./x.d.ts" />']) {
      expect(moduleSpecifiers(`${directive}\nexport {};`).problems.join(), directive).toContain("triple-slash directive");
    }
    const planted = withMember(upstream, "dist/time.d.ts", `/// <Reference path="./secret.d.ts" />\n${text(upstream, "dist/time.d.ts")}`);
    expect(() => planProfile(planted, JSON.parse(text(upstream, "package.json")))).toThrow(/dist\/time\.d\.ts: it has a triple-slash directive/u);
  });

  it("[P2] lists dist/receipt.js, whose continuous-UTC convention names TT = UTC + 69.184 s, with the TT offset", () => {
    const offset = built.manifest.dataInventory.retained.find((item) => item.id === "tt-minus-tai");
    expect(offset.files).toContain("package/dist/receipt.js");
    expect(text(minimal, "dist/receipt.js")).toContain("tt-utc-plus-69.184s");
    expect(text(minimal, "dist/chunk-LTALVVC6.js")).toContain("32.184 s + TAI");
    // No other kept file states either value.
    const stating = [...minimal].filter(([path, bytes]) => !path.includes("/tzdb-") && /69\.184|32\.184|32184/u.test(bytes.toString("utf8"))).map(([path]) => path);
    expect(stating.every((path) => offset.files.includes(path)), stating.join(" ")).toBe(true);
    const changed = withMember(upstream, "dist/receipt.js", text(upstream, "dist/receipt.js").replace("tt-utc-plus-69.184s", "tt-utc-plus-69.2s"));
    expect(() => buildMinimal({ members: changed, source, reviewedArchives: auditedFor(changed) })).toThrow(/receipt\.js should hold the retained dataset tt-minus-tai/u);
  });
});

describe("review findings of 071d4c9d", () => {
  it("[P1] checks the directory and both files after the manifest's write, and reports a swap then as untouched paths", async () => {
    for (const [name, change, message] of [
      ["directory", (out) => {
        renameSync(out, `${out}-moved`);
        mkdirSync(out);
      }, "was replaced while the package was written"],
      ["tarball", (out) => {
        writeFileSync(join(out, "other.tmp"), "someone else's file\n");
        renameSync(join(out, "other.tmp"), join(out, built.tarballName));
      }, `${built.tarballName} was replaced while the package was written`]
    ]) {
      const out = join(temp, "review13", name);
      mkdirSync(out, { recursive: true });
      // The change comes after the manifest's own bytes are written, the last write before success.
      const late = (fd, bytes, path) => {
        writeFileSync(fd, bytes);
        if (basename(path) === "MANIFEST.json") change(out);
      };
      const result = await cli(["--archive", ARCHIVE, "--out", out], { writeTo: late });
      expect(result.code, name).toBe(1);
      expect(result.stderr, name).toContain(message);
      expect(result.stdout, name).toBe("");
      expect(result.stderr, name).not.toContain("which this run wrote: remove");
      if (name === "directory") {
        // Both files were made in the directory that moved: left there, untouched, and named as unverifiable.
        for (const file of [built.tarballName, "MANIFEST.json"]) {
          expect(result.stderr, file).toContain(`${join(out, file)} (the output directory changed)`);
          expect(existsSync(join(`${out}-moved`, file)), file).toBe(true);
        }
      } else {
        // The other file is left; the manifest, still this run's, is removed.
        expect(result.stderr).toContain(`left ${join(out, built.tarballName)} (another file than the one this run created) untouched`);
        expect(readFileSync(join(out, built.tarballName), "utf8")).toBe("someone else's file\n");
        expect(existsSync(join(out, "MANIFEST.json"))).toBe(false);
      }
    }
  });

  it("[P1] reports partial outputs it could not remove apart from paths it left because they changed", async () => {
    const out = join(temp, "review13", "both");
    mkdirSync(out, { recursive: true });
    const failing = (fd, bytes, path) => {
      writeFileSync(fd, bytes);
      if (basename(path) !== "MANIFEST.json") return;
      writeFileSync(join(out, "other.tmp"), "someone else's file\n");
      renameSync(join(out, "other.tmp"), join(out, built.tarballName));
      throw Object.assign(new Error("simulated"), { code: "EIO" });
    };
    const refusing = () => {
      throw Object.assign(new Error("simulated read-only file system"), { code: "EROFS" });
    };
    const result = await cli(["--archive", ARCHIVE, "--out", out], { writeTo: failing, unlink: refusing });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(`could not remove ${join(out, "MANIFEST.json")} (EROFS), which this run wrote: remove it before a new run`);
    expect(result.stderr).toContain(`left ${join(out, built.tarballName)} (another file than the one this run created) untouched: it is no longer verifiably what this run wrote, so check it before a new run`);
    const couldNotRemoveClauses = result.stderr.split(";").filter((part) => part.includes("could not remove "));
    expect(couldNotRemoveClauses.length).toBeGreaterThan(0);
    expect(couldNotRemoveClauses.some((clause) => clause.includes(built.tarballName))).toBe(false);
  });

  it("[P2] treats a backslash in a POSIX name as part of the name in outputDirectory and the write-time pin alike", () => {
    const bs = String.fromCharCode(92);
    expect(insideOf(`/work/repo${bs}output`, "/work/repo", { fold: false, paths: posix })).toBe(false);
    expect(insideOf(`/work/repo${bs}output`, "/work/repo", { fold: false, paths: { resolve: posix.resolve, parse: posix.parse, sep: posix.sep } })).toBe(false);
    expect(insideOf(`C:${bs}repo${bs}output`, `C:${bs}repo`, { fold: false, paths: win32 })).toBe(true);
    expect(insideOf(`C:/repo/output`, `C:${bs}repo`, { fold: false, paths: win32 })).toBe(true);
  });
});

describe("review findings of 113e7b76", () => {
  it("keeps the tarball descriptor open through the manifest write and final check, then closes both", async () => {
    const out = join(temp, "review14", "open-fds");
    mkdirSync(out, { recursive: true });
    let tarballFd = null;
    let manifestFd = null;
    let tarballOpenDuringManifest = false;
    const observing = (fd, bytes, path) => {
      writeFileSync(fd, bytes);
      if (basename(path) === built.tarballName) tarballFd = fd;
      if (basename(path) === "MANIFEST.json") {
        manifestFd = fd;
        tarballOpenDuringManifest = fstatSync(tarballFd).isFile();
      }
    };
    const result = await cli(["--archive", ARCHIVE, "--out", out], { writeTo: observing });
    expect(result.code).toBe(0);
    expect(tarballOpenDuringManifest).toBe(true);
    expect(() => fstatSync(tarballFd)).toThrow();
    expect(() => fstatSync(manifestFd)).toThrow();
  });

  it("classifies an unverified lstat failure during rollback as untouched rather than telling the operator to remove it", async () => {
    const out = join(temp, "review14", "lstat-eacces");
    mkdirSync(out, { recursive: true });
    let unlinkCalledForTarball = false;
    const failing = (fd, bytes, path) => {
      writeFileSync(fd, bytes);
      if (basename(path) === "MANIFEST.json") throw Object.assign(new Error("simulated"), { code: "EIO" });
    };
    const lstatDenied = (path) => {
      if (basename(path) === built.tarballName) throw Object.assign(new Error("permission denied"), { code: "EACCES" });
      return lstatSync(path);
    };
    const unlinkSpy = (path) => {
      if (basename(path) === built.tarballName) unlinkCalledForTarball = true;
      return unlinkSync(path);
    };
    const result = await cli(["--archive", ARCHIVE, "--out", out], { writeTo: failing, lstat: lstatDenied, unlink: unlinkSpy });
    expect(result.code).toBe(1);
    expect(unlinkCalledForTarball).toBe(false);
    expect(existsSync(join(out, "MANIFEST.json"))).toBe(false);
    expect(result.stderr).toContain(`left ${join(out, built.tarballName)} (could not verify identity: EACCES) untouched`);
    expect(result.stderr).not.toContain("which this run wrote: remove");
  });

  it("keeps every synthetic birth literal out of every assertion and fixture-write code frame", () => {
    const lines = readFileSync(at("scripts/pack-tropical-minimal.test.mjs"), "utf8").split("\n");
    const literalLines = lines
      .map((line, index) => ({ line, number: index + 1 }))
      .filter(({ line }) => BIRTH_TOKENS.test(line))
      .map(({ number }) => number);
    const frameLines = lines
      .map((line, index) => ({ line, number: index + 1 }))
      .filter(({ line }) => /\b(?:expect|writeFileSync)\s*\(/u.test(line))
      .map(({ number }) => number);
    for (const literal of literalLines) {
      const nearest = Math.min(...frameLines.map((frame) => Math.abs(frame - literal)));
      expect(nearest, `literal on line ${literal} is too close to an assertion or fixture write`).toBeGreaterThan(15);
    }
    const numericInstants = lines
      .map((line, index) => ({ line, number: index + 1 }))
      .filter(({ line }) => /Date\.UTC\s*\(\s*2000\b/u.test(line))
      .map(({ number }) => number);
    expect(numericInstants).toEqual([]);
  });

  it("refuses and rolls back when closing an output descriptor reports a delayed write error", async () => {
    const out = join(temp, "review14", "close-eio");
    mkdirSync(out, { recursive: true });
    let manifestFd = null;
    const observing = (fd, bytes, path) => {
      writeFileSync(fd, bytes);
      if (basename(path) === "MANIFEST.json") manifestFd = fd;
    };
    const failingClose = (fd) => {
      closeSync(fd);
      if (fd === manifestFd) throw Object.assign(new Error("simulated delayed write error"), { code: "EIO" });
    };
    const result = await cli(["--archive", ARCHIVE, "--out", out], { writeTo: observing, close: failingClose });
    expect(result.code).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("EIO");
    expect(existsSync(join(out, built.tarballName))).toBe(false);
    expect(existsSync(join(out, "MANIFEST.json"))).toBe(false);
  });
});

describe("3.1.0-rc.1 (ZOD-451): the first package established free of C04", () => {
  const RC1 = CARRIED.find((entry) => entry.version === "3.1.0-rc.1");
  /** Its golden package and manifest, and the generated LICENSING.md whose names of C04 C04_FREE_ARCHIVES exempts. */
  const RC1_TARBALL_SHA256 = "add50874cf2621765b144611606036ed8131d42cb3cbea0d70906199d6cf5d95";
  const RC1_TARBALL_BYTES = 910_424;
  const RC1_MANIFEST_SHA256 = "7fb25c8a9095ef94eca6339682093e6382e7feebdbc67e739b67af7318104c0b";
  const RC1_LICENSING_SHA256 = "c7e058629a224a852dce1e04e5eec4d75f9b1a4854be05a7a1f5e9ee7acfcfc7";
  /** What stands for C04's values (never exempt), and the seven names the generated LICENSING.md holds, the files eopc04.1962-now and eopc04-1972.txt and the folder eopc04 among them. */
  const VALUE_MARKERS = ["064d98b4a531053a", "6371988c510a1c6c", "e16cfbba34574b8bad3cf81e2e56a84c2b4bbfd3c822cf9ebdd860bf97d711dc", "DJ9UAUID[CT7iAMAB"];
  const NAMES = ["C04", "EOP 20 C04", "IERS EOP 20 C04", "IERS EOP C04", "eopc04", "eopc04-1972.txt", "eopc04.1962-now"];
  /** A list as the script words it: "a, b and c". */
  const listed = (items) => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
  /** The files of 3.0.0's inventory under this build's names, found independently of the script's map. */
  const RENAMED = {
    "dist/api-BeFh-zKT.d.ts": "dist/api-BFsYozbX.d.ts",
    "dist/ayanamsa-DZTI8P1P.d.ts": "dist/ayanamsa-B7kbU8q7.d.ts",
    "dist/chunk-2DXLUHM5.js": "dist/chunk-MLDSOPVF.js",
    "dist/chunk-BHJXUY67.js": "dist/chunk-5XND6IN2.js",
    "dist/chunk-ID5EAAFY.js": "dist/chunk-JSDMRG5I.js",
    "dist/chunk-LTALVVC6.js": "dist/chunk-RSFJRXRT.js",
    "dist/chunk-U2TDDX6E.js": "dist/chunk-K6MR6GL3.js",
    "dist/time-bands-BCmfa8FR.d.ts": "dist/time-bands-BC8FFCUK.d.ts",
    "dist/time-scale-9vmKQPCn.d.ts": "dist/time-scale-B2wYx-ea.d.ts"
  };
  const renamed = (path) => (Object.hasOwn(RENAMED, strip(path)) ? `package/${RENAMED[strip(path)]}` : path);
  /** A file's C04 findings with no exemption: the registry lists the archive and pins nothing. */
  const unpinned = (files) => c04Status({ files, archiveSha256: RC1.sha256, registry: { [RC1.sha256]: { version: "3.1.0-rc.1" } } });
  const found = (status) => status.markers.map(({ path, marker }) => `${path} ${marker}`).sort();
  const env = {
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_"))),
    GIT_AUTHOR_NAME: "Zodiacs Admin", GIT_AUTHOR_EMAIL: "admin@zodiacs.org", GIT_AUTHOR_DATE: "2026-12-08T00:00:00Z",
    GIT_COMMITTER_NAME: "Zodiacs Admin", GIT_COMMITTER_EMAIL: "admin@zodiacs.org", GIT_COMMITTER_DATE: "2026-12-08T00:00:00Z"
  };
  let rcArchive;
  let rcUpstream;
  let rcSource;
  let rcBuilt;
  let rcMinimal;
  let audit;
  beforeAll(() => {
    expect(RC1, "artifacts/archives.json carries 3.1.0-rc.1").toBeTruthy();
    rcArchive = readFileSync(archiveOf("3.1.0-rc.1"));
    expect(sha256(rcArchive)).toBe(RC1.sha256);
    rcUpstream = readArchive(rcArchive);
    rcSource = { version: "3.1.0-rc.1", tag: null, commit: RC1.sourceCommit, archiveSha256: RC1.sha256, archiveFile: RC1.file };
    rcBuilt = buildMinimal({ members: rcUpstream, source: rcSource });
    rcMinimal = readArchive(rcBuilt.tarball);
    audit = REVIEWED_ARCHIVES[RC1.sha256];
  }, TIMEOUT);

  it("builds the reviewed package: its tarball and manifest, 3.0.0's profile under this build's names, and an untagged source", () => {
    expect(RC1).toMatchObject({ sha256: "39764df0471fa78001731ac2376aad9d9e7bc60c65851f65b15708a47a01b475", bytes: 2_898_586, files: 107, sourceCommit: "7f87a65efe931d0a9630a23c42e50d00c6011eaf" });
    expect(audit).toMatchObject({ version: "3.1.0-rc.1", expectedCommit: RC1.sourceCommit, expectedTag: null, expectedTagCommit: null, expectedTarballSha256: RC1_TARBALL_SHA256, expectedTarballBytes: RC1_TARBALL_BYTES });
    expect(sha256(rcBuilt.tarball)).toBe(RC1_TARBALL_SHA256);
    expect(rcBuilt.tarball.length).toBe(RC1_TARBALL_BYTES);
    expect(sha256(Buffer.from(rcBuilt.manifestText, "utf8"))).toBe(RC1_MANIFEST_SHA256);
    expect(manifestProblems(rcBuilt.manifest)).toEqual([]);
    expect(rcBuilt.manifest.source).toEqual({ name: "@zodiacs/engine", version: "3.1.0-rc.1", tag: null, commit: RC1.sourceCommit, archiveSha256: RC1.sha256 });
    expect(rcBuilt.manifest.c04).toBe("absent-verified");
    expect(rcBuilt.manifest.exports).toEqual(built.manifest.exports);
    // The same 82 dist/ files as 3.0.0's, but for the hashed names of the modules this build changed or renamed.
    const unhashed = (files) => files.map((path) => path.replace(/-[A-Za-z0-9_-]{8}(\.d\.ts|\.js)$/u, "$1")).sort(byBytes);
    expect(rcBuilt.plan.files).toHaveLength(82);
    expect(unhashed(rcBuilt.plan.files)).toEqual(unhashed(built.plan.files));
    expect(rcMinimal.size).toBe(86);
    expect(retainedAudit(rcUpstream, ["package/LICENSE", ...rcBuilt.plan.files.map((path) => `package/${path}`)])).toEqual({ ...audit.retained });
    expect(audit.retained).toEqual({ files: 83, bytes: 790_915, digest: "b3978d4cfd0134a298b1aa35525cadaa668dd309ace41c2d91f681a2c0ea792f" });
    expect(audit.omitted).toEqual(rcBuilt.omittedFiles.map((path) => `package/${path}`));
    expect(audit.omitted).toEqual(REVIEWED_ARCHIVES[RECORD.sha256].omitted.map(renamed));
    for (const document of ["NOTICE", "LICENSING.md"]) expect(text(rcMinimal, document)).toContain("zodiacs-engine-3.1.0-rc.1.tgz");
    expect(rcMinimal.get("package/LICENSE").equals(upstream.get("package/LICENSE"))).toBe(true);
  });

  it("drops the sections 3.0.0's reviews drop, probe by probe, and keeps Owner confirmations, which names the pack's file and holds none of it", () => {
    const digests = { NOTICE: sha256(rcUpstream.get("package/NOTICE")), "LICENSING.md": sha256(rcUpstream.get("package/LICENSING.md")) };
    expect(digests).toEqual({ NOTICE: "bfe6d961282263959227e6818d3172455d7e1ddd8b9d42e3bcd94adaf55fba19", "LICENSING.md": "98033c54c8c13673b1d27c75b72e993fa5ee87f568b2f48becf4003a29e1de28" });
    let probes = 0;
    for (const document of ["NOTICE", "LICENSING.md"]) {
      const review = REVIEWS[document][digests[document]];
      expect(review.version).toBe("3.1.0-rc.1");
      const previous = Object.values(REVIEWS[document]).find((item) => item.version === "3.0.0");
      expect(review.sections.filter(([, decision]) => decision === "drop").map(([title]) => title)).toEqual(previous.sections.filter(([, decision]) => decision === "drop").map(([title]) => title));
      for (const [title, decision, list] of review.sections) {
        if (decision !== "drop") continue;
        for (const probe of list) {
          expect([...rcUpstream.values()].some((bytes) => bytes.includes(probe)), `${document} ${title}: ${probe} is in the full archive`).toBe(true);
          expect([...rcMinimal].filter(([, bytes]) => bytes.includes(probe)).map(([path]) => path), `${document} ${title}: ${probe}`).toEqual([]);
          probes += 1;
        }
        // The pack's file name is no probe: the kept Owner confirmations section names it.
        expect(list, `${document} ${title}`).not.toContain("de440-1790-2210");
      }
    }
    expect(probes).toBeGreaterThanOrEqual(30);
    const licensing = text(rcMinimal, "LICENSING.md");
    expect(licensing).toContain("## Owner confirmations, 7 December 2026");
    expect(licensing).toContain("de440-1790-2210.v2.zeph");
    expect(licensing).not.toContain("## DE440 pack");
    expect(licensing).not.toContain("## Minor-body tables");
    expect(forbiddenFindings(rcMinimal)).toEqual([]);
  });

  it("holds no C04 marker or name in dist/, NOTICE, LICENSE or package.json, no value marker anywhere, and in LICENSING.md the seven names its pin lists", () => {
    const outside = [...rcMinimal].filter(([path]) => path !== "package/LICENSING.md");
    expect(outside.map(([path]) => path)).toEqual(expect.arrayContaining(["package/LICENSE", "package/NOTICE", "package/package.json", "package/dist/index.js", "package/dist/deltat.d.ts"]));
    expect(outside).toHaveLength(85);
    for (const [path, bytes] of outside) {
      const latin1 = bytes.toString("latin1");
      expect(unpinned(new Map([[path, bytes]])).markers, path).toEqual([]);
      for (const { pattern } of C04_PATTERNS) expect(latin1.match(pattern), path).toBeNull();
      expect(latin1.includes("C04"), path).toBe(false);
      expect(/eopc04/iu.test(latin1), path).toBe(false);
    }
    const licensing = rcMinimal.get("package/LICENSING.md");
    expect(sha256(licensing)).toBe(RC1_LICENSING_SHA256);
    for (const marker of VALUE_MARKERS) for (const [path, bytes] of rcMinimal) expect(bytes.includes(marker), `${path} ${marker}`).toBe(false);
    expect(found(unpinned(rcMinimal))).toEqual(NAMES.map((name) => `package/LICENSING.md ${name}`).sort());
    // The record of the removal, in the kept sections that name the series.
    const flat = licensing.toString("utf8").replace(/\s+/gu, " ");
    expect(flat).toContain("From 3.1.0-rc.1 the package holds no value of the C04 series or derived from it");
    expect(flat).toContain("EOP 20 C04, `eopc04.1962-now`, removed in 3.1.0-rc.1.");
    // The registry's entry: this archive, the generated LICENSING.md alone, pinned to its bytes and its names.
    const entry = C04_FREE_ARCHIVES[RC1.sha256];
    expect(entry.version).toBe("3.1.0-rc.1");
    expect(entry.evidence).toContain("docs/evidence/3.1.0-rc.1-20261207/");
    expect(Object.keys(entry.prose)).toEqual(["package/LICENSING.md"]);
    expect(entry.prose["package/LICENSING.md"]).toMatchObject({ sha256: RC1_LICENSING_SHA256, names: NAMES });
    expect(rcBuilt.c04).toEqual({
      status: "absent-verified", markers: [], listed: true,
      exempted: expect.arrayContaining(NAMES.map((marker) => expect.objectContaining({ path: "package/LICENSING.md", marker })))
    });
    expect(rcBuilt.c04.exempted).toHaveLength(NAMES.length);
  });

  it("fails closed to present: a changed byte of LICENSING.md, a value marker even in pinned bytes, a name anywhere else, a pin on another file, other names", () => {
    const files = new Map(rcMinimal);
    expect(c04Status({ files, archiveSha256: RC1.sha256 }).status).toBe("absent-verified");
    const licensing = files.get("package/LICENSING.md");
    // One byte, far from any name of the series: every name counts again, and says why.
    const flipped = Buffer.from(licensing);
    flipped[flipped.length - 2] ^= 1;
    const tampered = c04Status({ files: new Map(files).set("package/LICENSING.md", flipped), archiveSha256: RC1.sha256 });
    expect(tampered.status).toBe("present");
    // Each name, and the pin itself, which the changed bytes do not meet.
    expect(found(tampered)).toEqual([...NAMES, RC1_LICENSING_SHA256].map((name) => `package/LICENSING.md ${name}`).sort());
    for (const item of tampered.markers) expect(item.what).toContain(`package/LICENSING.md has SHA-256 ${sha256(flipped)}, not the ${RC1_LICENSING_SHA256} its exemption pins`);
    expect(tampered.exempted).toEqual([]);
    expect(c04Status({ files: new Map(files).set("package/LICENSING.md", Buffer.concat([licensing, Buffer.from(" ")])), archiveSha256: RC1.sha256 }).status).toBe("present");
    // A value marker is never exempt, even in bytes a registry pins with every name they hold.
    for (const marker of VALUE_MARKERS) {
      const marked = Buffer.concat([licensing, Buffer.from(`${marker}\n`)]);
      const registry = { [RC1.sha256]: { version: "3.1.0-rc.1", prose: { "package/LICENSING.md": { sha256: sha256(marked), names: NAMES } } } };
      const status = c04Status({ files: new Map(files).set("package/LICENSING.md", marked), archiveSha256: RC1.sha256, registry });
      expect(status.status, marker).toBe("present");
      expect(found(status), marker).toEqual([`package/LICENSING.md ${marker}`]);
    }
    // A name or a value marker in dist/, NOTICE, package.json or LICENSE, which no pin covers.
    for (const [path, planted] of [["dist/index.js", "// IERS EOP 20 C04\n"], ["dist/deltat.d.ts", "/** from C04 */\n"], ["dist/receipt.js", '"DJ9UAUID[CT7iAMAB"\n'], ["NOTICE", "UT1 from IERS 20 C04.\n"], ["package.json", "{\"from\": \"C04\"}\n"], ["LICENSE", "6371988c510a1c6c\n"]]) {
      const changed = new Map(files).set(`package/${path}`, Buffer.concat([files.get(`package/${path}`), Buffer.from(planted)]));
      expect(c04Status({ files: changed, archiveSha256: RC1.sha256 }).status, path).toBe("present");
    }
    // A pin on NOTICE, with its very bytes and names, is not honoured: only LICENSING.md is a prose record.
    const notice = Buffer.concat([files.get("package/NOTICE"), Buffer.from("IERS EOP 20 C04\n")]);
    const noticePin = { [RC1.sha256]: { version: "3.1.0-rc.1", prose: { ...C04_FREE_ARCHIVES[RC1.sha256].prose, "package/NOTICE": { sha256: sha256(notice), names: ["C04", "EOP 20 C04", "IERS EOP 20 C04"] } } } };
    const pinned = c04Status({ files: new Map(files).set("package/NOTICE", notice), archiveSha256: RC1.sha256, registry: noticePin });
    expect(pinned.status).toBe("present");
    expect(found(pinned)).toEqual(["package/NOTICE C04", "package/NOTICE EOP 20 C04", "package/NOTICE IERS EOP 20 C04", `package/NOTICE ${sha256(notice)}`].sort());
    expect(pinned.markers.find((item) => item.marker === sha256(notice)).what).toContain("package/NOTICE is not a prose record that C04_PROSE_PATHS lists");
    // The right bytes under a pin that lists other names, or under no entry for this archive.
    const fewer = { [RC1.sha256]: { version: "3.1.0-rc.1", prose: { "package/LICENSING.md": { sha256: RC1_LICENSING_SHA256, names: NAMES.slice(1) } } } };
    const listedOther = c04Status({ files, archiveSha256: RC1.sha256, registry: fewer });
    expect(listedOther.status).toBe("present");
    for (const item of listedOther.markers) expect(item.what).toContain(`the names found in package/LICENSING.md are ${listed(NAMES)}, not the ${listed(NAMES.slice(1))} its exemption lists`);
    expect(c04Status({ files, archiveSha256: RC1.sha256, registry: { [RECORD.sha256]: C04_FREE_ARCHIVES[RC1.sha256] } }).status).toBe("present");
    // 3.0.0, even with its own LICENSING.md pinned, holds C04's values in dist/ and its names in NOTICE.
    const old = c04Status({ files: built.files, archiveSha256: RECORD.sha256, registry: { [RECORD.sha256]: { version: "3.0.0", prose: { "package/LICENSING.md": { sha256: sha256(built.files.get("package/LICENSING.md")), names: [] } } } } });
    expect(old.status).toBe("present");
    expect(found(old)).toEqual(expect.arrayContaining(["package/dist/chunk-LTALVVC6.js 064d98b4a531053a", "package/dist/chunk-BHJXUY67.js 6371988c510a1c6c", "package/NOTICE EOP 20 C04"]));
  });

  it("fails closed to present when the pinned LICENSING.md is emptied or removed: every pin must be met by the files themselves", () => {
    const files = new Map(rcMinimal);
    const emptied = c04Status({ files: new Map(files).set("package/LICENSING.md", Buffer.alloc(0)), archiveSha256: RC1.sha256 });
    expect(emptied.status).toBe("present");
    expect(emptied.markers).toEqual([{ path: "package/LICENSING.md", marker: RC1_LICENSING_SHA256, what: `the SHA-256 that the prose exemption of C04_FREE_ARCHIVES pins; not met: package/LICENSING.md has SHA-256 ${sha256(Buffer.alloc(0))}, not the ${RC1_LICENSING_SHA256} its exemption pins` }]);
    expect(emptied.exempted).toEqual([]);
    const removed = new Map(files);
    removed.delete("package/LICENSING.md");
    const missing = c04Status({ files: removed, archiveSha256: RC1.sha256 });
    expect(missing.status).toBe("present");
    expect(missing.markers).toEqual([{ path: "package/LICENSING.md", marker: RC1_LICENSING_SHA256, what: "the SHA-256 that the prose exemption of C04_FREE_ARCHIVES pins; not met: package/LICENSING.md is not in the package" }]);
    // The pinned bytes with none of the names (a pin made for them, so only the names differ): not met either.
    const plain = Buffer.from("# Licensing\n\nNo series is named here.\n");
    const registry = { [RC1.sha256]: { version: "3.1.0-rc.1", prose: { "package/LICENSING.md": { sha256: sha256(plain), names: NAMES } } } };
    const nameless = c04Status({ files: new Map(files).set("package/LICENSING.md", plain), archiveSha256: RC1.sha256, registry });
    expect(nameless.status).toBe("present");
    expect(nameless.markers.map((item) => item.what)).toEqual([`the SHA-256 that the prose exemption of C04_FREE_ARCHIVES pins; not met: the names found in package/LICENSING.md are none, not the ${listed(NAMES)} its exemption lists`]);
    // The archive's own pinned bytes stay absent-verified.
    expect(c04Status({ files, archiveSha256: RC1.sha256 }).status).toBe("absent-verified");
  });

  it("names the series' files in any case, eopc04.1962-now planted in NOTICE among them, and no token that only contains eopc04", () => {
    const files = new Map(rcMinimal);
    const planted = c04Status({ files: new Map(files).set("package/NOTICE", Buffer.concat([files.get("package/NOTICE"), Buffer.from("source: eopc04.1962-now\n")])), archiveSha256: RC1.sha256 });
    expect(planted.status).toBe("present");
    expect(found(planted)).toEqual(["package/NOTICE eopc04.1962-now"]);
    const tokens = (value) => c04Status({ files: new Map([["package/x.js", Buffer.from(value)]]), archiveSha256: "ab".repeat(32), registry: { ["ab".repeat(32)]: {} } }).markers.map((item) => item.marker);
    for (const [value, token] of [["source: eopc04.1962-now.", "eopc04.1962-now"], ["scripts/time-scale-sources/eopc04-1972.txt", "eopc04-1972.txt"], ["EOPC04.1962-NOW", "EOPC04.1962-NOW"],
      ["https://hpiers.obspm.fr/eoppc/eop/eopc04/readme", "eopc04"], ["(`eopc04_20.1962-now`)", "eopc04_20.1962-now"], ["file_eopc04.txt", "eopc04.txt"]]) {
      expect(tokens(value), value).toEqual([token]);
    }
    for (const value of ["geopc04", "teopc04.1962-now", "eopc0", "eop_c04", "EOP_C04_20u24.62-NOW254.txt"]) expect(tokens(value), value).toEqual([]);
  });

  it("checks the manifest's c04 both ways under --verify: present beside a tarball that is absent-verified is refused, exit 5", async () => {
    const directory = join(temp, "rc1-c04-flipped");
    mkdirSync(directory);
    const manifest = JSON.parse(rcBuilt.manifestText);
    expect(manifest.c04).toBe("absent-verified");
    manifest.c04 = "present";
    writeFileSync(join(directory, "MANIFEST.json"), `${JSON.stringify(manifest, null, 2)}\n`);
    writeFileSync(join(directory, manifest.tarball.name), rcBuilt.tarball);
    expect(manifestProblems(manifest)).toEqual([]);
    expect(verifyBundle(join(directory, "MANIFEST.json"))).toEqual(["the manifest says c04 is present, but the tarball and C04_FREE_ARCHIVES make it absent-verified"]);
    const result = await cli(["--verify", join(directory, "MANIFEST.json")]);
    expect(result.code).toBe(5);
    expect(result.stderr).toContain("the manifest says c04 is present, but the tarball and C04_FREE_ARCHIVES make it absent-verified");
    // And 3.0.0's genuine pair, which says present, still verifies: its tarball is present.
    expect(built.manifest.c04).toBe("present");
    const genuine = join(temp, "rc1-c04-genuine-3.0.0");
    mkdirSync(genuine);
    writeFileSync(join(genuine, "MANIFEST.json"), built.manifestText);
    writeFileSync(join(genuine, built.tarballName), built.tarball);
    expect(verifyBundle(join(genuine, "MANIFEST.json"))).toEqual([]);
  });

  it("inventories the time scales from USNO and finals2000A.all with no C04, and 3.0.0's other datasets under this build's names", () => {
    const previous = REVIEWED_ARCHIVES[RECORD.sha256].datasets;
    const anew = ["delta-t-table", "delta-t-uncertainty", "time-scale-tables", "tt-minus-tai"];
    expect(audit.datasets.map((item) => item.id)).toEqual(previous.map((item) => item.id));
    for (const [index, item] of audit.datasets.entries()) {
      const before = previous[index];
      if (anew.includes(item.id)) continue;
      expect({ ...item, files: [...item.files] }, item.id).toMatchObject({ dataset: before.dataset, scope: before.scope, licence: before.licence, status: before.status, files: before.files.map(renamed) });
    }
    expect(rcBuilt.manifestText).not.toMatch(/C04/u);
    const inventory = [...rcBuilt.manifest.dataInventory.retained, ...rcBuilt.manifest.dataInventory.omitted];
    const byId = (id) => inventory.find((item) => item.id === id);
    const deltaT = byId("delta-t-table");
    expect(deltaT.files).toEqual(["package/dist/chunk-5XND6IN2.js"]);
    expect(deltaT.scope).toContain("the whole-year rows of 1941.0 to 1973.0 of USNO's historic_deltat.data");
    expect(deltaT.scope).toContain("from 1974.0 values derived from IERS finals2000A.all (Bulletin A) of 2026-09-24, whose rows begin on 1973-01-02");
    expect(deltaT.licence).toContain("historic_deltat.data: a work of the US Government");
    expect(text(rcMinimal, "dist/chunk-5XND6IN2.js")).toContain('digest: "8b631e8e2776bd7d"');
    const scales = byId("time-scale-tables");
    expect(scales.files).toEqual(["package/dist/chunk-RSFJRXRT.js"]);
    expect(scales.scope).toContain("from IERS finals2000A.all (Bulletin A) of 2026-09-24 alone, a knot on 1973-01-02 (MJD 41684)");
    expect(scales.licence).toBe("leap-seconds.list: in the public domain, as its header states; finals2000A.all: Distribution Statement A, approved for public release");
    const chunk = text(rcMinimal, "dist/chunk-RSFJRXRT.js");
    for (const field of ["from: 41684,", "to: 61680,", "step: 3,", "firstYear: 1973,", 'digest: "e9c16e213326bfa3"']) expect(chunk, field).toContain(field);
    for (const field of ["from: 41317,", "finalsFrom:", "earlyError"]) expect(chunk, field).not.toContain(field);
    expect(byId("tt-minus-tai").files).toEqual(["package/dist/chunk-RSFJRXRT.js", "package/dist/receipt.js", "package/dist/time-bands-BC8FFCUK.d.ts", "package/dist/time-scale-B2wYx-ea.d.ts"]);
    // The band, its floor and slope derived again for this candidate; the generated LICENSING.md restates both, so it is a holder.
    const band = byId("delta-t-uncertainty");
    expect(band.files).toEqual(["package/LICENSING.md", "package/dist/chunk-5XND6IN2.js"]);
    for (const value of ["with its floor of 0.46 s", "0.61 s a year (0.61 * h - 2.3052668 s at h years)"]) expect(band.scope, value).toContain(value);
    for (const value of ["docs/platform/evidence/deltat-2026-09-25/", "every day from 1962-01-01 to 1971-12-31", "over 134 launches from 1851 to 2025", "docs/evidence/3.1.0-rc.1-20261207/sigma/"]) expect(band.licence, value).toContain(value);
    expect(byId("delta-t-uncertainty").licence).not.toBe(REVIEWED_ARCHIVES[RECORD.sha256].datasets.find((item) => item.id === "delta-t-uncertainty").licence);
    expect(text(rcMinimal, "LICENSING.md")).toContain("The 0.46 s floor before 1956 and the 0.61 s a year");
    for (const value of ["var SIG = [", "0.61 * h - 2.3052668"]) expect(text(rcMinimal, "dist/chunk-5XND6IN2.js"), value).toContain(value);
    const sigma = (name) => JSON.parse(readFileSync(at(`docs/evidence/3.1.0-rc.1-20261207/sigma/${name}.json`), "utf8"));
    expect(sigma("floor")).toMatchObject({ derivedFloorSeconds: 0.46, unchanged: true, binding: { grid: "every day at 0h UTC, 1962-01-01 to 1971-12-31" } });
    expect(sigma("slope")).toMatchObject({ derivedSlopeSecondsPerYear: 0.61, unchanged: true, constantSeconds: 2.3052668, binding: { window: "1851-2025", launches: 134 } });
    const holders = inventory.filter((item) => item.files.includes("package/NOTICE") || item.files.includes("package/LICENSING.md")).map((item) => item.id);
    expect(holders).toEqual(["delta-t-uncertainty", "iau-2000-frame-bias-text", "iau-2006-mean-obliquity", "iers-equinox-complementary-terms", "sky-constants"]);
    // Bound to the kept text: a review that dropped Owner confirmations would leave the band's marker unmet.
    const review = REVIEWS["LICENSING.md"][sha256(rcUpstream.get("package/LICENSING.md"))];
    const dropping = { ...REVIEWS, "LICENSING.md": { [sha256(rcUpstream.get("package/LICENSING.md"))]: { ...review, sections: review.sections.map((row) => (row[0] === "Owner confirmations, 7 December 2026" ? [row[0], "drop", ["Dias, the sole owner and operator"]] : row)) } } };
    expect(() => buildMinimal({ members: rcUpstream, source: rcSource, reviews: dropping })).toThrow(/package\/LICENSING\.md should hold the retained dataset delta-t-uncertainty/u);
    // The sweep, as for 3.0.0: every file with a long decimal constant is held by a dataset.
    const held = new Set(audit.datasets.flatMap((item) => item.files));
    const unheld = [];
    for (const [path, bytes] of rcUpstream) {
      if (!/\.js$/u.test(path) || path.includes("/tzdb-")) continue;
      const code = bytes.toString("utf8").split("\n").filter((line) => !/^\s*(?:\/\/|\*)/u.test(line)).join("\n");
      const decimals = [...new Set(code.match(/(?<![\w.])-?\d+\.\d{4,}(?:e-?\d+)?/gu) ?? [])].filter((value) => value !== "359.99999999999994");
      if (decimals.length > 0 && !held.has(path)) unheld.push(`${path}: ${decimals.slice(0, 4).join(" ")}`);
    }
    expect(unheld).toEqual([]);
  });

  describe("from a repository whose HEAD carries it", () => {
    // A repository made here that borrows this one's objects, with HEAD a child of the archive's source commit
    // whose committed artifacts/archives.json is this checkout's, so the command runs as it will once the
    // archive's entry is committed, whatever this checkout's HEAD holds.
    let fixture;
    let registry;
    const gitIn = (cwd, args, input) => execFileSync("git", ["-c", "commit.gpgSign=false", "-c", "tag.gpgSign=false", "-C", cwd, ...args], { env, input, maxBuffer: 64 * 1024 * 1024 }).toString("utf8").trim();
    const tree = (files) => gitIn(fixture, ["mktree"], `${Object.entries(files).map(([name, value]) => (Buffer.isBuffer(value) || typeof value === "string"
      ? `100644 blob ${gitIn(fixture, ["hash-object", "-w", "--stdin"], value)}\t${name}`
      : `040000 tree ${tree(value)}\t${name}`)).join("\n")}\n`);
    const commit = (files) => gitIn(fixture, ["commit-tree", tree(files), "-p", RC1.sourceCommit, "-m", "fixture"]);
    beforeAll(() => {
      fixture = join(temp, "rc1-repo");
      mkdirSync(fixture);
      gitIn(fixture, ["-c", "init.defaultBranch=main", "init", "-q"]);
      const common = resolve(ROOT, gitIn(ROOT, ["rev-parse", "--git-common-dir"]));
      writeFileSync(join(fixture, ".git", "objects", "info", "alternates"), `${join(common, "objects")}\n`);
      registry = readFileSync(at("artifacts/archives.json"));
      gitIn(fixture, ["update-ref", "refs/heads/main", commit({ artifacts: { "archives.json": registry } })]);
      mkdirSync(join(fixture, "artifacts"));
      writeFileSync(join(fixture, "artifacts", "archives.json"), registry);
      // A tag of the untagged candidate, made of a tree that carries it as a tag's tree must.
      gitIn(fixture, ["tag", "v3.1.0-rc.1", commit({
        "package.json": rcUpstream.get("package/package.json"),
        LICENSE: rcUpstream.get("package/LICENSE"),
        NOTICE: rcUpstream.get("package/NOTICE"),
        "LICENSING.md": rcUpstream.get("package/LICENSING.md"),
        artifacts: { "archives.json": registry, [RC1.file]: rcArchive, [RC1.file.replace(/\.tgz$/u, ".sha256")]: `${RC1.sha256}  ${RC1.file}\n` }
      })]);
    }, TIMEOUT);

    it("--require-c04-free writes the reviewed package, absent-verified, and --verify passes it; a changed byte of its LICENSING.md does not", async () => {
      const out = join(temp, "rc1-c04-free");
      const result = await cli(["--archive", archiveOf("3.1.0-rc.1"), "--out", out, "--require-c04-free"], { root: fixture });
      expect(result.code, result.stderr).toBe(0);
      expect(result.stdout).toContain(`(${RC1_TARBALL_BYTES} bytes, SHA-256 ${RC1_TARBALL_SHA256})`);
      expect(result.stdout).toContain("c04 absent-verified (7 names of the series exempt in package/LICENSING.md, by its pinned SHA-256)");
      const tarball = readFileSync(join(out, "zodiacs-engine-tropical-minimal-3.1.0-rc.1.tgz"));
      expect(tarball.equals(rcBuilt.tarball)).toBe(true);
      expect(readFileSync(join(out, "MANIFEST.json"), "utf8")).toBe(rcBuilt.manifestText);
      expect(verifyBundle(join(out, "MANIFEST.json"))).toEqual([]);
      const verified = await cli(["--verify", join(out, "MANIFEST.json")]);
      expect(verified.code, verified.stderr).toBe(0);
      // One byte of the delivered LICENSING.md: not the reviewed build, and, under an audit made to accept that
      // build, not absent-verified either.
      const changed = join(temp, "rc1-c04-changed");
      mkdirSync(changed);
      const members = readArchive(tarball);
      const licensing = Buffer.from(members.get("package/LICENSING.md"));
      licensing[licensing.length - 2] ^= 1;
      members.set("package/LICENSING.md", licensing);
      const repacked = gzipStored(writeTar([...members].map(([path, bytes]) => ({ path, bytes }))));
      const manifest = JSON.parse(rcBuilt.manifestText);
      Object.assign(manifest.files.find((file) => file.path === "package/LICENSING.md"), { sha256: sha256(licensing) });
      Object.assign(manifest.tarball, { bytes: repacked.length, sha256: sha256(repacked) });
      writeFileSync(join(changed, "MANIFEST.json"), `${JSON.stringify(manifest, null, 2)}\n`);
      writeFileSync(join(changed, manifest.tarball.name), repacked);
      expect(verifyBundle(join(changed, "MANIFEST.json")).join("\n")).toMatch(/not the reviewed build of that archive/u);
      expect((await cli(["--verify", join(changed, "MANIFEST.json")])).code).toBe(5);
      const accepting = { ...REVIEWED_ARCHIVES, [RC1.sha256]: { ...audit, expectedTarballSha256: sha256(repacked), expectedTarballBytes: repacked.length } };
      expect(verifyBundle(join(changed, "MANIFEST.json"), { reviewedArchives: accepting })).toEqual(["the manifest says c04 is absent-verified, which the tarball and C04_FREE_ARCHIVES do not bear out"]);
    }, TIMEOUT);

    it("refuses any tag of the untagged candidate: from --tag, in buildMinimal, and in a manifest --verify reads", async () => {
      const out = join(temp, "rc1-tagged");
      const found = sourceFromTag("v3.1.0-rc.1", { repo: fixture, checkout: fixture });
      expect(found.commit).toBe(RC1.sourceCommit);
      const result = await cli(["--tag", "v3.1.0-rc.1", "--out", out], { root: fixture });
      expect(result.code).toBe(1);
      expect(result.stderr).toContain("the tag v3.1.0-rc.1 names zodiacs-engine-3.1.0-rc.1.tgz, which the audit of 3.1.0-rc.1 records as untagged: no tag may name it");
      expect(existsSync(out)).toBe(false);
      for (const tag of ["v3.1.0-rc.1", "v3.0.0", "3.1.0-rc.1"]) {
        expect(() => buildMinimal({ members: rcUpstream, source: { ...rcSource, tag, tagCommit: RC1.sourceCommit } }), tag).toThrow(/records as untagged: no tag may name it/u);
      }
      const tagged = join(temp, "rc1-tagged-manifest");
      mkdirSync(tagged);
      const manifest = JSON.parse(rcBuilt.manifestText);
      manifest.source.tag = "v3.1.0-rc.1";
      writeFileSync(join(tagged, "MANIFEST.json"), `${JSON.stringify(manifest, null, 2)}\n`);
      writeFileSync(join(tagged, manifest.tarball.name), rcBuilt.tarball);
      expect(verifyBundle(join(tagged, "MANIFEST.json"))).toEqual(["the manifest's source.tag v3.1.0-rc.1 names an archive that its audit records as untagged, so its source.tag must be null"]);
    }, TIMEOUT);
  });
});

describe("3.1.0-rc.2: 3.1.0-rc.1's package with TIME_SCALE_DATA, established free of C04", () => {
  const RC1 = CARRIED.find((entry) => entry.version === "3.1.0-rc.1");
  const RC2 = CARRIED.find((entry) => entry.version === "3.1.0-rc.2");
  /** Its golden package and manifest, and its generated LICENSING.md, whose names of C04 its own pin exempts. */
  const RC2_TARBALL_SHA256 = "0ff349828022672abd1e37e729fd425de9b32f2a6feb1c38aaac0f977b517c6c";
  const RC2_TARBALL_BYTES = 914_008;
  const RC2_MANIFEST_SHA256 = "2372b77c64f3766b5df7bb99b2c02881b7953c98d4d1c79b77ca7a4aa72a022e";
  const RC2_LICENSING_SHA256 = "4eaecf70d30150344380cf0c5f7b98946c7cea883d0e66ca85b684b292d3faa6";
  const RC1_LICENSING_SHA256 = "c7e058629a224a852dce1e04e5eec4d75f9b1a4854be05a7a1f5e9ee7acfcfc7";
  const NAMES = ["C04", "EOP 20 C04", "IERS EOP 20 C04", "IERS EOP C04", "eopc04", "eopc04-1972.txt", "eopc04.1962-now"];
  /** The new declaration file, which holds the type of TIME_SCALE_DATA and no value. */
  const DECLARATION = "dist/time-scale-data-C_2js6Ne.d.ts";
  /** The files of 3.1.0-rc.1's package under this build's names, found independently of the script's map. */
  const RENAMED = {
    "dist/api-BFsYozbX.d.ts": "dist/api-_kWtbtKu.d.ts",
    "dist/ayanamsa-B7kbU8q7.d.ts": "dist/ayanamsa-CIk98C_9.d.ts",
    "dist/chunk-EUK3DYUB.js": "dist/chunk-T7S2V3M4.js",
    "dist/chunk-JSDMRG5I.js": "dist/chunk-EZNNSOVC.js",
    "dist/chunk-K6MR6GL3.js": "dist/chunk-TCZ56JZS.js",
    "dist/chunk-MLDSOPVF.js": "dist/chunk-XRCV4UHB.js",
    "dist/chunk-RSFJRXRT.js": "dist/chunk-GTABQMLZ.js",
    "dist/chunk-ZBFIDPQP.js": "dist/chunk-POXCUKPQ.js",
    "dist/chunk-ZUXPWKMB.js": "dist/chunk-ITOAWQSE.js",
    "dist/ephemeris-lGj96Zgl.d.ts": "dist/ephemeris-eKZ9ckPN.d.ts",
    "dist/houses-BQB-3Q5d.d.ts": "dist/houses-CDqtW-_w.d.ts",
    "dist/internal-math-D5cYl-mT.d.ts": "dist/internal-math-CkgMWr3l.d.ts",
    "dist/rulers-CFIjbzBw.d.ts": "dist/rulers-BdqAnfUy.d.ts",
    "dist/time-bands-BC8FFCUK.d.ts": "dist/time-bands-MNwcfxuo.d.ts",
    "dist/time-scale-B2wYx-ea.d.ts": "dist/time-scale-D_3BzyIb.d.ts",
    "dist/types-97ssVEk_.d.ts": "dist/types-DRkVuNpv.d.ts",
    "dist/zone-history-Dxg80Ce4.d.ts": "dist/zone-history-BGWw1hzz.d.ts"
  };
  const renamed = (path) => (Object.hasOwn(RENAMED, strip(path)) ? `package/${RENAMED[strip(path)]}` : path);
  const unpinned = (files) => c04Status({ files, archiveSha256: RC2.sha256, registry: { [RC2.sha256]: { version: "3.1.0-rc.2" } } });
  const found = (status) => status.markers.map(({ path, marker }) => `${path} ${marker}`).sort();
  /** A generated notice split at its first copied section: the preamble the script writes, and the archive's text. */
  const parts = (files, document) => {
    const whole = text(files, document);
    const at = whole.indexOf(document === "NOTICE" ? "\nAstronomy Engine\n----" : "\n# Licensing gate\n") + 1;
    expect(at, document).toBeGreaterThan(0);
    return { preamble: whole.slice(0, at), copied: whole.slice(at) };
  };
  const env = {
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_"))),
    GIT_AUTHOR_NAME: "Zodiacs Admin", GIT_AUTHOR_EMAIL: "admin@zodiacs.org", GIT_AUTHOR_DATE: "2026-12-08T00:00:00Z",
    GIT_COMMITTER_NAME: "Zodiacs Admin", GIT_COMMITTER_EMAIL: "admin@zodiacs.org", GIT_COMMITTER_DATE: "2026-12-08T00:00:00Z"
  };
  let rc1Upstream;
  let rc1Built;
  let rc1Minimal;
  let rcUpstream;
  let rcSource;
  let rcBuilt;
  let rcMinimal;
  let audit;
  beforeAll(() => {
    expect(RC1, "artifacts/archives.json carries 3.1.0-rc.1").toBeTruthy();
    expect(RC2, "artifacts/archives.json carries 3.1.0-rc.2").toBeTruthy();
    const rc1Archive = readFileSync(archiveOf("3.1.0-rc.1"));
    expect(sha256(rc1Archive)).toBe(RC1.sha256);
    rc1Upstream = readArchive(rc1Archive);
    rc1Built = buildMinimal({ members: rc1Upstream, source: { version: "3.1.0-rc.1", tag: null, commit: RC1.sourceCommit, archiveSha256: RC1.sha256, archiveFile: RC1.file } });
    rc1Minimal = readArchive(rc1Built.tarball);
    const rcArchive = readFileSync(archiveOf("3.1.0-rc.2"));
    expect(sha256(rcArchive)).toBe(RC2.sha256);
    rcUpstream = readArchive(rcArchive);
    rcSource = { version: "3.1.0-rc.2", tag: null, commit: RC2.sourceCommit, archiveSha256: RC2.sha256, archiveFile: RC2.file };
    rcBuilt = buildMinimal({ members: rcUpstream, source: rcSource });
    rcMinimal = readArchive(rcBuilt.tarball);
    audit = REVIEWED_ARCHIVES[RC2.sha256];
  }, TIMEOUT);

  it("builds the reviewed package: its tarball and manifest, 3.1.0-rc.1's profile under this build's names with one more declaration, and an untagged source", () => {
    expect(RC2).toMatchObject({ sha256: "15faa40c3f83c5b8adb5c116a7fd6490ff9c7befd1db1209d279adf5fa76d7bc", bytes: 2_900_642, files: 108, sourceCommit: "29e3736cfc65c69c3342c6f201355994cdcb9dde" });
    expect(audit).toMatchObject({ version: "3.1.0-rc.2", expectedCommit: RC2.sourceCommit, expectedTag: null, expectedTagCommit: null, expectedTarballSha256: RC2_TARBALL_SHA256, expectedTarballBytes: RC2_TARBALL_BYTES });
    expect(sha256(rcBuilt.tarball)).toBe(RC2_TARBALL_SHA256);
    expect(rcBuilt.tarball.length).toBe(RC2_TARBALL_BYTES);
    expect(sha256(Buffer.from(rcBuilt.manifestText, "utf8"))).toBe(RC2_MANIFEST_SHA256);
    expect(manifestProblems(rcBuilt.manifest)).toEqual([]);
    expect(rcBuilt.manifest.source).toEqual({ name: "@zodiacs/engine", version: "3.1.0-rc.2", tag: null, commit: RC2.sourceCommit, archiveSha256: RC2.sha256 });
    expect(rcBuilt.manifest.c04).toBe("absent-verified");
    expect(rcBuilt.manifest.exports).toEqual(rc1Built.manifest.exports);
    // 3.1.0-rc.1's 82 dist/ files, renamed where this build's hashes moved, and the declaration of TIME_SCALE_DATA.
    expect(rcBuilt.plan.files).toEqual([...rc1Built.plan.files.map((path) => strip(renamed(`package/${path}`))), DECLARATION].sort(byBytes));
    expect(rcBuilt.plan.files).toHaveLength(83);
    expect(rcMinimal.size).toBe(87);
    expect(text(rcMinimal, DECLARATION)).toContain("declare const TIME_SCALE_DATA: TimeScaleData;");
    expect(retainedAudit(rcUpstream, ["package/LICENSE", ...rcBuilt.plan.files.map((path) => `package/${path}`)])).toEqual({ ...audit.retained });
    expect(audit.retained).toEqual({ files: 84, bytes: 793_855, digest: "50139ee8d12e674461f5f8946192d777515bc755ee2e39feb6fc8b47a4a854b2" });
    expect(audit.omitted).toEqual(rcBuilt.omittedFiles.map((path) => `package/${path}`));
    expect(audit.omitted).toEqual(REVIEWED_ARCHIVES[RC1.sha256].omitted.map(renamed));
    for (const document of ["NOTICE", "LICENSING.md"]) expect(text(rcMinimal, document)).toContain("zodiacs-engine-3.1.0-rc.2.tgz");
    expect(rcMinimal.get("package/LICENSE").equals(rc1Minimal.get("package/LICENSE"))).toBe(true);
  });

  it("holds 3.1.0-rc.1's notices: the same upstream bytes and reviews, every probe absent, and generated text that differs only in its preamble", () => {
    for (const document of ["NOTICE", "LICENSING.md", "LICENSE"]) {
      expect(rcUpstream.get(`package/${document}`).equals(rc1Upstream.get(`package/${document}`)), document).toBe(true);
    }
    for (const document of ["NOTICE", "LICENSING.md"]) {
      const review = REVIEWS[document][sha256(rcUpstream.get(`package/${document}`))];
      expect(review.version, document).toBe("3.1.0-rc.1");
      for (const [title, decision, list] of review.sections) {
        if (decision !== "drop") continue;
        for (const probe of list) {
          expect([...rcUpstream.values()].some((bytes) => bytes.includes(probe)), `${document} ${title}: ${probe} is in the full archive`).toBe(true);
          expect([...rcMinimal].filter(([, bytes]) => bytes.includes(probe)).map(([path]) => path), `${document} ${title}: ${probe}`).toEqual([]);
        }
      }
      // The copied sections are 3.1.0-rc.1's byte for byte; the preamble names this version, archive and file names.
      const before = parts(rc1Minimal, document);
      const after = parts(rcMinimal, document);
      expect(after.copied, document).toBe(before.copied);
      let preamble = before.preamble.replaceAll("3.1.0-rc.1", "3.1.0-rc.2").replaceAll(RC1.sha256, RC2.sha256);
      for (const [from, to] of Object.entries(RENAMED)) preamble = preamble.replaceAll(from, to);
      expect(after.preamble, document).toBe(preamble);
    }
    expect(forbiddenFindings(rcMinimal)).toEqual([]);
  });

  it("holds no C04 marker or name outside its LICENSING.md, whose own pin lists 3.1.0-rc.1's seven names; neither candidate's pin covers the other's file", () => {
    const outside = [...rcMinimal].filter(([path]) => path !== "package/LICENSING.md");
    expect(outside).toHaveLength(86);
    for (const [path, bytes] of outside) {
      const latin1 = bytes.toString("latin1");
      expect(unpinned(new Map([[path, bytes]])).markers, path).toEqual([]);
      expect(latin1.includes("C04"), path).toBe(false);
      expect(/eopc04/iu.test(latin1), path).toBe(false);
    }
    const licensing = rcMinimal.get("package/LICENSING.md");
    expect(sha256(licensing)).toBe(RC2_LICENSING_SHA256);
    expect(sha256(rc1Minimal.get("package/LICENSING.md"))).toBe(RC1_LICENSING_SHA256);
    expect(found(unpinned(rcMinimal))).toEqual(NAMES.map((name) => `package/LICENSING.md ${name}`).sort());
    const entry = C04_FREE_ARCHIVES[RC2.sha256];
    expect(entry.version).toBe("3.1.0-rc.2");
    for (const evidence of ["docs/evidence/3.1.0-rc.1-20261207/", "docs/evidence/3.1.0-rc.2-20261208/"]) expect(entry.evidence).toContain(evidence);
    expect(Object.keys(entry.prose)).toEqual(["package/LICENSING.md"]);
    expect(entry.prose["package/LICENSING.md"]).toMatchObject({ sha256: RC2_LICENSING_SHA256, names: NAMES });
    expect(rcBuilt.c04).toEqual({
      status: "absent-verified", markers: [], listed: true,
      exempted: expect.arrayContaining(NAMES.map((marker) => expect.objectContaining({ path: "package/LICENSING.md", marker })))
    });
    expect(rcBuilt.c04.exempted).toHaveLength(NAMES.length);
    // Each pin exempts its own candidate's bytes alone, and one changed byte counts every name again.
    expect(c04Status({ files: rcMinimal, archiveSha256: RC2.sha256, registry: { [RC2.sha256]: C04_FREE_ARCHIVES[RC1.sha256] } }).status).toBe("present");
    expect(c04Status({ files: rc1Minimal, archiveSha256: RC1.sha256, registry: { [RC1.sha256]: entry } }).status).toBe("present");
    const flipped = Buffer.from(licensing);
    flipped[flipped.length - 2] ^= 1;
    const tampered = c04Status({ files: new Map(rcMinimal).set("package/LICENSING.md", flipped), archiveSha256: RC2.sha256 });
    expect(tampered.status).toBe("present");
    expect(found(tampered)).toEqual([...NAMES, RC2_LICENSING_SHA256].map((name) => `package/LICENSING.md ${name}`).sort());
    expect(c04Status({ files: new Map(rcMinimal).set("package/dist/time.js", Buffer.concat([rcMinimal.get("package/dist/time.js"), Buffer.from("// IERS EOP 20 C04\n")])), archiveSha256: RC2.sha256 }).status).toBe("present");
  });

  it("inventories 3.1.0-rc.1's datasets under this build's names, the time-scale tables with TIME_SCALE_DATA, and no C04", () => {
    const previous = REVIEWED_ARCHIVES[RC1.sha256].datasets;
    expect(audit.datasets.map((item) => item.id)).toEqual(previous.map((item) => item.id));
    for (const [index, item] of audit.datasets.entries()) {
      const before = previous[index];
      if (item.id === "time-scale-tables") continue;
      expect({ ...item, files: [...item.files] }, item.id).toMatchObject({ dataset: before.dataset, scope: before.scope, licence: before.licence, status: before.status, files: before.files.map(renamed).sort() });
    }
    expect(rcBuilt.manifestText).not.toMatch(/C04/u);
    expect(rcBuilt.manifestText).not.toMatch(/eopc04/iu);
    const scales = audit.datasets.find((item) => item.id === "time-scale-tables");
    const scalesBefore = previous.find((item) => item.id === "time-scale-tables");
    expect(scales).toMatchObject({ dataset: scalesBefore.dataset, licence: scalesBefore.licence, status: "retained", files: ["package/dist/chunk-GTABQMLZ.js"] });
    expect(scales.scope.startsWith(`${scalesBefore.scope}; and TIME_SCALE_DATA`)).toBe(true);
    // The dates are the tables' own: the list's, and the UT1 table's MJDs 41684, 61307 and 61680 at 0h UTC.
    const chunk = text(rcMinimal, "dist/chunk-GTABQMLZ.js");
    const iso = (mjd) => new Date((mjd - 40_587) * 86_400_000).toISOString().slice(0, 10);
    for (const field of ["from: 41684,", "observedTo: 61307,", "to: 61680,", 'updated: "2026-07-06"', 'expires: "2027-06-28"', 'digest: "e9c16e213326bfa3"']) expect(chunk, field).toContain(field);
    expect(chunk).toContain(`ut1: /* @__PURE__ */ Object.freeze({ version: "2026-09-24", digest: "e9c16e213326bfa3", from: "${iso(41_684)}", observedTo: "${iso(61_307)}", to: "${iso(61_680)}" })`);
    expect(chunk).toContain('leapSeconds: /* @__PURE__ */ Object.freeze({ updated: "2026-07-06", expires: "2027-06-28" })');
    expect(audit.datasets.find((item) => item.id === "tt-minus-tai").files).toEqual(["package/dist/chunk-GTABQMLZ.js", "package/dist/receipt.js", "package/dist/time-bands-MNwcfxuo.d.ts", "package/dist/time-scale-D_3BzyIb.d.ts"]);
    // The sweep, as for 3.0.0 and 3.1.0-rc.1: every file with a long decimal constant is held by a dataset.
    const held = new Set(audit.datasets.flatMap((item) => item.files));
    const unheld = [];
    for (const [path, bytes] of rcUpstream) {
      if (!/\.js$/u.test(path) || path.includes("/tzdb-")) continue;
      const code = bytes.toString("utf8").split("\n").filter((line) => !/^\s*(?:\/\/|\*)/u.test(line)).join("\n");
      const decimals = [...new Set(code.match(/(?<![\w.])-?\d+\.\d{4,}(?:e-?\d+)?/gu) ?? [])].filter((value) => value !== "359.99999999999994");
      if (decimals.length > 0 && !held.has(path)) unheld.push(`${path}: ${decimals.slice(0, 4).join(" ")}`);
    }
    expect(unheld).toEqual([]);
  });

  it("gives a consumer TIME_SCALE_DATA from the root and ./time, one frozen object, through import and require()", () => {
    const consumer = join(temp, "rc2-consumer");
    const modules = join(consumer, "node_modules");
    unpackInto(rcMinimal, join(modules, "@zodiacs", "engine-tropical-minimal"));
    cpSync(at("node_modules/astronomy-engine"), join(modules, "astronomy-engine"), { recursive: true, filter: (path) => !basename(path).startsWith("._") });
    writeFileSync(join(consumer, "probe.mjs"), `
import { createRequire } from "node:module";
import * as root from "@zodiacs/engine-tropical-minimal";
import * as time from "@zodiacs/engine-tropical-minimal/time";
const require = createRequire(import.meta.url);
const required = require("@zodiacs/engine-tropical-minimal/time");
const data = time.TIME_SCALE_DATA;
console.log(JSON.stringify({
  version: root.ENGINE_VERSION,
  same: root.TIME_SCALE_DATA === data,
  required: required.TIME_SCALE_DATA === data,
  frozen: [Object.isFrozen(data), Object.isFrozen(data.leapSeconds), Object.isFrozen(data.ut1)],
  data
}));
`);
    const result = spawnSync(process.execPath, ["--no-warnings", "probe.mjs"], { cwd: consumer, encoding: "utf8", timeout: TIMEOUT });
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      version: "3.1.0-rc.2", same: true, required: true, frozen: [true, true, true],
      data: {
        leapSeconds: { updated: "2026-07-06", expires: "2027-06-28" },
        ut1: { version: "2026-09-24", digest: "e9c16e213326bfa3", from: "1973-01-02", observedTo: "2026-09-24", to: "2027-10-02" },
        expires: "2027-06-28"
      }
    });
    for (const declaration of ["dist/index.d.ts", "dist/time.d.ts"]) expect(text(rcMinimal, declaration), declaration).toMatch(/\bTIME_SCALE_DATA\b/u);
  }, TIMEOUT);

  describe("from a repository whose HEAD carries it", () => {
    // As for 3.1.0-rc.1: a repository made here that borrows this one's objects, with HEAD a child of the archive's
    // source commit whose committed artifacts/archives.json is this checkout's.
    let fixture;
    const gitIn = (cwd, args, input) => execFileSync("git", ["-c", "commit.gpgSign=false", "-c", "tag.gpgSign=false", "-C", cwd, ...args], { env, input, maxBuffer: 64 * 1024 * 1024 }).toString("utf8").trim();
    const tree = (files) => gitIn(fixture, ["mktree"], `${Object.entries(files).map(([name, value]) => (Buffer.isBuffer(value) || typeof value === "string"
      ? `100644 blob ${gitIn(fixture, ["hash-object", "-w", "--stdin"], value)}\t${name}`
      : `040000 tree ${tree(value)}\t${name}`)).join("\n")}\n`);
    beforeAll(() => {
      fixture = join(temp, "rc2-repo");
      mkdirSync(fixture);
      gitIn(fixture, ["-c", "init.defaultBranch=main", "init", "-q"]);
      const common = resolve(ROOT, gitIn(ROOT, ["rev-parse", "--git-common-dir"]));
      writeFileSync(join(fixture, ".git", "objects", "info", "alternates"), `${join(common, "objects")}\n`);
      const registry = readFileSync(at("artifacts/archives.json"));
      gitIn(fixture, ["update-ref", "refs/heads/main", gitIn(fixture, ["commit-tree", tree({ artifacts: { "archives.json": registry } }), "-p", RC2.sourceCommit, "-m", "fixture"])]);
      mkdirSync(join(fixture, "artifacts"));
      writeFileSync(join(fixture, "artifacts", "archives.json"), registry);
    }, TIMEOUT);

    it("--require-c04-free writes the reviewed package, absent-verified, and --verify passes it; --tag finds no tag of it", async () => {
      const out = join(temp, "rc2-c04-free");
      const result = await cli(["--archive", archiveOf("3.1.0-rc.2"), "--out", out, "--require-c04-free"], { root: fixture });
      expect(result.code, result.stderr).toBe(0);
      expect(result.stdout).toContain(`(${RC2_TARBALL_BYTES} bytes, SHA-256 ${RC2_TARBALL_SHA256})`);
      expect(result.stdout).toContain("c04 absent-verified (7 names of the series exempt in package/LICENSING.md, by its pinned SHA-256)");
      expect(readFileSync(join(out, "zodiacs-engine-tropical-minimal-3.1.0-rc.2.tgz")).equals(rcBuilt.tarball)).toBe(true);
      expect(readFileSync(join(out, "MANIFEST.json"), "utf8")).toBe(rcBuilt.manifestText);
      expect(verifyBundle(join(out, "MANIFEST.json"))).toEqual([]);
      const verified = await cli(["--verify", join(out, "MANIFEST.json")]);
      expect(verified.code, verified.stderr).toBe(0);
      // Its manifest's c04 is checked both ways: present beside this absent-verified tarball is refused.
      const flipped = join(temp, "rc2-c04-flipped");
      mkdirSync(flipped);
      const manifest = JSON.parse(rcBuilt.manifestText);
      manifest.c04 = "present";
      writeFileSync(join(flipped, "MANIFEST.json"), `${JSON.stringify(manifest, null, 2)}\n`);
      writeFileSync(join(flipped, manifest.tarball.name), rcBuilt.tarball);
      expect(verifyBundle(join(flipped, "MANIFEST.json"))).toEqual(["the manifest says c04 is present, but the tarball and C04_FREE_ARCHIVES make it absent-verified"]);
      expect((await cli(["--verify", join(flipped, "MANIFEST.json")])).code).toBe(5);
      for (const tag of ["v3.1.0-rc.2", "v3.1.0-rc.1"]) {
        expect(() => buildMinimal({ members: rcUpstream, source: { ...rcSource, tag, tagCommit: RC2.sourceCommit } }), tag).toThrow(/records as untagged: no tag may name it/u);
      }
    }, TIMEOUT);
  });
});
