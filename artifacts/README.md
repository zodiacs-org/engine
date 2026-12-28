# Carried archives

Each `zodiacs-engine-<version>.tgz` here is the exact `npm pack` output of one
candidate, with its SHA-256 receipt beside it. Carrying an archive does not
publish it; rc.14, rc.15, rc.16, 1.0.0 and 1.1.0 were later published to npm,
and npm's tarballs of them are these bytes.
Archives are immutable: once carried, an archive is never repacked, replaced or
removed.

**Rule: a version string names one byte sequence.** A change to anything the
package contains needs a new version before it is packed. `archives.json` is
the record: each archive's version, SHA-256, size, file count and the commit it
was packed from. CI enforces the rule with
`node scripts/verify-archive-binding.mjs`. On a clean checkout with full
history, such as CI's, the check establishes that every archive ever carried
here holds only its recorded bytes and is what its recorded source commit
builds. It reads every commit reachable from HEAD, merged side branches
included, and fails unless:

- in every commit, `artifacts/`, where present, is a real directory holding
  only regular files named `README.md`, `archives.json`,
  `zodiacs-engine-<version>.tgz` or `zodiacs-engine-<version>.sha256`: no
  symbolic link, subdirectory or other file. No two names in it, and no other
  top-level name and `artifacts`, are one name once default-ignorable
  characters are removed and the rest is NFKC-normalized and case-folded, as a
  case-insensitive or normalizing file system could take them;
- `archives.json` is append-only: every version of it committed anywhere in
  history is a prefix of HEAD's, entry for entry, and each commit's extends its
  parents'. Its superseded entries are exactly the ones pinned in the script:
  rc.11's first packing, allowed only in commit `00bdae7`, where it was
  committed, and the withdrawn 1.1.0-rc.8, allowed only in the three commits
  of pull request 101's branch that held it (`7dec96f`, `3de6a27` and
  `0738bc9`). A withdrawn version has no carried archive and never gets one;
  its archive and receipt are absent from HEAD; and in its pinned commits
  alone the manifest recorded it as carried, an entry that is set aside when
  those manifests are compared with their children's and with HEAD's;
- every recorded version, every `<version>` in a file name here, and
  `package.json`'s version at HEAD is a strict semantic version: SemVer 2.0.0
  with no `v` prefix, no build metadata and no numeric identifier above
  9007199254740991 (`Number.MAX_SAFE_INTEGER`), beyond which npm compares
  distinct numbers as one. No two carried versions, and no carried version and
  HEAD's under another spelling, are equal as npm compares them (`semver.eq`);
- every archive in HEAD's tree has a carried entry whose digest, size and file
  count it matches, every carried entry's archive and receipt are in HEAD's
  tree with the receipt naming the recorded bytes, and this README lists every
  recorded digest;
- in every commit, each archive and receipt holds only its recorded bytes, and
  nothing ever committed under `artifacts/` is missing from HEAD, but the
  archive and receipt of a withdrawn version, which must be;
- each archive's source commit is in the history of HEAD and names its
  version, the commit that introduces the archive is that source commit or a
  child of it, and the packed `package.json`, README, CHANGELOG, LICENSE,
  LICENSING.md and NOTICE are byte-identical to the source commit's;
- once the current version's archive is carried, HEAD, built and packed,
  reproduces it byte for byte. With `--rebuild-all`, which a second CI job
  runs, every recorded archive is also rebuilt from its source commit and must
  match.

**What it protects against:** commits that repack, replace, remove or
re-version a carried archive, rewrite the manifest, hide such a change on a
merged side branch, carry a second archive under a version npm takes for an
existing one, or change a packed file under a version already carried. When it
runs in a working checkout, nothing in that checkout beyond its git objects
decides the verdict: not its files or `node_modules`, not the tools `npm run`
puts on `PATH` from it, not a `TMPDIR` inside it, and not hooks, grafts,
replace refs or a commit-graph file in its `.git`.

**How:** it reads git objects only, with git's hooks off and grafts, replace
refs and the commit-graph file ignored. Each rebuild writes the commit's tree from git objects into a new
temporary directory outside the checkout, with no `node_modules` or
`package.json` at or above it, installs that commit's locked dependencies
there with `npm ci` (the npm cache may supply them), then builds and packs.
git and npm are the first found on `PATH` outside the checkout and never in a
`node_modules/.bin`, and every process the check starts runs with that `PATH`
and without `NODE_OPTIONS`, `NODE_PATH` or any `npm_*` variable. When
`NODE_OPTIONS` is set, the check first restarts itself in a new Node process
without it.

**What it does not protect against:** history rewritten before CI sees it; a
squash or rebase merge, which rewrites the commits an archive's `sourceCommit`
names and makes the check fail, so merge branches that carry archives with a
merge commit; a change to the check or to CI's workflow, which review must
catch; and whoever controls the machine that runs it (its git, Node and npm,
their system and user configuration, the git object store, the environment),
who can defeat any local check. `npm run archive:binding` reads the checkout's
`.npmrc` before the check starts, and that file can replace the command npm
runs, so CI starts the check with node directly.

| Version | SHA-256 | Bytes | Files | Source commit | Carried in | Status |
| --- | --- | ---: | ---: | --- | --- | --- |
| 0.1.1-rc.7 | `49b2b03f50fea8a625d443d4fd0f6d03ffc22831e54009fd09c49d07c8698f90` | 39,252 | 23 | `6e14f3f7c5e3475fefce973a65ce4fc5d846ad85` | `f37dcdd` | Candidate, merged |
| 0.1.1-rc.8 | `3b934376fa53983cbdd7eb1a6ecf0eb0d50fbc49df01bc610b20c63bd5d12be6` | 51,748 | 30 | `352ea49d9e1d7b07975a050bb4877acc454f86f5` | `a5b7d1d` | Candidate, merged |
| 0.1.1-rc.9 | `bb5592302b1fa542cc745a9410b5a77faf49bbf4e205347ab771810efc300a20` | 55,576 | 30 | `82aad2fcc9b204a687e0b67f709681e62f9e889a` | `fa1050e` | Candidate, merged |
| 0.1.1-rc.10 | `a377cdc8c12e25ff7de4fe95ddf77a4cdee8d2da97071b0f8454e340b374565c` | 61,318 | 30 | `9c4f3fd77b5d6235288d9cdfc2ac1d183a5c4d6b` | `d0c5cd0` | Candidate, merged |
| 0.1.1-rc.11 | `13d637db21e3e444c783fd85832e4f61dfdb4b7777b2c84038ec887b47029c4e` | 70,676 | 30 | `00bdae79a9256c2bba4294ed07af79e323c6cd66` | `00bdae7` | **Superseded before merge; never released.** Still reachable at that commit's raw URL. Not this file. |
| 0.1.1-rc.11 | `d88e0ff8db91e1183789763ad32feb2dac61716e35ad7676a943f7a1ad377862` | 70,989 | 30 | `be3585b3ebfeae1f69b56846b1cb6c31abf45735` | `be3585b` | Candidate, merged; the file `zodiacs-engine-0.1.1-rc.11.tgz` |
| 0.1.1-rc.12 | `c4cf150fe8fb0b37f5769993c2e63275b2e5ef47b97d8a118aff3be00ebaf7f0` | 73,398 | 30 | `a1d0f2c6cefb2e83df397195515fa0558cf31185` | `a1d0f2c` | Candidate, merged |
| 0.1.1-rc.13 | `12db9dce0f2c7551924b41caa5609f57bf31dfb9051a72901b94cdae29d3b840` | 79,092 | 30 | `f05ea02b3254ac5c00d203d64d2caf53e44c083a` | `4eee700` | Candidate, reviewed; its findings are addressed in rc.14 |
| 0.1.1-rc.14 | `adc9805e22cd2468fa3340a864d9c53b36ff91e8f1592fdb35d8da8b69f4476e` | 87,415 | 30 | `03db4bb602377896283775920519b26d1f19a890` | `b221534` | Candidate, merged |
| 0.1.1-rc.15 | `24eeb597b0157598c0faa26bb615c0cb5dfaaeac0393d62c73fbd37c5da4d348` | 190,974 | 54 | `104bd5a56ee00356eecc75f15f0aa946f5a39f41` | `cbad72c` | Candidate, merged |
| 0.1.1-rc.16 | `43a72d30e483d8ff22024e403c4bd0d86d81bb6e1d0ad138f857cd001ab015d8` | 266,934 | 69 | `ddbbaa0b1d21e16834722f81e8708816849c6726` | `ef44477` | Candidate, merged |
| 0.1.1-rc.17 | `9cd24c788863424ef614aaadec580db5a0dfc529303d385274db48a092a5299a` | 273,123 | 70 | `aae419c05b77455b9e8f03ca11ee273b446f7d02` | `b080217` | Candidate, merged |
| 1.0.0-rc.1 | `cf1417d40bc2e1726857b17388415a3b588bd53ddd79848c78f8da2675657284` | 284,750 | 74 | `77a16c26889220f5481f41d16c4ca4e70a09250b` | `bb1736a` | Candidate, merged |
| 1.0.0-rc.2 | `4cd834b2dca085cd5732ecad6edbd82b61d7625d9a0647900c160a0747810002` | 287,011 | 74 | `7fa964d2a77d09dbb819b5733b36e303fc7fc513` | `e790362` | Candidate, merged |
| 1.0.0 | `c4d3754de899fb98882331e6d7b9ce3ce77fb2072baeb002aa0ef8c77b0ab0f6` | 288,063 | 74 | `ca2c8cefbaa1a9d6f5f78ee86713e813633942ca` | `38d3185` | Release, merged; on npm, `latest` until 1.1.0; tagged `v1.0.0` (DOI `10.5281/zenodo.24423316`) |
| 1.1.0-rc.1 | `52352d3f8fde4a262483e4a5a6217e02d814aa53269b49c0333325e6c0d6a7b6` | 292,721 | 77 | `c41706266caf4dde7e03aaa18c08acd569d19a7e` | `6ec3464` | Candidate, merged |
| 1.1.0-rc.2 | `c5aef0e3f20a19cf7ffabc99112cf592045199d6803814cf4ef6ea013615351c` | 318,004 | 90 | `806f76b43c0ee652016fe1b522c02d6f6e9c7ae5` | `59c6ea9` | Candidate, merged |
| 1.1.0-rc.3 | `3272dcd30264a153c6a89412bb6bc2ba3b6f72b7e9284f95e29b44d73bdff590` | 331,979 | 94 | `cc910b3775e279222e23af0b395bb6f2b51a3c3a` | `d2794d2` | Candidate, merged |
| 1.1.0-rc.6 | `648714ca7485c7381f338286b84a211752ddd425035f50f6e24267e80de6abde` | 333,982 | 94 | `c3efe9175644ee6a0d9f40e2d9fa0766aa264fa6` | `7210037` | Candidate, merged (pull request 91); never tagged or published |
| 1.1.0-rc.7 | `71348be1f8dc2772945cc86c72af475091d105da9e7ff5b4411c517adc9fc80a` | 335,403 | 94 | `ca3ae0ff197e0b4e7bfc68bf88c3d0afbeb360f8` | "Carry the packed 1.1.0-rc.7 tarball" | Candidate, merged (pull request 95); never tagged or published |
| 1.1.0-rc.8 | `53df553c922eddc20e07b2c824b8f268fd0ea84f9c841dbe54294d6b6af8bc43` | 2,696,971 | 97 | `e3939499d603e511f1f23f7198eb425bc5f48359` | `7dec96f` | **Withdrawn before merge; never released; no file here.** Still reachable in the commits `7dec96f`, `3de6a27` and `0738bc9`. |
| 1.1.0-rc.9 | `f1801f0a35ef643a89c73ecd280e1e41142ae36e12c3690433536f9c3368396a` | 2,703,974 | 98 | `18bcfca5e7bed57e797ee09da2221c1fbc8e9f33` | "Carry the packed 1.1.0-rc.9 tarball" | Draft candidate, superseded by 1.1.0-rc.10 on the same pull request before review; never tagged or published. Still this file |
| 1.1.0-rc.10 | `7fbdf3ade2a3350970e8e4195cda02ad596cbc2ca46c955ceae44a0ce7613246` | 2,716,319 | 98 | `cafc5dbd96d233cd730672a0a2827ccbbe82623d` | "Carry the packed 1.1.0-rc.10 tarball" | Draft candidate, reviewed in draft and superseded by 1.1.0-rc.11 on the same pull request; never tagged or published. Still this file |
| 1.1.0-rc.11 | `d84f330216f21367f33a9c855a449af49659933987555f873611f9ab3d5b5e56` | 2,720,663 | 98 | `c766129a90e6c0e68f7d2db68204e1fc6fcce81a` | "Carry the packed 1.1.0-rc.11 tarball" | Draft candidate, superseded by 1.1.0-rc.12 on the same pull request; never tagged or published. Still this file |
| 1.1.0-rc.12 | `4577e2ff924ab1a5f5f6ffc52f7ce595c0e08e4f2cd6cd58d64f7e7bdf020297` | 2,723,759 | 98 | `d35343a1f8ed4516fa23222712ee6473f9265546` | "Carry the packed 1.1.0-rc.12 tarball" | Draft candidate, reviewed in draft with no blocker and superseded by 1.1.0-rc.13 on the same pull request for its documentation; never tagged or published. Still this file |
| 1.1.0-rc.13 | `8d7b2adb630e629b0673c3901fe383cf9b496429a0b98075581d4a8797767817` | 2,725,396 | 98 | `67a0e38264b363aea05aa1545e7f02ce34b5de8d` | `7fd113e` | Candidate, merged; never tagged or published. 1.1.0 is its code with the version changed |
| 1.1.0 | `4e53cda9bd6ccb5f5581c2a9af2f2ae4010af2599f411ac5220425e0932e41ac` | 2,726,321 | 98 | `2496c28f273e1e99526490e857332fae44473367` | "Carry the packed 1.1.0 tarball" | Release, merged (pull request 104); on npm, `latest` until 2.0.0; npm's tarball is these bytes (its SHA-1, checked 2026-11-16); tagged `v1.1.0` (DOI `10.5281/zenodo.24423325`) |
| 2.0.0-rc.1 | `9a1c07ca898da77ec266543130645f3e2528a1aeef1ebd15b1b83e07d19e673a` | 2,732,244 | 98 | `5bbb4595a7bc26618a504de62805399e28d595d8` | "Carry the packed 2.0.0-rc.1 tarball" | Draft candidate for 2.0.0 (pull request 112), reviewed in draft with one blocker and superseded by 2.0.0-rc.2 on the same pull request; never tagged or published. Still this file |
| 2.0.0-rc.2 | `e0621630b5a0f9dbb6465f4f077630f313217d7b06ee88ffa960696fec5eb1cc` | 2,734,988 | 98 | `05cd353af00e796e1fad65bf7085356c315b4b86` | "Carry the packed 2.0.0-rc.2 tarball" | Draft candidate for 2.0.0 (pull request 112), awaiting the owner's review; never tagged or published |
| 2.0.0-rc.3 | `d465137931f5d28910443ca7ef01610606e9f708704364c61811d2936dc4ec55` | 2,781,676 | 100 | `0d41826f592d95a094e9234730dd594de5411e47` | "Carry the packed 2.0.0-rc.3 tarball" | Candidate, merged (pull request 123); on npm under `next` since 2026-11-17; not tagged |
| 2.0.0-rc.4 | `6e334f19cf2db7acc8c834b307f37cb67733979e1c43672d914d68eefe7a2e4d` | 2,784,281 | 101 | `4c2bd2c7a3296dc6112deb45965efc27bdbe7376` | "Carry the packed 2.0.0-rc.4 tarball" | Draft candidate for 2.0.0, superseded by 2.0.0-rc.5 on pull request 140; never tagged or published |
| 2.0.0-rc.5 | `3daef1a25e53da10b5d46b00ba1d2f4ed9a46d75f0f1088700cfd80b2c058a1e` | 2,784,777 | 101 | `235eb1645fe56eedd353a778e4ea0669c4f1f20e` | "Carry the packed 2.0.0-rc.5 tarball" | Candidate, merged (pull request 140); never tagged or published |
| 2.0.0-rc.6 | `59217e2b12126f424554811b21d1902e9b4f9b2014e2fbf9ca1f06f2bf587631` | 2,788,419 | 101 | `1a2e176b1daf2f4d5100877f0e855c248ab25a76` | "Carry the packed 2.0.0-rc.6 tarball" | Candidate, merged (pull request 142); never tagged or published. 2.0.0 is its code with the version changed |
| 2.0.0 | `6087d455276ba633eb0a2370c0a5f740ddd5b257c59b821f501c9b06d228a3e2` | 2,788,540 | 101 | `174437a534f4bf92ce5d5d1c99df0774d8855f13` | "Carry the packed 2.0.0 tarball" | Release, merged (pull request 143); on npm, `latest` until 2.1.0; npm's tarball is these bytes (its SHA-256 and SHA-1, checked 2026-11-21, `docs/evidence/2.0.0-published-20261121/`); tagged `v2.0.0` (DOI `10.5281/zenodo.24423330`) |
| 2.1.0-rc.1 | `3f6eb0e0148634630a497950ef2e5eca7faf3e44b0398044fa690a6d2aeef894` | 2,790,624 | 101 | `05db3f3c5ca72aa5039040335ae5d8b7c4f60754` | "Carry the packed 2.1.0-rc.1 tarball" | Candidate, merged (pull request 152); never tagged or published. 2.1.0 is its code with the version changed |
| 2.1.0 | `272bf36f705d033a19a5ad87e0e17113d6e53f96a02331cddefe7b41597b4afc` | 2,790,732 | 101 | `92825deeeb5c74c5f56b37d5d612c3439347087e` | "Carry the packed 2.1.0 tarball" | Release, merged (pull request 153); on npm as `latest` since 2026-11-23 (Release run 45205449248, Sigstore log index `4053381011`); npm's tarball is these bytes (SHA-256 and SHA-1 checked 2026-11-23, `docs/evidence/2.1.0-published-20261123/`); tagged `v2.1.0` (DOI `10.5281/zenodo.24470679`) |
| 3.0.0 | `0addb2f4d39ea4d8e87f54ad82a033a16a94859c78845f055d2208e04259a9a3` | 2,891,330 | 107 | `2e4310ff42d4bc85cb5e33a5a4d9f3295fd36322` | "Carry the packed 3.0.0 tarball" | Candidate for 3.0.0, awaiting the owner's review; not tagged or published |
| 3.1.0-rc.1 | `39764df0471fa78001731ac2376aad9d9e7bc60c65851f65b15708a47a01b475` | 2,898,586 | 107 | `7f87a65efe931d0a9630a23c42e50d00c6011eaf` | "Carry the packed 3.1.0-rc.1 tarball" | Draft candidate for 3.1.0 (pull request 162), superseded by 3.1.0-rc.2 on the same pull request; never tagged or published. Still this file |
| 3.1.0-rc.2 | `15faa40c3f83c5b8adb5c116a7fd6490ff9c7befd1db1209d279adf5fa76d7bc` | 2,900,642 | 108 | `29e3736cfc65c69c3342c6f201355994cdcb9dde` | "Carry the packed 3.1.0-rc.2 tarball" | Draft candidate for 3.1.0 (pull request 162); not tagged or published |
| 3.1.0-rc.3 | `14ff7c59be73586c824ea78b3e913983c26ee753cb77eec572a0de46a6078cda` | 2,900,963 | 108 | `a75ff9ccca7fc632b77a3c0100f2c3b2fc95ede6` | "Carry the packed 3.1.0-rc.3 tarball" | Repository candidate for ordered house assignments. Unpublished, no tag. See `docs/evidence/3.1.0-rc.3-20261228/`. |

1.1.0-rc.9, 1.1.0-rc.10, 1.1.0-rc.11, 1.1.0-rc.12 and 1.1.0-rc.13 are five cuts of one draft, pull request 101.
1.1.0-rc.9 was carried on 2026-11-14 and reviewed in draft; the owner then
asked for `calc()` and `birthWindow` on DE440, for a fallback that is never
silent, and for pull request 102 to be included. Those change packed files,
and 1.1.0-rc.9 was already carried, so by the rule above the new bytes took
a new version and 1.1.0-rc.9's archive stays, unchanged, with its receipt
and its entry: nothing was repacked under its number and the check needed no
exception. 1.1.0-rc.9 was never tagged or published and is not meant to be.

1.1.0-rc.10 was carried on 2026-11-14 and reviewed in draft; the review
found ten techniques functions that fell back to astronomy-engine without
saying so, and the fix changes packed files. By the same rule the new bytes
took a new version, 1.1.0-rc.11, and 1.1.0-rc.10's archive stays, unchanged,
with its receipt and its entry; the check needed no exception. 1.1.0-rc.10
was never tagged or published and is not meant to be; 1.1.0-rc.11 became the
candidate for 1.1.0.

1.1.0-rc.11 was carried on 2026-11-15 and reviewed in draft; the review
found two root functions that fell back without saying so and the place of
a planet behind the Sun's disc far from JPL Horizons's, and the fixes change
packed files. By the same rule the new bytes took a new version,
1.1.0-rc.12, and 1.1.0-rc.11's archive stays, unchanged, with its receipt,
its entry and its row above; the check needed no exception. 1.1.0-rc.11 was
never tagged or published and is not meant to be; 1.1.0-rc.12 became the
candidate for 1.1.0.

1.1.0-rc.12 was carried on 2026-11-15 and reviewed in draft with no blocker;
the owner then asked for corrections to its README, CHANGELOG, LICENSING.md
and NOTICE, which the package holds. By the same rule the corrected package
took a new version, 1.1.0-rc.13, whose code is rc.12's but for the version
string, and 1.1.0-rc.12's archive stays, unchanged, with its receipt and its
entry; the check needed no exception. 1.1.0-rc.12 was never tagged or
published and is not meant to be; 1.1.0-rc.13 became the candidate for 1.1.0.

1.1.0 is a minor release: 1.1.0-rc.13, merged in pull request 101, with the
version changed. It changes no code and no value of rc.13: its packed
`dist/` is rc.13's but for the version string. The owner answered in
writing, on 2026-11-16, the question `LICENSING.md` left open on the DE440
pack. The archive is 2,726,321 bytes, 4,581,449 unpacked in 98 files, of
which 1,261,897 are beside the pack, under the cap of 1,265,000. It was
packed once, from a clean tree of its source commit (`git archive`)
installed with `npm ci`, on Node 22.23.4, after every CI job had passed on
the source commit and an independent review of the version commit had been
acted on; the pack of the working checkout gave the same bytes. It is to be
published with the dist-tag `latest`. The record is in
`docs/evidence/1.1.0-20261116/`.

2.0.0-rc.1 is the first candidate for 2.0.0, a major release, cut as a
draft for the owner's review on 1.1.0 (main at `12943c1`), with pull
requests 109, 111, 110 and 105 merged into it with merge commits: a birth
given as a calendar date with no time is refused unless `timeKnown` is
`false` (the breaking change, held for 2.0.0 by the owner's decision of
2026-11-11), and the `polar-angles` and `calendar-unknown` flags and the
flags on `positions()` rows are added. The archive is 2,732,244 bytes,
4,595,726 unpacked in 98 files, of which 1,276,174 are beside the pack,
under the cap of 1,289,000, which it raises from 1,265,000, as it raises
the budgets of `./techniques`, `./geo` and `./receipt`; the rises are for
the owner to decide with the candidate (CHANGELOG.md). It was packed once,
from a clean tree of its source commit (`git archive`) installed with
`npm ci`, on Node 22.23.4 with npm 10.9.9; the pack of the working checkout
gave the same bytes. It was carried after every gate workflow had passed on
the source commit (CI run 43907668826, Conformance 43907668642 and Atlas
43907668886). It is not to be published on npm until the
owner approves it. The record is in `docs/evidence/2.0.0-rc.1-20261116/`.

2.0.0-rc.1 and 2.0.0-rc.2 are two cuts of one draft, pull request 112.
2.0.0-rc.1 was carried on 2026-11-16 and reviewed in draft; the review
found one blocker: a supplied chart's or natal receipt's `polar-angles`
claim was checked against the constant and linear terms of the mean
obliquity alone, which from 2936 on refused some charts the engine itself
had flagged. The fix (pull request 105, `522a0d6`) changes packed files, so
by the rule above the new bytes took a new version, 2.0.0-rc.2, and
2.0.0-rc.1's archive stays, unchanged, with its receipt and its entry; the
check needed no exception. 2.0.0-rc.1 was never tagged or published and is
not meant to be; 2.0.0-rc.2 became the candidate for 2.0.0. Its archive is
2,734,988 bytes, 4,603,789 unpacked in 98 files, of which 1,284,237 are
beside the pack, under the cap of 1,289,000; it raises no budget. It was
packed once, from a clean tree of its source commit (`git archive`)
installed with `npm ci`, on Node 22.23.4 with npm 10.9.9; the pack of the
working checkout gave the same bytes. It was carried after every gate
workflow had passed on the source commit (CI run 43920027679, Conformance
43920027647 and Atlas 43920027649). It is not to be published on npm until
the owner approves it. The record is in
`docs/evidence/2.0.0-rc.2-20261116/`.

2.0.0-rc.3 is the third candidate for 2.0.0, cut from main at `373ceda`,
where pull request 112 merged 2.0.0-rc.2. 2.0.0-rc.2 was never tagged or
published; its archive, receipt and entry stay, unchanged, and its row above
is as it was carried. rc.3 merges six signed-off pull requests, 114, 115,
117, 118, 119 and 121, which change packed files, so by the rule above the
new bytes take a new version. Its archive is 2,781,676 bytes, 4,757,064
unpacked in 100 files, of which 1,437,512 are beside the pack, under the cap
of 1,438,000, which this candidate raises from 1,289,000 (the owner approved
raising the cap for the core entry on 17 November 2026); it also raises
twelve entry budgets to their measurements (CHANGELOG.md). It was packed
once, from a clean tree of its source commit (`git archive`) installed with
`npm ci`, on Node 22.23.4 with npm 10.9.9; the pack of the working checkout
gave the same bytes. It was carried before the gate workflows ran on the
source commit: `scripts/root-unchanged.test.mjs` compares the root with the
carried archive of the version in `package.json`, so the unit tests can pass
only once this archive is carried. It is not to be published on npm until
the owner approves it. The record is in
`docs/evidence/2.0.0-rc.3-20261117/`.

2.0.0-rc.4 is the fourth candidate for 2.0.0, cut on main at `900455f`
(2.0.0-rc.3 with pull request 139) with three fixes the owner approved on
20 November 2026: `require()` of any entry point throws an `Error` with
code `ERR_ZODIACS_ESM_ONLY`, through a new `"require"` condition on every
export; the root refuses a name that is not a body with a `RangeError`
before any source is asked; and the README's examples run as pasted.
2.0.0-rc.3 is on npm under `next` and not tagged; its archive, receipt,
entry and row stay, unchanged. These fixes change packed files, so by the
rule above the new bytes take a new version. Its archive is 2,784,281
bytes, 4,765,729 unpacked in 101 files, of which 1,446,177 are beside the
pack, under the cap of 1,446,200, which this candidate raises from
1,438,000; it also raises nine entry budgets to their measurements
(CHANGELOG.md). It was packed once, from a clean tree of its source commit
(`git archive`) installed with `npm ci`, on Node 22.23.4 with npm 10.9.9;
the pack of the working checkout gave the same bytes. As with 2.0.0-rc.3,
it was carried before the gate workflows ran on the source commit, since
`scripts/root-unchanged.test.mjs` can pass only once the archive of the
version in `package.json` is carried. It is not to be published on npm
until the owner approves it.

3.1.0-rc.1 is the first candidate for 3.1.0, cut as a draft on main at
`6e1cff55` (3.0.0 with pull request 161 merged), on pull request 162. It
removes the IERS EOP 20 C04 series from the package and the repository:
from 1972-01-01 to 1973-01-01 TT comes from the leap seconds and UT1 from
the ΔT model, the UT1 table begins on 1973-01-02 with IERS `finals2000A.all`
alone, and the ΔT model's knots to 1973 are USNO's (CHANGELOG.md). Its
source commit is `7f87a65efe931d0a9630a23c42e50d00c6011eaf`. 3.0.0's
archive, receipt, entry and row stay, unchanged. Its archive is 2,898,586
bytes, 4,933,649 unpacked in 107 files, of which 1,444,097 are beside the
DE440 pack and the minor-body tables, under the cap of 1,463,000, which is
not raised; twelve entry budgets are raised to their measurements
(CHANGELOG.md). It was packed once, by the Pack job of CI run 47978855415
on the source commit (Linux x64, Node 22.23.5); a pack of a clean copy of
the source tree on macOS with Node 24.13.0 gave the same bytes. It was
carried on 2026-12-08, after every other job of that run had passed: the
engine jobs on Node 20, 22 and 24 failed only
`scripts/root-unchanged.test.mjs`, which can pass only once the archive of
the version in `package.json` is carried, and `src/techniques/site-parity.test.ts`
passed on Linux x64 on all three. It is not to be tagged or published on
npm until the owner approves it. The record is in
`docs/evidence/3.1.0-rc.1-20261207/`.

3.1.0-rc.1 and 3.1.0-rc.2 are two cuts of one draft, pull request 162.
3.1.0-rc.2 adds one export, `TIME_SCALE_DATA`, the dates of the IERS
leap-second list and UT1 table the time basis reads, and changes no value
the engine computes (CHANGELOG.md). That changes packed files, and
3.1.0-rc.1 was already carried, so by the rule above the new bytes took a
new version, and 3.1.0-rc.1's archive stays, unchanged, with its receipt,
its entry and its row's facts; the check needed no exception. 3.1.0-rc.1 was
never tagged or published and is not meant to be. 3.1.0-rc.2's source
commit is `29e3736cfc65c69c3342c6f201355994cdcb9dde`, on 3.1.0-rc.1's carry
commit (`2f4692e2`). Its archive is 2,900,642 bytes, 4,941,477 unpacked in
108 files, of which 1,451,925 are beside the DE440 pack and the minor-body
tables, under the cap of 1,463,000, which is not raised; the twelve entry
budgets 3.1.0-rc.1 raised are raised again to their measurements
(CHANGELOG.md). It was packed once, by the Pack job of CI run 47995314384 on
the source commit (Linux x64, Node 22.23.5); a pack of a clean copy of the
source tree on macOS with Node 24.13.0 gave the same bytes. It was carried
on 2026-12-08, after every other job of that run and the Conformance,
Runtime conformance, Atlas, CodeQL, Offline CLI consumer and Python package
workflows on the source commit had passed: the engine jobs on Node 20, 22
and 24 failed only `scripts/root-unchanged.test.mjs`, which can pass only
once the archive of the version in `package.json` is carried. It is not to
be tagged or published on npm until the owner approves it. The record is in
`docs/evidence/3.1.0-rc.2-20261208/`.

2.0.0-rc.6 is the sixth candidate for 2.0.0, cut on main at `ed8be41`
(2.0.0-rc.5, pull request 140) with pull request 128 (`f8a7e7e`, the Tehran
1979 host time zone probe) merged by merge commit, ZOD-341's `LICENSING.md`
and `NOTICE` updates, correction 18, and the 2.x README lines. Its source
commit is `1a2e176b1daf2f4d5100877f0e855c248ab25a76`. 2.0.0-rc.5's archive,
receipt, entry and row stay, unchanged. Its archive is 2,788,419 bytes,
4,778,514 unpacked in 101 files, of which 1,458,962 are beside the pack,
under the cap of 1,459,000, which this candidate raises from 1,450,000; no
entry budget is raised (CHANGELOG.md). It was packed once, from a clean tree
of its source commit (`git archive`) installed with `npm ci`, on Node 22.22.2
with npm 10.9.7. It is not to be published on npm until the owner approves
it. The record is in `docs/evidence/2.0.0-rc.6-20261121/`. The record is in
`docs/evidence/2.0.0-rc.4-20261120/`.

2.0.0-rc.5 is the fifth candidate for 2.0.0, cut on pull request 140 with
the unknown-body crossing fix `11960941d` on 2.0.0-rc.4. Its source
commit is `235eb1645fe56eedd353a778e4ea0669c4f1f20e`. The root's
`searchLongitudeCrossings` and `findLongitudeCrossings` now refuse a name
that is not a body before they search. 2.0.0-rc.4's archive, receipt,
entry and row stay, unchanged. The fix changes packed files, so by the
rule above the new bytes take a new version. Its archive is 2,784,777
bytes, 4,769,467 unpacked in 101 files, of which 1,449,915 are beside the
pack, under the cap of 1,450,000, which this candidate raises from
1,446,200; it also raises seven entry budgets to their measurements
(CHANGELOG.md). It was packed once, from a clean tree of its source
commit (`git archive`) installed with `npm ci`, on Node 22.23.3 with npm
10.9.9; the pack of the working checkout gave the same bytes. As with
2.0.0-rc.4, it was carried before the gate workflows ran on the source
commit, since `scripts/root-unchanged.test.mjs` can pass only once the
archive of the version in `package.json` is carried. It is not to be
published on npm until the owner approves it.

The two rc.11 rows are the one breach of the rule: the review repair in
`be3585b` replaced the archive first packed at `00bdae79` under the same
version. Only `d88e0ff8…` is rc.11; `13d637db…` must not be installed or cited
as rc.11. The check now allows those first bytes in `00bdae7` alone, and the
manifest cannot add another exception.

Two local builds of rc.14 were superseded before publication. Neither was
pushed or published, and neither is carried here:

- the first, SHA-256
  `5ed5ca1eebeb5a918ca0e37d80df78669a68c15af6cec6d33c9c8a590f683a02` (85,104
  bytes), packed from `74a4471` and carried locally in `cca9f44`. Its review
  found ways past this check, a chart Sun flagged far from J2000 and the ΔT
  attribution naming the wrong file, and it packed a LICENSING.md that the
  merge of main then changed under the same version;
- the second, SHA-256
  `d3106eb39fcad0b0cee1ad9010c5b44c01acb8fc3a1bac28a84abf66bacee5e4` (86,867
  bytes), packed from `90d6cdb` and carried locally in `a4ee426`. Its review
  found three more ways past this check (a version that npm reads as an
  existing one, a rebuild decided by the checkout's `node_modules`, and a case
  variant of `artifacts/`) and wording errors in its packed README and
  CHANGELOG.

rc.14 was rebuilt with those fixes each time. See
`docs/evidence/rc14-20260928/`.

On 2026-09-28 every archive above through rc.13 was rebuilt from its source
commit with `--rebuild-all` and the locked toolchain (Node 22.22.2, npm 10.9.7)
and matched its recorded bytes; rc.14's source packed to the same bytes on Node
20.19.0, 22.22.2 and 24.21.0 before its archive was committed. After rc.14 was
carried, commits that change no packed file corrected the check as described
above; with it, `--rebuild-all` rebuilt all nine archives, rc.14's included,
byte for byte. The record is in `docs/evidence/rc14-20260928/`.

Three local builds of rc.15 were superseded before publication. None was
pushed or published, none is carried here, and the commits named in this
list are local commits that are not in this repository:

- the first, SHA-256
  `3651c525e98ff83e20a46bded84ede5ad1465dde22674830347bceed87c31309` (177,715
  bytes), packed from `d90a00a` and carried locally in `cc98060`. A review of
  its records found a Gregorian adoption table taken from Wikipedia (CC BY-SA)
  and GeoNames, living people's birth data in its tests, a root-isolation
  check that missed modules under other file extensions, receipts in rc.14's
  local-resolution shape refused, dashas dated on a TT chart's scale, and
  figures, size statements and breaking changes understated. A review of its
  time basis found UT1 read one second early inside leap seconds, 1972 taken
  as UT1 − UTC = 0, speeds divided by the wrong interval across steps of the
  time basis, 30 zone-line ends placed late, an order-dependent
  `zoneOffsetAt`, an expired leap-second list, birth keys differing only in
  letter case ignored, and receipt version gates that missed spellings such as
  0.1.1-rc.14.1;
- the second, SHA-256
  `554ed7eaeec6c6ca833a127f965a95959541e00679e282598cfa399e6bf6967e` (189,485
  bytes), packed from `8345003` and carried locally in `a1a9e95`, with those
  fixes. It was dropped before review for four wrong sentences in its packed
  CHANGELOG, README and LICENSING.md;
- the third, the re-cut, SHA-256
  `bddfb3b708076c2ccf592779c38f3e1bd7f840221f257dbbac01ce1d87459637` (189,575
  bytes), packed from `51f567e` and carried locally in `7daf832`, with those
  fixes and corrections. A re-check of it confirmed its archive and gates,
  and found living people's birth data in commits of its history that later
  commits had removed from the tree, a real person's birth still in three
  evidence files, a test title in a log that dated a birthday, two refusals
  missing from its changelog's breaking changes, a licensing status that did
  not name its open questions, and three statements that the code or its
  evidence contradicts.

The history was then rebuilt before the first push, so that no commit carries
that birth data. rc.15's source commit here holds the re-cut's code with the
re-check's corrections, and its archive differs from the re-cut's in
`CHANGELOG.md`, `LICENSING.md` and `NOTICE` alone. The ΔT model's step at
1941.0 stays, as a known limitation, because changing the model's values would
make valid rc.8 to rc.14 receipts fail validation. rc.15 adds opt-in entry
points and zone histories, so its archive is a little over twice rc.14's
(190,974 bytes, 668,343 unpacked); the package gate now budgets each entry
point and caps the whole (CHANGELOG.md). Before its archive was committed,
clean copies of its source commit's tree packed the same bytes on Node
20.19.0, 22.22.2 (twice) and 24.21.0, and clean clones of that commit packed
them on Node 22.22.2, 20.19.0 and 24.21.0. The record is in
`docs/evidence/rc15-20260929/`.

One local build of rc.16 was superseded before publication. It was neither
pushed nor published, it is not carried here, and the commits named here are
local commits that are not in this repository: SHA-256
`f73e55929d5b2daf64e781c078645839e1e83f0ce492989e09b0b569e59fe0bd` (262,109
bytes), packed from `b3c34d4` and carried locally in `6815110`. Its review
found preregistered size and scope gates that fail described as not
applying, and budgets raised after the results without saying so; three
figures in its packed CHANGELOG given for samples too sparse or for the
wrong band of latitude; the new entries' sources missing from its packed
LICENSING.md and NOTICE; a module of the sky entry missing from the root's
isolation check; a packed-consumer check that did not load two of the new
entry points; and smaller points.

rc.16 was rebuilt with those fixes before its first push. It brings five
opt-in entry points (`/calc`, `/window`, `/techniques`, `/houses` and
`/sky`), planetary returns in `/timing` and the engine's own full IAU 2000B
nutation onto rc.15; the sky branch's Chinese-calendar entry is held back.
Its source commit holds the local build's code with the review's fixes, and
its archive differs from that build's in `CHANGELOG.md`, `LICENSING.md` and
`NOTICE` alone. The archive is 266,934 bytes, 923,282 unpacked in 69 files,
under the package cap of 950,000 (CHANGELOG.md). It was packed once, after
the gates on its source commit's tree had passed: clean clones of that
commit, each installed with `npm ci`, packed the same bytes on Node 22.22.2,
20.19.0 and 24.21.0, and the carried file is the Node 22.22.2 one. The
record is in `docs/evidence/rc16-20260930/`.

rc.17 adds the sidereal zodiac to `/calc`: `calc()`, `houses()`,
`events()` and `chart()` take `zodiac: { sidereal }`, with the nine
built-in ayanamsas or a caller's own, where rc.16 refused it. The archive
is 273,123 bytes, 946,349 unpacked in 70 files, under the package cap of
950,000 (CHANGELOG.md). It was packed once, after the gates on its source
commit's tree had passed: clean clones of that commit, each installed with
`npm ci`, packed the same bytes on Node 22.22.2, 20.19.0 and 24.21.0, and
the carried file is the Node 22.22.2 one. Under the owner's decision of
2026-10-05 it is not to be published on npm; the next publication is the
1.0 candidate. The record is in `docs/evidence/rc17-20261005/`.

1.0.0-rc.1 is the first candidate for 1.0.0: from 1.0.0 the package follows
Semantic Versioning under `docs/versioning.md`, and `api/` holds the public
declarations that CI checks. It settles the API that three reviews read, with
the breaking changes, deprecations and experimental parts its CHANGELOG
entry lists, and `/calc` computes a caller's ayanamsa from any epoch in
`EPHEMERIS_SPAN`. The archive is 284,750 bytes, 982,086 unpacked in 74 files,
under the package cap of 1,000,000, raised from 950,000 with the owner's
approval of 2026-10-06 (CHANGELOG.md). It was packed once, after CI's engine
job, but its archive check, had passed on its source commit's tree: clean
clones of that commit, each installed with `npm ci`, packed the same bytes
on Node 22.22.2, 20.19.0 and 24.21.0, and the carried file is the Node
22.22.2 one. CI's packed-consumer check, which had not run on that tree,
failed on the carrier on its own TypeScript, which still declared rc.17's
window types; `4b11350` corrected it without changing a packed file, and it
passes on this archive. It is not to be published on npm until the owner
approves 1.0.0. The record is in `docs/evidence/1.0.0-rc.1-20261006/`.

1.0.0-rc.2 is the second candidate for 1.0.0. It changes no API and no value
of 1.0.0-rc.1: it lets a bundler leave out the frozen tables a program does
not read, which 1.0.0-rc.1 made it keep, and a check in the tests and in the
export smoke test asks for each table in a form the bundlers can leave out.
The archive is 287,011 bytes, 989,528 unpacked in 74 files, under the package
cap of 1,000,000. It was packed once, after CI's jobs, but the archive
check, which reads commits, had passed on its source commit's tree: clean
clones of that commit, each installed with `npm ci`, packed the same bytes
on Node 22.22.2, 20.19.0 and 24.21.0, and the carried file is the Node
22.22.2 one. It is not to be published on npm until the owner approves
1.0.0. The record is in `docs/evidence/1.0.0-rc.2-20261006/`.

1.0.0 is the first stable release: 1.0.0-rc.2 with the version changed. It
changes no API and no value of 1.0.0-rc.2; its CHANGELOG entry says what a
caller moving from npm's 0.1.1-rc.15 or rc.16 reads, and how results depend
on the JavaScript engine, its version and the processor. The archive is
288,063 bytes, 991,915 unpacked in 74 files, under the package cap of
1,000,000. It was packed once, from clean clones of its source commit, each
installed with `npm ci`, which packed the same bytes on Node 22.22.2, 20.19.0
and 24.21.0; the carried file is the Node 22.22.2 one. It was carried after
every CI job had passed on the source commit (run 38119791641 and its
companion workflows) and an independent review of the version commit had
been acted on. The owner approved publishing it to
npm's `latest` once its gates passed (2026-10-11); the Release workflow
published it from main at `f8992a4` (run 38144970198), and npm's tarball is
this file. The record is in `docs/evidence/1.0.0-20261011/`.

1.1.0-rc.1 is the first candidate for 1.1.0: natal receipts name their
conventions as ids of the Zodiacs conventions registry, under a new
conventions set whose envelopes require the feature `convention-ids`, and
the new entry point `@zodiacs/engine/conventions` gives those ids. It changes
no value of 1.0.0, and it reads every record 1.0.0 reads. The archive is
292,721 bytes, 1,006,494 unpacked in 77 files, under the package cap of
1,020,000, which it raises from 1,000,000 with the owner's approval of
2026-10-26, as it raises `./receipt`'s budget. It was packed once, from clean
clones of its source commit, each installed with `npm ci`, which packed the
same bytes on Node 22.22.2, 20.19.0 and 24.21.0; the carried file is the Node
22.22.2 one. It was carried after the gate workflows had passed on the
source commit (CI run 40349378234, Conformance 40349378157 and Atlas
40349378175) and two reviews of the first source commit had been acted on.
It is not to be published on npm until the owner approves it. The record is
in `docs/evidence/1.1.0-rc.1-20261026/`.

1.1.0-rc.2 is the second candidate for 1.1.0: corrections of statements that
said more than their evidence (zodiacs.org's finding F-89); two new entry
points that load no ephemeris, `@zodiacs/engine/time` and
`@zodiacs/engine/lite`, which make fifteen public entry points; time bands in
`@zodiacs/engine/calc`; and the birth-time sensitivity of the vargas in
`@zodiacs/engine/vedic`. The archive is 318,004 bytes, 1,096,783 unpacked in
90 files, under the package cap of 1,100,000, which it raises from 1,020,000
under the owner's delegation of 2026-11-03, as it adds two budgets and raises
two. It was packed once, from clean clones of its source commit, each
installed with `npm ci`, which packed the same bytes on Node 22.22.2, 20.19.0
and 24.21.0; the carried file is the Node 22.22.2 one. It was carried after
the gate workflows had passed on the source commit (CI run 41799118407,
Conformance 41799118412 and Atlas 41799118391) and two reviews of the cut had
been acted on. It is not to be published on npm until the owner approves it.
The record is in `docs/evidence/1.1.0-rc.2-20261102/`.

1.1.0-rc.3 is the third candidate for 1.1.0: positions from JPL's DE440,
for zodiacs.org's hosted compute API (its programme unit P4.1), through a new
entry point, `@zodiacs/engine/de440`, which opens a sealed pack the caller
supplies, and the root's `withEphemeris`, which puts it in place of
astronomy-engine for the root's positions; sixteen public entry points. The
archive is 331,979 bytes, 1,142,818 unpacked in 94 files, under the package
cap of 1,145,000, which it raises from 1,100,000 with the owner's approval of
2026-11-10, as it adds a budget and raises five. It was packed once, from
clean clones of its source commit, each installed with `npm ci`, which
packed the same bytes on Node 22.22.2, 20.19.0 and 24.21.0; the carried file
is the Node 22.22.2 one. It was carried after the gate workflows had passed
on the source commit (CI run 42738993989, Conformance 42738993913 and Atlas
42738993899), and two reviews of the cut and a re-check of their fixes had been
acted on. It is not to be published on npm until the owner approves it. The
record is in `docs/evidence/de440-20261110/`.

1.1.0-rc.6 is the next candidate for 1.1.0 after 1.1.0-rc.3, cut as a draft
for the owner's review: a birth in an hour the clock showed twice can take
the later pass (`fold: "later"` in `@zodiacs/engine/geo`). There is no
1.1.0-rc.4 and no 1.1.0-rc.5 archive here. 1.1.0-rc.4 was drafted in pull
request 89 with this change and with a refusal of a birth given as a
calendar date with no time; it was not merged, and the owner decided on
2026-11-11 to hold the refusal for 2.0.0. 1.1.0-rc.5 was drafted in pull
request 90 with this change alone; an independent review of that draft
found that it recorded the later pass for times that have no second pass,
and it was superseded by this candidate before merging. Both numbers are
skipped and never packed again. The 1.1.0-rc.6 archive is 333,982 bytes,
1,148,327 unpacked in 94 files, under the package cap of 1,150,000, which it
raises from 1,145,000, as it raises `./geo`'s budget from 35,500 to 35,600;
the owner approved both rises on 2026-11-11. It was packed once, from clean
clones of its source commit, each installed with `npm ci`, which packed the
same bytes on Node 22.22.2, 20.19.0 and 24.21.0 (Linux x86-64); the carried
file is the Node 22.22.2 one. It was carried after the gate workflows had
passed on the source commit (CI run 43014592658, Conformance 43014592715 and
Atlas 43014592797) and after the findings of the independent review of
1.1.0-rc.5 had been acted on. The independent review of this candidate's own
change, the fix to what is recorded, follows the draft. It is not to be
published on npm until the owner approves it. The record is in
`docs/evidence/1.1.0-rc.6-20261111/`.

1.1.0-rc.7 is the next candidate for 1.1.0 after 1.1.0-rc.6, cut as a draft
for the owner's review, on 1.1.0-rc.6 with the dense DE440 sweep merged
(pull requests 91 and 92). The error limits `@zodiacs/engine/calc` quotes
for the geocentric Sun, Moon, Mercury to Pluto and true nodes are now the
largest differences from JPL's DE440 found at noon TT on each of the 146,097
days from 1800-01-01 to 2199-12-31; no position changes. The archive is
335,403 bytes, 1,152,017 unpacked in 94 files, under the package cap of
1,155,000, which it raises from 1,150,000 for the owner to decide with the
candidate. It was packed once, from clean clones of its source commit, each
installed with `npm ci`, which packed the same bytes on Node 22.22.2, 20.19.0
and 24.21.0 (Linux x86-64); the carried file is the Node 22.22.2 one. It was
carried after the gate workflows had passed on the source commit (CI run
43055363489, Conformance 43055363317 and Atlas 43055363454) and after the
DE440 sweep's workflow had run on it (run 43055363587) and found every
largest difference within the limits it quotes. No independent review of
this candidate has been done. It is not to be published on npm until the
owner approves it. The record is in `docs/evidence/1.1.0-rc.7-20261111/`.

1.1.0-rc.8 is the second breach of "once carried, never removed", and the
one withdrawn version. It was a draft candidate cut on 1.1.0-rc.3 in pull
request 101 (source commit `e393949`, carried in `7dec96f` on 2026-11-13): the
sealed DE440 pack, shipped behind a new entry point, with a plain call still
on astronomy-engine. While it waited for review the owner merged 1.1.0-rc.6
and 1.1.0-rc.7 into main (pull requests 91, 92 and 95, then 100). The two
branches had each appended to 1.1.0-rc.3's manifest, and an append-only
manifest cannot hold both orders, so one had to give way; and the archive,
built on 1.1.0-rc.3, held none of 1.1.0-rc.6's or 1.1.0-rc.7's changes, so it
was not a candidate anyone should install. A second session's review of it
also found that it did not do what was asked of it: a plain `natalChart` was
not on DE440 (`docs/evidence/1.1.0-rc.8-20261113/breaker/`). Its archive and
receipt were therefore removed in the commit that merged main into the
branch, its manifest entry became three superseded entries, one for each
commit that held the bytes, and `scripts/verify-archive-binding.mjs` pins
those three commits and refuses any archive, or any `package.json`, that
names 1.1.0-rc.8 again. `53df553c…` must not be installed or cited as a
candidate. It was never pushed to npm, tagged or released. Changing the check
to admit this is a change that review must catch, as the threat model above
says: it is for the owner to accept with pull request 101, and the
alternative, keeping the 1.1.0-rc.8 file in `artifacts/` as a superseded
archive, needs the same pinned exception for the manifest's order.

1.1.0-rc.9 is the next candidate for 1.1.0 after 1.1.0-rc.7, cut as a draft
for the owner's review on main at `6825eb3` (1.1.0-rc.7 with pull request
100 merged): the sealed DE440 pack, shipped in the package, and the root
entry computing on it by default, so that a plain `natalChart` is on JPL's
DE440 inside 1790 to 2210 and on astronomy-engine outside, and says which;
seventeen public entry points. Its source commit is the merge of main into
pull request 101's branch. The archive is 2,703,974 bytes, 4,502,147
unpacked in 98 files, 8.1 times 1.1.0-rc.7's packed size and 3.9 times its
unpacked size: 3,319,552 of those bytes are the pack, as base64 text, which
the package gate holds to its exact size and digest in one file, and the
rest, 1,182,595, is under a cap of 1,185,000, raised from 1,155,000, with ten
entry budgets raised; the size and every one of those figures are for the
owner to approve (CHANGELOG.md). It was packed once, from clean clones of its
source commit, each installed with `npm ci`; the carried file is the Node
22.22.2 one, and `docs/evidence/1.1.0-rc.9-20261114/` records which other
Node versions packed the same bytes. It was carried after the gate commands
had passed locally on the source commit, and before the gate workflows had
run on it or any review had read it. It is not to be published on npm until
the owner approves it, and its licensing record leaves the redistribution of
the pack as an open question (LICENSING.md, *DE440 pack*). The record is in
`docs/evidence/1.1.0-rc.9-20261114/`.