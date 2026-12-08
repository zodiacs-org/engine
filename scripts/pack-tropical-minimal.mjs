// The tropical-minimal package (ZOD-456): a private package cut from one
// carried archive of @zodiacs/engine, holding the entry points of its
// tropical profile and nothing that only the others need.
//
//   node scripts/pack-tropical-minimal.mjs (--tag TAG | --archive TGZ) --out DIR [--require-c04-free]
//   node scripts/pack-tropical-minimal.mjs --verify MANIFEST
//
// The source is always a carried archive, never the working tree's dist/.
// --archive names the archive's file, whose SHA-256 must be a carried entry's
// in artifacts/archives.json as committed at this checkout's HEAD (a working
// copy that differs from HEAD's is refused); the manifest's source.tag is then
// null. --tag names a git tag of this repository: the tag's commit must carry
// the archive of the version its package.json gives (in its own
// artifacts/archives.json, with the receipt beside it naming the same bytes),
// its package.json, LICENSE, NOTICE and LICENSING.md must be the archive's,
// and where HEAD's committed artifacts/archives.json records that version, it
// must record the same entry, field for field. In both modes the version must
// be a strict semantic version (artifacts/README.md), and the entry's
// sourceCommit must be a commit of this repository that names that version
// in its package.json and is in the history of HEAD (--archive) or of the
// tag (--tag); the manifest records it as source.commit. DIR is a dedicated
// absolute directory outside this checkout that untrusted processes cannot
// mutate concurrently; the script writes two files into it, refuses to
// overwrite either, and removes what it wrote if writing fails:
//
//   zodiacs-engine-tropical-minimal-<version>.tgz  the package
//   MANIFEST.json                                  its detached manifest
//
// --verify reads a delivered MANIFEST.json and the tarball it names beside
// it, and checks them against each other: the manifest's strict schema, the
// tarball's size and SHA-256, a strict unpack, exactly the members the
// manifest lists with their sizes and digests, the package.json inside, the
// data inventory, no forbidden data, and the manifest's c04 against the
// tarball and C04_FREE_ARCHIVES, either way.
//
// What the package holds:
// - the archive's dist/ files that the 14 kept entry points load (KEPT_EXPORTS),
//   found by following each one's static imports, re-exports and literal
//   dynamic imports (the zone-history shards), and each declaration file's
//   imports, byte for byte; the seven others (OMITTED_EXPORTS), their own
//   files, and every file only they load are left out;
// - the archive's LICENSE, byte for byte;
// - a package.json generated from the archive's: named
//   @zodiacs/engine-tropical-minimal, private, the same version, licence,
//   module type, engines and astronomy-engine dependency, the kept exports and
//   an exact files list, without scripts, devDependencies or publishConfig;
// - a NOTICE and a LICENSING.md cut from the archive's: a generated preamble,
//   then the upstream sections the review tables (REVIEWS) keep, whole and
//   word for word, in upstream order. Each table is bound to the SHA-256 of the
//   text it reviewed: an unknown digest or an unknown section is refused, so a
//   change to either upstream file needs a new review here.
// The exclusion audit is bound to the archive too: REVIEWED_ARCHIVES holds,
// for each archive by SHA-256, the digest of the upstream files kept, the
// files left out and the data inventory the manifest reports, so another
// build needs a new audit. Content probes for the excluded data still run on
// every byte, as a second line.
//
// It fails closed. Exit codes: 0 written (or verified); 1 the source cannot be
// verified (an archive no committed entry of artifacts/archives.json carries,
// a working copy of it that differs from HEAD's, a missing tag, a version that
// is not strict, a source commit that is not in the history, a receipt, tree
// or entry that does not match), or the output cannot be written; 2 usage; 3
// the profile cannot be cut from this source (a kept export missing or not
// { types, default }, an unclassified export or package.json key, an import
// this script does not follow, an omitted entry point's file or a holder of
// the DE440 pack, the minor-body tables or the star values reachable from a
// kept entry, an archive whose exclusion has not been audited, an unreviewed
// NOTICE, LICENSING.md or LICENSE, or a probe of a dropped section found in
// the output); 4 --require-c04-free on a source that is not established free
// of values derived from IERS EOP 20 C04; 5 --verify found the tarball and
// its manifest do not match.
//
// The tarball is the same bytes on every host and Node version: ustar members
// sorted by path, mode 0644, uid and gid 0, no owner names, the mtime npm
// uses (1985-10-26T08:15:00Z), and a gzip container written here with stored
// (uncompressed) deflate blocks and a fixed header, so that no zlib build
// decides its bytes.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { accessSync, closeSync, constants, existsSync, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, realpathSync, rmdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { devNull } from "node:os";
import { basename, delimiter, dirname, isAbsolute, join, parse, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

export const UPSTREAM_NAME = "@zodiacs/engine";
export const PACKAGE_NAME = "@zodiacs/engine-tropical-minimal";
export const PROFILE = "tropical-minimal";
export const MANIFEST_SCHEMA = "zodiacs.tropical-minimal-manifest.v1";
export const MANIFEST_NAME = "MANIFEST.json";
/** npm's own fixed mtime for packed files, 1985-10-26T08:15:00Z, in seconds. */
export const FIXED_MTIME = 499_162_500;
/** The entry points the profile keeps: every public tropical entry point that ships without the excluded data. */
export const KEPT_EXPORTS = Object.freeze([
  ".", "./conventions", "./core", "./crossings", "./deltat", "./geo", "./houses",
  "./lite", "./receipt", "./sky", "./techniques", "./time", "./timing", "./window"
]);
/** The entry points it leaves out: the sidereal and DE440 entries, the minor bodies, calc (which loads the star values) and the two private compatibility entries. */
export const OMITTED_EXPORTS = Object.freeze(["./calc", "./de440", "./de440/pack", "./internal", "./internal/math", "./minor-bodies", "./vedic"]);
/** The one runtime dependency, at its pinned version (AGENTS.md: astronomy-engine is pinned). */
export const RUNTIME_DEPENDENCIES = Object.freeze({ "astronomy-engine": "2.1.19" });

/** SemVer 2.0.0 without build metadata and without a "v" prefix, as scripts/verify-archive-binding.mjs reads it. */
const STRICT_VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?$/u;

/**
 * Whether `version` is the one version form the repository accepts
 * (artifacts/README.md): SemVer 2.0.0 without build metadata or a "v"
 * prefix, and no numeric identifier above Number.MAX_SAFE_INTEGER. Such a
 * version holds no path separator, so the file names made from it are one
 * path component each.
 */
export function strictVersion(version) {
  const match = typeof version === "string" ? STRICT_VERSION.exec(version) : null;
  if (match === null) return false;
  const numbers = [match[1], match[2], match[3], ...(match[4] ?? "").split(".").filter((id) => /^\d+$/u.test(id))];
  return numbers.every((id) => Number(id) <= Number.MAX_SAFE_INTEGER);
}

/** The package's file name for `version`, which must be strict. */
export function tarballNameOf(version) {
  if (!strictVersion(version)) throw new Refusal(1, `${JSON.stringify(version)} is not a strict semantic version (artifacts/README.md), so no file name is made from it`);
  return `zodiacs-engine-tropical-minimal-${version}.tgz`;
}

/**
 * Every key of the upstream package.json, by what the generated one does
 * with it. A key not listed here is refused, so a new upstream key needs a
 * decision before it can pass through or be dropped.
 */
export const PACKAGE_KEYS = Object.freeze({
  name: "replaced",
  version: "kept",
  description: "replaced",
  license: "kept",
  keywords: "dropped",
  homepage: "kept",
  bugs: "kept",
  repository: "kept",
  type: "kept",
  sideEffects: "kept",
  main: "kept",
  types: "kept",
  exports: "filtered",
  files: "replaced",
  engines: "kept",
  publishConfig: "dropped",
  scripts: "dropped",
  dependencies: "kept",
  devDependencies: "dropped"
});

/**
 * Content that no kept entry may load, with markers that find it: a file
 * reachable from a kept entry that holds one makes the profile impossible
 * from that archive, and no member of the output may hold one. The DE440
 * pack's markers are its module's banner and the base64 of its magic
 * "ZODEPH"; the magic itself is in the pack's bytes and in the reader that
 * opens them. The star values' markers are their module's banner, the four
 * right ascensions (Spica, zeta Psc A, delta Cnc, Sgr A*) and three
 * declinations. A string of 1,000 or more base64 characters (BASE64_RUN)
 * stands for any encoded table. These probes are a second line: the absence
 * of a few literals proves nothing about another build, so the exclusion
 * itself is audited per archive (REVIEWED_ARCHIVES).
 */
export const FORBIDDEN_HOLDERS = Object.freeze([
  Object.freeze({ what: "the DE440 pack", markers: Object.freeze(["// src/de440/pack-data.ts", "Wk9ERVBI"]) }),
  Object.freeze({ what: "the DE440 pack's magic (the pack or its reader)", markers: Object.freeze(["ZODEPH0"]) }),
  Object.freeze({ what: "the minor-body tables", markers: Object.freeze(["// src/minor-bodies/pack-data.ts"]) }),
  Object.freeze({
    what: "the star values of the star-based ayanamsas",
    markers: Object.freeze(["// src/vedic/ayanamsa.ts", "201.29835228", "18.43250842", "131.17129191", "266.416816625", "-11.16124494", "7.57548938", "18.15486373"])
  })
]);
export const BASE64_RUN = /[A-Za-z0-9+/]{1000,}={0,2}/u;

/**
 * The reviewed upstream notices, by the SHA-256 of the text reviewed: each
 * section's title in upstream order with "keep" or "drop", and for each
 * dropped section the probes, literals that stand for what it describes and
 * must be absent from every byte of the output (each is present in the full
 * archive: the tests hold that). LICENSE is copied byte for byte, and the
 * kept Astronomy Engine section points to it for Don Cross's permission
 * notice, so its digest is reviewed too.
 */
export const REVIEWS = Object.freeze({
  NOTICE: Object.freeze({
    f17ebad07719d38fd5c8492335dc1e5a51c6ea2bab9f22cb816c8ec0f09adfad: Object.freeze({
      version: "3.0.0",
      head: "@zodiacs/engine notice\n========================\n\n",
      sections: Object.freeze([
        ["Astronomy Engine", "keep"],
        ["IAU 2000B nutation", "keep"],
        // Kept: src/equator.ts, shared with the kept sky entry, may carry its constants.
        ["Calculation entry", "keep"],
        ["DE440 entry", "drop", ["// src/de440.ts", "// src/de440/reduce.ts", "// src/de440/frames.ts", "Fukushima-Williams"]],
        // Also NASA JPL's near-Sun rule, with the Sun's radius of 695,700 km.
        ["DE440 pack", "drop", [
          "695700", "695,700", "de440-1790-2210", "51428874d9a47213abc0ff42cbcec65f338624eaa2d8831f0e6ddc3654bf1fa7",
          "a4ce9bf9b3282becc9f4b2ac3cebe03a2ae7599981aabd7265fd8482fff7c4b5", "// src/de440/pack-data.ts", "Wk9ERVBI", "ZODEPH0"
        ]],
        ["Minor-body tables", "drop", [
          "// src/minor-bodies/pack-data.ts", "// src/minor-bodies/table.ts", "data retrieved 2026-Nov-26",
          "1e9f43785f36c5b67237472ecc90525918897944418b00ad47c0256d9fe4df22"
        ]],
        ["Essential dignities", "keep"],
        ["Rise, set and transit", "keep"],
        // Its S15 credit, rounding note and the C04 source of the annual table.
        ["\u0394T (TT \u2212 UT1)", "keep"],
        ["GeoNames", "keep"],
        // C04 for 1972 and the Bizouard citation.
        ["Time zone, leap-second and UT1 data", "keep"],
        ["Gregorian adoption dates", "keep"],
        ["Star positions and motions", "drop", [
          "// src/vedic/ayanamsa.ts", "201.29835228", "18.43250842", "131.17129191", "266.416816625", "HIP 65474"
        ]]
      ].map((row) => Object.freeze(row)))
    }),
    // The same bytes in 3.1.0-rc.2.
    bfe6d961282263959227e6818d3172455d7e1ddd8b9d42e3bcd94adaf55fba19: Object.freeze({
      version: "3.1.0-rc.1",
      head: "@zodiacs/engine notice\n========================\n\n",
      sections: Object.freeze([
        ["Astronomy Engine", "keep"],
        ["IAU 2000B nutation", "keep"],
        ["Calculation entry", "keep"],
        ["DE440 entry", "drop", ["// src/de440.ts", "// src/de440/reduce.ts", "// src/de440/frames.ts", "Fukushima-Williams"]],
        // As in 3.0.0, with the compiler that made the pack in place of the pack's file name: the kept LICENSING.md section
        // Owner confirmations names the file, de440-1790-2210.v2.zeph, and holds none of the pack. The pack's size,
        // 2,489,664 bytes, is no probe either: the kept ephemeris declarations state it.
        ["DE440 pack", "drop", [
          "695700", "695,700", "pack compiler 2.0.0", "51428874d9a47213abc0ff42cbcec65f338624eaa2d8831f0e6ddc3654bf1fa7",
          "a4ce9bf9b3282becc9f4b2ac3cebe03a2ae7599981aabd7265fd8482fff7c4b5", "// src/de440/pack-data.ts", "Wk9ERVBI", "ZODEPH0"
        ]],
        ["Minor-body tables", "drop", [
          "// src/minor-bodies/pack-data.ts", "// src/minor-bodies/table.ts", "data retrieved 2026-Nov-26",
          "1e9f43785f36c5b67237472ecc90525918897944418b00ad47c0256d9fe4df22"
        ]],
        ["Essential dignities", "keep"],
        ["Rise, set and transit", "keep"],
        // Its S15 credit, rounding note, and the annual table's sources: USNO's historic_deltat.data to 1973.0, then
        // finals2000A.all with the leap-second list.
        ["\u0394T (TT \u2212 UT1)", "keep"],
        ["GeoNames", "keep"],
        // The leap-second list, and UT1 from finals2000A.all from 1973-01-02; for 1972, the Delta T model.
        ["Time zone, leap-second and UT1 data", "keep"],
        ["Gregorian adoption dates", "keep"],
        ["Star positions and motions", "drop", [
          "// src/vedic/ayanamsa.ts", "201.29835228", "18.43250842", "131.17129191", "266.416816625", "HIP 65474"
        ]]
      ].map((row) => Object.freeze(row)))
    })
  }),
  "LICENSING.md": Object.freeze({
    "683edeab04a404d2a82597939ff9ce5bb9c18714d09026d2a0d292e009829ca9": Object.freeze({
      version: "3.0.0",
      head: "",
      sections: Object.freeze([
        ["Licensing gate", "keep"],
        ["Provenance chain", "keep"],
        ["Swiss Ephemeris exclusion", "keep"],
        ["DE440 pack", "drop", [
          "695,700", "de440-1790-2210", "51428874d9a47213abc0ff42cbcec65f338624eaa2d8831f0e6ddc3654bf1fa7",
          "a4ce9bf9b3282becc9f4b2ac3cebe03a2ae7599981aabd7265fd8482fff7c4b5",
          "ae85f851646e7c4f0a762db852907bc090a2ab50c815eb2a6cd8639e96b7e047"
        ]],
        ["Minor-body tables", "drop", [
          "ec653cf9eaa608323bbcf900d46c4b325ec4587a2d8d21fde74979c88198aa24",
          "4c56afea785549ff4888cb931c305567bebd5ca33192559995eb4af44b0d0678",
          "53c268cd22067062280970cc50f25b54f1eea600ed541fec330f833994eb1f74",
          "8990b8117306bf1b6a0e8ea84a8028533846cb76723a07926bed0f8ec93aaf84",
          "1bcc7376be2155c157561d74f0f0355f54676ab6fbf38818349c54ecb5a7021f"
        ]],
        ["\u0394T data", "keep"],
        ["Nutation (IAU 2000B)", "keep"],
        ["GeoNames and timezone data", "keep"],
        ["Leap-second and UT1 data", "keep"],
        ["IERS data", "keep"],
        ["Gregorian adoption dates", "keep"],
        // Mixed (the timing entry's values and the star values), so kept whole.
        ["Timing and Vedic values", "keep"],
        ["Calculation entry values", "keep"],
        ["Techniques tables", "keep"],
        ["Sky values", "keep"],
        ["The conformance suite", "keep"]
      ].map((row) => Object.freeze(row)))
    }),
    // The same bytes in 3.1.0-rc.2.
    "98033c54c8c13673b1d27c75b72e993fa5ee87f568b2f48becf4003a29e1de28": Object.freeze({
      version: "3.1.0-rc.1",
      head: "",
      sections: Object.freeze([
        // This section, Owner confirmations and IERS data name C04: they record that 3.0.0 carried C04 rows and that
        // 3.1.0-rc.1 removed them, and hold none of its values (C04_FREE_ARCHIVES exempts the names in the generated
        // LICENSING.md alone, by its digest).
        ["Licensing gate", "keep"],
        ["Provenance chain", "keep"],
        // The owner's confirmations: the ported code's licence, which this package keeps; the DE440 pack and the
        // minor-body tables, named, not held; and the removal of C04.
        ["Owner confirmations, 7 December 2026", "keep"],
        ["Swiss Ephemeris exclusion", "keep"],
        // As in 3.0.0, with the compiler that made the pack in place of the pack's file name, which Owner confirmations
        // names.
        ["DE440 pack", "drop", [
          "695,700", "pack compiler 2.0.0", "51428874d9a47213abc0ff42cbcec65f338624eaa2d8831f0e6ddc3654bf1fa7",
          "a4ce9bf9b3282becc9f4b2ac3cebe03a2ae7599981aabd7265fd8482fff7c4b5",
          "ae85f851646e7c4f0a762db852907bc090a2ab50c815eb2a6cd8639e96b7e047"
        ]],
        ["Minor-body tables", "drop", [
          "ec653cf9eaa608323bbcf900d46c4b325ec4587a2d8d21fde74979c88198aa24",
          "4c56afea785549ff4888cb931c305567bebd5ca33192559995eb4af44b0d0678",
          "53c268cd22067062280970cc50f25b54f1eea600ed541fec330f833994eb1f74",
          "8990b8117306bf1b6a0e8ea84a8028533846cb76723a07926bed0f8ec93aaf84",
          "1bcc7376be2155c157561d74f0f0355f54676ab6fbf38818349c54ecb5a7021f"
        ]],
        ["\u0394T data", "keep"],
        ["Nutation (IAU 2000B)", "keep"],
        ["GeoNames and timezone data", "keep"],
        ["Leap-second and UT1 data", "keep"],
        ["IERS data", "keep"],
        ["Gregorian adoption dates", "keep"],
        // Mixed (the timing entry's values and the star values), so kept whole.
        ["Timing and Vedic values", "keep"],
        ["Calculation entry values", "keep"],
        ["Techniques tables", "keep"],
        ["Sky values", "keep"],
        ["The conformance suite", "keep"]
      ].map((row) => Object.freeze(row)))
    })
  }),
  LICENSE: Object.freeze({
    // The same bytes in 3.1.0-rc.1 and 3.1.0-rc.2.
    "9a8ab25f278db9d59a00ee82d1a82d63ee4891a9c417c53b4e2b9942aaab10df": Object.freeze({ version: "3.0.0" })
  })
});

/**
 * Markers of values derived from IERS EOP 20 C04 (ZOD-451), searched in every
 * output file, with C04_PATTERNS for the series named in any of them. Their absence is necessary and not sufficient: a rounded number can
 * come from C04 or from another series, so "absent-verified" also needs the
 * archive's entry in C04_FREE_ARCHIVES. A marker's `kind` is "value" for what
 * stands for C04's values (a table's digest, the series' file's SHA-256, the
 * packed grid's start) and "name" for what only names the series; only a name
 * can be exempt (C04_FREE_ARCHIVES, `prose`).
 */
export const C04_MARKERS = Object.freeze([
  Object.freeze({ marker: "064d98b4a531053a", what: "the digest of the UT1 table, whose 1972 values come from EOP 20 C04", kind: "value" }),
  Object.freeze({ marker: "6371988c510a1c6c", what: "the digest of the \u0394T table, whose values from 1941 draw on EOP 20 C04", kind: "value" }),
  Object.freeze({ marker: "e16cfbba34574b8bad3cf81e2e56a84c2b4bbfd3c822cf9ebdd860bf97d711dc", what: "the SHA-256 of eopc04.1962-now", kind: "value" }),
  Object.freeze({ marker: "EOP 20 C04", what: "the C04 series named as a source", kind: "name" }),
  Object.freeze({ marker: "DJ9UAUID[CT7iAMAB", what: "the start of the packed UT1 grid, whose 1972 rows come from C04", kind: "value" })
]);
/**
 * The C04 series named in any delivered file, code, declaration or notice:
 * "IERS 20 C04", "IERS EOP 20 C04", "IERS EOP 14C04" and the like, and C04 as
 * a word; and the series' files, in any case: eopc04.1962-now,
 * eopc04-1972.txt and any token that begins with eopc04 after no letter or
 * digit (a full stop ends it unless a letter, digit, _ or - follows). Every
 * distinct match is reported with its file. In 3.0.0 these find
 * dist/chunk-LTALVVC6.js, dist/deltat.d.ts (its knots from "IERS 20 C04"),
 * NOTICE and LICENSING.md, and nothing else; in 3.1.0-rc.1 and 3.1.0-rc.2,
 * the generated LICENSING.md alone. Every match is a name.
 */
export const C04_PATTERNS = Object.freeze([
  Object.freeze({ pattern: /IERS\s+(?:EOP\s+)?(?:14|20)?\s*C04\b/gu, what: "the IERS C04 series named as a source" }),
  Object.freeze({ pattern: /\bC04\b/gu, what: "the C04 series named" }),
  Object.freeze({ pattern: /(?<![A-Za-z0-9])eopc04(?:[\w-]|\.(?=[\w-]))*/giu, what: "a file of the C04 series named" })
]);
/** The one member whose names of C04 an entry of C04_FREE_ARCHIVES may exempt: a prose record, never code, a declaration or NOTICE. */
export const C04_PROSE_PATHS = Object.freeze(["package/LICENSING.md"]);
/**
 * Archives established free of C04-derived values, by SHA-256: the archive's
 * version and the evidence that established it, and `prose`, the names of the
 * series that a member of C04_PROSE_PATHS may hold because it records the
 * removal: for each, the SHA-256 of the exact generated bytes that were
 * reviewed and the distinct names c04Status finds in them. A name is exempt
 * only in those bytes, and only when the names found are exactly those
 * listed; a marker of C04's values never is. No archive through 3.0.0 is
 * listed: they carry C04 rows.
 */
export const C04_FREE_ARCHIVES = Object.freeze({
  "39764df0471fa78001731ac2376aad9d9e7bc60c65851f65b15708a47a01b475": Object.freeze({
    version: "3.1.0-rc.1",
    evidence: "docs/evidence/3.1.0-rc.1-20261207/: the \u0394T knots of 1941.0 to 1973.0 from USNO's historic_deltat.data, the UT1 table from IERS finals2000A.all (Bulletin A) alone from 1973-01-02, UT1 for 1972 from the \u0394T model, and the band's constants derived again without C04; LICENSING.md, Owner confirmations, 7 December 2026",
    prose: Object.freeze({
      "package/LICENSING.md": Object.freeze({
        sha256: "c7e058629a224a852dce1e04e5eec4d75f9b1a4854be05a7a1f5e9ee7acfcfc7",
        names: Object.freeze(["C04", "EOP 20 C04", "IERS EOP 20 C04", "IERS EOP C04", "eopc04", "eopc04-1972.txt", "eopc04.1962-now"]),
        why: "the kept sections Licensing gate, Owner confirmations, 7 December 2026 and IERS data record that 3.0.0 carried C04 rows, that 3.1.0-rc.1 removed them and the extract's file, and what the series' providers state, with the file and readme it came from; they name it and hold none of its values"
      })
    })
  }),
  // 3.1.0-rc.2 holds 3.1.0-rc.1's tables and notices, byte for byte, and adds TIME_SCALE_DATA, the tables' dates. Its
  // generated LICENSING.md is 3.1.0-rc.1's but for the preamble (the version, the archive and its SHA-256, and the
  // names of two files left out), so its digest is its own and its names of C04 are the same seven.
  "15faa40c3f83c5b8adb5c116a7fd6490ff9c7befd1db1209d279adf5fa76d7bc": Object.freeze({
    version: "3.1.0-rc.2",
    evidence: "docs/evidence/3.1.0-rc.1-20261207/, as for 3.1.0-rc.1, whose time-scale and Delta T tables, NOTICE and LICENSING.md this archive holds byte for byte; docs/evidence/3.1.0-rc.2-20261208/ for TIME_SCALE_DATA, the tables' dates, which it adds",
    prose: Object.freeze({
      "package/LICENSING.md": Object.freeze({
        sha256: "4eaecf70d30150344380cf0c5f7b98946c7cea883d0e66ca85b684b292d3faa6",
        names: Object.freeze(["C04", "EOP 20 C04", "IERS EOP 20 C04", "IERS EOP C04", "eopc04", "eopc04-1972.txt", "eopc04.1962-now"]),
        why: "the kept sections Licensing gate, Owner confirmations, 7 December 2026 and IERS data, the same bytes as in 3.1.0-rc.1, record that 3.0.0 carried C04 rows, that 3.1.0-rc.1 removed them and the extract's file, and what the series' providers state, with the file and readme it came from; they name it and hold none of its values"
      })
    })
  })
});

/**
 * A dataset of the inventory, frozen, with its files under package/ and its
 * marker: a string or a list of strings that every file holds, or one of
 * those for each file.
 */
const dataset = (id, status, name, scope, licence, files, marker) =>
  Object.freeze({
    id, dataset: name, scope, licence, status,
    files: Object.freeze(files.map((file) => `package/${file}`)),
    marker: typeof marker === "string" || Array.isArray(marker) ? marker
      : Object.freeze(Object.fromEntries(Object.entries(marker).map(([file, text]) => [`package/${file}`, text])))
  });
/** What `item`'s file `path` holds upstream that marks the dataset, as a list: each string must be there. */
const markersOf = (item, path) => {
  const marker = typeof item.marker === "string" || Array.isArray(item.marker) ? item.marker : item.marker[path];
  return Array.isArray(marker) ? marker : [marker];
};

/**
 * The exclusion audit, per archive by SHA-256: `retained`, the count, total
 * size and digest (retainedAudit) of the upstream files the package keeps;
 * `omitted`, the upstream files it leaves out; and `datasets`, the data
 * inventory the manifest reports, each dataset with the files that hold it
 * and a `marker` that each of those files holds upstream (the module's
 * banner, or the one constant); `expectedCommit`, the source commit
 * artifacts/archives.json records for the archive; `expectedTag`, the one
 * tag a manifest of it may name (the tag is checked against git only by
 * --tag, so --verify accepts no other), and `expectedTagCommit`, the commit
 * that tag peels to, which --tag requires, so a tag moved to another commit
 * (with other build inputs) is refused (both null for an archive no tag
 * carries: then a manifest names no tag, and --tag is refused); and
 * `expectedTarballSha256` and `expectedTarballBytes`, the SHA-256 and size of
 * the package this script builds
 * from it, so that the reviewed build, generated files included, is the only
 * one --verify accepts. An archive not listed here, or whose kept files,
 * omitted files or built tarball differ from its audit, is refused: the probes
 * (FORBIDDEN_HOLDERS, the dropped sections') cannot prove the absence of a
 * value they do not name, so another build needs a new audit. The scopes and
 * licences summarize the upstream NOTICE and LICENSING.md of that archive.
 */
const REVIEWED_THROUGH_3_0_0 = Object.freeze({
  "0addb2f4d39ea4d8e87f54ad82a033a16a94859c78845f055d2208e04259a9a3": Object.freeze({
    version: "3.0.0",
    expectedCommit: "2e4310ff42d4bc85cb5e33a5a4d9f3295fd36322",
    expectedTarballSha256: "5fa9d62b2f330aac22f6942ee3256fe5e78e6973766f3af3d5e805524e981cbe",
    expectedTag: "v3.0.0",
    expectedTagCommit: "64ebb97b478da79301da47154413a03264cd97fd",
    expectedTarballBytes: 901_208,
    retained: Object.freeze({ files: 83, bytes: 785_809, digest: "c29b0ee5fb98568c5750874dd47a62fa79ed7088d7c266f3afca2e002e548eaa" }),
    omitted: Object.freeze([
      "CHANGELOG.md", "README.md", "dist/ayanamsa-DZTI8P1P.d.ts", "dist/calc.d.ts", "dist/calc.js", "dist/chunk-ID5EAAFY.js", "dist/chunk-VPDIH5FF.js",
      "dist/de440-pack.d.ts", "dist/de440-pack.js", "dist/de440.d.ts", "dist/de440.js", "dist/internal-math.d.ts", "dist/internal-math.js",
      "dist/internal.d.ts", "dist/internal.js", "dist/minor-bodies.d.ts", "dist/minor-bodies.js", "dist/vedic.d.ts", "dist/vedic.js",
      "docs/calc.md", "skills/zodiacs-compute/SKILL.md"
    ].map((file) => `package/${file}`)),
    datasets: Object.freeze([
      dataset("delta-t-table", "retained", "Delta T table, model zodiacs-deltat/1",
        "32 values of Table S15 of Stephenson, Morrison and Hohenkerk 2016, rounded to 0.01 s, and constants of its equations (4.1) and (5.1); from 1941, 91 values in 0.01 s from USNO (historic_deltat.data, tai-utc.dat) and IERS (EOP 20 C04, Bulletin A)",
        "Table S15: CC BY 4.0, credited in NOTICE; USNO files: US Government works; IERS data: LICENSING.md states only what the providers' pages say",
        ["dist/chunk-BHJXUY67.js"], "// src/deltat.ts"),
      dataset("delta-t-equation-5-1", "retained", "Delta T long-term equation (5.1), as documented",
        "the coefficients of equation (5.1) of Stephenson, Morrison and Hohenkerk 2016 (lod = 1.78t - 4.0 sin(2 pi t / 15) ms, t in centuries from 1825), restated in the declarations of the deltat entry; the Table S15 values themselves are in the chunk of delta-t-table",
        "CC BY 4.0, credited in NOTICE, as the article and its supplement are",
        ["dist/deltat.d.ts"], ["eq. (5.1),", "lod = 1.78t"]),
      dataset("delta-t-uncertainty", "retained", "Delta T uncertainty band before 1956",
        "the band of Delta T's uncertainty before 1956 (SIG, pairs of year and seconds, linear between), built from measured indicators; before 1620 an estimate, not a calibrated 1-sigma",
        "Zodiacs.org's own band; its sources, licences and numbers are in docs/platform/evidence/deltat-2026-09-25/ of the Zodiacs site repository, as src/deltat.ts says",
        ["dist/chunk-BHJXUY67.js"], "var SIG = ["),
      dataset("time-scale-tables", "retained", "TAI - UTC and UT1 - UTC tables, with their formal errors",
        "the 28 changes of the IERS leap-second list (updated 2026-07-06, expiring 2027-06-28); UT1 - TAI in whole milliseconds, at a separate first knot on 1972-01-01 (MJD 41317), then every third day from 1972-01-02 (MJD 41318), then the table's last day (MJD 61680) as the final knot whether or not it falls on that grid, from which the engine rebuilds UT1 - UTC with the leap-second list: from IERS EOP 20 C04 (eopc04.1962-now of 2026-09-28) for 1972-01-01 to 1973-01-01 inclusive (MJD 41317 to 41683, 367 daily rows), and from IERS finals2000A.all (Bulletin A) of 2026-09-24 from 1973-01-02 (MJD 41684); and the formal errors derived with them: earlyError, the largest of C04's formal errors over those 367 rows, and observedErrors and predictedErrors from finals2000A.all",
        "leap-seconds.list: in the public domain, as its header states; finals2000A.all: Distribution Statement A, approved for public release; EOP 20 C04: no statement of terms or licence was found (LICENSING.md, IERS data)",
        ["dist/chunk-LTALVVC6.js"], ["// src/time-scale-data.ts", "from: 41317,", "finalsFrom: 41684,", "to: 61680,", "step: 3,", "earlyError:", "observedErrors:", "predictedErrors:"]),
      dataset("iau-2000b-nutation", "retained", "IAU 2000B nutation series",
        "the 77 luni-solar terms, fundamental arguments and fixed planetary offsets, transcribed from iau2000b of NOVAS C 3.1",
        "NOVAS: a work of the US Government, not subject to copyright as its distribution states; cited in NOTICE",
        ["dist/chunk-CV53HA7R.js"], "// src/nutation.ts"),
      dataset("iau-2000-frame-bias-text", "retained", "IAU 2000 frame-bias angles, as the notices restate them",
        "the three frame-bias angles of the IAU 2000 precession-nutation model, dpsi = -0.041775\", deps = -0.0068192\" and dalpha0 = -0.0146\" (IERS Conventions (2010), eq. 5.21), which the kept Calculation entry sections of NOTICE and LICENSING.md restate; the calc code that applies them, dist/calc.js, is left out",
        "single published constants: G. Petit and B. Luzum (eds.) 2010, IERS Conventions (2010), IERS Technical Note No. 36, chapter 5, as NOTICE cites",
        ["LICENSING.md", "NOTICE"],
        {
          "LICENSING.md": ["## Calculation entry values", "0.041775", "0.0068192", "0.0146", "IERS Conventions\n(2010), chapter 5, eq. 5.21"],
          NOTICE: ['dpsi = -0.041775"', 'deps = -0.0068192"', 'dalpha0 = -0.0146"', "Note No. 36, chapter 5, eq. 5.21"]
        }),
      dataset("iau-2006-precession", "retained", "IAU 2006 precession polynomials",
        "the precession angles of the frame of date (psi_A from 5038.481507 arcseconds per Julian century, omega_A, chi_A) from the obliquity of J2000.0, 84381.406 arcseconds",
        "published by Capitaine, Wallace and Chapront 2003 (A&A 412, 567-586), adopted by IAU 2006 Resolution B1; the code reproduces astronomy-engine's precession_rot under its MIT notice (upstream NOTICE, Astronomy Engine)",
        ["dist/chunk-EEW7746S.js"], ["// src/frame.ts", "5038.481507) * t"]),
      dataset("iau-2006-mean-obliquity", "retained", "IAU 2006 mean obliquity polynomial",
        "the mean obliquity of the ecliptic as a polynomial in Julian centuries from 84381.406 arcseconds, for the houses and the receipt (the kept Calculation entry sections of NOTICE and LICENSING.md restate its constant term, 84381.406 arcseconds)",
        "published by Capitaine, Wallace and Chapront 2003 (A&A 412, 567-586), adopted by IAU 2006 Resolution B1, as the upstream NOTICE, Calculation entry, cites",
        ["LICENSING.md", "NOTICE", "dist/chunk-SCRO6HWB.js", "dist/receipt.js"],
        {
          "LICENSING.md": "84381.406",
          NOTICE: '84381.406", from',
          "dist/chunk-SCRO6HWB.js": "84381.406 - 46.836769 * t - 1831e-7 * t * t + 20034e-7 * t ** 3",
          "dist/receipt.js": "84381.406 - 46.836769 * t - 1831e-7 * t * t + 20034e-7 * t ** 3"
        }),
      dataset("iers-equinox-complementary-terms", "retained", "Complementary terms of the equation of the equinoxes",
        "the two largest complementary terms, 2640.96 microarcseconds sin(Omega) and 63.52 microarcseconds sin(2 Omega), that the nutation module adds to the equation of the equinoxes; the time entry's declarations and the kept Nutation (IAU 2000B) section of LICENSING.md state them, and the kept IAU 2000B nutation section of NOTICE names them",
        "published in the IERS Conventions (2010), table 5.2e (IERS, https://www.iers.org/), as the upstream LICENSING.md, Nutation (IAU 2000B), records; cited in NOTICE",
        ["LICENSING.md", "NOTICE", "dist/chunk-CV53HA7R.js", "dist/time.d.ts"],
        { "LICENSING.md": ["2640.96", "63.52", "table 5.2e"], NOTICE: "adds two complementary terms from the IERS", "dist/chunk-CV53HA7R.js": ["264096e-8 * Math.sin(om)", "6352e-8 * Math.sin(2 * om)"], "dist/time.d.ts": ["table 5.2e, 2640.96", "and 63.52"] }),
      dataset("earth-rotation-sidereal-time", "retained", "Earth rotation angle and sidereal-time polynomial",
        "the Earth rotation angle from UT1 (0.779057273264 turn + 1.00273781191135448 turns per day of UT1, computed as the day's fraction plus 0.00273781191135448 per day) and the IAU 2006 polynomial of sidereal time on TT (from 4612.156534 arcseconds per Julian century) behind gastHours",
        "term for term as astronomy-engine 2.1.19's sidereal_time computes them, under its MIT notice (upstream NOTICE, Astronomy Engine), as src/ephemeris.ts says",
        ["dist/chunk-U2TDDX6E.js"], ["0.779057273264 + 0.00273781191135448 * time.ut", "time.ut % 1", "1.3915817) * t + 4612.156534) * t"]),
      dataset("lunar-mean-elements", "retained", "Lunar mean arguments, mean inclination and Earth-Moon GM",
        "the Moon's mean anomaly, mean argument of latitude and mean node (lunarMeanArguments, the fundamental arguments of the IERS Conventions eq. 5.43 from Simon et al. 1994), its mean inclination 5.1453964 degrees (MEAN_LUNAR_INCLINATION), and the Earth-Moon GM, 403503.2419 km3/s2 (EARTH_MOON_GM), behind chartPoints",
        "the GM sums the Earth's of the IERS Conventions (2010), table 1.1, and the Moon's from JPL's DE440 (Park et al. 2021), a published constant and not the excluded DE440 pack; upstream src/points.ts states the inclination without a citation",
        ["dist/chunk-U2TDDX6E.js", "dist/index.d.ts"],
        {
          "dist/chunk-U2TDDX6E.js": ["485868.249036 + t *", "335779.526232 + t *", "450160.398036 + t *", "var MEAN_LUNAR_INCLINATION = 5.1453964;", "var EARTH_MOON_GM = 403503.2419;"],
          "dist/index.d.ts": "declare const MEAN_LUNAR_INCLINATION = 5.1453964;"
        }),
      dataset("tzdb-2026f-zone-histories", "retained", "Zone histories before 1970",
        "compiled from the IANA Time Zone Database 2026f with backzone, America/Yellowknife from four backzone lines of 2025c; loaded in 16 shards",
        "IANA Time Zone Database: in the public domain",
        ["dist/chunk-ETZONQFT.js", ...[
          "00-RAB4YONA", "01-SWR7EW5U", "02-SOLHCLDL", "03-LYLMCVL7", "04-XTKMZPKX", "05-EOKCMY5O", "06-O4LQW2N6", "07-2FDJ5OJ7",
          "08-OKEWSMIX", "09-5GB7FKLF", "10-GXHCIASR", "11-66EMKXFG", "12-YK3CZCIY", "13-UNZD3QIH", "14-4FQNGNZM", "15-5TA3B2WI"
        ].map((suffix) => `dist/tzdb-2026f-${suffix}.js`)],
        "// src/tzdb/tzdb-2026f"),
      dataset("tzdb-2026f-later-transitions", "retained", "Causes of zone transitions from 1970",
        "the zone transitions from 1970 that tzdata 2026f records as legal changes or date-line moves rather than daylight saving, packed as LATER_CAUSES",
        "IANA Time Zone Database: in the public domain",
        ["dist/chunk-ETZONQFT.js"], "var LATER_CAUSES ="),
      dataset("host-zone-probes", "retained", "Host time zone check table",
        "the spans in which tzdata 2021a or 2025c gives a different offset from 2026f, with 2026f's offsets",
        "IANA Time Zone Database releases 2021a, 2025c and 2026f: in the public domain",
        ["dist/geo.js"], "// src/geo/host-probes-data.ts"),
      dataset("gregorian-adoption", "retained", "Gregorian adoption dates of 18 countries",
        "dates from the calendars file of tzdata 2025c and H. Grotefend (1891, 1898); country names from iso3166.tab of tzdata 2025c",
        "public-domain sources, cited in NOTICE",
        ["dist/chunk-ETZONQFT.js", "dist/geo.d.ts"], { "dist/chunk-ETZONQFT.js": "var GREGORIAN_ADOPTION =", "dist/geo.d.ts": "The country's name in tzdata 2025c's iso3166.tab." }),
      dataset("essential-dignities", "retained", "Tables of the essential dignities",
        "domiciles, exaltations, triplicities, terms and faces as Ptolemy, Dorotheus, al-Biruni and Lilly give them; of the editions' text, only two short phrases of Lilly's, which dist/techniques.d.ts quotes (\"in each others dignity\" and \"if the Question or Nativity be by day\", p. 112)",
        "the works are in the public domain; no licence is claimed for the modern editions; the upstream LICENSING.md, Techniques tables, notes the few words of Lilly's in the declarations; cited in NOTICE",
        ["dist/lite-dignities.js", "dist/techniques.d.ts", "dist/techniques.js"],
        {
          "dist/lite-dignities.js": "// src/techniques/dignities.ts",
          "dist/techniques.d.ts": ['"in each others dignity" (Lilly, p. 112)', '("if the Question or Nativity be by day", p. 112)', "The Dorothean triplicity lords (Dorotheus I.1.3)"],
          "dist/techniques.js": "// src/techniques/dignities.ts"
        }),
      dataset("hellenistic-timing-tables", "retained", "Hellenistic timing tables",
        "the firdaria's period lengths (FIRDARIA_YEARS) and day and night sequences, Valens's minor years of the signs for zodiacal releasing (VALENS_MINOR_YEARS), and the traditional rulers and Chaldean order the timing entry uses; its declarations state Valens's allocations for Capricorn (27) and Aquarius (30), the 75-year firdaria cycle and the 211-unit releasing cycle; and the releasing year's units, Valens's 360-day year or 365.25 days",
        "from the classical texts that docs/timing-hellenistic.md cites, as the upstream LICENSING.md, Timing and Vedic values, records",
        ["dist/chunk-A3U2ZS2W.js", "dist/timing.d.ts", "dist/timing.js"],
        {
          "dist/chunk-A3U2ZS2W.js": "var CHALDEAN_ORDER =",
          "dist/timing.d.ts": ["but Capricorn 27 and Aquarius 30.", "declare const FIRDARIA_CYCLE_YEARS = 75;", "declare const RELEASING_CYCLE_UNITS = 211;"],
          "dist/timing.js": ["var VALENS_MINOR_YEARS =", '"valens-360": /* @__PURE__ */ Object.freeze([360, 30, 2.5, 0.20833333333333334])']
        }),
      dataset("sect-planet-lists", "retained", "Planets of the day and night sects",
        "the ordered lists DIURNAL_PLANETS (Sun, Jupiter, Saturn) and NOCTURNAL_PLANETS (Moon, Venus, Mars) of the lite entry's sect part, bundled apart in dist/lite-sect.js and stated in its declarations",
        "ported from the Zodiacs.org module src/lib/sect.ts at the site repository's commit 9a67f761, as the upstream LICENSING.md, Provenance chain, records",
        ["dist/lite-sect.js", "dist/lite.d.ts"],
        {
          "dist/lite-sect.js": ['var DIURNAL_PLANETS = /* @__PURE__ */ Object.freeze(["Sun", "Jupiter", "Saturn"]);', 'var NOCTURNAL_PLANETS = /* @__PURE__ */ Object.freeze(["Moon", "Venus", "Mars"]);'],
          "dist/lite.d.ts": ['DIURNAL_PLANETS: readonly ["Sun", "Jupiter", "Saturn"];', 'NOCTURNAL_PLANETS: readonly ["Moon", "Venus", "Mars"];']
        }),
      dataset("planetary-day-rulers", "retained", "Rulers of the days for the planetary hours",
        "the rulers of the seven days (PLANETARY_DAY_RULERS) from which the sky entry's planetary hours run",
        "Chaucer's Treatise on the Astrolabe (c. 1391) and Cassius Dio's Roman History 37.18-19, works in the public domain, as the upstream LICENSING.md, Sky values, records",
        ["dist/sky.d.ts", "dist/sky.js"], { "dist/sky.d.ts": "The ruler of each weekday, Sunday first (Cassius Dio", "dist/sky.js": "var PLANETARY_DAY_RULERS =" }),
      dataset("sky-constants", "retained", "Rise, set and transit constants",
        "34' of refraction (USNO), the Moon's mean radius (IAU WG 2015), the Sun's radius, the astronomical unit (IAU 2012 B2) and the WGS84 ellipsoid; the sky entry's declarations state the first three, and the kept Rise, set and transit section of NOTICE and Sky values section of LICENSING.md restate them all",
        "published constants, cited in NOTICE",
        ["LICENSING.md", "NOTICE", "dist/sky.d.ts", "dist/sky.js"],
        {
          "LICENSING.md": ["of refraction at the horizon", "1,737.4 km", "696,000 km", "subtends 959.64", "149,597,870.7 km", "a = 6,378.137 km and 1/f = 298.257223563"],
          NOTICE: ["carries 34' of refraction at the horizon", "1,737.4 km", "696,000 km", 'subtends 959.64"', "149,597,870.7 km", "a = 6,378,137 m and 1/f = 298.257223563"],
          "dist/sky.d.ts": ["declare const STANDARD_REFRACTION_ARCMIN = 34;", "Sun: 696000;", "Moon: 1737.4;"],
          "dist/sky.js": "// src/sky/riseset.ts"
        }),
      dataset("meeus-sidereal-rate", "retained", "Sidereal rate of the RAMC",
        "the sidereal rate of the RAMC, 360.98564736629 degrees a day, with which the houses entry gives cusp speeds; dist/window.js keeps a rounded 360.98562 only to check the RAMC's advance",
        "J. Meeus, Astronomical Algorithms, 2nd ed., eq. 12.4, as the houses entry's declarations cite it",
        ["dist/houses-extra.d.ts", "dist/houses-extra.js", "dist/window.js"],
        { "dist/houses-extra.d.ts": "360.98564736629 (J. Meeus, Astronomical Algorithms, 2nd", "dist/houses-extra.js": "360.98564736629", "dist/window.js": "var SIDEREAL_RATE = 360.98562;" }),
      dataset("jdn-calendar-algorithm", "retained", "Julian Day Number conversions",
        "the integer Julian Day Number conversions of the Gregorian and Julian calendars, with their constants 32045, 32083, 1461, 146097 and 153",
        "C. Tondering's Calendar FAQ, section 2.16.1, as upstream src/civil-calendar.ts cites it, checked there against Richards's algorithm (Explanatory Supplement to the Astronomical Almanac, 3rd ed., 2013, ch. 15)",
        ["dist/chunk-KFTJMMG7.js"], ["// src/civil-calendar.ts", "base - 32083", "- 32045;", "146097);"]),
      dataset("hellenistic-lots", "retained", "The seven Hellenistic lots",
        "the seven lots and their formulas (LOTS, hellenisticLots): Fortune, Spirit, Eros, Necessity, Courage, Victory and Nemesis, taken by day and reversed by night, and Ptolemy's variant of Fortune",
        "Paulus Alexandrinus, Introductory Matters (378 CE), ch. 23, and Ptolemy, Tetrabiblos III.10, as the root entry's declarations cite them",
        ["dist/api-BeFh-zKT.d.ts", "dist/chunk-U2TDDX6E.js", "dist/index.d.ts"],
        {
          "dist/api-BeFh-zKT.d.ts": "Paulus Alexandrinus. A supplied Chart",
          "dist/chunk-U2TDDX6E.js": ["var LOTS = /* @__PURE__ */ Object.freeze([", '"Lot of Nemesis"'],
          "dist/index.d.ts": ["The seven lots of Paulus Alexandrinus, *Introductory Matters* (378 CE)", "Ptolemy (*Tetrabiblos* III.10) takes Fortune"]
        }),
      dataset("solar-year-conventions", "retained", "Progression year and the Sun's mean motion",
        "the fixed tropical year of the secondary progressions, 365.2422 days (PROGRESSION_DAYS_PER_YEAR), and the Sun's mean motion, 0.98564736 degrees a day, with which the solar arc counts whole turns",
        "conventional values that upstream src/progressions.ts and src/timing/solar-arc.ts state without a citation",
        ["dist/chunk-2DXLUHM5.js", "dist/index.d.ts", "dist/timing.js"],
        { "dist/chunk-2DXLUHM5.js": "var PROGRESSION_DAYS_PER_YEAR = 365.2422;", "dist/index.d.ts": "declare const PROGRESSION_DAYS_PER_YEAR = 365.2422;", "dist/timing.js": "var SUN_MEAN_MOTION = 0.98564736;" }),
      dataset("tt-minus-tai", "retained", "TT - TAI and the continuous-UTC offset",
        "TT - TAI, 32.184 s exactly (TT_MINUS_TAI_MS), and the continuous-UTC rule after the IERS table, TT = UTC + 69.184 s (TAI - UTC of 37 s plus 32.184 s), which the declarations state and the receipt's continuous-UTC convention names",
        "the defining offset of TT from TAI, as upstream src/time-scale.ts states it",
        ["dist/chunk-LTALVVC6.js", "dist/receipt.js", "dist/time-bands-BCmfa8FR.d.ts", "dist/time-scale-9vmKQPCn.d.ts"],
        { "dist/chunk-LTALVVC6.js": ["var TT_MINUS_TAI_MS = 32184;", "32.184 s + TAI"], "dist/receipt.js": "tt-utc-plus-69.184s", "dist/time-bands-BCmfa8FR.d.ts": "TT is UTC + 69.184 s exactly", "dist/time-scale-9vmKQPCn.d.ts": "TT = UTC + 69.184 s" }),
      dataset("void-of-course-convention", "retained", "The void-of-course Moon's convention",
        "the void-of-course Moon as the last exact Ptolemaic aspect before the Moon leaves its sign (VOID_OF_COURSE_CONVENTION), with its source",
        "W. Lilly, Christian Astrology (London, 1647), p. 112, as the techniques entry cites it",
        ["dist/techniques.d.ts", "dist/techniques.js"], ['name: "last-exact-ptolemaic-aspect-to-sign-exit"', 'source: "Lilly, Christian Astrology (1647), p. 112"']),
      dataset("de440-pack", "excluded", "DE440 pack de440-1790-2210.v2.zeph",
        "Chebyshev series that Zodiacs.org refitted from JPL's DE440, 1790 to 2210",
        "no licence asserted; shipping it rests on the owner's reading (upstream LICENSING.md, DE440 pack)",
        ["dist/de440-pack.js"], "// src/de440/pack-data.ts"),
      dataset("minor-body-tables", "excluded", "Minor-body tables",
        "tables for Chiron, Ceres, Pallas, Juno and Vesta from 1800 to 2200, fitted to vectors from NASA JPL's Horizons system",
        "Horizons states no terms; the owner's confirmation is asked for (upstream LICENSING.md, Minor-body tables)",
        ["dist/minor-bodies.d.ts", "dist/minor-bodies.js"],
        { "dist/minor-bodies.d.ts": "The JPL orbit solution the fitted vectors come from", "dist/minor-bodies.js": "// src/minor-bodies/pack-data.ts" }),
      dataset("ayanamsa-epoch-values", "excluded", "Epoch values and rates of the non-stellar ayanamsas",
        "the epoch values and rates of the Lahiri, Fagan-Bradley, Krishnamurti, Raman and Yukteswar ayanamsas, in the chunk that also holds the star values",
        "from the definitions that docs/vedic.md cites, as the upstream LICENSING.md, Timing and Vedic values, records for the vedic entry's values",
        ["dist/chunk-ID5EAAFY.js"], ['name: "lahiri"', 'name: "fagan-bradley"', 'name: "krishnamurti"', 'name: "raman"', 'name: "yukteswar"']),
      dataset("ayanamsa-star-values", "excluded", "Star values of the star-based ayanamsas",
        "22 published values for Spica, zeta Psc A, delta Cnc and Sgr A* (Hipparcos new reduction, SIMBAD, Gontcharov 2006, Famaey et al. 2005, Reid and Brunthaler 2004)",
        "open questions on CDS and ESA terms for commercial use, and no terms read for Reid and Brunthaler (upstream LICENSING.md, Timing and Vedic values)",
        ["dist/chunk-ID5EAAFY.js"], "// src/vedic/ayanamsa.ts"),
      dataset("vedic-dasha-periods", "excluded", "Vimshottari, Ashtottari and Yogini dasha periods",
        "the period years and lords of the Vimshottari, Ashtottari and Yogini dashas (VIMSHOTTARI_YEARS, ASHTOTTARI_YEARS, YOGINIS) of the vedic entry, and VIMSHOTTARI_LORDS; the dasha year lengths (DASHA_YEAR_DAYS: Julian 365.25, tropical 365.2422 and savana 360 days) and the Abhijit span Ashtottari counts (BPHS 46.21-22); its declarations state the Vimshottari lords and the eight Ashtottari years",
        "from the classical texts that docs/vedic.md cites, as the upstream LICENSING.md, Timing and Vedic values, records",
        ["dist/vedic.d.ts", "dist/vedic.js"],
        {
          "dist/vedic.d.ts": [
            'declare const VIMSHOTTARI_LORDS: readonly ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];',
            ["declare const ASHTOTTARI_YEARS: Readonly<{", ...[["Sun", 6], ["Moon", 15], ["Mars", 8], ["Mercury", 17], ["Saturn", 10], ["Jupiter", 19], ["Rahu", 12], ["Venus", 21]]
              .map(([lord, years]) => `    readonly ${lord}: ${years};`), "}>;"].join("\n")
          ],
          "dist/vedic.js": ["var VIMSHOTTARI_LORDS = Object.freeze([", "var VIMSHOTTARI_YEARS =", "var ASHTOTTARI_YEARS =", "var YOGINIS =", "tropical: 365.2422", "savana: 360", "var ABHIJIT_START = 20 * NAKSHATRA_TICKS"]
        }),
      dataset("nakshatra-names", "excluded", "The 27 nakshatras",
        "the names of the 27 nakshatras of 13 degrees 20 minutes each from 0 degrees sidereal Aries, Ashwini to Revati (NAKSHATRAS), in the vedic entry and its declarations",
        "the traditional division and names, which upstream docs/vedic.md describes without a further citation (the Vimshottari lords from Ashwini: BPHS 46.12-15); the upstream LICENSING.md, Timing and Vedic values, covers the vedic entry's values",
        ["dist/vedic.d.ts", "dist/vedic.js"],
        {
          "dist/vedic.d.ts": `declare const NAKSHATRAS: readonly [${["Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha",
            "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana",
            "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"].map((name) => `"${name}"`).join(", ")}];`,
          "dist/vedic.js": ["var NAKSHATRAS = Object.freeze([", '"Ashwini",', '"Revati"']
        }),
      dataset("trimsamsa-divisions", "excluded", "Trimsamsa (D30) divisions",
        "the five Trimsamsa parts of each sign, their ends in degrees (5, 10, 18, 25, 30 in odd signs; 5, 12, 20, 25, 30 in even) and the signs they give (TRIMSAMSA), and the D30 rule's text",
        "BPHS 6.27-28, in Santhanam's translation, as the varga rule and upstream docs/vedic.md cite them",
        ["dist/vedic.d.ts", "dist/vedic.js"],
        {
          "dist/vedic.d.ts": "the D30 has five, of 5",
          "dist/vedic.js": ["{ ends: [5, 10, 18, 25, 30], signs: [0, 10, 8, 2, 6] }", "{ ends: [5, 12, 20, 25, 30], signs: [1, 5, 11, 9, 7] }", 'rule("D30", "Trimsamsa", 5,']
        }),
      dataset("de440-iau2006-frames", "excluded", "IAU 2006 Fukushima-Williams angles and the P03 nutation adjustment",
        "the Fukushima-Williams precession angles of the IAU 2006 model with the frame bias (pfw06, from 84381.412819 and 5038.481484 arcseconds) and the adjustment of the IAU 2000 nutation to that precession (adjustToP03), in the DE440 reader's chunk; the dropped DE440 entry section of NOTICE explained them",
        "N. Capitaine, P. T. Wallace and J. Chapront 2003 (A&A 412, 567-586, adopted by IAU 2006 Resolution B1) and P. T. Wallace and N. Capitaine 2006 (A&A 459, 981-985), as that section cites them",
        ["dist/chunk-VPDIH5FF.js"], ["function pfw06(", "function adjustToP03(", "84381.412819", "5038.481484"]),
      dataset("astrometric-reduction-constants", "excluded", "Astronomical unit, light-time and the Sun's 2GM/c^2",
        "the astronomical unit (149,597,870.7 km), the light-time for one au (499.004783836 s) or the speed of light (299,792.458 km/s), and the Sun's 2GM/c^2 (1.97412574336e-8 au), as the DE440, minor-body and star reductions use them",
        "IAU 2012 Resolution B2 (the au), IAU 2009 (the light-time) and the IERS Conventions (2010), table 1.1 (2GM/c^2), as upstream src/de440/reduce.ts and src/vedic/ayanamsa.ts cite them",
        ["dist/chunk-ID5EAAFY.js", "dist/chunk-VPDIH5FF.js", "dist/minor-bodies.js"],
        {
          "dist/chunk-ID5EAAFY.js": ["299792.458", "197412574336e-19", "1495978707e-1"],
          "dist/chunk-VPDIH5FF.js": ["499.004783836", "197412574336e-19", "1495978707e-1"],
          "dist/minor-bodies.js": ["499.004783836", "197412574336e-19", "1495978707e-1"]
        }),
      dataset("tdb-tt-series", "excluded", "TDB - TT series",
        "the TDB - TT series the DE440 and minor-body reductions evaluate, with the arguments 357.53 + 0.9856003 d and 246.11 + 0.90251792 d",
        "the Astronomical Almanac's form, as upstream src/de440/reduce.ts says",
        ["dist/chunk-VPDIH5FF.js", "dist/minor-bodies.js"], ["0.9856003", "0.90251792"]),
      dataset("sha256-round-constants", "excluded", "SHA-256 round constants",
        "the 64 round constants K of SHA-256, with which the DE440 reader checks the pack before reading it",
        "FIPS 180-4, as upstream src/de440/sha256.ts cites it",
        ["dist/chunk-VPDIH5FF.js"], ["var K = /* @__PURE__ */ new Uint32Array([", "1116352408,"]),
      dataset("ayanamsa-precession-models", "excluded", "Older precession models of the epoch ayanamsas",
        "the precession of Newcomb (Kinoshita 1975, SAO Special Report 364, table 3, from B1850.0) and of IAU 1976 (Lieske et al. 1977), in which some epoch ayanamsas are defined, and the frame bias of the IERS Conventions (2010) eq. 5.21 in milliarcseconds",
        "published coefficients, as upstream src/vedic/ayanamsa.ts cites them",
        ["dist/ayanamsa-DZTI8P1P.d.ts", "dist/chunk-ID5EAAFY.js"],
        { "dist/ayanamsa-DZTI8P1P.d.ts": "Newcomb's (Kinoshita 1975) or IAU 1976", "dist/chunk-ID5EAAFY.js": ["4607.1096", "2306.2181", "2004.3109", "-6.8192 * MAS"] }),
      dataset("calc-frame-constants", "excluded", "The calc entry's frame bias",
        "the IAU 2000 frame-bias angles (dpsi -0.041775 and dalpha0 -0.0146 arcseconds, with deps) that the calc entry's frames apply; the notices' copies are the retained iau-2000-frame-bias-text",
        "the IERS Conventions (2010), eq. 5.21, as the kept Calculation entry section of NOTICE cites",
        ["dist/calc.js"], ["-0.041775", "-0.0146"]),
      dataset("calc-observer-ellipsoid", "excluded", "The calc entry's ellipsoid and Earth rotation",
        "the IERS 2003 ellipsoid (a = 6378.1366 km, polar-to-equatorial ratio 0.996647180302104) and the Earth's angular velocity (7.292115e-5 rad/s) of the calc entry's observer, as astronomy-engine 2.1.19's terra uses them",
        "astronomy-engine, under its MIT notice (upstream NOTICE, Astronomy Engine), as upstream src/calc-reduce.ts says",
        ["dist/calc.js"], ["var EARTH_EQUATORIAL_RADIUS_KM = 6378.1366;", "var ANGVEL = 7292115e-11;", "0.996647180302104"]),
      dataset("calc-measured-bounds", "excluded", "The calc entry's measured bounds",
        "the calc entry's bounds: the largest differences of the engine from JPL Horizons (DE441) at 32 instants and from JPL's DE440 over 146,097 days, its barycentre's error, and the ayanamsas' differences from ERFA's construction",
        "Zodiacs.org's own measurements, not values of a JPL ephemeris (upstream NOTICE, Calculation entry; LICENSING.md, Calculation entry values)",
        ["dist/calc.js"], ["var MEASURED = {", "var BARYCENTRE_ERROR = { au: 14e-6, auPerDay: 12e-8 };", "var AYANAMSA_BOUNDS = {", "largest difference from JPL Horizons (DE441) over 32 instants"]),
      dataset("vedic-sign-lords-and-kp", "excluded", "Sign lords and Krishnamurti sub-lords",
        "the traditional sign lords, Aries to Pisces (SIGN_LORDS), and the 249 sub-lords of Krishnamurti Paddhati built from the Vimshottari years (KP_SUBS)",
        "BPHS 4 in Santhanam's translation (1984) for the lords, as upstream src/vedic/kp.ts cites; the subs follow from the Vimshottari periods",
        ["dist/vedic.d.ts", "dist/vedic.js"],
        { "dist/vedic.d.ts": "Traditional sign rulers, Aries to Pisces (BPHS 4, Santhanam 1984)", "dist/vedic.js": ["var SIGN_LORDS = Object.freeze([", "var KP_SUBS = Object.freeze(SEGMENTS.map("] }),
      dataset("varga-rules", "excluded", "Rules of the sixteen vargas",
        "the sixteen vargas with each rule's text and verse (VARGAS), the Trimsamsa's divisions listed apart as trimsamsa-divisions",
        "BPHS ch. 6 in Santhanam's translation, as upstream docs/vedic.md cites it",
        ["dist/vedic.d.ts", "dist/vedic.js"],
        { "dist/vedic.d.ts": "The sixteen vargas of BPHS 6.2", "dist/vedic.js": ["var VARGAS = Object.freeze(RULES.map(", 'rule("D1", "Rashi", 1,'] }),
      dataset("vedic-motion-rates", "excluded", "Rates of the varga timing search",
        "the mean node's rate (6,962,890.5431 arcseconds a Julian century, the leading term of the retained lunar polynomial), a sidereal rate of 360.9856 degrees a day and the body-rate bounds with which the varga timing searches",
        "the node rate as upstream src/vedic/varga-time.ts takes it from src/points.ts (Simon et al. 1994); the bounds are Zodiacs.org's",
        ["dist/vedic.js"], ["var NODE_RATE = 69628905431e-4 / 3600 / 36525;", "0.99 * 360.9856", "var BODY_RATE_BOUNDS ="]),
      dataset("jpl-near-sun-rule", "excluded", "NASA JPL Horizons rule behind the Sun's disc",
        "the rule for light from a planet behind the Sun's disc and the Sun's radius it takes, which the upstream NOTICE credits to NASA JPL",
        "a convention and a published constant, not data (upstream LICENSING.md, DE440 pack)",
        ["dist/calc.js", "dist/chunk-VPDIH5FF.js", "dist/minor-bodies.js"], "695700")
    ])
  })
});

/**
 * The files of 3.0.0's inventory that the build of 3.1.0-rc.1 names otherwise:
 * the same modules, found by their banners and by the values their datasets'
 * markers name (the hashes in the names follow the bytes). The datasets given
 * anew for 3.1.0-rc.1 name their files themselves.
 */
const RENAMED_IN_3_1_0_RC_1 = Object.freeze({
  "dist/api-BeFh-zKT.d.ts": "dist/api-BFsYozbX.d.ts",
  "dist/ayanamsa-DZTI8P1P.d.ts": "dist/ayanamsa-B7kbU8q7.d.ts",
  "dist/chunk-2DXLUHM5.js": "dist/chunk-MLDSOPVF.js",
  "dist/chunk-ID5EAAFY.js": "dist/chunk-JSDMRG5I.js",
  "dist/chunk-U2TDDX6E.js": "dist/chunk-K6MR6GL3.js"
});

/**
 * An inventory for another build of the same sources: `datasets` in their
 * order, each file renamed by `renames` (under dist/, without package/), and
 * each dataset whose id `replaced` names given anew. A rename or a
 * replacement that matches nothing is an error, so the map stays exact.
 */
function renamedDatasets(datasets, renames, replaced) {
  const used = new Set();
  const rename = (path) => {
    const file = path.slice("package/".length);
    if (!Object.hasOwn(renames, file)) return path;
    used.add(file);
    return `package/${renames[file]}`;
  };
  const result = datasets.map((item) => {
    if (Object.hasOwn(replaced, item.id)) {
      used.add(`#${item.id}`);
      return replaced[item.id];
    }
    const marker = typeof item.marker === "string" || Array.isArray(item.marker) ? item.marker
      : Object.freeze(Object.fromEntries(Object.entries(item.marker).map(([path, text]) => [rename(path), text])));
    // ASCII paths, so the default sort is their UTF-8 byte order.
    return Object.freeze({ ...item, files: Object.freeze(item.files.map(rename).sort()), marker });
  });
  const unused = [...Object.keys(renames), ...Object.keys(replaced).map((id) => `#${id}`)].filter((key) => !used.has(key));
  if (unused.length > 0) throw new Error(`tropical-minimal: renames or replacements that match no dataset: ${unused.join(", ")}`);
  return Object.freeze(result);
}

/**
 * 3.1.0-rc.1's data inventory (ZOD-451): 3.0.0's, the same modules under the names this build gives them
 * (RENAMED_IN_3_1_0_RC_1), but for the three datasets that hold the time scales, which no longer draw on IERS EOP 20
 * C04, and the Delta T band, whose constants were derived again without it.
 */
const DATASETS_3_1_0_RC_1 = renamedDatasets(REVIEWED_THROUGH_3_0_0["0addb2f4d39ea4d8e87f54ad82a033a16a94859c78845f055d2208e04259a9a3"].datasets, RENAMED_IN_3_1_0_RC_1, {
    "delta-t-table": dataset("delta-t-table", "retained", "Delta T table, model zodiacs-deltat/1",
      "32 values of Table S15 of Stephenson, Morrison and Hohenkerk 2016, rounded to 0.01 s, and constants of its equations (4.1) and (5.1); from 1941, 91 values in 0.01 s (table digest 8b631e8e2776bd7d): the whole-year rows of 1941.0 to 1973.0 of USNO's historic_deltat.data, rounded to 0.01 s, then from 1974.0 values derived from IERS finals2000A.all (Bulletin A) of 2026-09-24, whose rows begin on 1973-01-02, with TAI - UTC from the IERS leap-second list",
      "Table S15: CC BY 4.0, credited in NOTICE; historic_deltat.data: a work of the US Government; finals2000A.all: Distribution Statement A, approved for public release; leap-seconds.list: in the public domain, as its header states",
      ["dist/chunk-5XND6IN2.js"], ["// src/deltat.ts", "8b631e8e2776bd7d"]),
    "time-scale-tables": dataset("time-scale-tables", "retained", "TAI - UTC and UT1 - UTC tables, with their formal errors",
      "the 28 changes of the IERS leap-second list (updated 2026-07-06, expiring 2027-06-28); UT1 - TAI in whole milliseconds (table digest e9c16e213326bfa3) from IERS finals2000A.all (Bulletin A) of 2026-09-24 alone, a knot on 1973-01-02 (MJD 41684) and every third day after it, then the table's last day (MJD 61680) as the final knot whether or not it falls on that grid, from which the engine rebuilds UT1 - UTC with the leap-second list; and the formal errors derived from finals2000A.all, observedErrors from 1973 and predictedErrors; no UT1 table before 1973-01-02: from 1972-01-01 to 1973-01-01 UT1 comes from the Delta T model (the time basis leap-utc-model-ut1)",
      "leap-seconds.list: in the public domain, as its header states; finals2000A.all: Distribution Statement A, approved for public release",
      ["dist/chunk-RSFJRXRT.js"], ["// src/time-scale-data.ts", "from: 41684,", "to: 61680,", "step: 3,", "firstYear: 1973,", "observedErrors:", "predictedErrors:", "e9c16e213326bfa3"]),
    // The band's two constants that were first derived with C04, derived again without it: the floor before 1956 and
    // the slope after ten years. The kept Owner confirmations section of the generated LICENSING.md restates both.
    "delta-t-uncertainty": dataset("delta-t-uncertainty", "retained", "Delta T uncertainty band, before 1956 and after the observations",
      "the band of Delta T's uncertainty before 1956 (SIG, pairs of year and seconds, linear between), built from measured indicators, with its floor of 0.46 s; before 1620 an estimate, not a calibrated 1-sigma; and its slope from ten years after the last observed day, 0.61 s a year (0.61 * h - 2.3052668 s at h years); the kept Owner confirmations section of LICENSING.md restates the floor and the slope",
      "Zodiacs.org's own band; its sources, licences and numbers are in docs/platform/evidence/deltat-2026-09-25/ of the Zodiacs site repository, as src/deltat.ts says; for 3.1.0-rc.1 the floor (Table S15 of Stephenson, Morrison and Hohenkerk 2016 against USNO's historic_deltat.data at 0h UTC on every day from 1962-01-01 to 1971-12-31) and the slope (over 134 launches from 1851 to 2025, on an annual record of Table S15 to 1940, USNO's historic_deltat.data to 1973 and finals2000A.all after) were derived again from those sources alone, unchanged, as docs/evidence/3.1.0-rc.1-20261207/sigma/ of this repository records",
      ["LICENSING.md", "dist/chunk-5XND6IN2.js"],
      { "LICENSING.md": "The 0.46 s floor before 1956 and the 0.61 s a year", "dist/chunk-5XND6IN2.js": ["var SIG = [", "0.61 * h - 2.3052668"] }),
    "tt-minus-tai": dataset("tt-minus-tai", "retained", "TT - TAI and the continuous-UTC offset",
      "TT - TAI, 32.184 s exactly (TT_MINUS_TAI_MS), which the time-bands declarations state as TT = UTC + (TAI - UTC) + 32.184 s, and the continuous-UTC rule after the IERS table, TT = UTC + 69.184 s (TAI - UTC of 37 s plus 32.184 s), which the time-scale declarations state and the receipt's continuous-UTC convention names",
      "the defining offset of TT from TAI, as upstream src/time-scale.ts states it",
      ["dist/chunk-RSFJRXRT.js", "dist/receipt.js", "dist/time-bands-BC8FFCUK.d.ts", "dist/time-scale-B2wYx-ea.d.ts"],
      {
        "dist/chunk-RSFJRXRT.js": ["var TT_MINUS_TAI_MS = 32184;", "32.184 s + TAI"],
        "dist/receipt.js": "tt-utc-plus-69.184s",
        "dist/time-bands-BC8FFCUK.d.ts": "(TT is UTC + (TAI \u2212 UTC) + 32.184 s exactly",
        "dist/time-scale-B2wYx-ea.d.ts": "TT = UTC + 69.184 s"
      })
  });

/**
 * The files of 3.1.0-rc.1's inventory that the build of 3.1.0-rc.2 names otherwise: the same modules, found by
 * their banners (the JavaScript chunks) and by their names but for the hash (the declaration chunks), which moved
 * with the export TIME_SCALE_DATA adds to the chunks that load the time basis.
 */
const RENAMED_IN_3_1_0_RC_2 = Object.freeze({
  "dist/api-BFsYozbX.d.ts": "dist/api-_kWtbtKu.d.ts",
  "dist/ayanamsa-B7kbU8q7.d.ts": "dist/ayanamsa-CIk98C_9.d.ts",
  "dist/chunk-JSDMRG5I.js": "dist/chunk-EZNNSOVC.js",
  "dist/chunk-K6MR6GL3.js": "dist/chunk-TCZ56JZS.js",
  "dist/chunk-MLDSOPVF.js": "dist/chunk-XRCV4UHB.js",
  "dist/chunk-RSFJRXRT.js": "dist/chunk-GTABQMLZ.js",
  "dist/time-bands-BC8FFCUK.d.ts": "dist/time-bands-MNwcfxuo.d.ts",
  "dist/time-scale-B2wYx-ea.d.ts": "dist/time-scale-D_3BzyIb.d.ts"
});

/** The exclusion audits (above, for their shape): 3.0.0's, 3.1.0-rc.1's and 3.1.0-rc.2's. */
export const REVIEWED_ARCHIVES = Object.freeze({
  ...REVIEWED_THROUGH_3_0_0,
  // 3.1.0-rc.1 (ZOD-451): the files 3.0.0's audit keeps and leaves out, the same modules under the names this build
  // gives them (RENAMED_IN_3_1_0_RC_1), and 3.0.0's inventory but for the three datasets that hold the time scales,
  // which no longer draw on IERS EOP 20 C04, and the Delta T band, whose constants were derived again without it.
  // Untagged: a manifest of it names no tag, and --tag finds none.
  "39764df0471fa78001731ac2376aad9d9e7bc60c65851f65b15708a47a01b475": Object.freeze({
    version: "3.1.0-rc.1",
    expectedCommit: "7f87a65efe931d0a9630a23c42e50d00c6011eaf",
    expectedTarballSha256: "add50874cf2621765b144611606036ed8131d42cb3cbea0d70906199d6cf5d95",
    expectedTag: null,
    expectedTagCommit: null,
    expectedTarballBytes: 910_424,
    retained: Object.freeze({ files: 83, bytes: 790_915, digest: "b3978d4cfd0134a298b1aa35525cadaa668dd309ace41c2d91f681a2c0ea792f" }),
    omitted: Object.freeze([
      "CHANGELOG.md", "README.md", "dist/ayanamsa-B7kbU8q7.d.ts", "dist/calc.d.ts", "dist/calc.js", "dist/chunk-JSDMRG5I.js", "dist/chunk-VPDIH5FF.js",
      "dist/de440-pack.d.ts", "dist/de440-pack.js", "dist/de440.d.ts", "dist/de440.js", "dist/internal-math.d.ts", "dist/internal-math.js",
      "dist/internal.d.ts", "dist/internal.js", "dist/minor-bodies.d.ts", "dist/minor-bodies.js", "dist/vedic.d.ts", "dist/vedic.js",
      "docs/calc.md", "skills/zodiacs-compute/SKILL.md"
    ].map((file) => `package/${file}`)),
    datasets: DATASETS_3_1_0_RC_1
  }),
  // 3.1.0-rc.2: 3.1.0-rc.1's files, kept and left out, under the names this build gives them (RENAMED_IN_3_1_0_RC_2),
  // with one more kept, the declaration of TIME_SCALE_DATA (dist/time-scale-data-C_2js6Ne.d.ts), which holds no value;
  // and 3.1.0-rc.1's inventory, with the time-scale tables' dataset naming TIME_SCALE_DATA, the tables' dates written
  // beside them. No table changed. Untagged: a manifest of it names no tag, and --tag finds none.
  "15faa40c3f83c5b8adb5c116a7fd6490ff9c7befd1db1209d279adf5fa76d7bc": Object.freeze({
    version: "3.1.0-rc.2",
    expectedCommit: "29e3736cfc65c69c3342c6f201355994cdcb9dde",
    expectedTarballSha256: "0ff349828022672abd1e37e729fd425de9b32f2a6feb1c38aaac0f977b517c6c",
    expectedTag: null,
    expectedTagCommit: null,
    expectedTarballBytes: 914_008,
    retained: Object.freeze({ files: 84, bytes: 793_855, digest: "50139ee8d12e674461f5f8946192d777515bc755ee2e39feb6fc8b47a4a854b2" }),
    omitted: Object.freeze([
      "CHANGELOG.md", "README.md", "dist/ayanamsa-CIk98C_9.d.ts", "dist/calc.d.ts", "dist/calc.js", "dist/chunk-EZNNSOVC.js", "dist/chunk-VPDIH5FF.js",
      "dist/de440-pack.d.ts", "dist/de440-pack.js", "dist/de440.d.ts", "dist/de440.js", "dist/internal-math.d.ts", "dist/internal-math.js",
      "dist/internal.d.ts", "dist/internal.js", "dist/minor-bodies.d.ts", "dist/minor-bodies.js", "dist/vedic.d.ts", "dist/vedic.js",
      "docs/calc.md", "skills/zodiacs-compute/SKILL.md"
    ].map((file) => `package/${file}`)),
    datasets: renamedDatasets(DATASETS_3_1_0_RC_1, RENAMED_IN_3_1_0_RC_2, {
      // As in 3.1.0-rc.1, with TIME_SCALE_DATA: the dates of the same two tables, which scripts/build-time-scales.mjs
      // writes as literals beside them.
      "time-scale-tables": dataset("time-scale-tables", "retained", "TAI - UTC and UT1 - UTC tables, with their formal errors",
        "the 28 changes of the IERS leap-second list (updated 2026-07-06, expiring 2027-06-28); UT1 - TAI in whole milliseconds (table digest e9c16e213326bfa3) from IERS finals2000A.all (Bulletin A) of 2026-09-24 alone, a knot on 1973-01-02 (MJD 41684) and every third day after it, then the table's last day (MJD 61680) as the final knot whether or not it falls on that grid, from which the engine rebuilds UT1 - UTC with the leap-second list; and the formal errors derived from finals2000A.all, observedErrors from 1973 and predictedErrors; no UT1 table before 1973-01-02: from 1972-01-01 to 1973-01-01 UT1 comes from the Delta T model (the time basis leap-utc-model-ut1); and TIME_SCALE_DATA, the two tables' dates as YYYY-MM-DD: the list's update and expiry, the table's file date, digest, first day (1973-01-02), last observed day (2026-09-24) and last day (2027-10-02), and the earlier of the expiry and the last day",
        "leap-seconds.list: in the public domain, as its header states; finals2000A.all: Distribution Statement A, approved for public release",
        ["dist/chunk-GTABQMLZ.js"],
        ["// src/time-scale-data.ts", "from: 41684,", "to: 61680,", "step: 3,", "firstYear: 1973,", "observedErrors:", "predictedErrors:", "e9c16e213326bfa3",
          "var TIME_SCALE_DATA = /* @__PURE__ */ Object.freeze({", 'from: "1973-01-02", observedTo: "2026-09-24", to: "2027-10-02" })'])
    })
  })
});

/** A refusal with the exit code it maps to. */
export class Refusal extends Error {
  constructor(code, message) {
    super(message);
    this.name = "Refusal";
    this.code = code;
  }
}

// ---------------------------------------------------------------- bytes

export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
/** Unsigned comparison of two strings' UTF-8 bytes. */
export const byBytes = (a, b) => Buffer.compare(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
/** "a", "a and b", "a, b and c". */
export const listOf = (items) => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/** The IEEE CRC-32 of `bytes`, from a 256-entry table (zlib.crc32 is not in every supported Node). */
export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * `data` in a gzip container with stored deflate blocks: the header
 * 1f 8b 08 00 00000000 00 03 (no name, no mtime, Unix), blocks of at most
 * 65,535 bytes (BFINAL, LEN, NLEN), then CRC-32 and ISIZE, little-endian.
 */
export function gzipStored(data) {
  const parts = [Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x03])];
  let offset = 0;
  do {
    const length = Math.min(65_535, data.length - offset);
    const head = Buffer.alloc(5);
    head[0] = offset + length >= data.length ? 1 : 0;
    head.writeUInt16LE(length, 1);
    head.writeUInt16LE(~length & 0xffff, 3);
    parts.push(head, data.subarray(offset, offset + length));
    offset += length;
  } while (offset < data.length);
  const tail = Buffer.alloc(8);
  tail.writeUInt32LE(crc32(data), 0);
  tail.writeUInt32LE(data.length % 2 ** 32, 4);
  parts.push(tail);
  return Buffer.concat(parts);
}

/** A member path this script reads or writes: under package/, ASCII, no empty, dot-led or parent segment. */
const SAFE_PATH = /^package(?:\/[A-Za-z0-9_@+-][A-Za-z0-9._@+-]*)+$/u;

const octal = (value, digits) => value.toString(8).padStart(digits, "0");

/** One ustar archive of regular files, `entries` ({ path, bytes }) in the order given, and exactly two zero blocks. */
export function writeTar(entries) {
  const blocks = [];
  for (const { path, bytes } of entries) {
    if (!SAFE_PATH.test(path) || Buffer.byteLength(path) > 100) throw new Error(`tar: refusing the member path ${JSON.stringify(path)} (ASCII, under package/, at most 100 bytes)`);
    if (bytes.length >= 8 ** 11) throw new Error(`tar: ${path} is too large for an 11-digit size`);
    const header = Buffer.alloc(512);
    header.write(path, 0, "ascii");
    header.write("0000644\0", 100, "ascii");
    header.write("0000000\0", 108, "ascii");
    header.write("0000000\0", 116, "ascii");
    header.write(`${octal(bytes.length, 11)}\0`, 124, "ascii");
    header.write(`${octal(FIXED_MTIME, 11)}\0`, 136, "ascii");
    header.write("        ", 148, "ascii");
    header.write("0", 156, "ascii");
    header.write("ustar\0", 257, "ascii");
    header.write("00", 263, "ascii");
    header.write("0000000\0", 329, "ascii");
    header.write("0000000\0", 337, "ascii");
    let sum = 0;
    for (const byte of header) sum += byte;
    header.write(`${octal(sum, 6)}\0 `, 148, "ascii");
    blocks.push(header, bytes, Buffer.alloc((512 - (bytes.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return Buffer.concat(blocks);
}

/** A numeric header field: octal digits, optionally padded with spaces or NULs; anything else (base-256, junk) is refused. */
function octalField(header, start, length, what) {
  const text = header.subarray(start, start + length).toString("latin1").replace(/[\0 ]+$/u, "").replace(/^ +/u, "");
  if (!/^[0-7]+$/u.test(text)) throw new Refusal(1, `tar: the ${what} field ${JSON.stringify(text)} is not octal`);
  return Number.parseInt(text, 8);
}

const cString = (header, start, length) => {
  const field = header.subarray(start, start + length);
  const end = field.indexOf(0);
  return field.subarray(0, end === -1 ? length : end).toString("latin1");
};

/**
 * The regular files of a ustar archive: path -> bytes. Strict: every header's
 * checksum, the POSIX magic, regular files only (no link, directory, pax or
 * GNU header), safe and unique paths (also under case folding), no member
 * past the end, and at least two zero blocks with nothing but zeros after.
 */
export function readTar(tar) {
  if (tar.length % 512 !== 0) throw new Refusal(1, `tar: ${tar.length} bytes is not a whole number of 512-byte blocks`);
  const files = new Map();
  const folded = new Set();
  for (let offset = 0; ;) {
    if (offset + 512 > tar.length) throw new Refusal(1, "tar: the archive ends without its two zero blocks");
    const header = tar.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) {
      if (offset + 1024 > tar.length || !tar.subarray(offset).every((byte) => byte === 0)) throw new Refusal(1, "tar: the end of the archive is not two or more zero blocks");
      return files;
    }
    let sum = 0;
    for (let i = 0; i < 512; i += 1) sum += i >= 148 && i < 156 ? 0x20 : header[i];
    if (octalField(header, 148, 8, "checksum") !== sum) throw new Refusal(1, `tar: a header at offset ${offset} fails its checksum`);
    if (header.toString("latin1", 257, 265) !== "ustar\u000000") throw new Refusal(1, `tar: the header at offset ${offset} is not POSIX ustar`);
    const type = header[156];
    const name = cString(header, 0, 100);
    const prefix = cString(header, 345, 155);
    const path = prefix ? `${prefix}/${name}` : name;
    if (type !== 0x30 && type !== 0) throw new Refusal(1, `tar: ${JSON.stringify(path)} has type ${JSON.stringify(String.fromCharCode(type))}; only regular files are read (no link, directory, pax or GNU header)`);
    if (!SAFE_PATH.test(path)) throw new Refusal(1, `tar: refusing the member path ${JSON.stringify(path)}`);
    if (files.has(path) || folded.has(path.toLowerCase())) throw new Refusal(1, `tar: ${path} appears twice (or twice under case folding)`);
    const size = octalField(header, 124, 12, "size");
    const start = offset + 512;
    if (start + size > tar.length) throw new Refusal(1, `tar: ${path} runs past the end of the archive`);
    files.set(path, Buffer.from(tar.subarray(start, start + size)));
    folded.add(path.toLowerCase());
    offset = start + Math.ceil(size / 512) * 512;
  }
}

/** The regular files of a gzip-compressed ustar archive, read strictly (readTar), at most 512 MiB unpacked. */
export function readArchive(bytes) {
  let tar;
  try {
    tar = gunzipSync(bytes, { maxOutputLength: 512 * 1024 * 1024 });
  } catch (error) {
    throw new Refusal(1, `the archive is not gzip data that unpacks within 512 MiB (${error.message})`);
  }
  return readTar(tar);
}

// ---------------------------------------------------------------- the import graph

/** Reserved words after which a / begins a regular expression (in a module, where await and yield are reserved too). */
const REGEX_AFTER = new Set(["return", "typeof", "instanceof", "in", "new", "delete", "void", "throw", "case", "do", "else", "yield", "await", "extends", "default"]);
/** Statements whose parenthesized head a statement, and so a regular expression, may follow. */
const CONTROL_HEADS = new Set(["if", "while", "for", "with"]);
const ID_START = /[A-Za-z_$]/u;
const ID_PART = /[A-Za-z0-9_$]/u;
/** ECMAScript's WhiteSpace and LineTerminator: TAB, VT, FF, SP, NBSP, ZWNBSP, every Zs space, LF, CR, LS and PS (JavaScript's \\s). */
const SPACE = /^\s$/u;
const isSpace = (code) => SPACE.test(String.fromCharCode(code));
/** ECMAScript's four line terminators: LF, CR, LINE SEPARATOR and PARAGRAPH SEPARATOR. A // comment ends at any of them. */
const isLineEnd = (code) => code === 0x0a || code === 0x0d || code === 0x2028 || code === 0x2029;

/**
 * The tokens and comments of an ECMAScript or declaration file, enough to
 * find its module specifiers: strings, template literals (with nested
 * substitutions), regular expression literals (told from division by the
 * token before), comments, names, numbers and punctuators. Throws on what
 * it cannot read, so that a file it misreads is refused, not passed.
 */
export function lex(text) {
  const tokens = [];
  const comments = [];
  const braces = [];
  const n = text.length;
  const fail = (what, at) => {
    throw new Error(`${what} at offset ${at}`);
  };
  const push = (type, value, at, extra) => tokens.push({ type, value, at, ...extra });
  const parens = [];
  // What a / is, from the token before it: "regex", "division", or "ambiguous" where only a parser could tell,
  // and the file is refused rather than guessed at (either guess can swallow an import between two slashes).
  const slashKind = () => {
    const last = tokens[tokens.length - 1];
    if (!last) return "regex";
    if (last.type === "name") {
      const before = tokens[tokens.length - 2];
      if (before?.type === "punct" && before.value === ".") return "division";
      if (last.value === "of") return "ambiguous";
      return REGEX_AFTER.has(last.value) ? "regex" : "division";
    }
    if (last.type === "punct") {
      if (last.value === ")") return last.control ? "regex" : "division";
      if (last.value === "]") return "division";
      if (last.value === "}" || last.value === "++" || last.value === "--") return "ambiguous";
      return "regex";
    }
    return "division";
  };
  const template = (from) => {
    for (let j = from; ;) {
      if (j >= n) fail("an unterminated template literal", from);
      const c = text[j];
      if (c === "\\") j += 2;
      else if (c === "`") {
        push("template", null, from);
        return j + 1;
      } else if (c === "$" && text[j + 1] === "{") {
        braces.push("${");
        push("punct", "${", j);
        return j + 2;
      } else j += 1;
    }
  };
  // A hashbang comment ends at the first line terminator of any of the four kinds, as a // comment does.
  let i = 0;
  if (text.startsWith("#!")) while (i < n && !isLineEnd(text.charCodeAt(i))) i += 1;
  while (i < n) {
    const c = text[i];
    const code = text.charCodeAt(i);
    if (isSpace(code)) {
      i += 1;
    } else if (c === "/" && text[i + 1] === "/") {
      let end = i;
      while (end < n && !isLineEnd(text.charCodeAt(end))) end += 1;
      comments.push(text.slice(i, end));
      i = end;
    } else if (c === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      if (end === -1) fail("an unterminated comment", i);
      comments.push(text.slice(i, end + 2));
      i = end + 2;
    } else if (c === "'" || c === '"') {
      let j = i + 1;
      let escaped = false;
      for (;;) {
        if (j >= n) fail("an unterminated string", i);
        const d = text[j];
        if (d === "\\") {
          escaped = true;
          j += 2;
        } else if (d === "\n" || d === "\r") fail("an unterminated string", i);
        else if (d === c) break;
        else j += 1;
      }
      push("string", text.slice(i + 1, j), i, { escaped });
      i = j + 1;
    } else if (c === "`") {
      i = template(i + 1);
    } else if (c === "{") {
      braces.push("{");
      push("punct", "{", i);
      i += 1;
    } else if (c === "}") {
      const open = braces.pop();
      if (open === undefined) fail("an unmatched }", i);
      if (open === "${") i = template(i + 1);
      else {
        push("punct", "}", i);
        i += 1;
      }
    } else if (ID_START.test(c) || code >= 0x80 || (c === "#" && ID_START.test(text[i + 1] ?? ""))) {
      let j = i + 1;
      while (j < n && (ID_PART.test(text[j]) || (text.charCodeAt(j) >= 0x80 && !isSpace(text.charCodeAt(j))))) j += 1;
      push("name", text.slice(i, j), i);
      i = j;
    } else if ((c >= "0" && c <= "9") || (c === "." && text[i + 1] >= "0" && text[i + 1] <= "9")) {
      let j = i + 1;
      while (j < n && /[0-9A-Za-z_.]/u.test(text[j])) j += 1;
      push("number", text.slice(i, j), i);
      i = j;
    } else if (c === "(") {
      const last = tokens[tokens.length - 1];
      const before = tokens[tokens.length - 2];
      parens.push(last?.type === "name" && CONTROL_HEADS.has(last.value) && !(before?.type === "punct" && before.value === "."));
      push("punct", "(", i);
      i += 1;
    } else if (c === ")") {
      if (parens.length === 0) fail("an unmatched )", i);
      push("punct", ")", i, { control: parens.pop() });
      i += 1;
    } else if (c === "/") {
      const kind = slashKind();
      if (kind === "ambiguous") fail(`a / after ${JSON.stringify(tokens[tokens.length - 1].value)}, which may begin a regular expression or divide`, i);
      if (kind === "division") {
        push("punct", "/", i);
        i += 1;
        continue;
      }
      let j = i + 1;
      let inClass = false;
      for (;;) {
        if (j >= n) fail("an unterminated regular expression", i);
        const d = text[j];
        if (d === "\\") j += 2;
        else if (isLineEnd(text.charCodeAt(j))) fail("an unterminated regular expression", i);
        else {
          if (inClass) {
            if (d === "]") inClass = false;
          } else if (d === "[") inClass = true;
          else if (d === "/") break;
          j += 1;
        }
      }
      j += 1;
      while (j < n && ID_PART.test(text[j])) j += 1;
      push("regex", null, i);
      i = j;
    } else if ((c === "+" || c === "-") && text[i + 1] === c) {
      push("punct", c + c, i);
      i += 2;
    } else if (c === "." && text[i + 1] === "." && text[i + 2] === ".") {
      // One token, so that the "." of a spread or rest is not taken for a property access before import().
      push("punct", "...", i);
      i += 3;
    } else if (c === "\\") {
      fail("a backslash outside a string", i);
    } else {
      push("punct", c, i);
      i += 1;
    }
  }
  if (braces.length > 0) fail("an unclosed {", n);
  if (parens.length > 0) fail("an unclosed (", n);
  return { tokens, comments };
}

/**
 * The module specifiers of a file: `static` (import and export declarations,
 * side-effect imports) and `dynamic` (import() of a string literal), and the
 * `problems` that make the file unreadable for this script: a dynamic import
 * of anything but one string literal, a call of require(), a triple-slash
 * reference, a specifier with escapes, or text the lexer cannot read.
 */
export function moduleSpecifiers(text) {
  const found = { static: [], dynamic: [], problems: [] };
  let lexed;
  try {
    lexed = lex(text);
  } catch (error) {
    found.problems.push(`it cannot be read (${error.message})`);
    return found;
  }
  const { tokens, comments } = lexed;
  const literal = (token, list) => {
    if (token.escaped) found.problems.push(`the specifier ${JSON.stringify(token.value)} has escapes`);
    else list.push(token.value);
  };
  for (let k = 0; k < tokens.length; k += 1) {
    const token = tokens[k];
    if (token.type !== "name") continue;
    const before = tokens[k - 1];
    if (before?.type === "punct" && before.value === ".") continue;
    const next = tokens[k + 1];
    if (token.value === "from" && next?.type === "string") literal(next, found.static);
    else if (token.value === "import" && next?.type === "string") literal(next, found.static);
    else if (token.value === "import" && next?.type === "punct" && next.value === "(") {
      const argument = tokens[k + 2];
      const close = tokens[k + 3];
      if (argument?.type === "string" && close?.type === "punct" && close.value === ")") literal(argument, found.dynamic);
      else found.problems.push("it has a dynamic import whose specifier is not one string literal");
    } else if (token.value === "require" && next?.type === "punct" && next.value === "(") {
      found.problems.push("it calls require()");
    }
  }
  for (const comment of comments) if (/^\/\/\/\s*<reference\b/iu.test(comment)) found.problems.push(`it has a triple-slash directive (${comment.trim()})`);
  return found;
}

const SPECIFIER = /^\.\/([A-Za-z0-9_@+-][A-Za-z0-9._@+-]*)\.js$/u;
const EXTERNAL = new Set(Object.keys(RUNTIME_DEPENDENCIES));

/** Each forbidden holder's markers found in `text`: [{ what, marker }]. */
export function forbiddenIn(text) {
  const found = [];
  for (const holder of FORBIDDEN_HOLDERS) for (const marker of holder.markers) if (text.includes(marker)) found.push({ what: holder.what, marker });
  const run = BASE64_RUN.exec(text);
  if (run) found.push({ what: "encoded data (a run of 1,000 or more base64 characters)", marker: `${run[0].slice(0, 24)}...` });
  return found;
}

/** Findings of forbiddenIn as one phrase: each holder once, with its markers. */
function heldText(findings) {
  const byWhat = new Map();
  for (const { what, marker } of findings) byWhat.set(what, [...(byWhat.get(what) ?? []), marker]);
  return listOf([...byWhat].map(([what, markers]) => `${what} (${markers.join(", ")})`));
}

/** Every forbidden holder's marker in `files` (path -> bytes): [{ path, what, marker }]. */
export function forbiddenFindings(files) {
  const found = [];
  for (const [path, bytes] of files) for (const finding of forbiddenIn(bytes.toString("latin1"))) found.push({ path, ...finding });
  return found;
}

const DIST_JS = /^\.\/dist\/[A-Za-z0-9._-]+\.js$/u;
const DIST_DTS = /^\.\/dist\/[A-Za-z0-9._-]+\.d\.ts$/u;

/**
 * A kept export's files. Only { types, default }, two strings naming files
 * under dist/, is accepted; a target of another shape (an array, a nested
 * condition, another key) is a problem, and its "default" or "import" file
 * and its types are still followed where they are strings, so that the
 * refusal also names what they load.
 */
const exportTarget = (name, target, problems) => {
  const plain = target !== null && typeof target === "object" && !Array.isArray(target);
  const js = plain ? (target.default ?? target.import) : target;
  const dts = plain ? target.types : undefined;
  const exact = plain && Object.keys(target).sort().join(",") === "default,types"
    && typeof target.default === "string" && typeof target.types === "string" && DIST_JS.test(target.default) && DIST_DTS.test(target.types);
  if (!exact) {
    problems.push(`its export ${name} is ${JSON.stringify(target)}, not exactly { types: "./dist/<file>.d.ts", default: "./dist/<file>.js" }`);
  }
  return { js: typeof js === "string" && DIST_JS.test(js) ? js.slice(2) : null, dts: typeof dts === "string" && DIST_DTS.test(dts) ? dts.slice(2) : null };
};

/**
 * Whether the profile can be cut from an archive's `members` (path ->
 * bytes) with its package.json `pkg`, and if so which dist/ files it keeps:
 * the kept exports must all be there, each as { types, default }, every
 * export must be kept or omitted by name, and every kept entry's graph is
 * followed, JS and declarations, with each file it reaches searched for a
 * forbidden holder and checked against the files of the omitted entry
 * points, which must stay out even when a kept file imports one. Throws a
 * Refusal (exit 3) naming every problem: the exports an older archive lacks,
 * and the import path to each holder or omitted entry's file.
 */
export function planProfile(members, pkg) {
  const problems = [];
  const exportsField = pkg?.exports;
  if (!exportsField || typeof exportsField !== "object" || Array.isArray(exportsField)) {
    throw new Refusal(3, "the tropical-minimal profile cannot be cut from this archive: its package.json has no exports map");
  }
  const names = Object.keys(exportsField);
  const missing = KEPT_EXPORTS.filter((name) => !names.includes(name));
  if (missing.length > 0) problems.push(`it exports no ${listOf(missing)}, which the profile keeps`);
  const unclassified = names.filter((name) => !KEPT_EXPORTS.includes(name) && !OMITTED_EXPORTS.includes(name));
  if (unclassified.length > 0) problems.push(`its exports ${listOf(unclassified)} are in neither KEPT_EXPORTS nor OMITTED_EXPORTS`);

  const targets = new Map();
  for (const name of KEPT_EXPORTS.filter((kept) => names.includes(kept))) targets.set(name, exportTarget(name, exportsField[name], problems));
  const root = targets.get(".");
  if (root?.js && root?.dts && (pkg.main !== `./${root.js}` || pkg.types !== `./${root.dts}`)) {
    problems.push(`its main and types (${pkg.main}, ${pkg.types}) are not its root export's files (./${root.js}, ./${root.dts})`);
  }

  // Every file an omitted entry point names, under any condition: none may be kept.
  const omittedEntryFiles = new Map();
  const collect = (name, value) => {
    if (typeof value === "string") {
      if (value.startsWith("./dist/")) omittedEntryFiles.set(value.slice(2), name);
    } else if (value !== null && typeof value === "object") for (const inner of Object.values(value)) collect(name, inner);
  };
  for (const name of OMITTED_EXPORTS.filter((omitted) => names.includes(omitted))) collect(name, exportsField[name]);

  const reached = new Map();
  const queue = [];
  const reach = (file, from, kind) => {
    if (reached.has(file)) return;
    reached.set(file, { from, kind });
    queue.push(file);
  };
  for (const [name, target] of targets) {
    if (target.js) reach(target.js, `${name} (default)`, "js");
    if (target.dts) reach(target.dts, `${name} (types)`, "dts");
  }
  const chainOf = (file) => {
    const chain = [];
    for (let at = file; reached.has(at); at = reached.get(at).from) chain.unshift(at);
    const start = reached.get(chain[0])?.from;
    return [start, ...chain].join(" -> ");
  };
  const external = new Set();
  while (queue.length > 0) {
    const file = queue.shift();
    const { kind } = reached.get(file);
    const bytes = members.get(`package/${file}`);
    if (!bytes) {
      problems.push(`${chainOf(file)}: ${file} is not in the archive`);
      continue;
    }
    if (omittedEntryFiles.has(file)) problems.push(`${chainOf(file)}: ${file} is a file of the omitted entry point ${omittedEntryFiles.get(file)}`);
    const text = bytes.toString("utf8");
    const held = forbiddenIn(bytes.toString("latin1"));
    if (held.length > 0) problems.push(`${chainOf(file)}: ${file} holds ${heldText(held)}`);
    const specifiers = moduleSpecifiers(text);
    for (const problem of specifiers.problems) problems.push(`${chainOf(file)}: ${file}: ${problem}`);
    for (const specifier of [...specifiers.static, ...specifiers.dynamic]) {
      if (EXTERNAL.has(specifier)) {
        external.add(specifier);
        continue;
      }
      const match = SPECIFIER.exec(specifier);
      if (!match) {
        problems.push(`${chainOf(file)}: ${file} imports ${JSON.stringify(specifier)}, neither a file beside it nor ${listOf([...EXTERNAL])}`);
        continue;
      }
      const target = `dist/${match[1]}${kind === "dts" ? ".d.ts" : ".js"}`;
      if (!reached.has(target)) reach(target, file, kind);
    }
  }
  if (problems.length > 0) throw new Refusal(3, `the tropical-minimal profile cannot be cut from this archive:\n- ${problems.join("\n- ")}`);
  return { exports: KEPT_EXPORTS.filter((name) => targets.has(name)), files: [...reached.keys()].sort(byBytes), external: [...external].sort(byBytes) };
}

// ---------------------------------------------------------------- notices

/** NOTICE's parts: the head before its first section, and each section from its title line ("non-empty line, then a line of hyphens only") to the next. */
export function noticeSections(text) {
  const lines = text.split("\n");
  const starts = [];
  let offset = 0;
  lines.forEach((line, index) => {
    if (line.trim() !== "" && index + 1 < lines.length && /^-+$/u.test(lines[index + 1])) starts.push({ title: line, at: offset });
    offset += line.length + 1;
  });
  return {
    head: text.slice(0, starts[0]?.at ?? text.length),
    sections: starts.map((start, index) => ({ title: start.title, text: text.slice(start.at, starts[index + 1]?.at ?? text.length) }))
  };
}

/** LICENSING.md's parts: the first section from its "# " title to the first "## " heading, then each "## " section to the next. */
export function licensingSections(text) {
  const lines = text.split("\n");
  const starts = [];
  let offset = 0;
  lines.forEach((line, index) => {
    if (index === 0 && line.startsWith("# ")) starts.push({ title: line.slice(2), at: 0 });
    else if (line.startsWith("## ")) starts.push({ title: line.slice(3), at: offset });
    offset += line.length + 1;
  });
  return {
    head: text.slice(0, starts[0]?.at ?? text.length),
    sections: starts.map((start, index) => ({ title: start.title, text: text.slice(start.at, starts[index + 1]?.at ?? text.length) }))
  };
}

/**
 * One upstream notice checked against its review: its digest must be a
 * reviewed one, its head the reviewed head, and its section titles exactly
 * the reviewed titles in the reviewed order. Returns the kept sections'
 * text, the dropped sections' titles and their probes. Throws a Refusal
 * (exit 3) otherwise.
 */
export function reviewedSections(document, bytes, reviews = REVIEWS) {
  const digest = sha256(bytes);
  const review = reviews[document]?.[digest];
  if (!review) {
    throw new Refusal(3, `${document} of this archive (SHA-256 ${digest}) has not been reviewed: add its digest and a keep or drop decision for each section to REVIEWS in scripts/pack-tropical-minimal.mjs, after review`);
  }
  const text = bytes.toString("utf8");
  if (!Buffer.from(text, "utf8").equals(bytes)) throw new Refusal(3, `${document} of this archive is not UTF-8`);
  const parsed = document === "NOTICE" ? noticeSections(text) : licensingSections(text);
  const titles = parsed.sections.map((section) => section.title);
  const expected = review.sections.map(([title]) => title);
  const unknown = titles.filter((title) => !expected.includes(title));
  const absent = expected.filter((title) => !titles.includes(title));
  if (parsed.head !== review.head || titles.join("\n") !== expected.join("\n")) {
    throw new Refusal(3, `${document} of this archive (SHA-256 ${digest}) does not have the sections its review lists` +
      `${unknown.length > 0 ? `; unknown sections: ${unknown.map((title) => JSON.stringify(title)).join(", ")}` : ""}` +
      `${absent.length > 0 ? `; missing sections: ${absent.map((title) => JSON.stringify(title)).join(", ")}` : ""}` +
      `${parsed.head !== review.head ? "; its text before the first section differs" : ""}` +
      `${unknown.length === 0 && absent.length === 0 && parsed.head === review.head ? "; its sections are in another order" : ""}`);
  }
  const kept = [];
  const dropped = [];
  review.sections.forEach(([title, decision, probes], index) => {
    if (decision === "keep") kept.push(parsed.sections[index]);
    else if (decision === "drop" && Array.isArray(probes) && probes.length > 0) dropped.push({ title, probes });
    else throw new Refusal(3, `the review of ${document} gives ${JSON.stringify(title)} the decision ${JSON.stringify(decision)}; a dropped section needs probes`);
  });
  return { digest, kept, dropped };
}

/** `text` wrapped at `width` columns on spaces. */
function wrap(text, width = 78) {
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/u).filter(Boolean)) {
    if (line && line.length + 1 + word.length > width) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines.join("\n");
}

/** The generated parts of NOTICE and LICENSING.md, from the source, the profile and the reviews. */
function preambles({ version, archiveFile, archiveSha256, license, omittedExports, omittedFiles, droppedNotice, droppedLicensing }) {
  const tick = (items) => items.map((item) => `\`${item}\``);
  const notice = [
    `${PACKAGE_NAME} ${version} is the tropical profile of ${UPSTREAM_NAME} ${version}, cut by scripts/pack-tropical-minimal.mjs from the carried archive ${archiveFile} (SHA-256 ${archiveSha256}). Its LICENSE and its files under dist/ are that archive's bytes, unchanged; its package.json, NOTICE and LICENSING.md are generated.`,
    `It leaves out these entry points of ${UPSTREAM_NAME}: ${listOf(omittedExports)}. It holds no DE440 pack, no minor-body table and none of the star values of the star-based ayanamsas. These files of the archive are not in it: ${listOf(omittedFiles)}.`,
    `The sections below are copied word for word from the archive's NOTICE, in its order. Where they say "the package" or "this package", they mean ${UPSTREAM_NAME} ${version}, and a file they name is in this package only if the files list of its package.json names it. These sections of that NOTICE are left out, with the files they describe: ${listOf(droppedNotice)}.`
  ];
  const title = `${PACKAGE_NAME} notice`;
  const licensing = [
    `\`${PACKAGE_NAME}\` ${version} is the tropical profile of \`${UPSTREAM_NAME}\` ${version}, cut by \`scripts/pack-tropical-minimal.mjs\` from the carried archive \`${archiveFile}\` (SHA-256 \`${archiveSha256}\`). Its \`LICENSE\` and its files under \`dist/\` are that archive's bytes, unchanged; its \`package.json\`, \`NOTICE\` and \`LICENSING.md\` are generated. Its licence is the archive's, \`${license}\`.`,
    `It leaves out these entry points of \`${UPSTREAM_NAME}\`: ${listOf(tick(omittedExports))}. It holds no DE440 pack, no minor-body table and none of the star values of the star-based ayanamsas. These files of the archive are not in it: ${listOf(tick(omittedFiles))}.`,
    `The sections below are copied word for word from the archive's \`LICENSING.md\`, in its order. Where they say "the package" or "this package", they mean \`${UPSTREAM_NAME}\` ${version}, and a file they name is in this package only if the \`files\` list of its \`package.json\` names it. These sections of that file are left out, with the files they describe: ${listOf(droppedLicensing.map((item) => `*${item}*`))}.`
  ];
  return {
    notice: `${title}\n${"=".repeat(title.length)}\n\n${notice.map((paragraph) => wrap(paragraph)).join("\n\n")}\n\n`,
    licensing: `# Licensing of ${PACKAGE_NAME}\n\n${licensing.map((paragraph) => wrap(paragraph)).join("\n\n")}\n\n`
  };
}

// ---------------------------------------------------------------- C04

/**
 * Whether `files` (path -> bytes) of the archive `archiveSha256` are
 * established free of values derived from IERS EOP 20 C04: "absent-verified"
 * only when no marker is found and `registry` holds the archive; "present"
 * otherwise. The names of the series in a member of C04_PROSE_PATHS are not
 * counted when the registry's entry pins that member's exact bytes in
 * `prose` and the distinct names found are exactly the ones it lists; any
 * other byte, or another name, counts them all again. Every pin must be met:
 * a pinned member that is missing, emptied or changed, or a pin on a path
 * C04_PROSE_PATHS does not list, is itself a marker. Returns the status,
 * each marker found with its file, whether the registry holds the archive,
 * and the names exempted, each with its file.
 */
export function c04Status({ files, archiveSha256, registry = C04_FREE_ARCHIVES }) {
  const listed = Object.hasOwn(registry, archiveSha256);
  const prose = listed && registry[archiveSha256]?.prose ? registry[archiveSha256].prose : {};
  const markers = [];
  const exempted = [];
  /** The members a pin may cover, with the names found in them, checked against their pins below. */
  const pinned = new Map();
  for (const [path, bytes] of files) {
    const text = bytes.toString("latin1");
    const values = [];
    const names = [];
    for (const { marker, what, kind } of C04_MARKERS) if (text.includes(marker)) (kind === "name" ? names : values).push({ path, marker, what });
    for (const { pattern, what } of C04_PATTERNS) {
      for (const marker of new Set([...text.matchAll(pattern)].map((match) => match[0].replace(/\s+/gu, " ")))) {
        if (!names.some((found) => found.marker === marker)) names.push({ path, marker, what });
      }
    }
    markers.push(...values);
    if (C04_PROSE_PATHS.includes(path) && Object.hasOwn(prose, path)) pinned.set(path, { bytes, names });
    else markers.push(...names);
  }
  // Every pin is met by the files themselves, or counts as a marker: its member present, with the pinned bytes and
  // exactly the pinned names. A member emptied or removed, or a pin on any other path, fails it.
  for (const [path, pin] of Object.entries(prose)) {
    const held = pinned.get(path);
    const listedNames = Array.isArray(pin?.names) ? [...pin.names].sort(byBytes) : [];
    const found = held ? held.names.map((item) => item.marker).sort(byBytes) : [];
    const digest = held ? sha256(held.bytes) : null;
    const why = !C04_PROSE_PATHS.includes(path) ? `${path} is not a prose record that C04_PROSE_PATHS lists`
      : !held ? `${path} is not in the package`
        : digest !== pin?.sha256 ? `${path} has SHA-256 ${digest}, not the ${pin?.sha256} its exemption pins`
          : found.join("\n") !== listedNames.join("\n") ? `the names found in ${path} are ${found.length > 0 ? listOf(found) : "none"}, not the ${listOf(listedNames)} its exemption lists`
            : null;
    if (why === null) {
      exempted.push(...held.names);
      continue;
    }
    markers.push({ path, marker: String(pin?.sha256), what: `the SHA-256 that the prose exemption of C04_FREE_ARCHIVES pins; not met: ${why}` });
    if (held) markers.push(...held.names.map((item) => ({ ...item, what: `${item.what}; not exempt: ${why}` })));
  }
  return { status: markers.length === 0 && listed ? "absent-verified" : "present", markers, listed, exempted };
}

// ---------------------------------------------------------------- the manifest

const HEX64 = /^[0-9a-f]{64}$/u;
const HEX40 = /^[0-9a-f]{40}$/u;
const keysAre = (value, keys) => value !== null && typeof value === "object" && !Array.isArray(value) && Object.keys(value).join(",") === keys.join(",");
const count = (value) => Number.isSafeInteger(value) && value >= 0;
/** The members the script writes itself; every other member is an upstream file, byte for byte. */
export const GENERATED_FILES = Object.freeze(["package/LICENSING.md", "package/NOTICE", "package/package.json"]);
const DATASET_KEYS = Object.freeze(["id", "dataset", "scope", "licence", "status", "files"]);
const DATASET_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
/** One line of printable ASCII. */
const PROSE = /^[ -~]+$/u;
const sortedDistinct = (list) => list.every((item, index) => index === 0 || byBytes(list[index - 1], item) < 0);
/** JSON with object keys sorted, so two records compare by content alone. */
const canonical = (value) => JSON.stringify(value, (_key, item) => (item && typeof item === "object" && !Array.isArray(item)
  ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => byBytes(a, b))) : item));

/**
 * The audit of the upstream files a package keeps: how many, their total
 * size, and the SHA-256 of their listing, one line `<sha256>  <path>` each,
 * sorted by path. `files` maps paths to bytes; `paths` are under package/.
 */
export function retainedAudit(files, paths) {
  const sorted = [...paths].sort(byBytes);
  const listing = sorted.map((path) => `${sha256(files.get(path))}  ${path}\n`).join("");
  return { files: sorted.length, bytes: sorted.reduce((sum, path) => sum + files.get(path).length, 0), digest: sha256(Buffer.from(listing, "utf8")) };
}

/** The data inventory a manifest reports, from an audit's datasets: the retained and the excluded, each without its marker. */
export function dataInventoryOf(datasets) {
  const entry = ({ id, dataset, scope, licence, status, files }) => ({ id, dataset, scope, licence, status, files: [...files] });
  return {
    retained: datasets.filter((item) => item.status === "retained").map(entry),
    omitted: datasets.filter((item) => item.status === "excluded").map(entry)
  };
}

/**
 * The problems with a manifest, empty for a valid one: every field present,
 * in its fixed order, no other key; a strict source version, and a tarball
 * name made from it that is one path component; digests as 64 lowercase hex
 * digits and nonnegative integer sizes; exports and files sorted by their
 * UTF-8 bytes without duplicates; "generated" exactly for the three files
 * the script writes; and a data inventory whose retained datasets are in
 * files the manifest lists and whose omitted ones are in none of them. It
 * checks the manifest alone: verifyBundle checks it against a tarball.
 */
export function manifestProblems(manifest) {
  const problems = [];
  const expect = (ok, what) => {
    if (!ok) problems.push(what);
  };
  expect(keysAre(manifest, ["schema", "profile", "source", "package", "c04", "exports", "dataInventory", "files", "tarball"]),
    "the manifest's keys are schema, profile, source, package, c04, exports, dataInventory, files and tarball, in that order");
  if (problems.length > 0) return problems;
  expect(manifest.schema === MANIFEST_SCHEMA, `schema is ${MANIFEST_SCHEMA}`);
  expect(manifest.profile === PROFILE, `profile is ${PROFILE}`);
  const { source } = manifest;
  expect(keysAre(source, ["name", "version", "tag", "commit", "archiveSha256"]), "source's keys are name, version, tag, commit and archiveSha256");
  expect(source?.name === UPSTREAM_NAME, `source.name is ${UPSTREAM_NAME}`);
  const strict = strictVersion(source?.version);
  expect(strict, "source.version is a strict semantic version (artifacts/README.md)");
  expect(source?.tag === null || validTagName(source?.tag), "source.tag is null or a tag name --tag accepts");
  expect(typeof source?.commit === "string" && HEX40.test(source.commit), "source.commit is a 40-digit commit");
  expect(typeof source?.archiveSha256 === "string" && HEX64.test(source.archiveSha256), "source.archiveSha256 is a SHA-256");
  expect(keysAre(manifest.package, ["name", "version"]) && manifest.package.name === PACKAGE_NAME && manifest.package.version === source?.version,
    `package is { name: ${PACKAGE_NAME}, version: source.version }`);
  expect(manifest.c04 === "present" || manifest.c04 === "absent-verified", "c04 is present or absent-verified");
  expect(Array.isArray(manifest.exports) && manifest.exports.length > 0 && manifest.exports.every((name) => typeof name === "string") && sortedDistinct(manifest.exports),
    "exports is a sorted list of distinct entry points");
  const files = manifest.files;
  const paths = new Set();
  expect(Array.isArray(files) && files.length > 0, "files is a list");
  if (Array.isArray(files)) {
    files.forEach((file, index) => {
      const ok = keysAre(file, ["path", "bytes", "sha256", "origin"]) && typeof file.path === "string" && SAFE_PATH.test(file.path)
        && count(file.bytes) && typeof file.sha256 === "string" && HEX64.test(file.sha256) && (file.origin === "upstream" || file.origin === "generated");
      expect(ok, `files[${index}] is { path, bytes, sha256, origin } with a safe path, a size, a SHA-256 and an origin of upstream or generated`);
      if (ok) {
        paths.add(file.path);
        expect((file.origin === "generated") === GENERATED_FILES.includes(file.path), `${file.path} is "generated" only if the script writes it (${GENERATED_FILES.join(", ")})`);
      }
    });
    expect(files.every((file) => typeof file?.path === "string") && sortedDistinct(files.map((file) => file.path)), "files are sorted by path, without duplicates");
  }
  const inventory = manifest.dataInventory;
  if (!keysAre(inventory, ["retained", "omitted"]) || !Array.isArray(inventory.retained) || !Array.isArray(inventory.omitted) || inventory.retained.length + inventory.omitted.length === 0) {
    problems.push("dataInventory is { retained, omitted }, two lists of datasets, not both empty");
  } else {
    const ids = new Set();
    for (const [list, status] of [["retained", "retained"], ["omitted", "excluded"]]) {
      inventory[list].forEach((item, index) => {
        const where = `dataInventory.${list}[${index}]`;
        const ok = keysAre(item, DATASET_KEYS) && typeof item.id === "string" && DATASET_ID.test(item.id)
          && ["dataset", "scope", "licence"].every((key) => typeof item[key] === "string" && PROSE.test(item[key]))
          && item.status === status && Array.isArray(item.files) && item.files.length > 0
          && item.files.every((path) => typeof path === "string" && SAFE_PATH.test(path)) && sortedDistinct(item.files);
        if (!ok) {
          problems.push(`${where} is { id, dataset, scope, licence, status: "${status}", files } with a kebab-case id, one line of ASCII for each text, and a sorted list of package/ paths`);
          return;
        }
        expect(!ids.has(item.id), `${where}: the id ${item.id} appears twice`);
        ids.add(item.id);
        for (const path of item.files) {
          if (status === "retained") expect(paths.has(path), `${where} (${item.id}) is in ${path}, which files does not list`);
          else expect(!paths.has(path), `${where} (${item.id}) is left out, but files lists ${path}, which holds it`);
        }
      });
    }
  }
  const { tarball } = manifest;
  const name = strict ? tarballNameOf(source.version) : null;
  expect(keysAre(tarball, ["name", "bytes", "sha256"]) && typeof tarball.name === "string" && tarball.name === name && basename(tarball.name) === tarball.name
    && count(tarball.bytes) && typeof tarball.sha256 === "string" && HEX64.test(tarball.sha256),
  "tarball is { name: zodiacs-engine-tropical-minimal-<version>.tgz, one path component, bytes, sha256 }");
  return problems;
}

// ---------------------------------------------------------------- the package

/**
 * The package cut from an archive's `members` (path -> bytes, as readArchive
 * gives them), in memory: `source` is { version, tag, commit, archiveSha256,
 * archiveFile }. Returns the tarball's bytes and name, the manifest and its
 * text, the output files (path -> bytes), the C04 status and the plan.
 * Throws a Refusal: 1 where the version is not strict or the members are not
 * the source's; 3 where the profile cannot be cut (checked first, so that an
 * older archive names what it lacks), the archive's exclusion has not been
 * audited (REVIEWED_ARCHIVES) or does not match its audit, or the notices
 * are unreviewed.
 */
export function buildMinimal({ members, source, reviews = REVIEWS, c04Registry = C04_FREE_ARCHIVES, reviewedArchives = REVIEWED_ARCHIVES }) {
  const tarballName = tarballNameOf(source.version);
  const member = (path) => {
    const bytes = members.get(`package/${path}`);
    if (!bytes) throw new Refusal(3, `the archive holds no ${path}`);
    return bytes;
  };
  let pkg;
  try {
    pkg = JSON.parse(member("package.json").toString("utf8"));
  } catch (error) {
    if (error instanceof Refusal) throw error;
    throw new Refusal(3, `the archive's package.json is not JSON (${error.message})`);
  }
  if (pkg?.name !== UPSTREAM_NAME || pkg?.version !== source.version) {
    throw new Refusal(1, `the archive's package.json names ${pkg?.name}@${pkg?.version}, not ${UPSTREAM_NAME}@${source.version}, the version artifacts/archives.json records for it`);
  }

  // The profile first, so that an older archive reports the export it lacks or the path to the holder it loads.
  const plan = planProfile(members, pkg);
  const unclassified = Object.keys(pkg).filter((key) => !Object.hasOwn(PACKAGE_KEYS, key));
  if (unclassified.length > 0) throw new Refusal(3, `the archive's package.json has keys PACKAGE_KEYS does not classify: ${listOf(unclassified)}`);
  if (pkg.type !== "module") throw new Refusal(3, `the archive's package.json has type ${JSON.stringify(pkg.type)}, not "module"`);
  if (JSON.stringify(pkg.dependencies) !== JSON.stringify(RUNTIME_DEPENDENCIES)) {
    throw new Refusal(3, `the archive's dependencies are ${JSON.stringify(pkg.dependencies)}, not exactly ${JSON.stringify(RUNTIME_DEPENDENCIES)}`);
  }
  if (plan.external.some((name) => !Object.hasOwn(pkg.dependencies, name))) throw new Refusal(3, "a kept file imports a package that is not a dependency");

  const license = member("LICENSE");
  if (!reviews.LICENSE?.[sha256(license)]) throw new Refusal(3, `LICENSE of this archive (SHA-256 ${sha256(license)}) has not been reviewed: add its digest to REVIEWS.LICENSE in scripts/pack-tropical-minimal.mjs, after review`);

  // The exclusion audit of this very archive: the upstream files kept and left out must be the audited ones.
  const generatedNames = ["LICENSING.md", "NOTICE", "package.json"];
  const keptPaths = new Set(["LICENSE", ...plan.files, ...generatedNames]);
  const upstreamPaths = [...members.keys()].map((path) => path.slice("package/".length));
  const omittedFiles = upstreamPaths.filter((path) => !keptPaths.has(path)).sort(byBytes);
  const audit = reviewedArchives[source.archiveSha256];
  if (!audit) {
    throw new Refusal(3, `the archive ${source.archiveFile} (SHA-256 ${source.archiveSha256}) has no exclusion audit in REVIEWED_ARCHIVES in scripts/pack-tropical-minimal.mjs: ` +
      "the content probes cannot prove that another build leaves out every excluded value, so audit the files it keeps and leaves out and its data inventory, and add them, after review");
  }
  if ((source.tag ?? null) !== null && source.tag !== audit.expectedTag) {
    throw new Refusal(1, audit.expectedTag === null
      ? `the tag ${source.tag} names ${source.archiveFile}, which the audit of ${audit.version} records as untagged: no tag may name it`
      : `the tag ${source.tag} is not the tag the audit of ${audit.version} names for ${source.archiveFile}, ${audit.expectedTag}`);
  }
  if ((source.tag ?? null) !== null && source.tagCommit !== audit.expectedTagCommit) {
    throw new Refusal(1, `the tag ${source.tag} peels to ${source.tagCommit}, not the commit the audit of ${audit.version} names for it, ${audit.expectedTagCommit}`);
  }
  if (source.commit !== audit.expectedCommit) {
    throw new Refusal(1, `the source commit ${source.commit} is not the commit the audit of ${audit.version} records for ${source.archiveFile}, ${audit.expectedCommit}`);
  }
  const measured = retainedAudit(members, ["package/LICENSE", ...plan.files.map((path) => `package/${path}`)]);
  if (audit.version !== source.version || canonical(measured) !== canonical(audit.retained)) {
    throw new Refusal(3, `the upstream files the profile keeps from ${source.archiveFile} are not the audited ones: ${measured.files} files, ${measured.bytes} bytes, listing SHA-256 ${measured.digest}; ` +
      `the audit of ${audit.version} has ${audit.retained.files} files, ${audit.retained.bytes} bytes, listing SHA-256 ${audit.retained.digest}`);
  }
  const omittedPaths = omittedFiles.map((path) => `package/${path}`);
  if (omittedPaths.join("\n") !== audit.omitted.join("\n")) {
    throw new Refusal(3, `the upstream files the profile leaves out of ${source.archiveFile} are not the audited ones: ${listOf(omittedPaths)}; the audit lists ${listOf([...audit.omitted])}`);
  }

  const notice = reviewedSections("NOTICE", member("NOTICE"), reviews);
  const licensing = reviewedSections("LICENSING.md", member("LICENSING.md"), reviews);
  const omittedExports = Object.keys(pkg.exports).filter((name) => !plan.exports.includes(name)).sort(byBytes);
  const text = preambles({
    version: source.version,
    archiveFile: source.archiveFile,
    archiveSha256: source.archiveSha256,
    license: pkg.license,
    omittedExports,
    omittedFiles,
    droppedNotice: notice.dropped.map((section) => section.title),
    droppedLicensing: licensing.dropped.map((section) => section.title)
  });

  const files = ["LICENSE", "LICENSING.md", "NOTICE", ...plan.files].sort(byBytes);
  const generatedPackage = {
    name: PACKAGE_NAME,
    version: pkg.version,
    private: true,
    description: `The tropical profile of ${UPSTREAM_NAME} ${pkg.version}, cut from its carried archive: ${plan.exports.length} of its entry points, byte for byte, without the DE440 pack, the minor-body tables or the star values of the star-based ayanamsas.`,
    license: pkg.license,
    homepage: pkg.homepage,
    bugs: pkg.bugs,
    repository: pkg.repository,
    type: pkg.type,
    sideEffects: pkg.sideEffects,
    main: pkg.main,
    types: pkg.types,
    exports: Object.fromEntries(Object.entries(pkg.exports).filter(([name]) => plan.exports.includes(name))),
    files,
    engines: pkg.engines,
    dependencies: pkg.dependencies
  };

  const output = new Map();
  output.set("package/LICENSE", { bytes: license, origin: "upstream" });
  output.set("package/LICENSING.md", { bytes: Buffer.from(text.licensing + licensing.kept.map((section) => section.text).join(""), "utf8"), origin: "generated" });
  output.set("package/NOTICE", { bytes: Buffer.from(text.notice + notice.kept.map((section) => section.text).join(""), "utf8"), origin: "generated" });
  output.set("package/package.json", { bytes: Buffer.from(`${JSON.stringify(generatedPackage, null, 2)}\n`, "utf8"), origin: "generated" });
  for (const path of plan.files) output.set(`package/${path}`, { bytes: member(path), origin: "upstream" });
  const entries = [...output.entries()].map(([path, entry]) => ({ path, ...entry })).sort((a, b) => byBytes(a.path, b.path));
  const outputFiles = new Map(entries.map((entry) => [entry.path, entry.bytes]));

  // The data inventory against the bytes: each retained dataset's files are kept and hold its marker; each
  // excluded dataset's files hold it upstream and are left out.
  const leaks = [];
  for (const item of audit.datasets) {
    for (const path of item.files) {
      if (item.status === "retained") {
        for (const marker of markersOf(item, path)) if (!outputFiles.get(path)?.includes(marker)) leaks.push(`${path} should hold the retained dataset ${item.id} (${JSON.stringify(marker)})`);
      } else {
        for (const marker of markersOf(item, path)) if (!members.get(path)?.includes(marker)) leaks.push(`${path} of the archive should hold the excluded dataset ${item.id} (${JSON.stringify(marker)})`);
        if (outputFiles.has(path)) leaks.push(`${path} holds the excluded dataset ${item.id}, and the package would keep it`);
      }
    }
  }
  // Nothing a dropped section describes, and no forbidden holder, in any byte of the output.
  for (const section of [...notice.dropped.map((item) => ({ ...item, document: "NOTICE" })), ...licensing.dropped.map((item) => ({ ...item, document: "LICENSING.md" }))]) {
    for (const probe of section.probes) {
      for (const entry of entries) if (entry.bytes.includes(probe)) leaks.push(`${entry.path} holds ${JSON.stringify(probe)}, a probe of the dropped ${section.document} section ${JSON.stringify(section.title)}`);
    }
  }
  for (const finding of forbiddenFindings(outputFiles)) leaks.push(`${finding.path} holds ${finding.what} (${finding.marker})`);
  if (leaks.length > 0) throw new Refusal(3, `the tropical-minimal package would not be what its audit says:\n- ${leaks.join("\n- ")}`);

  const c04 = c04Status({ files: outputFiles, archiveSha256: source.archiveSha256, registry: c04Registry });
  const tarball = gzipStored(writeTar(entries));
  if (sha256(tarball) !== audit.expectedTarballSha256) {
    throw new Refusal(3, `the package built from ${source.archiveFile} (SHA-256 ${sha256(tarball)}) is not the reviewed build, ${audit.expectedTarballSha256}: ` +
      "a change to what the script generates (the notices' preambles, package.json) needs a new review and a new expectedTarballSha256 in REVIEWED_ARCHIVES");
  }
  const manifest = {
    schema: MANIFEST_SCHEMA,
    profile: PROFILE,
    source: { name: UPSTREAM_NAME, version: source.version, tag: source.tag ?? null, commit: source.commit, archiveSha256: source.archiveSha256 },
    package: { name: PACKAGE_NAME, version: source.version },
    c04: c04.status,
    exports: [...plan.exports].sort(byBytes),
    dataInventory: dataInventoryOf(audit.datasets),
    files: entries.map((entry) => ({ path: entry.path, bytes: entry.bytes.length, sha256: sha256(entry.bytes), origin: entry.origin })),
    tarball: { name: tarballName, bytes: tarball.length, sha256: sha256(tarball) }
  };
  const problems = manifestProblems(manifest);
  if (problems.length > 0) throw new Error(`tropical-minimal: the manifest it built is invalid:\n- ${problems.join("\n- ")}`);
  return { tarball, tarballName, manifest, manifestText: `${JSON.stringify(manifest, null, 2)}\n`, files: outputFiles, c04, plan, omittedFiles, omittedExports };
}

// ---------------------------------------------------------------- verifying a delivered package

/**
 * The bytes of the regular file at `path`, opened once and read from that one
 * descriptor, never more than `maxBytes`: opened without blocking (a FIFO is
 * refused, not waited on), checked with fstat to be a regular file whose size
 * `accept(size)` lets through (a message refuses it, null accepts it; by
 * default any size up to `maxBytes`), then read up to `maxBytes + 1` bytes, so
 * a file that grows past the limit while it is read is refused too. An
 * open, fstat or read that fails is a Refusal (exit 1) naming `label` and the
 * path, the descriptor closed either way; `io` replaces fstat and read for a
 * test. Returns { bytes, size }.
 */
export function readRegularFileBounded(path, maxBytes, { label = "the file", accept, io = { fstat: fstatSync, read: readSync } } = {}) {
  let fd;
  try {
    fd = openSync(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
  } catch (error) {
    throw new Refusal(1, `cannot read ${label} ${path} (${error.code ?? error.message})`);
  }
  try {
    const failed = (error) => (error instanceof Refusal ? error : new Refusal(1, `cannot read ${label} ${path} (${error?.code ?? error?.message})`));
    let stat;
    try {
      stat = io.fstat(fd);
    } catch (error) {
      throw failed(error);
    }
    if (!stat.isFile()) throw new Refusal(1, `${label} ${path} is not a regular file; it is not read`);
    const refused = accept ? accept(stat.size) : stat.size > maxBytes ? `${label} ${path} is ${stat.size} bytes, over the ${maxBytes} it may have; it is not read` : null;
    if (refused) throw new Refusal(1, refused);
    const buffer = Buffer.alloc(maxBytes + 1);
    let total = 0;
    for (;;) {
      let count;
      try {
        count = io.read(fd, buffer, total, buffer.length - total, null);
      } catch (error) {
        throw failed(error);
      }
      if (count === 0) break;
      total += count;
      if (total > maxBytes) throw new Refusal(1, `${label} ${path} grew past ${maxBytes} bytes while it was read`);
    }
    return { bytes: buffer.subarray(0, total), size: stat.size };
  } finally {
    closeSync(fd);
  }
}

/** The most a manifest may weigh before --verify reads it: the reviewed 3.0.0 manifest is under 30,000 bytes. */
export const MANIFEST_LIMIT = 1_048_576;

/**
 * A delivered MANIFEST.json checked against the tarball it names, which is
 * read beside it unless `tarballPath` is given. The manifest alone is
 * checked first against the audit of the archive it names (version, source
 * commit, tag, data inventory), and the tarball's size and SHA-256 against
 * the manifest and the audit's reviewed build before it is decompressed, so
 * a delivery that is not that build is refused without inflating it. Then:
 * the manifest's text is its
 * canonical form and passes manifestProblems; the tarball has its size and
 * SHA-256; it unpacks strictly (readTar) into exactly the members the
 * manifest lists, in order, each with its size and SHA-256; the package.json
 * inside names the manifest's package, exports and files; the archive it
 * names has an audit whose recorded source commit, reviewed tarball, data
 * inventory and kept upstream files are the manifest's and the tarball's (so
 * a repack with other generated files, even under rewritten digests, is
 * refused); no member holds forbidden data; and the manifest's c04 is the
 * status that the tarball and C04_FREE_ARCHIVES give (c04Status), either way.
 * Returns the problems, empty when the pair is verified.
 */
export function verifyBundle(manifestPath, { tarballPath, reviewedArchives = REVIEWED_ARCHIVES, io } = {}) {
  const problems = [];
  let text;
  try {
    text = readRegularFileBounded(manifestPath, MANIFEST_LIMIT, {
      label: "the manifest",
      ...(io ? { io } : {}),
      accept: (size) => (size > MANIFEST_LIMIT ? `the manifest ${manifestPath} is ${size} bytes, over the ${MANIFEST_LIMIT} bytes a manifest may have; it is not read` : null)
    }).bytes.toString("utf8");
  } catch (error) {
    if (error instanceof Refusal) return [error.message];
    throw error;
  }
  let manifest;
  try {
    manifest = JSON.parse(text);
  } catch (error) {
    return [`the manifest ${manifestPath} is not JSON (${error.message})`];
  }
  const shape = manifestProblems(manifest);
  if (shape.length > 0) return shape.map((problem) => `the manifest: ${problem}`);
  if (text !== `${JSON.stringify(manifest, null, 2)}\n`) problems.push("the manifest is not in its canonical form (JSON with two-space indentation and one trailing LF)");

  // The audit first, and the trusted digest before any decompression: a delivery that is not the reviewed
  // build is refused without inflating it.
  const audit = reviewedArchives[manifest.source.archiveSha256];
  if (!audit) return [...problems, `the manifest's source archive (SHA-256 ${manifest.source.archiveSha256}) has no exclusion audit in REVIEWED_ARCHIVES`];
  if (audit.version !== manifest.source.version) problems.push(`the audit of that archive is of ${audit.version}, not ${manifest.source.version}`);
  if (manifest.source.commit !== audit.expectedCommit) {
    problems.push(`the manifest's source.commit ${manifest.source.commit} is not the commit artifacts/archives.json records for that archive, ${audit.expectedCommit}`);
  }
  if (manifest.source.tag !== null && manifest.source.tag !== audit.expectedTag) {
    problems.push(audit.expectedTag === null
      ? `the manifest's source.tag ${manifest.source.tag} names an archive that its audit records as untagged, so its source.tag must be null`
      : `the manifest's source.tag ${manifest.source.tag} is not the tag the audit names for that archive, ${audit.expectedTag} (--verify does not read git, so it accepts no other)`);
  }
  if (canonical(manifest.dataInventory) !== canonical(dataInventoryOf(audit.datasets))) problems.push("the manifest's data inventory is not the audited one");

  // The manifest must name the reviewed build; the file must have its size before a byte is read, and its
  // digest before it is decompressed, so no delivery is read past the audited size.
  if (manifest.tarball.bytes !== audit.expectedTarballBytes || manifest.tarball.sha256 !== audit.expectedTarballSha256) {
    return [...problems, `the manifest names a tarball of ${manifest.tarball.bytes} bytes with SHA-256 ${manifest.tarball.sha256}, not the reviewed build of that archive, ` +
      `${audit.expectedTarballBytes} bytes with SHA-256 ${audit.expectedTarballSha256}`];
  }
  const path = tarballPath ?? join(dirname(manifestPath), manifest.tarball.name);
  let tarball;
  try {
    tarball = readRegularFileBounded(path, audit.expectedTarballBytes, {
      label: "the tarball",
      ...(io ? { io } : {}),
      accept: (size) => (size !== audit.expectedTarballBytes ? `the tarball is ${size} bytes, not the ${audit.expectedTarballBytes} of the reviewed build the manifest names; it is not read` : null)
    }).bytes;
  } catch (error) {
    if (error instanceof Refusal) return [...problems, error.message];
    throw error;
  }
  const digest = sha256(tarball);
  if (tarball.length !== audit.expectedTarballBytes || digest !== audit.expectedTarballSha256) {
    return [...problems, `the tarball's SHA-256 is ${digest}, not the reviewed build's ${audit.expectedTarballSha256} that the manifest names: its generated files or its upstream files differ`];
  }
  let members;
  try {
    members = readArchive(tarball);
  } catch (error) {
    return [...problems, `the tarball does not unpack strictly: ${error.message}`];
  }

  const listed = manifest.files.map((file) => file.path);
  const missing = listed.filter((name) => !members.has(name));
  const extra = [...members.keys()].filter((name) => !listed.includes(name));
  if (missing.length > 0) problems.push(`the tarball lacks members the manifest lists: ${listOf(missing)}`);
  if (extra.length > 0) problems.push(`the tarball holds members the manifest does not list: ${listOf(extra)}`);
  if (missing.length === 0 && extra.length === 0 && [...members.keys()].join("\n") !== listed.join("\n")) problems.push("the tarball's members are not in the manifest's order");
  for (const file of manifest.files) {
    const bytes = members.get(file.path);
    if (!bytes) continue;
    if (bytes.length !== file.bytes) problems.push(`${file.path} is ${bytes.length} bytes, and the manifest says ${file.bytes}`);
    if (sha256(bytes) !== file.sha256) problems.push(`${file.path} has SHA-256 ${sha256(bytes)}, and the manifest says ${file.sha256}`);
  }

  let inner = null;
  try {
    inner = JSON.parse(members.get("package/package.json")?.toString("utf8") ?? "null");
  } catch {
    inner = null;
  }
  if (inner?.name !== manifest.package.name || inner?.version !== manifest.package.version || inner?.private !== true) {
    problems.push(`the package.json inside names ${inner?.name}@${inner?.version}${inner?.private === true ? "" : ", not private"}, not ${manifest.package.name}@${manifest.package.version}, private`);
  }
  if (JSON.stringify(Object.keys(inner?.exports ?? {}).sort(byBytes)) !== JSON.stringify(manifest.exports)) problems.push("the package.json inside exports other entry points than the manifest lists");
  const innerFiles = [...members.keys()].filter((name) => name !== "package/package.json").map((name) => name.slice("package/".length));
  if (JSON.stringify(inner?.files) !== JSON.stringify(innerFiles)) problems.push("the files list of the package.json inside is not the tarball's other members");
  const upstream = manifest.files.filter((file) => file.origin === "upstream" && members.has(file.path)).map((file) => file.path);
  if (canonical(retainedAudit(members, upstream)) !== canonical(audit.retained)) problems.push("the tarball's upstream files are not the audited ones");
  for (const finding of forbiddenFindings(members)) problems.push(`${finding.path} holds ${finding.what} (${finding.marker})`);
  // Both ways: a manifest may not claim absent-verified for a tarball that is not, nor present for one that is.
  const c04 = c04Status({ files: members, archiveSha256: manifest.source.archiveSha256 });
  if (manifest.c04 !== c04.status) {
    problems.push(manifest.c04 === "absent-verified"
      ? "the manifest says c04 is absent-verified, which the tarball and C04_FREE_ARCHIVES do not bear out"
      : `the manifest says c04 is ${manifest.c04}, but the tarball and C04_FREE_ARCHIVES make it ${c04.status}`);
  }
  return problems;
}

// ---------------------------------------------------------------- the source

/**
 * git in `repo`, as scripts/verify-archive-binding.mjs runs it: the git
 * gitExecutable finds outside the checkout, no GIT_*
 * variable of the caller's but the two that make it ignore grafts
 * (GIT_GRAFT_FILE) and replace refs (GIT_NO_REPLACE_OBJECTS), hooks off, and
 * the commit-graph file unread, so that ancestry is what the commit objects
 * themselves record. Its stdout as bytes.
 */
function git(repo, ...args) {
  return gitWithInput(repo, undefined, ...args);
}

const PATH_KEY = Object.keys(process.env).find((key) => key.toUpperCase() === "PATH") ?? "PATH";
/** Whether the platform's usual file systems fold case (macOS, Windows), where `Node_Modules/.BIN` and a differently capitalized checkout are the same directories. */
export const FOLDS_CASE = process.platform === "darwin" || process.platform === "win32";
/** realpath as the system gives it, which on a case-folding volume also gives each component its stored capitalization. */
const nativeRealpath = typeof realpathSync.native === "function" ? realpathSync.native : realpathSync;
const realOr = (path) => {
  try {
    return nativeRealpath(path);
  } catch {
    return resolve(path);
  }
};
/** Whether `path` is `directory` or inside it, by path components, compared case-folded where `fold` (the platform's default). */
export function insideOf(path, directory, { fold = FOLDS_CASE, paths = { resolve, parse, sep } } = {}) {
  // Root and segments compared one by one, not path.relative, which on Windows folds case whatever `fold` says.
  // Segments split on the path module's own separators: / and \\ for Windows paths, / alone for POSIX paths, where
  // a backslash is a character of a name.
  const separators = paths.sep === "\\" ? /[\\/]+/u : /\/+/u;
  const split = (value) => {
    const full = paths.resolve(value);
    const root = paths.parse(full).root;
    return { root: paths.sep === "\\" ? root.replace(/[\\/]+/gu, "/") : root, segments: full.slice(root.length).split(separators).filter(Boolean) };
  };
  const same = fold ? (a, b) => a.toLowerCase() === b.toLowerCase() : (a, b) => a === b;
  const inner = split(path);
  const outer = split(directory);
  return same(inner.root, outer.root)
    && inner.segments.length >= outer.segments.length
    && outer.segments.every((segment, index) => same(segment, inner.segments[index]));
}
/** Whether `path` is a node_modules/.bin directory, in any capitalization where `fold` (the platform's default). */
export function isBinDirectory(path, { fold = FOLDS_CASE } = {}) {
  return (fold ? /[\\/]node_modules[\\/]\.bin[\\/]?$/iu : /[\\/]node_modules[\\/]\.bin[\\/]?$/u).test(path);
}

/**
 * The environment git runs with: the caller's without any variable named
 * GIT_* in any capitalization (Windows takes Git_Dir for GIT_DIR) or PATH,
 * then `path`, and the two variables that make git ignore grafts and replace
 * refs.
 */
export function safeGitEnv(source, path) {
  return {
    ...Object.fromEntries(Object.entries(source).filter(([key]) => !key.toUpperCase().startsWith("GIT_") && key.toUpperCase() !== "PATH")),
    [PATH_KEY]: path,
    GIT_GRAFT_FILE: devNull,
    GIT_NO_REPLACE_OBJECTS: "1"
  };
}

/**
 * The git to run, as scripts/verify-archive-binding.mjs finds it: the first
 * executable named git on PATH (`path`) whose directory and real location are
 * outside the checkout `checkout` and every directory of `roots` (the
 * repository, checkout or root a source check was given), and in no
 * node_modules/.bin, by the PATH
 * entry's spelling or by where it and the executable resolve to (the
 * system's realpath, compared case-folded on case-folding platforms), with
 * its resolved path as `git` (what runs), and
 * the PATH it was found on (relative entries, node_modules/.bin directories
 * and the checkout's own left out), which git runs with. A git the checkout
 * supplies never decides the registry, the tag or an ancestry.
 */
export function gitExecutable({ path = process.env[PATH_KEY] ?? "", checkout = ROOT, roots = [] } = {}) {
  // Looked up afresh for every git run, so a symbolic link retargeted since the last one is judged by its new target.
  return findGit(path, [...new Set([checkout, ...roots].map(realOr))]);
}

function findGit(path, homes) {
  const outside = (location) => homes.every((home) => !insideOf(location, home));
  const entries = path.split(delimiter)
    .filter((entry) => entry !== "" && isAbsolute(entry) && !isBinDirectory(entry) && !isBinDirectory(realOr(entry)) && outside(realOr(entry)))
    .filter((entry, index, list) => list.indexOf(entry) === index);
  const names = process.platform === "win32"
    ? ["git", ...(process.env.PATHEXT ?? ".EXE;.CMD").split(";").filter(Boolean).map((extension) => `git${extension}`)] : ["git"];
  for (const directory of entries) {
    for (const name of names) {
      const candidate = join(directory, name);
      try {
        accessSync(candidate, constants.X_OK);
        const real = nativeRealpath(candidate);
        // The resolved executable is what runs, so a link cannot be retargeted between this check and the run.
        if (statSync(real).isFile() && outside(real) && !isBinDirectory(dirname(real))) return { git: real, path: entries.join(delimiter) };
      } catch {
        // Not here.
      }
    }
  }
  throw new Refusal(1, "no git was found on PATH outside the checkout and outside every node_modules/.bin; the source checks run no other");
}

/** git in `repo` as `git` runs it, with `input` (if any) on its standard input. */
/**
 * The directories the source check in progress was given (its root, repo and
 * checkout), which no git it runs may come from; set by withSelectedRoots.
 */
let SELECTED_ROOTS = [];
function withSelectedRoots(roots, action) {
  const before = SELECTED_ROOTS;
  SELECTED_ROOTS = [...before, ...roots];
  try {
    return action();
  } finally {
    SELECTED_ROOTS = before;
  }
}

function gitWithInput(repo, input, ...args) {
  // Never a git from this checkout, from the repository git is pointed at, or from any directory the check was given.
  const found = gitExecutable({ roots: [repo, ...SELECTED_ROOTS] });
  const env = safeGitEnv(process.env, found.path);
  return execFileSync(found.git, ["--no-replace-objects", "-c", `core.hooksPath=${devNull}`, "-c", "core.commitGraph=false", "-C", repo, ...args],
    { env, input, maxBuffer: 256 * 1024 * 1024, stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"] });
}

/** The entries of `paths` in the tree of `treeish`, in one ls-tree: path -> { mode, type, oid }; a path the tree lacks is absent. */
function treeEntries(repo, treeish, paths, what) {
  let listing;
  try {
    listing = git(repo, "ls-tree", "-z", treeish, "--", ...paths).toString("utf8");
  } catch (error) {
    throw new Refusal(1, `cannot list ${listOf(paths)} in ${what} (${String(error.stderr ?? error.message).trim()})`);
  }
  const entries = new Map();
  for (const line of listing.split("\0").filter(Boolean)) {
    const match = /^(\d{6}) (\w+) ([0-9a-f]{40,64})\t(.+)$/su.exec(line);
    if (match) entries.set(match[4], { mode: match[1], type: match[2], oid: match[3] });
  }
  return entries;
}

/** The blobs `oids`, read in one `git cat-file --batch`, in order; a missing one is a Refusal naming `names[i]`. */
function readBlobs(repo, oids, names, what) {
  if (oids.length === 0) return [];
  let out;
  try {
    out = gitWithInput(repo, `${oids.join("\n")}\n`, "cat-file", "--batch");
  } catch (error) {
    throw new Refusal(1, `cannot read ${listOf(names)} in ${what} (${String(error.stderr ?? error.message).trim()})`);
  }
  const blobs = [];
  let at = 0;
  oids.forEach((oid, index) => {
    const end = out.indexOf(0x0a, at);
    const header = out.toString("latin1", at, end === -1 ? out.length : end);
    const match = /^([0-9a-f]{40,64}) blob (\d+)$/u.exec(header);
    if (end === -1 || !match || match[1] !== oid) throw new Refusal(1, `cannot read ${names[index]} in ${what}, which its tree lists as ${oid} (${header})`);
    const size = Number(match[2]);
    blobs.push(Buffer.from(out.subarray(end + 1, end + 1 + size)));
    at = end + 1 + size + 1;
  });
  return blobs;
}

/**
 * artifacts/archives.json as committed at HEAD of `root`, as bytes; null only
 * where HEAD is unborn (it names a branch that does not exist) or HEAD's tree
 * has no such path. A HEAD that names a missing or unreadable commit is a
 * Refusal. A path HEAD's tree lists whose blob cannot be read, as in an
 * incomplete clone, is a Refusal, never a null: a missing registry would let
 * a tag's record pass unchecked.
 */
function committedRegistry(root) {
  let head = null;
  try {
    head = git(root, "rev-parse", "--verify", "--quiet", "HEAD^{commit}").toString("utf8").trim();
  } catch {
    // Unborn means HEAD names a branch that does not exist (show-ref exits 1). A detached HEAD, or a branch whose
    // commit is missing or unreadable (show-ref exits 128), names no readable commit and is refused.
    let ref = null;
    try {
      ref = git(root, "symbolic-ref", "-q", "HEAD").toString("utf8").trim();
    } catch (error) {
      if (error.status !== 1) throw new Refusal(1, `cannot read HEAD in ${root} (${String(error.stderr ?? error.message).trim()})`);
    }
    if (ref) {
      try {
        git(root, "show-ref", "--verify", "--quiet", ref);
      } catch (error) {
        if (error.status === 1) return null;
      }
    }
    throw new Refusal(1, `HEAD of ${root} (${ref ?? "detached"}) names no commit this repository can read, so its artifacts/archives.json cannot be checked`);
  }
  const entry = treeEntries(root, head, ["artifacts/archives.json"], `HEAD's tree in ${root}`).get("artifacts/archives.json");
  if (!entry) return null;
  if (entry.mode !== "100644" || entry.type !== "blob") throw new Refusal(1, `artifacts/archives.json in HEAD's tree in ${root} is not a regular file (${entry.mode} ${entry.type})`);
  try {
    return readBlobs(root, [entry.oid], ["artifacts/archives.json"], `HEAD in ${root}`)[0];
  } catch {
    throw new Refusal(1, `cannot read artifacts/archives.json at HEAD in ${root}, which HEAD's tree lists as ${entry.oid}`);
  }
}

/** Every entry of an archives.json text, carried, superseded or withdrawn. */
function registryEntries(text, where) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Refusal(1, `${where} is not JSON (${error.message})`);
  }
  if (parsed?.schema !== "zodiacs.engine-archives.v1" || !Array.isArray(parsed.archives)) throw new Refusal(1, `${where} is not a zodiacs.engine-archives.v1 manifest`);
  return parsed.archives;
}

/** The carried entries of an archives.json text: entries with the status "carried". */
const carriedEntries = (text, where) => registryEntries(text, where).filter((entry) => entry?.status === "carried");

/** A carried entry checked for what this script builds on: a strict version, the file name made from it, a source commit, the archive's size. */
function checkRecord(record, bytes, where) {
  if (!strictVersion(record.version)) throw new Refusal(1, `${where} records the version ${JSON.stringify(record.version)}, which is not a strict semantic version (artifacts/README.md)`);
  if (record.file !== `zodiacs-engine-${record.version}.tgz`) throw new Refusal(1, `${where} records the file ${JSON.stringify(record.file)} for ${record.version}, not zodiacs-engine-${record.version}.tgz`);
  if (typeof record.sourceCommit !== "string" || !HEX40.test(record.sourceCommit)) throw new Refusal(1, `${where} records no source commit for ${record.version}`);
  if (record.bytes !== bytes.length) throw new Refusal(1, `${where} records ${record.bytes} bytes for ${record.file}, not ${bytes.length}`);
}

/**
 * That an entry's sourceCommit is provenance, not a well-formed string: a
 * commit of `repo`, in the history of `head`, whose package.json names
 * @zodiacs/engine at the entry's version (artifacts/README.md: each
 * archive's source commit is in the history and names its version).
 */
function checkSourceCommit(repo, record, head, where) {
  const commit = record.sourceCommit;
  // merge-base --is-ancestor exits 1 for a commit outside the history, and otherwise fails only on what is no commit.
  try {
    git(repo, "merge-base", "--is-ancestor", commit, head);
  } catch (error) {
    if (error.status === 1) throw new Refusal(1, `${where} records the source commit ${commit} for ${record.version}, which is not in the history of ${head}`);
    throw new Refusal(1, `${where} records the source commit ${commit} for ${record.version}, which is not a commit of this repository (a shallow clone lacks history; fetch it)`);
  }
  let pkg = null;
  try {
    pkg = JSON.parse(git(repo, "show", `${commit}:package.json`).toString("utf8"));
  } catch {
    pkg = null;
  }
  if (pkg?.name !== UPSTREAM_NAME || pkg?.version !== record.version) {
    throw new Refusal(1, `${where} records the source commit ${commit} for ${record.version}, whose package.json names ${pkg?.name}@${pkg?.version}`);
  }
}

/**
 * An archive named by its file: carried by artifacts/archives.json as
 * committed at HEAD of the checkout `root`, by its SHA-256. A working copy of
 * that file that differs from HEAD's is refused, so that an entry no commit
 * holds cannot vouch for an archive.
 */
export function sourceFromArchive(path, { root = ROOT } = {}) {
  return withSelectedRoots([root], () => archiveSource(path, root));
}

function archiveSource(path, root) {
  const committed = committedRegistry(root);
  if (!committed) throw new Refusal(1, `cannot read artifacts/archives.json as committed at HEAD of ${root}`);
  const where = "artifacts/archives.json at HEAD";
  const entries = carriedEntries(committed.toString("utf8"), where);
  const working = join(root, "artifacts", "archives.json");
  if (existsSync(working)) {
    // Read as the delivery is: one nonblocking open, a regular file, at most MANIFEST_LIMIT bytes.
    const workingText = readRegularFileBounded(working, MANIFEST_LIMIT, { label: "the working copy of artifacts/archives.json" }).bytes.toString("utf8");
    let same;
    try {
      same = canonical(JSON.parse(workingText)) === canonical(JSON.parse(committed.toString("utf8")));
    } catch {
      same = false;
    }
    if (!same) throw new Refusal(1, `${working} differs from the one committed at HEAD: an archive is trusted only from a committed entry, so commit the change or restore the file`);
  }
  // Read no more than the largest carried archive, and only a file whose size some carried entry records.
  const sizes = new Set(entries.map((entry) => entry.bytes).filter((bytes) => Number.isSafeInteger(bytes) && bytes >= 0));
  const { bytes } = readRegularFileBounded(path, Math.max(0, ...sizes), {
    label: "the archive",
    accept: (size) => (sizes.has(size) ? null : `${path} is ${size} bytes, the size of no archive ${where} carries; it is not read`)
  });
  const digest = sha256(bytes);
  const record = entries.find((entry) => entry.sha256 === digest);
  if (!record) throw new Refusal(1, `${path} (SHA-256 ${digest}) is not an archive that ${where} carries`);
  checkRecord(record, bytes, where);
  checkSourceCommit(root, record, "HEAD", where);
  return { bytes, record, tag: null, commit: record.sourceCommit, tree: null };
}

/** A tag name this script reads: what --tag accepts, and what a manifest's source.tag may be. */
export function validTagName(tag) {
  return typeof tag === "string" && /^[A-Za-z0-9][A-Za-z0-9._/-]*$/u.test(tag) && !tag.includes("..") && !tag.includes("//") && !tag.endsWith("/") && !tag.endsWith(".lock");
}

/** The files of a tag's tree that must be the archive's own. */
const TREE_FILES = Object.freeze(["package.json", "LICENSE", "NOTICE", "LICENSING.md"]);

/**
 * An archive named by a tag of the repository `repo`: the tag's package.json
 * must give a strict version; its commit must carry, in its own tree, the
 * archive of that version, with the receipt naming the same bytes; the
 * entry's source commit must be in the tag's history and name the version;
 * and where `checkout`'s HEAD has a committed artifacts/archives.json that
 * records the version at all, carried, superseded or withdrawn, it must carry
 * this entry, field for field.
 */
export function sourceFromTag(tag, { repo = ROOT, checkout = ROOT } = {}) {
  return withSelectedRoots([repo, checkout], () => tagSource(tag, repo, checkout));
}

function tagSource(tag, repo, checkout) {
  if (!validTagName(tag)) {
    throw new Refusal(2, `${JSON.stringify(tag)} is not a tag name this script reads`);
  }
  let commit;
  try {
    // The exact ref first (rev-parse alone would take refs/heads/refs/tags/<tag> for it), then the object it names, peeled.
    const object = git(repo, "show-ref", "--verify", "--hash", `refs/tags/${tag}`).toString("utf8").trim();
    commit = git(repo, "rev-parse", "--verify", "--quiet", `${object}^{commit}`).toString("utf8").trim();
  } catch {
    throw new Refusal(1, `no tag ${tag} that names a commit in ${repo}`);
  }
  // Each file read from the tag's tree must be a regular file there (100644 or 100755), not a symbolic link
  // (120000) or a submodule, as checking the tag out must give it (artifacts/README.md). Listed and read in batches.
  const what = `${tag} (${commit})`;
  const regular = (entries, path) => {
    const entry = entries.get(path);
    // Under artifacts/ exactly 100644, as scripts/verify-archive-binding.mjs requires; elsewhere 100644 or 100755.
    const modes = path.startsWith("artifacts/") ? ["100644"] : ["100644", "100755"];
    if (entry && (!modes.includes(entry.mode) || entry.type !== "blob")) {
      throw new Refusal(1, `${path} at ${what} is not a regular file of mode ${modes.join(" or ")} (mode ${entry.mode}, ${entry.type})`);
    }
    return entry ?? null;
  };
  const first = treeEntries(repo, commit, ["package.json", "artifacts/archives.json", ...TREE_FILES.filter((path) => path !== "package.json")], what);
  const pkgEntry = regular(first, "package.json");
  if (!pkgEntry) throw new Refusal(1, `${what} has no package.json`);
  const registryEntry = regular(first, "artifacts/archives.json");
  const [pkgBytes, manifestBytes] = readBlobs(repo, [pkgEntry.oid, ...(registryEntry ? [registryEntry.oid] : [])], ["package.json", "artifacts/archives.json"], what);
  let version;
  try {
    version = JSON.parse(pkgBytes.toString("utf8")).version;
  } catch {
    throw new Refusal(1, `${what} has a package.json that is not JSON`);
  }
  if (!strictVersion(version)) throw new Refusal(1, `${what} gives the version ${JSON.stringify(version)}, which is not a strict semantic version (artifacts/README.md)`);
  const where = `artifacts/archives.json at ${tag}`;
  if (!manifestBytes) throw new Refusal(1, `${what} carries no artifacts/archives.json, so no archive of ${version}`);
  const record = carriedEntries(manifestBytes.toString("utf8"), where).filter((entry) => entry.version === version).at(-1);
  if (!record) throw new Refusal(1, `${what} carries no archive of its version ${version}`);
  if (record.file !== `zodiacs-engine-${version}.tgz`) throw new Refusal(1, `${where} records the file ${JSON.stringify(record.file)} for ${version}, not zodiacs-engine-${version}.tgz`);
  const receiptName = `zodiacs-engine-${version}.sha256`;
  const second = treeEntries(repo, commit, [`artifacts/${record.file}`, `artifacts/${receiptName}`], what);
  const archiveEntry = regular(second, `artifacts/${record.file}`);
  if (!archiveEntry) throw new Refusal(1, `${what} records ${record.file} but its tree does not hold it`);
  const receiptEntry = regular(second, `artifacts/${receiptName}`);
  const treeFiles = TREE_FILES.filter((path) => path !== "package.json").map((path) => [path, regular(first, path)]);
  const wanted = [["archive", archiveEntry], ["receipt", receiptEntry], ...treeFiles].filter(([, entry]) => entry);
  const read = readBlobs(repo, wanted.map(([, entry]) => entry.oid), wanted.map(([name]) => name), what);
  const blobOf = (name) => {
    const index = wanted.findIndex(([key]) => key === name);
    return index === -1 ? null : read[index];
  };
  const bytes = blobOf("archive");
  const receipt = blobOf("receipt")?.toString("utf8");
  if (receipt !== `${record.sha256}  ${record.file}\n`) throw new Refusal(1, `${what}: artifacts/${receiptName} does not name ${record.sha256} for ${record.file}`);
  if (sha256(bytes) !== record.sha256) throw new Refusal(1, `${tag} (${commit}): ${record.file} has SHA-256 ${sha256(bytes)}, not the recorded ${record.sha256}`);
  checkRecord(record, bytes, where);
  checkSourceCommit(repo, record, commit, where);
  const committed = committedRegistry(checkout);
  if (committed) {
    // Every record of the version at HEAD, withdrawn and superseded ones too: a version HEAD records at all
    // must have a carried entry there that is this one, field for field.
    const same = registryEntries(committed.toString("utf8"), "artifacts/archives.json at HEAD").filter((entry) => entry?.version === version);
    if (same.length > 0 && !same.some((entry) => entry.status === "carried" && canonical(entry) === canonical(record))) {
      const statuses = [...new Set(same.map((entry) => entry.status))].join(", ");
      throw new Refusal(1, `${where} records ${version} as ${canonical(record)}, and artifacts/archives.json at HEAD of ${checkout} records it (${statuses}) as ${same.map(canonical).join(", ")}`);
    }
  }
  const tree = Object.fromEntries(TREE_FILES.map((path) => [path, path === "package.json" ? pkgBytes : blobOf(path)]));
  return { bytes, record, tag, commit: record.sourceCommit, tagCommit: commit, tree };
}

/** `path`, absolute, with its longest existing ancestor's symbolic links resolved. */
function realOrResolved(path) {
  const rest = [];
  let at = resolve(path);
  while (!existsSync(at)) {
    // basename, not a slice: on POSIX a backslash is a character of the name, not a separator.
    rest.unshift(basename(at));
    if (dirname(at) === at) break;
    at = dirname(at);
  }
  return join(nativeRealpath(at), ...rest);
}

/** The output directory: absolute and outside the checkout `root` (compared case-insensitively where the file system may be). */
export function outputDirectory(out, { root = ROOT } = {}) {
  if (typeof out !== "string" || !isAbsolute(out)) throw new Refusal(2, `--out must be an absolute path, not ${JSON.stringify(out)}`);
  const target = realOrResolved(out);
  const repository = nativeRealpath(root);
  // insideOf, as the write-time pin uses it: by path components, so on POSIX a backslash in a name is part of it.
  if (insideOf(target, repository)) {
    throw new Refusal(2, `--out ${out} is inside the checkout ${repository}; write the package outside it`);
  }
  return target;
}

// ---------------------------------------------------------------- the command line

const USAGE = [
  "usage: node scripts/pack-tropical-minimal.mjs (--tag TAG | --archive TGZ) --out DIR [--require-c04-free]",
  "       node scripts/pack-tropical-minimal.mjs --verify MANIFEST",
  "  --tag TAG           the archive a tag of this repository carries",
  "  --archive TGZ       an archive that artifacts/archives.json at HEAD carries",
  "  --out DIR           a dedicated absolute directory outside the checkout (not concurrently mutated by untrusted processes), for the tarball and MANIFEST.json",
  "  --require-c04-free  exit 4 unless the package is established free of EOP 20 C04 values",
  "  --verify MANIFEST   check a delivered MANIFEST.json against the tarball it names beside it"
].join("\n");

function parseArgs(args) {
  const options = { requireC04Free: false };
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--require-c04-free") {
      if (options.requireC04Free) throw new Refusal(2, `--require-c04-free is given twice\n${USAGE}`);
      options.requireC04Free = true;
    } else if (arg === "--tag" || arg === "--archive" || arg === "--out" || arg === "--verify") {
      const key = arg.slice(2);
      const value = args[i + 1];
      if (value === undefined || value.startsWith("--")) throw new Refusal(2, `${arg} needs a value\n${USAGE}`);
      if (options[key] !== undefined) throw new Refusal(2, `${arg} is given twice\n${USAGE}`);
      options[key] = value;
      i += 1;
    } else throw new Refusal(2, `unknown argument ${JSON.stringify(arg)}\n${USAGE}`);
  }
  if (options.verify !== undefined) {
    if (options.tag !== undefined || options.archive !== undefined || options.out !== undefined || options.requireC04Free) throw new Refusal(2, `--verify takes no other option\n${USAGE}`);
    return options;
  }
  if ((options.tag === undefined) === (options.archive === undefined)) throw new Refusal(2, `give exactly one of --tag and --archive\n${USAGE}`);
  if (options.out === undefined) throw new Refusal(2, `--out is required\n${USAGE}`);
  return options;
}

function c04Refusal(c04, version, archiveSha256) {
  const found = c04.markers.map(({ path, marker, what }) => `${path}: ${JSON.stringify(marker)} (${what})`);
  const free = Object.values(C04_FREE_ARCHIVES).map((entry) => entry.version);
  const registry = c04.listed
    ? `C04_FREE_ARCHIVES lists the archive (SHA-256 ${archiveSha256}), but its files still hold markers`
    : `C04_FREE_ARCHIVES in scripts/pack-tropical-minimal.mjs holds no entry for the archive (SHA-256 ${archiveSha256}), so no build of ${UPSTREAM_NAME} ${version} is established C04-free; ` +
      `it lists ${free.length > 0 ? `the archives of ${listOf(free)}, from the ${free.length > 1 ? "candidates that carry" : "candidate that carries"} ZOD-451` : "no archive"}`;
  return new Refusal(4, `--require-c04-free: the package of ${version} is not established free of values derived from IERS EOP 20 C04 (c04 is "${c04.status}").` +
    `${found.length > 0 ? `\nMarkers found:\n- ${found.join("\n- ")}` : "\nNo marker was found."}\n${registry}.`);
}

/**
 * Whether `file` is directly in the directory `out`, by path components (with
 * `paths`, node:path's functions by default), so that a root that ends in a
 * separator, such as / or D:\\, counts.
 */
export function directlyIn(out, file, paths = { basename, dirname, join }) {
  const name = paths.basename(file);
  return name !== "" && name !== "." && name !== ".." && paths.dirname(file) === out && paths.join(out, name) === file;
}

/** Whether something, even a dangling symbolic link, is at `path`; not where a component of it is a file (ENOTDIR), which mkdir then reports. */
function occupied(path) {
  try {
    lstatSync(path);
    return true;
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return false;
    throw new Refusal(2, `cannot use ${path} (${error.code ?? error.message})`);
  }
}

/** A file's identity: its device and inode. */
const identity = (stat) => ({ dev: stat.dev, ino: stat.ino });
const sameIdentity = (a, b) => a.dev === b.dev && a.ino === b.ino;
/** Exclusive creation, never through a symbolic link (O_NOFOLLOW where the platform has it). */
const CREATE_EXCLUSIVE = constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW ?? 0);

/**
 * Writes the tarball and then the manifest into `out`, each only where
 * nothing is (a dangling symbolic link counts). The directory is pinned: its
 * resolved path must stay `out`, outside the checkout `root`, and its device
 * and inode the same, checked before each file is created and after. Each
 * file is created exclusively, never through a symbolic link, and its device
 * and inode are recorded from the open descriptor; it is then written through
 * `writeTo(fd, bytes, path)` and closed. If anything fails, a file this call
 * created is removed only while the path still names that very file and the
 * directory is still the pinned one; anything else is left and named. The
 * directories it made, while empty, are removed, and nothing that was there
 * before is touched.
 */
function writeOutputs(out, outputs, writeTo, mkdir = mkdirSync, unlink = unlinkSync, root = ROOT, lstat = lstatSync, close = closeSync) {
  for (const [path] of outputs) {
    if (!directlyIn(out, path)) throw new Refusal(1, `${path} is not a file directly in ${out}`);
    if (occupied(path)) throw new Refusal(2, `${path} exists; write to a new --out directory`);
  }
  // An existing directory, a volume root among them, is used as it is: mkdir on a root can fail (EPERM on Windows).
  let existing = null;
  try {
    existing = statSync(out);
  } catch (error) {
    if (error.code !== "ENOENT" && error.code !== "ENOTDIR") throw new Refusal(1, `cannot use the output directory ${out} (${error.code ?? error.message})`);
  }
  if (existing && !existing.isDirectory()) throw new Refusal(1, `the output directory ${out} is not a directory`);
  let made;
  if (!existing) {
    try {
      made = mkdir(out, { recursive: true });
    } catch (error) {
      throw new Refusal(1, `cannot create the output directory ${out} (${error.code ?? error.message})`);
    }
  }
  /** The directory as it is now: its resolved path, which must be `out` and outside the checkout, and its identity. */
  const directoryNow = () => {
    const real = nativeRealpath(out);
    if (real !== out || insideOf(real, realOr(root))) throw new Refusal(1, `the output directory ${out} now resolves to ${real}; nothing more is written there`);
    const stat = statSync(real);
    if (!stat.isDirectory()) throw new Refusal(1, `the output directory ${out} is no longer a directory`);
    return identity(stat);
  };
  const pinned = directoryNow();
  const directoryUnchanged = () => {
    if (!sameIdentity(directoryNow(), pinned)) throw new Refusal(1, `the output directory ${out} was replaced while the package was written`);
  };
  const written = [];
  const closeEntry = (entry) => {
    if (entry.closed) return;
    entry.closed = true;
    try {
      close(entry.fd);
    } catch {}
  };
  try {
    // Keep every output descriptor open through the post-write identity check, and through rollback for failures
    // before the close loop (except right before unlink on Windows, where an open handle blocks deletion) so the
    // filesystem cannot reuse a created inode on those paths. On a close-time failure the closed descriptors have
    // already been released.
    for (const [path, bytes] of outputs) {
      directoryUnchanged();
      const fd = openSync(path, CREATE_EXCLUSIVE, 0o644);
      const entry = { path, fd, closed: false };
      written.push(entry);
      Object.assign(entry, identity(fstatSync(fd)));
      directoryUnchanged();
      writeTo(fd, bytes, path);
    }
    // After the last write, before success: the directory is still the pinned one, and each path still names the
    // very file this run created. Then close every descriptor before returning so any delayed write error fails
    // the run and rolls back instead of exiting 0.
    directoryUnchanged();
    for (const created of written) {
      let now = null;
      try {
        now = lstat(created.path);
      } catch {
        now = null;
      }
      if (!now?.isFile() || !sameIdentity(identity(now), created)) throw new Refusal(1, `${created.path} was replaced while the package was written`);
    }
    let closeError = null;
    for (const created of written) {
      if (created.closed) continue;
      created.closed = true;
      try {
        close(created.fd);
      } catch (failure) {
        closeError ??= failure;
      }
    }
    if (closeError) throw closeError;
  } catch (error) {
    let directoryKept = true;
    try {
      directoryUnchanged();
    } catch {
      directoryKept = false;
    }
    // `stuck`: files this run made and could not remove. `untouched`: paths whose directory changed, whose identity
    // no longer matches, or whose identity lstat could not read, left alone and never called this run's. Standard
    // Node.js fs has no atomic unlink-by-inode; holding descriptors open prevents inode reuse during lstat on
    // pre-close failures, and --out must be a dedicated directory not mutated concurrently by untrusted processes.
    const stuck = [];
    const untouched = [];
    for (const created of [...written].reverse()) {
      if (!directoryKept) {
        untouched.push(`${created.path} (the output directory changed)`);
        continue;
      }
      if (created.ino === undefined) {
        untouched.push(`${created.path} (could not verify identity before write)`);
        continue;
      }
      let now;
      try {
        now = lstat(created.path);
      } catch (failure) {
        // Only ENOENT means already gone; any other failure leaves ownership unverified, so inspect rather than remove.
        if (failure?.code !== "ENOENT") untouched.push(`${created.path} (could not verify identity: ${failure?.code ?? failure?.message})`);
        continue;
      }
      if (!now.isFile() || !sameIdentity(identity(now), created)) {
        untouched.push(`${created.path} (another file than the one this run created)`);
        continue;
      }
      if (process.platform === "win32") closeEntry(created);
      try {
        unlink(created.path);
      } catch (failure) {
        if (failure?.code !== "ENOENT") stuck.push(`${created.path} (${failure?.code ?? failure?.message})`);
      }
    }
    if (made !== undefined && stuck.length === 0 && untouched.length === 0) {
      for (let directory = out; ; directory = dirname(directory)) {
        try {
          if (readdirSync(directory).length > 0) break;
          rmdirSync(directory);
        } catch {
          break;
        }
        if (directory === made || dirname(directory) === directory) break;
      }
    }
    const reason = error instanceof Refusal ? error.message : `${error.code ?? error.message}`;
    const outcome = [];
    if (stuck.length > 0) outcome.push(`could not remove ${listOf(stuck)}, which this run wrote: remove ${stuck.length === 1 ? "it" : "them"} before a new run`);
    if (untouched.length > 0) {
      outcome.push(`left ${listOf(untouched)} untouched: ${untouched.length === 1 ? "it is" : "they are"} no longer verifiably what this run wrote, so check ${untouched.length === 1 ? "it" : "them"} before a new run`);
    }
    throw new Refusal(1, `cannot write ${outputs.map(([path]) => path).join(" and ")} (${reason}); ${outcome.length === 0 ? "removed what this run wrote" : outcome.join("; ")}`);
  } finally {
    for (const created of written) closeEntry(created);
  }
}

/**
 * The command: returns its exit code, writing what it did to `stdout` and a
 * refusal to `stderr`. `root` is the checkout (its artifacts/archives.json at
 * HEAD, its tags, and the tree --out must stay out of); `writeTo(fd, bytes,
 * path)` writes one output file's bytes to the descriptor writeOutputs opened;
 * `mkdir` makes a missing output directory; `unlink` removes a file a failed
 * write left.
 */
export async function run(args, { stdout = process.stdout, stderr = process.stderr, root = ROOT, writeTo = (fd, bytes) => writeFileSync(fd, bytes), mkdir = mkdirSync, unlink = unlinkSync, lstat = lstatSync, close = closeSync } = {}) {
  try {
    const options = parseArgs(args);
    if (options.verify !== undefined) {
      const manifestPath = resolve(options.verify);
      const problems = verifyBundle(manifestPath);
      if (problems.length > 0) throw new Refusal(5, `${manifestPath} and its tarball do not match:\n- ${problems.join("\n- ")}`);
      stdout.write(`pack-tropical-minimal: verified ${manifestPath} and the tarball it names\n`);
      return 0;
    }
    const out = outputDirectory(options.out, { root });
    const source = options.tag !== undefined ? sourceFromTag(options.tag, { repo: root, checkout: root }) : sourceFromArchive(resolve(options.archive), { root });
    const members = readArchive(source.bytes);
    if (!Number.isInteger(source.record.files) || source.record.files !== members.size) {
      throw new Refusal(1, `artifacts/archives.json records ${JSON.stringify(source.record.files)} files for ${source.record.file}, which holds ${members.size} (artifacts/README.md)`);
    }
    if (source.tree) {
      for (const [path, bytes] of Object.entries(source.tree)) {
        if (!bytes || !bytes.equals(members.get(`package/${path}`) ?? Buffer.alloc(0))) {
          throw new Refusal(1, `${path} at ${source.tag} (${source.tagCommit}) is not the one its carried archive ${source.record.file} packs`);
        }
      }
    }
    const built = buildMinimal({
      members,
      source: { version: source.record.version, tag: source.tag, tagCommit: source.tagCommit ?? null, commit: source.commit, archiveSha256: source.record.sha256, archiveFile: source.record.file }
    });
    if (options.requireC04Free && built.c04.status !== "absent-verified") throw c04Refusal(built.c04, source.record.version, source.record.sha256);
    const tarballPath = join(out, built.tarballName);
    const manifestPath = join(out, MANIFEST_NAME);
    writeOutputs(out, [[tarballPath, built.tarball], [manifestPath, built.manifestText]], writeTo, mkdir, unlink, root, lstat, close);
    stdout.write(`pack-tropical-minimal: wrote ${tarballPath} (${built.manifest.tarball.bytes} bytes, SHA-256 ${built.manifest.tarball.sha256}) and ${manifestPath}, ` +
      `from ${UPSTREAM_NAME} ${source.record.version} (${source.record.file}, SHA-256 ${source.record.sha256}): ${built.manifest.exports.length} entry points, ` +
      `${built.manifest.files.length} files; c04 ${built.c04.status}${built.c04.markers.length > 0 ? ` (${built.c04.markers.length} markers)` : ""}` +
      `${built.c04.exempted.length > 0 ? ` (${built.c04.exempted.length} names of the series exempt in ${listOf([...new Set(built.c04.exempted.map((item) => item.path))])}, by its pinned SHA-256)` : ""}\n`);
    return 0;
  } catch (error) {
    if (error instanceof Refusal) {
      stderr.write(`pack-tropical-minimal: ${error.message}\n`);
      return error.code;
    }
    throw error;
  }
}

/** Whether this file is the one Node was asked to run, through a symbolic link or not: Node resolves the link for import.meta.url, not for argv[1]. */
function isMain() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMain()) process.exitCode = await run(process.argv.slice(2));
