# Publication checklist — Marp live preview for DSH

**Owner-only, manual gate.** Nothing in this file runs automatically. The repository is **private** at the time of writing (`mdharps/dsh-marp-live-preview`, branch `main`); the package is `"private": true` and is not published to npm. Do not change visibility or run `npm publish` until you have reviewed the gates below and are ready for the repository to become public.

Current release line: **v3.0.0** (`client.js` 358,124 bytes). This is the privacy-cleaned, blank-first-run release; the checklist covers its publication.

## Current state (checked where completed)

- [x] Repository is still **private**, owner `mdharps`, default branch `main`; no visibility change has been made. npm package `@local/dsh-marp-live-preview` stays `"private": true`; **never run `npm publish`** for it.
- [x] Owner metadata prepared while private: GitHub description/homepage/topics; package `license: MIT`, keywords, `engines.node >=20`, `engines.dsh ^0.3.0-rc.3`, and `files` including `README.md`, `QUICKSTART.md`, `docs`, `examples`; `locale/*.json` meta and `docs/DETAIL.md`, `docs/DETAIL.zh.md`, `docs/preview.png` updated. The docs pass did not make API/package edits.
- [x] **Privacy cleanup of the current tree.** Obsolete live screenshots were removed from `stress/artifacts`; current screenshots are synthetic, privacy-safe captures from the browser harness (generic temporary folder paths). README, QUICKSTART, this checklist and `stress/CHECKLIST.md` were rewritten without the old internal project name, real lesson/deck names, student/person names or developer home paths. The only personal/owner identifier in the current docs is the legitimate repository owner in the GitHub URLs (`mdharps/dsh-marp-live-preview`). Screenshots/current tracked files were regenerated or rewritten by the release owner.
- [x] **History sanitisation by the release owner.** The old Git history was replaced with a clean orphan release commit and force-pushed while the repository is still private. Old commits may persist in caches, forks or GitHub garbage-collection storage; they are not publicly reachable while the repository remains private. Verify `git log`/remote `main` points at the clean release commit and no old branches/tags remain.
- [ ] **Owner final review.** Do a final manual pass over the release commit, screenshots, `docs/preview.png`, `docs/DETAIL*.md`, `examples/plugin-tour.md` and this checklist before changing visibility; accept the result or sanitise further.

## Status at a glance

| Area | State before the owner's final pass |
|---|---|
| Node tests | **92/92** passing on the v3.0.0 tree (`npm run check`). |
| Chromium checks | **68/68** passing, 0 unexpected console errors (`node stress/browser-validation.mjs`). |
| Render / motion suites | Last recorded **5/5** each on the unchanged suites; owner re-runs on the final tree and records the result. |
| Fresh-clone install | **Not yet claimed** — release-owner smoke. |
| Native DSH v3 UI | **Not live-verified** — automated Chromium + real handler only; fallback chat shown in captures. |
| Plugin Manager detail render | **Not live-verified** — metadata/preview prepared and packaged. |
| Current-tree privacy cleanup | Done by owner/docs pass (generic docs and synthetic screenshots; old live shots removed); owner final scan/acceptance still required. |
| Git history | Sanitised by owner (orphan clean release commit, force-pushed private); verify remote head and refs. |
| Visibility / npm | Unchanged: **private**, `"private": true`, not published to npm. |

## Short pre-publication sequence

1. Freeze the release commit; run the tests and fresh-clone/native smoke you require; record results.
2. Run `npm pack --dry-run` and inspect the tarball and package metadata.
3. Review privacy, screenshots, history and secrets; accept the result or sanitise before proceeding.
4. Commit/push final docs/metadata and confirm the clean sanitised history is what remote `main` points at.
5. Decide: keep private and grant collaborators access, or make public manually in GitHub Settings.
6. If public, verify an anonymous clone, QUICKSTART, About/topics and that nothing was published to npm.

## 1. Release candidate and tests

- [x] Node: `npm run check` — **92/92 tests** passing (about 56 s) on the v3.0.0 tree, with syntax and ESLint passing. New `test/home.test.mjs` covers fresh blank/no-scan, home selection and switching, scope, and the optional tour.
- [x] Browser: `node stress/browser-validation.mjs` — **68/68 Chromium checks**, 0 unexpected console errors, on the v3.0.0 tree; `stress/artifacts/browser-evidence.json` regenerated. New checks: S00a blank onboarding, S00b choosing a home stays blank and scoped, S37a switch dialog, S37b switching resets, S37c optional guided tour click/idempotent/open/coaching.
- [ ] Render and motion suites: re-run `node stress/render-browser-check.mjs` and `node stress/motion-analysis.mjs` on the final release tree and record the results here and in `stress/CHECKLIST.md` (last recorded on the unchanged suites: 5/5 each). Do not claim a fresh run until recorded.
- [ ] **Fresh-clone install smoke (release owner).** Clone `https://github.com/mdharps/dsh-marp-live-preview.git` into a clean directory on a clean profile, `npm ci`, install via **Plugins → Add plugin → local directory**, open **Marp preview**, confirm the blank **Choose your deck home** chooser, choose a test home, open a deck and the optional example tour, edit/save, export HTML, open the GitHub dialog, and smoke-test New deck. Record date, machine and outcome in the sign-off below. **This has not been claimed by the docs pass or automated suites.**
- [ ] **Native DSH v3 smoke (release owner).** The v3.0.0 home chooser, switch dialog, guided tour, native chat/composer and worksheet PDF split were verified in automated Chromium (real client bundle + real HTTP handler, synthetic fallback chat), **not** in an installed DSH live pass. Run a native smoke in DSH Desktop if possible before public; if not, disclose the gap (README/CHECKLIST already do) and never describe the screenshots as native DSH chat evidence.
- [ ] **Plugin Manager rendered detail preview.** `docs/preview.png`, `docs/DETAIL.md` and `docs/DETAIL.zh.md` are prepared and packaged, but their rendering in Plugin Manager is **not live-verified**. Check it if possible and record the outcome; otherwise disclose.

## 2. Package contents

- [ ] Run `npm pack --dry-run --json` on the release commit and record final count/size. At the time of writing it listed **32 files** including:
  - runtime: `index.js`, `client.js`, `lib/*`, `shared/*`, `src/*`, `cordis.patch.yml`, `locale/en.json`, `locale/zh.json`, `icon.svg`;
  - docs/licence/examples: `README.md`, `QUICKSTART.md`, `docs/DETAIL.md`, `docs/DETAIL.zh.md`, `docs/preview.png`, `examples/plugin-tour.md`, `LICENSE`;
  - `package.json`.
- [ ] Confirm the tarball excludes `node_modules/`, `test/`, `stress/`, `scripts/`, `package-lock.json`, `.git/` and this checklist. In particular `examples/plugin-tour.md` must be present so **Add example tour deck** works from an installed package.
- [ ] Remember the **GitHub repository** contains everything tracked (tests, stress scripts/evidence, docs) regardless of the npm tarball exclusions. Review it as a whole.

## 3. Privacy and content review (remaining owner checks)

- [ ] Run a dedicated secret/credential scan over the **final commit and history** if desired (e.g. gitleaks/trufflehog or equivalent). The docs pass did not perform a scanner and makes no claim beyond the documented cleanup. Check for tokens, passwords, cookies, private keys and unintended environment files.
- [ ] Inspect every screenshot and doc that will be public: `stress/artifacts/home-onboarding.png`, `home-switch.png`, `example-tour.png`, `panel-light.png`, `panel-dark.png`, `export-menu.png`, `github-sync.png`, `worksheet-preview.png`, `docs/preview.png`, and the generic `examples/plugin-tour.md`. They should contain only synthetic examples/temp paths; report any exception before publishing.
- [ ] Confirm `LICENSE` (MIT) and dependency licensing are acceptable for how you distribute the plugin. Confirm README/QUICKSTART claims match the code and tests (blank first run, one chosen home, same-name export overwrite, real Git, native v3 gap).
- [ ] Confirm the sanitised history is what you intend to expose: remote `main` is the clean orphan commit, no old branches/tags are pushed, and GitHub's old unreachable objects are acceptable while private. Rewriting history again is an owner decision.

## 4. Manual publication steps — only when the owner chooses

1. [ ] Confirm all gates above are checked or risks are explicitly accepted; confirm you are ready for the repository to become public.
2. [ ] Commit and push the final docs/metadata to `main`; confirm the working tree contains only intended files and record the commit hash.
3. [ ] In GitHub: **Settings → Danger Zone → Change repository visibility → Make public**, following GitHub's confirmation prompts. Do this manually from the owner's GitHub session; nothing in this repository or the docs pass changes visibility.
4. [ ] **Never run `npm publish`.** The package stays `"private": true`; distribution is the GitHub repository/local install only.
5. [ ] After public: verify anonymous `git clone https://github.com/mdharps/dsh-marp-live-preview.git`, `npm ci`, and follow [QUICKSTART.md](QUICKSTART.md) in a clean environment. Check README/QUICKSTART image links, GitHub About/topics/homepage, the Plugin Manager detail if applicable, and that the package is not on npm.
6. [ ] If you decide **not** to make it public: keep the repository private and grant collaborator read access instead; share the clone/QUICKSTART only with those people. Do not promise unauthenticated clone.
7. [ ] If problems appear after public: GitHub allows changing visibility back to private (Danger Zone); notify collaborators, noting existing clones remain.

## Not done by the docs pass

No visibility change, `npm publish`, GitHub metadata API call, history rewrite, secret scan, fresh-clone install or native DSH v3 live verification were performed by the documentation workstream. The docs-only edits are `README.md`, `QUICKSTART.md`, `PUBLICATION_CHECKLIST.md` and `stress/CHECKLIST.md`.

## Release-owner sign-off

- Release version / commit: ______________________
- Node: ____ / 92 · Browser: ____ / 68 · Render: ____ / 5 · Motion: ____ / 5
- Fresh-clone install (date, machine, outcome): ______________________
- Native DSH v3 smoke / accepted gap: ______________________
- Plugin Manager detail render checked: ______________________
- Final privacy review / secret scan (tool, result): ______________________
- History sanitisation verified (clean orphan commit, no old refs): ______________________
- Package dry-run (files / packed / unpacked): ______________________
- Visibility change (who, when) / or kept private: ______________________
- Public clone + QUICKSTART verified: ______________________
