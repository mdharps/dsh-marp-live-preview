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
| Render / motion suites | **5/5 render**, **5/5 motion** on the final v3.0.0 tree (settle 310–383 ms, centre ≤0.56 px, p95 16.9–17.2 ms). |
| Fresh-clone install | **Clean-clone package/runtime smoke passed** at `c0e1151` (Node 92/92 in clone; blank → chosen home → 60-deck render/incremental/export). DSH Desktop Plugins-UI install and native UI still need a manual reviewer smoke. |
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
- [x] Render and motion suites on the final v3.0.0 tree: `node stress/render-browser-check.mjs` **5/5**; `node stress/motion-analysis.mjs` **5/5** (settle 310–383 ms, final centre ≤0.56 px, rAF p95 16.9–17.2 ms, max frame interval 30.7–32.4 ms; `stress/artifacts/motion-analysis.json` regenerated).
- [x] **Clean-clone package/runtime smoke, 21 December 2026:** cloned the private HTTPS remote into a new empty temporary directory at clean commit `c0e1151` (one commit, folder name not the repository name); `npm ci` installed 241 packages in 26 s; `npm run check` passed **92/92** inside the clone in 58.1 s. Through the installed Host `apply(ctx)` entry, a fresh selection returned `home:null`, one candidate folder, **0 decks / no files**; after choosing **My Teaching Decks**, the real handler listed all **60 generated nested Marp decks**, full-rendered one, patched only slide 0 incrementally (14 ms), and wrote a real 193,121-byte HTML export while leaving the source Markdown untouched. Evidence: `stress/artifacts/publication-smoke.json`. **Still manual:** installing this clone through the DSH Desktop Plugins UI on a fresh profile/machine, native home chooser/chat, viewer auto-open and New deck/worksheet in installed DSH.
- [ ] **Native DSH v3 smoke (release owner).** The v3.0.0 home chooser, switch dialog, guided tour, native chat/composer and worksheet PDF split were verified in automated Chromium (real client bundle + real HTTP handler, synthetic fallback chat), **not** in an installed DSH live pass. Run a native smoke in DSH Desktop if possible before public; if not, disclose the gap (README/CHECKLIST already do) and never describe the screenshots as native DSH chat evidence.
- [ ] **Plugin Manager rendered detail preview.** `docs/preview.png`, `docs/DETAIL.md` and `docs/DETAIL.zh.md` are prepared and packaged, but their rendering in Plugin Manager is **not live-verified**. Check it if possible and record the outcome; otherwise disclose.

## 2. Package contents

- [x] Ran `npm pack --dry-run --json` on the final v3.0.0 tree: **32 files, 450,701 bytes packed / 1,159,749 bytes unpacked**, including:
  - runtime: `index.js`, `client.js`, `lib/*`, `shared/*`, `src/*`, `cordis.patch.yml`, `locale/en.json`, `locale/zh.json`, `icon.svg`;
  - docs/licence/examples: `README.md`, `QUICKSTART.md`, `docs/DETAIL.md`, `docs/DETAIL.zh.md`, `docs/preview.png`, `examples/plugin-tour.md`, `LICENSE`;
  - `package.json`.
- [x] Confirmed the tarball excludes `node_modules/`, `test/`, `stress/`, `scripts/`, `package-lock.json`, `.git/` and this checklist and includes `examples/plugin-tour.md` so **Add example tour deck** works from an installed package. (Byte count is for the final README/QUICKSTART and runtime tree; the maintainer checklist and `stress/` evidence are excluded from the tarball.)
- [ ] Remember the **GitHub repository** contains everything tracked (tests, stress scripts/evidence, docs) regardless of the npm tarball exclusions. Review it as a whole.

## 3. Privacy and content review (remaining owner checks)

- [ ] **Owner final check:** run a dedicated secret/credential scanner (gitleaks/trufflehog or equivalent) if stronger assurance is desired. The release owner's focused regex pass over the final tracked text tree and all current files (including binary bytes for the banned text) found **no** internal project name, real lesson/deck identifiers, student/person names or developer home path, and **no** high-signal GitHub-token/PAT/private-key/AWS/long-`sk` patterns. The only owner handle is the legitimate `mdharps` GitHub repository URL. This focused pass is not a full dedicated audit; check screenshots/docs too.
- [ ] Inspect every screenshot and doc that will be public: `stress/artifacts/home-onboarding.png`, `home-switch.png`, `example-tour.png`, `panel-light.png`, `panel-dark.png`, `export-menu.png`, `github-sync.png`, `worksheet-preview.png`, `docs/preview.png`, and the generic `examples/plugin-tour.md`. They should contain only synthetic examples/temp paths; report any exception before publishing.
- [ ] Confirm `LICENSE` (MIT) and dependency licensing are acceptable for how you distribute the plugin. Confirm README/QUICKSTART claims match the code and tests (blank first run, one chosen home, same-name export overwrite, real Git, native v3 gap).
- [x] **History verified as far as Git hosting allows:** local and remote `main` contain only clean history rooted at `c0e1151` (the tip adds final docs/evidence only); there is one branch, no tags, no forks/network; old local objects were purged. **Important residual:** while the repository is private, GitHub's authenticated API still returns the old internal commits by their known SHA (HTTP 200) from server-side caches, and there is no API/GC control to purge them immediately. They are not reachable from `main` or any public page while private, but **before making the repository public**, the owner should obtain the strongest available removal: contact GitHub Support to purge cached unreachable objects, or create a fresh repository from this clean local checkout. **Do not make the old history public.**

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

## Release-owner verification completed after the docs pass

- **Metadata and privacy:** GitHub description/homepage/topics were refreshed while private (homepage `#quick-start`); package v3.0.0/lock/license/keywords/engines/`files` and locale/detail metadata updated. Old live screenshots were deleted; remaining screenshots were regenerated with synthetic fixtures and generic `C:\ProgramData\...` temporary paths. Current source, tests, examples, docs and binaries passed the focused banned-string and credential-pattern scan above. No real deck/home folder was modified; real lesson files were never staged or committed.
- **History replacement:** local old history was replaced by an orphan root commit and old local objects were purged; the private remote `main` was force-pushed with an exact lease and verified as clean history at `c0e1151` with one branch and no tags, then the final docs/evidence commit was pushed normally. The GitHub old-SHA cache caveat above remains the owner's final privacy decision; no visibility change was made.
- **Verification:** Node **92/92**, Chromium **68/68**, render **5/5**, motion **5/5**; fresh clean-clone Node **92/92** and 60-deck runtime smoke passed. Details are recorded in [stress/CHECKLIST.md](stress/CHECKLIST.md) and `stress/artifacts/publication-smoke.json`.
- **Still owner-manual:** native installed-DSH v3 UI/home chooser/guided tour/native chat smoke; rendered Plugin Manager detail check; acceptance of the history cache caveat or stronger purge; changing visibility; verifying anonymous public clone after publication.

## Release-owner sign-off

- Release version / commit: **v3.0.0** — clean root `c0e1151`; final evidence/docs commit follows on `main` (only docs/evidence changed, no runtime/bundle change).
- Node: **92 / 92** · Browser: **68 / 68** · Render: **5 / 5** · Motion: **5 / 5**
- Fresh-clone install (date, machine, outcome): **21 Dec 2026, Windows, clean private clone at `c0e1151`; `npm ci` 241 packages / 26 s; `npm run check` 92/92; actual Host entry blank → selected home → 60-deck list/render/incremental/real HTML export passed. DSH Desktop Plugins-UI install and native chats still owner-manual.**
- Native DSH v3 smoke / accepted gap: **Pending owner — gap disclosed; automated Chromium + clean-clone Host smoke only.**
- Plugin Manager detail render checked: **Pending owner — assets/metadata packaged, rendered listing not live-verified.**
- Final privacy review / secret scan (tool, result): **Root focused regex scan across final tracked text/binaries — no banned internal identifiers/paths or high-signal credential patterns; dedicated gitleaks/trufflehog scan and final acceptance still owner-manual.**
- History sanitisation verified (clean orphan commit, no old refs): **Clean history rooted at `c0e1151` only on `main` (tip is final docs/evidence), no tags/forks, old local objects purged; remote old commits remain cached by known SHA under private GitHub API — owner should purge/recreate before public.**
- Package dry-run (files / packed / unpacked): **32 files / 450,701 bytes packed / 1,159,749 bytes unpacked (final tree; checklist and stress evidence excluded from package).**
- Visibility change (who, when) / or kept private: **Kept private — no visibility change by root or docs workstream.**
- Public clone + QUICKSTART verified: **Pending manual publication; authenticated private clone + QUICKSTART steps verified.**
