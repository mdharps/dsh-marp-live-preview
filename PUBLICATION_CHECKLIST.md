# Publication record — Marp live preview for DSH

**Published public on 21 December 2026.** The source repository is **`https://github.com/mdharps/dsh-marp-live-preview`** (visibility `public`, default branch `main`, MIT). The npm package `@local/dsh-marp-live-preview` remains `"private": true` and was **not** published to npm. This file is the verification record and the remaining manual follow-ups; it no longer gates a future visibility change.

Current release: **v3.0.0** — privacy-cleaned, blank-first-run home-folder workflow with an optional guided tour. Runtime/bundle commit: `c0e1151` (`client.js` 358,124 bytes LF blob); evidence/docs commits: `693b3d1` and the final publication-record commit on `main` (docs/evidence only).

## Final status

- [x] **Public repository:** new clean repository `mdharps/dsh-marp-live-preview` (GitHub ID `1505611913`) is public; anonymous API and web requests return HTTP 200. Metadata: blank-first-run description, homepage `https://github.com/mdharps/dsh-marp-live-preview#quick-start`, eight topics, MIT licence detected, default branch `main`, issues enabled, no forks/network.
- [x] **Privacy-safe replacement, not publication of the old history.** The former private repository was renamed to **`mdharps/dsh-marp-live-preview-prepublication-archive-20261221`** and left **private** with description “[PRIVATE INTERNAL ARCHIVE — DO NOT PUBLISH]…”. A brand-new private repository under the original name was created from the clean local tree, its history pushed, verified, and only then made public. The archive is anonymous-404; the public repository never contained the old objects. The token lacks `delete_repo`; the owner may delete the private archive manually for final cleanup.
- [x] **Clean public Git history:** public `main` contains only the clean root `c0e1151`, evidence commit `693b3d1`, and this final docs-only record commit. One branch (`main`), no tags. Known old internal SHAs return `422 No commit found` on the public repository; only the clean two-commit history existed at anonymous clone time.
- [x] **Current-tree privacy cleanup:** all old live screenshots deleted; remaining screenshots are synthetic Chromium captures with generic temporary paths (`C:\ProgramData\...` source before cleanup) and fictional decks. README, QUICKSTART, this checklist, validation record, tests and examples contain no internal project name, real lesson/deck identifiers, student/person names or developer home path. The only owner identifier is the legitimate `mdharps` GitHub repository/package URL.
- [x] **Dedicated secret scan:** **gitleaks 8.30.1** scanned the anonymous public clone's full Git history (`gitleaks git`, 2 commits, ~1.52 MB) and worktree (`gitleaks dir`, ~1.38 MB): **no leaks found**, exit 0. A focused regex pass over all current text/binaries also found no banned identifiers/paths or high-signal token/private-key patterns. GitHub-hosted secret scanning reports “disabled” for this repository, so no GitHub alert-based claim is made.
- [x] **Node/lint/syntax:** `npm run check` **92/92** (55.2 s) on the final runtime tree; fresh clone 58.1 s; anonymous public clone 66.7 s. New `test/home.test.mjs` (2) covers blank/no-scan startup, explicit home scoping/switching/clear, 400/404/405, and opt-in idempotent guided tour; `test/context.test.mjs` proves the installed `apply(ctx)` entry starts with zero decks.
- [x] **Chromium:** `node stress/browser-validation.mjs` **68/68**, 0 unexpected console errors, on the rebuilt v3.0.0 client. New S00a blank profile/no scan, S00b choose home stays blank/scoped, S37a switch dialog, S37b switching resets, S37c opt-in guided tour click/open/coaching; previous 63 still pass. Evidence: `stress/artifacts/browser-evidence.json`.
- [x] **Render / motion:** render **5/5**; motion **5/5** on the final v3.0.0 tree (settle 310–383 ms, final centre ≤0.56 px, rAF p95 16.9–17.2 ms, max frame interval 30.7–32.4 ms); `motion-analysis.json` regenerated.
- [x] **Clean-clone package/runtime smoke:** private clean clone at `c0e1151` passed `npm ci` (241 packages, 26 s) and `npm run check` 92/92 (58.1 s). Through the actual Host `apply(ctx)` entry, a fresh selection returned `home:null`, one candidate folder; `/decks` was empty and `/files` had no workspace. After choosing **My Teaching Decks**, the handler listed **60 generated nested Marp decks**, full-rendered one (4 slides), patched a one-slide edit incrementally (14 ms, no full HTML), and wrote a real 193,121-byte HTML export while leaving the source Markdown byte-identical. Evidence: `stress/artifacts/publication-smoke.json`.
- [x] **Anonymous public clone verified after publication:** cloned `https://github.com/mdharps/dsh-marp-live-preview.git` with all credential helpers disabled, `GIT_TERMINAL_PROMPT=0` and no system/global Git config. At tip `693b3d1`: two commits, branch `main`; `npm ci` installed 241 packages in 26 s; `npm run check` passed **92/92** in 66.7 s. Public README, QUICKSTART, guided tour, checklist and screenshots returned HTTP 200; public GitHub web page, API and topics/homepage were readable anonymously; private archive returned 404.
- [x] **Package check:** final `npm pack --dry-run --json` — **32 files, 450,662 bytes packed / 1,159,789 bytes unpacked**; runtime, README, QUICKSTART, docs/detail image, guided tour, locales, icon, licence and manifest included; `node_modules`, tests, stress evidence, scripts, lockfile, Git data and this checklist excluded. Package remains private; **not** published to npm.
- [x] **Agentic final review:** release owner reviewed all current screenshots (`home-onboarding.png`, `home-switch.png`, `example-tour.png`, `github-sync.png`, `worksheet-preview.png`, `panel-*.png`, `export-menu.png`, `docs/preview.png`) for privacy/content and verified links, metadata, package list, banned strings and scans. A human owner may still personally inspect the public page before sharing.

## Remaining manual follow-ups (not claims of failure)

- **Native installed-DSH v3 UI was not confirmed live.** In the final attempt the Host plugin was reloaded and navigation of **Marp preview** was dispatched, but the Windows session locked during UI capture/automation, so the new home chooser, switch dialog, guided tour, native chat and PDF split were not visually confirmed in native DSH. v3 evidence is the production client bundle in Chromium against the real HTTP handler plus the real Host-entry clean-clone smoke; screenshots show the synthetic fallback chat, not the native composer. The earlier native-DSH window had rendered but v3 verification could not complete. Do not describe screenshots as native-DSH evidence.
- **Rendered Plugin Manager detail preview** (`docs/preview.png`, `docs/DETAIL.md`, `docs/DETAIL.zh.md`, locale metadata) is packaged/validated by JSON and path checks, not visually confirmed inside Plugin Manager.
- **DSH Desktop Plugins-UI installation on another fresh machine/profile**, native viewer auto-open and New deck/worksheet in installed DSH remain recommended manual smoke checks. The clean-clone runtime smoke exercised the package and Host entry, not the DSH installer GUI.
- **Private archive cleanup:** `mdharps/dsh-marp-live-preview-prepublication-archive-20261221` is intentionally private and contains the old internal history for audit. The publishing token lacks repository-delete scope. Delete it manually when no longer needed. Never make it public. If it is deleted, old Git objects also cease to be reachable from this account.
- **GitHub secret scanning / Dependabot alerts** are disabled for this repository (API reports secret scanning disabled, Dependabot 403). Optional owner follow-up: enable them if desired. gitleaks 8.30.1 and the focused scan already passed.

## Publication timeline

1. Verified clean local tree, tests, fresh private clone, runtime smoke against 60 generated decks, package contents, links, banned strings, screenshots and focused credential scan.
2. Replaced the local old history with orphan root `c0e1151`; added docs/evidence commit `693b3d1`; old local objects purged; verified old SHA absent locally.
3. Renamed the earlier private repository to the private pre-publication archive; created a brand-new private repository with the original name, description, homepage and topics; pushed the two clean commits; verified the new repository was private, had only two commits and no old SHAs (422), and the archive stayed private/anonymous-404.
4. Made the new repository public; waited for propagation; verified anonymous API/web 200, MIT, topics, homepage, branches/tags and clean commits.
5. Cloned the public repository anonymously with credentials disabled; `npm ci` and full `npm run check` passed; public README/QUICKSTART/examples/screenshots checked; gitleaks history+dir clean.
6. Updated this publication record with the actual results and pushed the final docs-only commit to public `main`; re-verified public head and clean local tree.

## Accuracy notes

- Exports replace same-named files by design; PPTX is image-per-slide; the worksheet PDF pane is read-only, New-deck-only, needs inline browser PDF support and refreshes on mtime/size; New deck polling is ~650 ms; Files is a read-only recursive tree. The guided tour's wording uses **Follow edit** while the current toolbar control is labelled **Linked scroll**; both are described in README.
- The real lesson repository was never staged, committed, pushed or modified by this work; only its pre-existing untracked user deck remains. No real decks or real home folders were used in tests or screenshots. No model prompt was sent during validation.

## Final sign-off

- Release: **v3.0.0**, runtime/bundle commit `c0e1151`; final docs/evidence commit on public `main` follows it.
- Node: **92 / 92** · Browser: **68 / 68** · Render: **5 / 5** · Motion: **5 / 5**
- Dedicated secret scan: **gitleaks 8.30.1 — Git history 0 leaks, worktree 0 leaks**; focused banned-string/pattern scan 0 hits.
- Clean private clone smoke: **passed** — 241 packages, Node 92/92, blank → home selection → 60 decks → render/incremental/real HTML export.
- Anonymous public clone: **passed** — no credentials, 2 clean commits, 241 packages, Node 92/92; public assets HTTP 200.
- Public repository: **https://github.com/mdharps/dsh-marp-live-preview** — public, default `main`, MIT, clean two-commit tested history plus this record commit.
- Private archive: **mdharps/dsh-marp-live-preview-prepublication-archive-20261221** — private, anonymous-404, owner to delete manually when ready.
- npm: **private / not published** (`"private": true`).
- Native DSH v3 UI, rendered Plugin Manager page, and another-machine DSH installer smoke: **not confirmed live; manual follow-ups above**.
