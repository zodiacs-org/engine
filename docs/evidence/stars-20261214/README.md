# `@zodiacs/engine/stars`: evidence of 14 December 2026

What `docs/stars.md` quotes, measured on this branch's build
(`3.2.0-dev.stars.0`, a placeholder version that no carried archive has) with
Node 22.23.5 on Linux x64 and esbuild 0.27.7.

## Places against ERFA

`measure-erfa.mjs` computes every case of `src/fixtures/stars-erfa.json` and
`src/fixtures/stars-erfa-equatorial.json` with the built package
(`dist/stars.js`): each of the catalogue's 411 entries at 1900.0, J2000.0,
2027-01-01 and 2100.0 TT, 1,644 cases each, against ERFA 2.0.1's apparent
places (pyerfa 2.0.1.5: `atci13` with `nut06a` and `obl06` for the true
ecliptic of date, and less the equation of the origins for the true equator
and equinox of date), written by `scripts/stars/make-erfa-reference.py` from
the catalogue's own astrometry. It reports the great-circle separation of
each case, in arcseconds, on astronomy-engine (the default) and after
`useDe440()`. `results/erfa.json`:

| source of the Earth and the Sun | table | worst | its case | median |
| --- | --- | --- | --- | --- |
| astronomy-engine | ecliptic | 0.001971″ | Propus at 2100.0 | 0.000647″ |
| astronomy-engine | equatorial | 0.002246″ | Propus at 2100.0 | 0.000677″ |
| the shipped DE440 pack | ecliptic | 0.001434″ | Gumala at 2100.0 | 0.000329″ |
| the shipped DE440 pack | equatorial | 0.001529″ | Markab at 2100.0 | 0.000334″ |

`src/stars.test.ts` holds every case of both tables, on both sources, within
0.01″. The tables test the reduction, not the catalogue's values, which are
the file's that `scripts/stars/port-catalogue.mjs` ports (its SHA-256 is
checked there, and the rows' in `src/stars.test.ts`).

## The root's build

`compare-root.mjs` compares this branch's `dist/` with that of `origin/main`
at `6e1cff55` (`@zodiacs/engine@3.0.0`), each built with `npm run build`:
the output files that hold the same source modules, matched by esbuild's
module list, and for each whether it is the same byte for byte, differs only
in the order of its import statements and the hashed names of the chunks it
imports, or differs otherwise; each entry point's import graph in bytes; and
the root's `natalChart` application and the whole root, bundled and gzipped
as `scripts/ratchet.mjs` measures them.

- `results/root-at-3.0.0-version.json`: this branch built with
  `ENGINE_VERSION` set to `"3.0.0"` in `src/types.ts`, so that only the
  stars entry differs. Every one of the 62 output files of `origin/main`'s
  build is in it with the same modules: 46 byte for byte, 16 differing only
  in the order of their import statements, none otherwise; the one new file
  is `dist/stars.js`. Every entry point's import graph has the same size as
  on `origin/main`. The root's `natalChart` application is 79,787 bytes
  minified on both, 36,624 gzipped on `origin/main` and 36,618 here, the
  6 bytes from the order of the modules esbuild concatenates.
- `results/root-as-committed.json`: this branch as committed. One file
  differs in content, the chunk that holds `ENGINE_VERSION`, by its version
  string (`"3.0.0"` to `"3.2.0-dev.stars.0"`, 12 bytes), and every graph that
  loads it is 12 bytes larger. The `natalChart` application is 79,799 bytes,
  36,627 gzipped, as `scripts/ratchet.mjs` measures it on this build
  (`gzip..`, under its ceiling of 39,900 in `budgets.json`).

esbuild sorts the chunks by the set of entry points that reach each one,
and tsup hands it the entry points in alphabetical order, so a new entry
point named `stars` changes the order in which the chunks it shares are
imported, but no module and no line of code.

To repeat: build `origin/main` and copy its `dist/` aside; build this branch
with `ENGINE_VERSION` set to `"3.0.0"` and copy its `dist/` aside; set it
back, build again, and run

```sh
node docs/evidence/stars-20261214/compare-root.mjs BASELINE_DIST CANDIDATE_DIST
```

## The package's size

`compare-pack.mjs` runs `npm pack --dry-run --json --ignore-scripts` in two
built checkouts, `origin/main` at `6e1cff55` and this branch, and lists
every packed file whose size differs, with each package's unpacked size and
the part of it that is neither the DE440 pack's base64 (3,319,552 bytes) nor
the five minor-body tables (170,000), the figure that
`scripts/verify-package-contents.mjs` holds under its `TOTAL_CAP` of
1,463,000. `results/pack.json`: 107 files and 1,420,251 bytes on
`origin/main`, 109 files and 1,526,986 bytes here, 106,735 more:
`dist/stars.js` (74,658), `dist/stars.d.ts` (21,068), the version string in
the types chunk (12), and the lines this branch adds to `CHANGELOG.md`,
`LICENSING.md`, `NOTICE`, `README.md` and `package.json`. The other changed
`dist/` files are the shared chunks renamed by their new import order, the
same sizes under new names. The cap is not raised on this branch.

To repeat: build `origin/main` in a worktree and this branch, then run

```sh
node docs/evidence/stars-20261214/compare-pack.mjs BASELINE_CHECKOUT CANDIDATE_CHECKOUT > docs/evidence/stars-20261214/results/pack.json
```
